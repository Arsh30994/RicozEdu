import { PostgresDatabase } from './postgres';

describe('Supabase PostgreSQL connection', () => {
  const originalUrl = process.env.SUPABASE_DATABASE_URL;
  const originalRequired = process.env.REQUIRE_SUPABASE_DATABASE;

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.SUPABASE_DATABASE_URL;
    else process.env.SUPABASE_DATABASE_URL = originalUrl;
    if (originalRequired === undefined) delete process.env.REQUIRE_SUPABASE_DATABASE;
    else process.env.REQUIRE_SUPABASE_DATABASE = originalRequired;
  });

  it('reports not configured without a Supabase database URL', async () => {
    delete process.env.SUPABASE_DATABASE_URL;
    const database = new PostgresDatabase();
    await expect(database.connect()).resolves.toBe('not_configured');
    await expect(database.health()).resolves.toBe('not_configured');
  });

  it('fails closed when production requires Supabase PostgreSQL but no URL is configured', async () => {
    delete process.env.SUPABASE_DATABASE_URL;
    process.env.REQUIRE_SUPABASE_DATABASE = 'true';
    const database = new PostgresDatabase();
    await expect(database.connect()).rejects.toThrow('SUPABASE_DATABASE_URL is required');
  });

  it('rejects MongoDB ObjectIds as tenant identifiers', async () => {
    const database = new PostgresDatabase();
    await expect(database.withTenantTransaction('507f1f77bcf86cd799439011', null, async () => 'ok'))
      .rejects.toThrow('do not pass a MongoDB ObjectId');
  });
});
