import {
  getSupabaseUser,
  refreshSupabaseSession,
  signInWithPassword,
  signOutSupabaseSession,
  SupabaseAuthError,
} from './supabase-auth';

describe('Supabase Auth REST client', () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalPublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalPublishableKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = originalPublishableKey;
  });

  it('uses the Supabase password grant and publishable API key', async () => {
    const payload = {
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_in: 3600,
      token_type: 'bearer',
      user: { id: '00000000-0000-4000-8000-000000000001', email: 'learner@example.edu' },
    };
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200 }),
    );

    const session = await signInWithPassword('learner@example.edu', 'long-password');

    expect(session.access_token).toBe('access-token');
    expect(fetch).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/token?grant_type=password',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ apikey: 'sb_publishable_test' }),
      }),
    );
  });

  it('rotates Supabase refresh tokens using the refresh-token grant', async () => {
    const payload = {
      access_token: 'new-access-token',
      refresh_token: 'new-refresh-token',
      expires_in: 3600,
      token_type: 'bearer',
      user: { id: '00000000-0000-4000-8000-000000000001', email: 'learner@example.edu' },
    };
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200 }),
    );

    await expect(refreshSupabaseSession('old-refresh-token')).resolves.toMatchObject({
      access_token: 'new-access-token',
      refresh_token: 'new-refresh-token',
    });
    expect(fetch).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/token?grant_type=refresh_token',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ refresh_token: 'old-refresh-token' }),
      }),
    );
  });

  it('revokes a Supabase session on logout', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(null, { status: 204 }),
    );
    await signOutSupabaseSession('active-access-token');
    expect(fetch).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/logout',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer active-access-token' }),
      }),
    );
  });

  it('validates bearer tokens against Supabase Auth user endpoint', async () => {
    const identity = {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'learner@example.edu',
      email_confirmed_at: '2026-11-29T00:00:00Z',
    };
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(identity), { status: 200 }),
    );

    await expect(getSupabaseUser('verified-access-token')).resolves.toEqual(identity);
    expect(fetch).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/user',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          apikey: 'sb_publishable_test',
          Authorization: 'Bearer verified-access-token',
        }),
      }),
    );
  });

  it('returns a typed configuration error when Supabase is not configured', async () => {
    delete process.env.SUPABASE_URL;
    await expect(signInWithPassword('learner@example.edu', 'password')).rejects.toMatchObject({
      name: 'SupabaseAuthError',
      code: 'SUPABASE_AUTH_NOT_CONFIGURED',
    } satisfies Partial<SupabaseAuthError>);
  });
});
