import { useState } from 'react';
import { LogOut, Shield, Trash2, User, UserPlus } from 'lucide-react';
import {
  SessionUser,
  StoredUser,
  UserRole,
  createUserRecord,
  validatePassword,
  validateUsername,
} from '../utils/auth';

interface UsersViewProps {
  currentUser: SessionUser;
  users: StoredUser[];
  onAddUser: (user: StoredUser) => void;
  onDeleteUser: (id: string) => void;
  onLogout: () => void;
}

export function UsersView({
  currentUser,
  users,
  onAddUser,
  onDeleteUser,
  onLogout,
}: UsersViewProps) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const isAdmin = currentUser.role === 'admin';
  const adminCount = users.filter((u) => u.role === 'admin').length;

  const handleCreate = async (e: React.FormEvent) => {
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
      setSuccess(`Utilisateur « ${record.username} » ajouté.`);
    } catch {
      setError("Erreur lors de la création de l'utilisateur.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <section className="max-w-3xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
            Accès &amp; Utilisateurs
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
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Ajouter un utilisateur</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Créez 1 ou 2 comptes supplémentaires directement depuis le tableau de bord, sans base de données externe.
            </p>
          </div>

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
                placeholder="ex : invite1"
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
                placeholder="ex : Camille"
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
                <option value="admin">Administrateur (gestion complète)</option>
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

      {/* Liste des utilisateurs enregistrés */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y divide-slate-200 dark:divide-slate-800">
        <div className="px-4 py-3 text-xs font-semibold text-slate-900 dark:text-slate-100">
          Utilisateurs autorisés sur cet appareil ({users.length})
        </div>

        {users.map((u) => {
          const isSelf = u.id === currentUser.id;
          const isLastAdmin = u.role === 'admin' && adminCount <= 1;
          const canDelete = isAdmin && !isSelf && !isLastAdmin;

          return (
            <div
              key={u.id}
              className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="p-2 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                  {u.role === 'admin' ? (
                    <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <User className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {u.displayName}
                    {isSelf && (
                      <span className="ml-2 text-[11px] text-blue-600 dark:text-blue-400">
                        (Session active)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono">{u.username}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>
                      {u.role === 'admin' ? 'Administrateur' : 'Membre'}
                    </span>
                  </div>
                </div>
              </div>

              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDeleteUser(u.id)}
                  title={`Supprimer ${u.username}`}
                  className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-500/10 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
