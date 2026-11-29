'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, savePortalRole, saveSession } from '../../lib/api';
import { getSupabaseBrowserClient } from '../../lib/supabase';

const REMEMBER_KEY = 'ricozedu.rememberEmail';

type AuthenticationResponse = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user?: { email?: string };
};

function readableAuthenticationError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Login failed.';
  return /failed to fetch|networkerror|load failed/i.test(message)
    ? 'The RicozEdu authentication service is unavailable. Check your connection and try again.'
    : message;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const handledSession = useRef(false);

  async function completeLogin(accessToken: string, refreshToken: string, fallbackEmail: string, expiresIn = 3600) {
    const supabase = getSupabaseBrowserClient();
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: expiresIn,
    });
    if (sessionError) throw sessionError;

    if (remember) window.localStorage.setItem(REMEMBER_KEY, fallbackEmail);
    else window.localStorage.removeItem(REMEMBER_KEY);
    savePortalRole('teacher');
    const session = {
      accessToken,
      refreshToken,
      tenantId: '',
      email: fallbackEmail,
      role: 'teacher' as const,
    };
    const memberships = await api<Array<{ tenantId: string; status: string }>>('/v1/me/memberships', { session });
    const workspace = memberships.find((item) => item.status === 'active') ?? memberships[0];
    if (!workspace?.tenantId) {
      throw new Error('Your account is authenticated, but it is not assigned to an active workspace. Contact your institution administrator.');
    }
    session.tenantId = workspace.tenantId;
    saveSession(session);
    router.push('/admin/dashboard');
  }

  useEffect(() => {
    const saved = window.localStorage.getItem(REMEMBER_KEY);
    if (saved) setEmail(saved);

    // Supabase OAuth returns to this page with a PKCE code. The SDK exchanges
    // it and persists the resulting session before this effect reads it.
    let supabase: ReturnType<typeof getSupabaseBrowserClient>;
    try {
      supabase = getSupabaseBrowserClient();
    } catch (configurationError) {
      setError(readableAuthenticationError(configurationError));
      return;
    }
    void supabase.auth.getSession().then(async ({ data, error: sessionError }) => {
      if (sessionError) throw sessionError;
      const session = data.session;
      if (!session || handledSession.current) return;
      handledSession.current = true;
      setLoading(true);
      try {
        await completeLogin(session.access_token, session.refresh_token, session.user.email ?? saved ?? '', session.expires_in);
      } catch (loginError) {
        setError(readableAuthenticationError(loginError));
      } finally {
        setLoading(false);
      }
    }).catch((sessionError: unknown) => setError(readableAuthenticationError(sessionError)));
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      // API verifies the legacy password once, provisions the Supabase Auth
      // identity, and returns a real Supabase session. Later logins use Supabase.
      const result = await api<AuthenticationResponse>('/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
        session: null,
      });
      await completeLogin(result.accessToken, result.refreshToken, result.user?.email ?? email, result.expiresIn);
    } catch (loginError) {
      setError(readableAuthenticationError(loginError));
    } finally {
      setLoading(false);
    }
  }

  async function continueWithGoogle() {
    setError(null);
    setLoading(true);
    try {
      const { error: oauthError } = await getSupabaseBrowserClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/login` },
      });
      if (oauthError) throw oauthError;
    } catch (oauthError) {
      setError(readableAuthenticationError(oauthError));
      setLoading(false);
    }
  }

  return (
    <section className="console-login">
      <form className="console-login-card" onSubmit={onSubmit} aria-describedby={error ? 'login-error' : undefined}>
        <h1>Login to the <span>RicozEdu Console</span></h1>
        <label htmlFor="email">Email Address</label>
        <input id="email" name="email" type="email" autoComplete="username" required
          value={email} onChange={(event) => setEmail(event.target.value)} />
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password"
          required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
        <label className="console-login-remember">
          <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
          Remember me
        </label>
        <button className="btn-primary" type="submit" disabled={loading}>
          {loading ? 'Signing in…' : 'Login'}
        </button>
        <button className="btn-secondary google-login" type="button" onClick={continueWithGoogle} disabled={loading}>
          Continue with Google
        </button>
        {error ? <p id="login-error" className="error" role="alert">{error}</p> : null}
        <p className="console-login-help">Account access is managed by your institution.</p>
      </form>
    </section>
  );
}
