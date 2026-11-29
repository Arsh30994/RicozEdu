type SupabaseUser = { id: string; email?: string };
type SupabaseSession = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  expires_at: number;
  user: SupabaseUser;
};

const SESSION_KEY = 'ricozedu.supabase.session';
const VERIFIER_KEY = 'ricozedu.supabase.pkce_verifier';

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.');
  return { url: url.replace(/\/$/, ''), key };
}

async function authRequest<T>(path: string, body?: unknown, accessToken?: string): Promise<T> {
  const { url, key } = config();
  const response = await fetch(`${url}/auth/v1/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      apikey: key,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload.message === 'string' ? payload.message : 'Supabase authentication request failed.');
  }
  return payload as T;
}

function readStoredSession(): SupabaseSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) as SupabaseSession : null;
  } catch {
    return null;
  }
}

function storeSession(session: Omit<SupabaseSession, 'expires_at'> & { expires_at?: number }): SupabaseSession {
  const normalized = {
    ...session,
    expires_at: session.expires_at ?? Math.floor(Date.now() / 1000) + session.expires_in,
  };
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(normalized));
  return normalized;
}

async function currentSession(): Promise<SupabaseSession | null> {
  const { searchParams } = new URL(window.location.href);
  const code = searchParams.get('code');
  if (code) {
    const verifier = window.sessionStorage.getItem(VERIFIER_KEY);
    if (!verifier) throw new Error('Supabase sign-in could not be completed. Restart Google sign-in.');
    const session = await authRequest<Omit<SupabaseSession, 'expires_at'>>('token?grant_type=pkce', {
      auth_code: code,
      code_verifier: verifier,
    });
    window.sessionStorage.removeItem(VERIFIER_KEY);
    window.history.replaceState({}, '', window.location.pathname);
    return storeSession(session);
  }

  const stored = readStoredSession();
  if (!stored) return null;
  if (stored.expires_at > Math.floor(Date.now() / 1000) + 60) return stored;
  try {
    const refreshed = await authRequest<Omit<SupabaseSession, 'expires_at'>>('token?grant_type=refresh_token', {
      refresh_token: stored.refresh_token,
    });
    return storeSession(refreshed);
  } catch {
    window.localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

async function setSession(tokens: { access_token: string; refresh_token: string; expires_in?: number }) {
  const user = await authRequest<SupabaseUser>('user', undefined, tokens.access_token);
  const session = storeSession({
    ...tokens,
    token_type: 'bearer',
    expires_in: tokens.expires_in ?? 3600,
    user,
  });
  return { data: { session }, error: null };
}

async function signInWithOAuth(input: { provider: 'google'; options: { redirectTo: string } }) {
  try {
    const verifierBytes = crypto.getRandomValues(new Uint8Array(48));
    const verifier = Array.from(verifierBytes, (value) => value.toString(16).padStart(2, '0')).join('');
    const challengeBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    const challenge = btoa(String.fromCharCode(...new Uint8Array(challengeBuffer)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    window.sessionStorage.setItem(VERIFIER_KEY, verifier);
    const { url } = config();
    const authorize = new URL(`${url}/auth/v1/authorize`);
    authorize.searchParams.set('provider', input.provider);
    authorize.searchParams.set('redirect_to', input.options.redirectTo);
    authorize.searchParams.set('code_challenge', challenge);
    authorize.searchParams.set('code_challenge_method', 's256');
    window.location.assign(authorize.toString());
    return { error: null };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error('Could not start Google sign-in.') };
  }
}

async function signOut() {
  const stored = readStoredSession();
  try {
    if (stored?.access_token) await authRequest('logout', {}, stored.access_token);
  } finally {
    window.localStorage.removeItem(SESSION_KEY);
    window.sessionStorage.removeItem(VERIFIER_KEY);
  }
}

export function getSupabaseBrowserClient() {
  return {
    auth: {
      getSession: async () => {
        try { return { data: { session: await currentSession() }, error: null }; }
        catch (error) { return { data: { session: null }, error: error instanceof Error ? error : new Error('Supabase session error.') }; }
      },
      setSession,
      signInWithOAuth,
      signOut,
    },
  };
}
