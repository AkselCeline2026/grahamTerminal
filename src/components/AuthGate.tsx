import { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import {
  SessionUser,
  StoredUser,
  createUserRecord,
  validatePassword,
  validateUsername,
  verifyPassword,
} from '../utils/auth';

interface AuthGateProps {
  users: StoredUser[];
  onCreateFirstAdmin: (admin: StoredUser) => void;
  onAuthenticated: (user: SessionUser) => void;
}

export function AuthGate({
  users,
  onCreateFirstAdmin,
  onAuthenticated,
}: AuthGateProps) {
  const isFirstRun = users.length === 0;

  const [username, setUsername] = useState(isFirstRun ? 'karim' : '');
  const [displayName, setDisplayName] = useState(isFirstRun ? 'Karim' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isFirstRun) {
      const userErr = validateUsername(username);
      if (userErr) {
        setError(userErr);
        return;
      }
      const passErr = validatePassword(password);
      if (passErr) {
        setError(passErr);
        return;
      }
      if (password !== confirmPassword) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }

      setIsSubmitting(true);
      try {
        const admin = await createUserRecord({
          username,
          displayName: displayName || username,
          password,
          role: 'admin',
        });
        onCreateFirstAdmin(admin);
        onAuthenticated({
          id: admin.id,
          username: admin.username,
          displayName: admin.displayName,
          role: admin.role,
        });
      } catch {
        setError("Impossible d'initialiser le compte administrateur.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Connexion standard
    const normalized = username.trim().toLowerCase();
    const found = users.find((u) => u.username === normalized);
    if (!found) {
      setError('Identifiant ou mot de passe incorrect.');
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await verifyPassword(
        password,
        found.saltHex,
        found.passwordHashHex
      );
      if (!ok) {
        setError('Identifiant ou mot de passe incorrect.');
        return;
      }
      onAuthenticated({
        id: found.id,
        username: found.username,
        displayName: found.displayName,
        role: found.role,
      });
    } catch {
      setError('Erreur lors de la vérification des identifiants.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0F17] px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400">
            {isFirstRun ? (
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Lock className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Graham Terminal</span>
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
            {isFirstRun
              ? 'Configuration initiale de votre accès'
              : 'Connexion au terminal'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {isFirstRun
              ? "Créez votre identifiant administrateur pour verrouiller l'accès. Vous pourrez ensuite ajouter jusqu'à plusieurs utilisateurs directement depuis le tableau de bord."
              : 'Saisissez vos identifiants personnels pour accéder au screener Benjamin Graham et à votre Watchlist.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="auth-username"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Identifiant
            </label>
            <input
              id="auth-username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={isFirstRun ? 'ex : admin' : 'Votre identifiant'}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {isFirstRun && (
            <div>
              <label
                htmlFor="auth-display"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Nom affiché (optionnel)
              </label>
              <input
                id="auth-display"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="ex : Alexandre"
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Mot de passe
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isFirstRun ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isFirstRun ? 'Minimum 6 caractères' : '••••••••'}
                className="w-full pr-10 pl-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={
                  showPassword
                    ? 'Masquer le mot de passe'
                    : 'Afficher le mot de passe'
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {isFirstRun && (
            <div>
              <label
                htmlFor="auth-confirm"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Confirmer le mot de passe
              </label>
              <input
                id="auth-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Répétez le mot de passe"
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-2.5 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors"
          >
            {isFirstRun ? (
              <>
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? 'Initialisation...'
                    : 'Créer mon accès et ouvrir le terminal'}
                </span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSubmitting ? 'Vérification...' : 'Se connecter'}</span>
              </>
            )}
          </button>
        </form>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-4">
          Mode autonome sans serveur : les empreintes de mots de passe (PBKDF2-SHA256) sont enregistrées localement dans votre navigateur.
        </p>
      </div>
    </div>
  );
}
