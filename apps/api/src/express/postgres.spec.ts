import { PostgresDatabase } from './postgres';

describe('Supabase PostgreSQL runtime boundary', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalRequired = process.env.REQUIRE_SUPABASE_DATABASE;

  afterEach(() => {
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
    if (originalRequired === undefined) delete process.env.REQUIRE_SUPABASE_DATABASE;
    else process.env.REQUIRE_SUPABASE_DATABASE = originalRequired;
  });

  it('allows MongoDB compatibility mode when PostgreSQL is not configured', async () => {
    delete process.env.DATABASE_URL;
    delete process.env.REQUIRE_SUPABASE_DATABASE;
    const database = new PostgresDatabase();
    await expect(database.connect()).resolves.toBe('not_configured');
    await expect(database.health()).resolves.toBe('not_configured');
  });

  it('fails closed when PostgreSQL is explicitly required but not configured', async () => {
    delete process.env.DATABASE_URL;
    process.env.REQUIRE_SUPABASE_DATABASE = 'true';
    const database = new PostgresDatabase();
    await expect(database.connect()).rejects.toThrow('DATABASE_URL is required');
  });

  it('rejects MongoDB ObjectIds as PostgreSQL tenant IDs', async () => {
    const database = new PostgresDatabase();
    await expect(
      database.withTenantTransaction('507f1f77bcf86cd799439011', null, async () => 'ok'),
    ).rejects.toThrow('MongoDB ObjectIds are not valid tenant UUIDs');
  });

  it('rejects MongoDB ObjectIds as PostgreSQL user IDs', async () => {
    const database = new PostgresDatabase();
    await expect(
      database.withTenantTransaction(
        '00000000-0000-4000-8000-000000000001',
        '507f1f77bcf86cd799439011',
        async () => 'ok',
      ),
    ).rejects.toThrow('MongoDB ObjectIds are not valid user UUIDs');
  });
});
