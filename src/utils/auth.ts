export type UserRole = 'admin' | 'member';

export interface StoredUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  saltHex: string;
  passwordHashHex: string;
  createdAt: string;
}

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
}

const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;

export function validateUsername(username: string): string | null {
  const clean = username.trim();
  if (!USERNAME_REGEX.test(clean)) {
    return "L'identifiant doit contenir entre 3 et 32 caractères (lettres, chiffres, ., _ ou -).";
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) {
    return 'Le mot de passe doit contenir au moins 6 caractères.';
  }
  return null;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function generateSaltHex(): string {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function hashPassword(
  password: string,
  saltHex: string
): Promise<string> {
  const enc = new TextEncoder();
  const saltBytes = hexToBytes(saltHex);
  const saltBuffer = saltBytes.buffer.slice(
    saltBytes.byteOffset,
    saltBytes.byteOffset + saltBytes.byteLength
  ) as ArrayBuffer;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return bytesToHex(new Uint8Array(derivedBits));
}

export async function verifyPassword(
  password: string,
  saltHex: string,
  expectedHashHex: string
): Promise<boolean> {
  const computed = await hashPassword(password, saltHex);
  if (computed.length !== expectedHashHex.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ expectedHashHex.charCodeAt(i);
  }
  return diff === 0;
}

export async function createUserRecord(params: {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
}): Promise<StoredUser> {
  const saltHex = generateSaltHex();
  const passwordHashHex = await hashPassword(params.password, saltHex);
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    username: params.username.trim().toLowerCase(),
    displayName: params.displayName.trim() || params.username.trim(),
    role: params.role,
    saltHex,
    passwordHashHex,
    createdAt: new Date().toISOString(),
  };
}
