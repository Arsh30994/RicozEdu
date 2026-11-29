export type SupabaseAuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
};

export type SupabaseAuthSession = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  user: SupabaseAuthUser;
};

export class SupabaseAuthError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'SupabaseAuthError';
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  accessToken?: string;
  admin?: boolean;
};

function config(admin = false): { url: string; apiKey: string } {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!rawUrl || !publishableKey) {
    throw new SupabaseAuthError(
      503,
      'SUPABASE_AUTH_NOT_CONFIGURED',
      'Supabase Auth is not configured. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.',
    );
  }
  let url: URL;
  try {
    url = new URL(rawUrl);
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('protocol');
  } catch {
    throw new SupabaseAuthError(500, 'SUPABASE_AUTH_CONFIGURATION_ERROR', 'SUPABASE_URL must be a valid HTTP or HTTPS URL.');
  }
  if (admin && !secretKey) {
    throw new SupabaseAuthError(
      503,
      'SUPABASE_ADMIN_NOT_CONFIGURED',
      'Supabase account provisioning is not configured. Set SUPABASE_SECRET_KEY in the API secret manager.',
    );
  }
  return { url: url.toString().replace(/\/$/, ''), apiKey: admin ? secretKey! : publishableKey };
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { url, apiKey } = config(options.admin);
  let response: Response;
  try {
    response = await fetch(`${url}/auth/v1/${path}`, {
      method: options.method ?? 'POST',
      headers: {
        apikey: apiKey,
        ...(options.accessToken
          ? { Authorization: `Bearer ${options.accessToken}` }
          : options.admin
            ? { Authorization: `Bearer ${apiKey}` }
            : {}),
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new SupabaseAuthError(503, 'SUPABASE_AUTH_UNAVAILABLE', 'Supabase Auth is temporarily unavailable.');
  }

  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) {
    const message = typeof payload.message === 'string'
      ? payload.message
      : typeof payload.msg === 'string'
        ? payload.msg
        : 'Supabase Auth rejected the request.';
    const code = typeof payload.code === 'string'
      ? payload.code
      : typeof payload.error_code === 'string'
        ? payload.error_code
        : 'SUPABASE_AUTH_ERROR';
    throw new SupabaseAuthError(response.status, code, message);
  }
  return payload as T;
}

export function signInWithPassword(email: string, password: string): Promise<SupabaseAuthSession> {
  return request<SupabaseAuthSession>('token?grant_type=password', {
    body: { email, password },
  });
}

export function refreshSupabaseSession(refreshToken: string): Promise<SupabaseAuthSession> {
  return request<SupabaseAuthSession>('token?grant_type=refresh_token', {
    body: { refresh_token: refreshToken },
  });
}

export function signInWithGoogleIdToken(idToken: string): Promise<SupabaseAuthSession> {
  return request<SupabaseAuthSession>('token?grant_type=id_token', {
    body: { provider: 'google', id_token: idToken },
  });
}

export function getSupabaseUser(accessToken: string): Promise<SupabaseAuthUser> {
  return request<SupabaseAuthUser>('user', {
    method: 'GET',
    accessToken,
  });
}

export function signOutSupabaseSession(accessToken: string): Promise<void> {
  return request<void>('logout', {
    method: 'POST',
    accessToken,
  });
}

export function createSupabaseUser(input: {
  email: string;
  password: string;
  fullName: string;
}): Promise<SupabaseAuthUser> {
  return request<SupabaseAuthUser>('admin/users', {
    admin: true,
    body: {
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: input.fullName },
    },
  });
}

export function deleteSupabaseUser(userId: string): Promise<void> {
  return request<void>(`admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    admin: true,
  });
}
