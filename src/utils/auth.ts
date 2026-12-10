export type UserRole = 'admin' | 'member';

export interface StoredUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  saltHex: string;
  passwordHashHex: string;
  createdAt: string;
  active?: boolean;
}

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
}

const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;
const LOWER_USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;
const HEX_32_REGEX = /^[0-9a-f]{32}$/;
const HEX_64_REGEX = /^[0-9a-f]{64}$/;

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
    active: true,
  };
}

export function isValidStoredUser(raw: unknown): raw is StoredUser {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.id !== 'string' ||
    candidate.id.length === 0 ||
    candidate.id.length > 64
  ) {
    return false;
  }
  if (
    typeof candidate.username !== 'string' ||
    !LOWER_USERNAME_REGEX.test(candidate.username)
  ) {
    return false;
  }
  if (
    typeof candidate.displayName !== 'string' ||
    candidate.displayName.length === 0 ||
    candidate.displayName.length > 64
  ) {
    return false;
  }
  if (candidate.role !== 'admin' && candidate.role !== 'member') {
    return false;
  }
  if (
    typeof candidate.saltHex !== 'string' ||
    !HEX_32_REGEX.test(candidate.saltHex)
  ) {
    return false;
  }
  if (
    typeof candidate.passwordHashHex !== 'string' ||
    !HEX_64_REGEX.test(candidate.passwordHashHex)
  ) {
    return false;
  }
  if (typeof candidate.createdAt !== 'string') {
    return false;
  }
  if (
    candidate.active !== undefined &&
    typeof candidate.active !== 'boolean'
  ) {
    return false;
  }
  return true;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeInvitePayload(user: StoredUser): string {
  const safePayload: StoredUser = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    saltHex: user.saltHex,
    passwordHashHex: user.passwordHashHex,
    createdAt: user.createdAt,
    active: user.active !== false,
  };
  return toBase64Url(JSON.stringify(safePayload));
}

export function decodeInvitePayload(encoded: string): StoredUser | null {
  try {
    const json = fromBase64Url(encoded.trim());
    const parsed: unknown = JSON.parse(json);
    if (!isValidStoredUser(parsed)) return null;
    return {
      ...parsed,
      active: parsed.active !== false,
    };
  } catch {
    return null;
  }
}

export function buildInviteUrl(user: StoredUser): string {
  const origin =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';
  return `${origin}#access=${encodeInvitePayload(user)}`;
}

export function parsePortableUsersJson(raw: string): StoredUser[] {
  try {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    const parsed: unknown = JSON.parse(trimmed);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const valid: StoredUser[] = [];
    for (const item of list) {
      if (isValidStoredUser(item)) {
        valid.push({
          ...item,
          active: item.active !== false,
        });
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function mergeUsersSafely(
  existing: StoredUser[],
  incoming: StoredUser[]
): StoredUser[] {
  const next = [...existing];
  const seenUsernames = new Set(existing.map((u) => u.username));
  const seenIds = new Set(existing.map((u) => u.id));
  for (const user of incoming) {
    if (!seenUsernames.has(user.username) && !seenIds.has(user.id)) {
      next.push(user);
      seenUsernames.add(user.username);
      seenIds.add(user.id);
    }
  }
  return next;
}
