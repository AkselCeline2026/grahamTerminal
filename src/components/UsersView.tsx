import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Link2,
  LogOut,
  PauseCircle,
  PlayCircle,
  Shield,
  Trash2,
  Upload,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  SessionUser,
  StoredUser,
  UserRole,
  buildInviteUrl,
  createUserRecord,
  parsePortableUsersJson,
  validatePassword,
  validateUsername,
} from '../utils/auth';

interface UsersViewProps {
  currentUser: SessionUser;
  users: StoredUser[];
  onAddUser: (user: StoredUser) => void;
  onAddUsersBatch: (users: StoredUser[]) => void;
  onUpdateUser: (id: string, patch: Partial<StoredUser>) => void;
  onResetUserPassword: (id: string, newPassword: string) => Promise<void>;
  onDeleteUser: (id: string) => void;
  onImportUsers: (users: StoredUser[]) => void;
  onLogout: () => void;
}

interface BatchDraft {
  username: string;
  displayName: string;
  password: string;
}

const EMPTY_BATCH: BatchDraft[] = Array.from({ length: 5 }, () => ({
  username: '',
  displayName: '',
  password: '',
}));

export function UsersView({
  currentUser,
  users,
  onAddUser,
  onAddUsersBatch,
  onUpdateUser,
  onResetUserPassword,
  onDeleteUser,
  onImportUsers,
  onLogout,
}: UsersViewProps) {
  const [createMode, setCreateMode] = useState<'single' | 'batch5'>('batch5');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('member');

  const [batchRows, setBatchRows] = useState<BatchDraft[]>(EMPTY_BATCH);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [showPortableTools, setShowPortableTools] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');

  const isAdmin = currentUser.role === 'admin';
  const adminCount = users.filter((u) => u.role === 'admin').length;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2500);
    } catch {
      setError('Impossible de copier automatiquement dans le presse-papiers.');
    }
  };

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!isAdmin) return;

    const userErr = validateUsername(username);
    if (userErr) {
      setError(userErr);
      return;
    }

    const normalized = username.trim().toLowerCase();
    if (users.some((u) => u.username === normalized)) {
      setError('Cet identifiant existe déjà.');
      return;
    }

    const passErr = validatePassword(password);
    if (passErr) {
      setError(passErr);
      return;
    }

    setIsCreating(true);
    try {
      const record = await createUserRecord({
        username: normalized,
        displayName: displayName.trim() || normalized,
        password,
        role,
      });
      onAddUser(record);
      setUsername('');
      setDisplayName('');
      setPassword('');
      setRole('member');
      setSuccess(
        `Compte « ${record.username} » créé. Copiez son lien d'invitation ci-dessous pour votre ami.`
      );
    } catch {
      setError("Erreur lors de la création de l'utilisateur.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!isAdmin) return;

    const filled = batchRows
      .map((row, idx) => ({ ...row, index: idx + 1 }))
      .filter(
        (r) =>
          r.username.trim().length > 0 ||
          r.displayName.trim().length > 0 ||
          r.password.length > 0
      );

    if (filled.length === 0) {
      setError('Remplissez au moins une ligne (identifiant et mot de passe).');
      return;
    }

    const existingUsernames = new Set(users.map((u) => u.username));
    const batchUsernames = new Set<string>();

    for (const row of filled) {
      const userErr = validateUsername(row.username);
      if (userErr) {
        setError(`Ami ${row.index} : ${userErr}`);
        return;
      }
      const norm = row.username.trim().toLowerCase();
      if (existingUsernames.has(norm) || batchUsernames.has(norm)) {
        setError(`Ami ${row.index} : l'identifiant « ${norm} » est déjà utilisé.`);
        return;
      }
      const passErr = validatePassword(row.password);
      if (passErr) {
        setError(`Ami ${row.index} : ${passErr}`);
        return;
      }
      batchUsernames.add(norm);
    }

    setIsCreating(true);
    try {
      const created: StoredUser[] = [];
      for (const row of filled) {
        const norm = row.username.trim().toLowerCase();
        const record = await createUserRecord({
          username: norm,
          displayName: row.displayName.trim() || norm,
          password: row.password,
          role: 'member',
        });
        created.push(record);
      }
      onAddUsersBatch(created);
      setBatchRows(EMPTY_BATCH);
      setSuccess(
        `${created.length} compte${created.length > 1 ? 's' : ''} créé${
          created.length > 1 ? 's' : ''
        } ! Envoyez à chacun son lien d'invitation personnel depuis la liste ci-dessous.`
      );
    } catch {
      setError('Erreur lors de la création groupée des comptes.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveResetPassword = async (id: string) => {
    setError(null);
    setSuccess(null);
    const passErr = validatePassword(resetPasswordValue);
    if (passErr) {
      setError(passErr);
      return;
    }
    try {
      await onResetUserPassword(id, resetPasswordValue);
      setResetTargetId(null);
      setResetPasswordValue('');
      setSuccess(
        'Mot de passe mis à jour. Si votre ami utilise un autre appareil, renvoyez-lui le nouveau lien d’invitation.'
      );
    } catch {
      setError('Impossible de réinitialiser le mot de passe.');
    }
  };

  const handleImportJson = () => {
    setError(null);
    setSuccess(null);
    const parsed = parsePortableUsersJson(importJsonText);
    if (parsed.length === 0) {
      setError('JSON invalide ou aucun compte valide détecté.');
      return;
    }
    onImportUsers(parsed);
    setImportJsonText('');
    setSuccess(`${parsed.length} compte(s) importé(s) dans le CMS.`);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(users, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'graham-comptes-cms.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const portableConfigCompact = JSON.stringify(users);

  return (
    <section className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
            CMS Comptes &amp; Accès (sans back-end)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Connecté en tant que{' '}
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {currentUser.displayName}
            </span>{' '}
            ({currentUser.username} ·{' '}
            {currentUser.role === 'admin' ? 'Administrateur' : 'Membre'}).
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Se déconnecter</span>
        </button>
      </div>

      {isAdmin && (
        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Créer des comptes pour vos amis</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                100 % autonome sans base de données : créez jusqu’à 5 comptes d’un coup, puis envoyez à chaque ami son lien d’invitation sécurisé.
              </p>
            </div>

            <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-[#0B0F17] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCreateMode('batch5');
                  setError(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  createMode === 'batch5'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Pack 5 amis
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateMode('single');
                  setError(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  createMode === 'single'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                1 compte
              </button>
            </div>
          </div>

          {createMode === 'batch5' ? (
            <form onSubmit={handleCreateBatch} className="space-y-3">
              <div className="space-y-2">
                {batchRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F17]/60 text-xs"
                  >
                    <span className="sm:col-span-2 font-medium text-slate-600 dark:text-slate-400">
                      Ami {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={row.username}
                      onChange={(e) =>
                        setBatchRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, username: e.target.value } : r
                          )
                        )
                      }
                      placeholder={`Identifiant (ex : ami${idx + 1})`}
                      className="sm:col-span-3 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <input
                      type="text"
                      value={row.displayName}
                      onChange={(e) =>
                        setBatchRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, displayName: e.target.value } : r
                          )
                        )
                      }
                      placeholder="Prénom affiché"
                      className="sm:col-span-3 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <input
                      type="password"
                      value={row.password}
                      onChange={(e) =>
                        setBatchRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, password: e.target.value } : r
                          )
                        )
                      }
                      placeholder="Mot de passe (min. 6)"
                      className="sm:col-span-4 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                ))}
              </div>

              {error && (
                <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
              )}
              {success && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  {success}
                </p>
              )}

              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isCreating ? 'Création...' : 'Créer les comptes remplis'}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleCreateSingle} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label
                    htmlFor="new-username"
                    className="block text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Identifiant
                  </label>
                  <input
                    id="new-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ex : lucas"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-display"
                    className="block text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Nom affiché
                  </label>
                  <input
                    id="new-display"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="ex : Lucas"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Mot de passe (min. 6 caractères)
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-role"
                    className="block text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Rôle
                  </label>
                  <select
                    id="new-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="member">Membre (consultation &amp; watchlist)</option>
                    <option value="admin">Administrateur (gestion CMS)</option>
                  </select>
                </div>
              </div>

              {error && (
                <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
              )}
              {success && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  {success}
                </p>
              )}

              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isCreating ? 'Création...' : 'Ajouter cet utilisateur'}</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* Liste CMS des comptes */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y divide-slate-200 dark:divide-slate-800">
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {isAdmin
              ? `Comptes gérés dans le CMS (${users.length})`
              : 'Mon accès personnel'}
          </div>
          {isAdmin && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Cliquez sur « Copier le lien » pour qu’un ami active son compte sur son appareil
            </span>
          )}
        </div>

        {(isAdmin ? users : users.filter((u) => u.id === currentUser.id)).map(
          (u) => {
            const isSelf = u.id === currentUser.id;
            const isActive = u.active !== false;
            const isLastAdmin = u.role === 'admin' && adminCount <= 1;
            const canManage = isAdmin && !isSelf;
            const canDelete = isAdmin && !isSelf && !isLastAdmin;
            const isCopied = copiedKey === `invite_${u.id}`;

            return (
              <div key={u.id} className="px-4 py-3 space-y-2.5 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="p-2 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                      {u.role === 'admin' ? (
                        <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <User className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                        <span className="truncate">{u.displayName}</span>
                        {isSelf && (
                          <span className="text-[11px] text-blue-600 dark:text-blue-400">
                            (Session active)
                          </span>
                        )}
                        {!isActive && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            Suspendu
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">@{u.username}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>
                          {u.role === 'admin' ? 'Administrateur' : 'Membre'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(`invite_${u.id}`, buildInviteUrl(u))
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[11px] font-medium"
                        title="Copier le lien d'invitation personnel (sans mot de passe en clair)"
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{isCopied ? 'Lien copié !' : 'Copier le lien'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetId((prev) =>
                            prev === u.id ? null : u.id
                          );
                          setResetPasswordValue('');
                        }}
                        title="Changer le mot de passe"
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      {canManage && (
                        <>
                          <select
                            aria-label={`Rôle de ${u.username}`}
                            value={u.role}
                            disabled={isLastAdmin}
                            onChange={(e) =>
                              onUpdateUser(u.id, {
                                role: e.target.value as UserRole,
                              })
                            }
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-[11px] text-slate-700 dark:text-slate-200"
                          >
                            <option value="member">Membre</option>
                            <option value="admin">Admin</option>
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              onUpdateUser(u.id, { active: !isActive })
                            }
                            title={
                              isActive
                                ? 'Suspendre ce compte'
                                : 'Réactiver ce compte'
                            }
                            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {isActive ? (
                              <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <PlayCircle className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                            )}
                          </button>
                        </>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteUser(u.id)}
                          title={`Supprimer ${u.username}`}
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {resetTargetId === u.id && isAdmin && (
                  <div className="flex flex-wrap items-center gap-2 pl-11 pt-1">
                    <input
                      type="password"
                      value={resetPasswordValue}
                      onChange={(e) => setResetPasswordValue(e.target.value)}
                      placeholder="Nouveau mot de passe (min. 6 caractères)"
                      className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveResetPassword(u.id)}
                      className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium"
                    >
                      Valider
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetTargetId(null)}
                      className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      Annuler
                    </button>
                  </div>
                )}
              </div>
            );
          }
        )}
      </div>

      {/* Synchronisation / Partage sans back-end (JSON & Vercel) */}
      {isAdmin && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Déploiement &amp; sauvegarde sans back-end
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Exportez les comptes (empreintes chiffrées uniquement) ou configurez{' '}
                <code className="font-mono">VITE_ACCOUNTS_CONFIG</code> sur Vercel pour que vos 5 amis soient reconnus sur tout appareil sans même envoyer de lien.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPortableTools((v) => !v)}
              className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {showPortableTools ? 'Masquer' : 'Afficher les options'}
            </button>
          </div>

          {showPortableTools && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyText('vercel_env', portableConfigCompact)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {copiedKey === 'vercel_env' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedKey === 'vercel_env'
                      ? 'Config copiée !'
                      : 'Copier pour VITE_ACCOUNTS_CONFIG'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Télécharger JSON</span>
                </button>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="cms-import-json"
                  className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                >
                  Importer des comptes depuis une sauvegarde JSON
                </label>
                <textarea
                  id="cms-import-json"
                  rows={2}
                  value={importJsonText}
                  onChange={(e) => setImportJsonText(e.target.value)}
                  placeholder='[{"id":"...","username":"ami1",...}]'
                  className="w-full px-3 py-2 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleImportJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importer dans le CMS</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
