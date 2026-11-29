import { Pool, type PoolClient } from 'pg';

export type PostgresHealth = 'connected' | 'disconnected' | 'not_configured';

export class PostgresDatabase {
  private pool: Pool | null = null;

  private connectionString(): string | undefined {
    return process.env.SUPABASE_DATABASE_URL?.trim() || undefined;
  }

  async connect(): Promise<PostgresHealth> {
    const connectionString = this.connectionString();
    if (!connectionString) {
      if (process.env.REQUIRE_SUPABASE_DATABASE === 'true') {
        throw new Error('SUPABASE_DATABASE_URL is required when REQUIRE_SUPABASE_DATABASE=true.');
      }
      return 'not_configured';
    }
    const poolMax = Number(process.env.SUPABASE_DB_POOL_MAX ?? 8);
    if (!Number.isInteger(poolMax) || poolMax < 1 || poolMax > 30) {
      throw new Error('SUPABASE_DB_POOL_MAX must be an integer between 1 and 30.');
    }
    if (!this.pool) {
      this.pool = new Pool({
        connectionString,
        max: poolMax,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
        application_name: 'ricozedu-api',
      });
      this.pool.on('error', (error) => {
        console.error('Unexpected Supabase PostgreSQL pool error.', error);
      });
    }
    await this.pool.query('select 1');
    return 'connected';
  }

  async health(): Promise<PostgresHealth> {
    if (!this.connectionString()) return 'not_configured';
    if (!this.pool) return 'disconnected';
    try {
      await this.pool.query('select 1');
      return 'connected';
    } catch {
      return 'disconnected';
    }
  }

  async withTenantTransaction<T>(
    tenantUuid: string,
    userUuid: string | null,
    operation: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantUuid)) {
      throw new Error('A PostgreSQL tenant UUID is required; do not pass a MongoDB ObjectId.');
    }
    if (userUuid && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userUuid)) {
      throw new Error('A PostgreSQL user UUID is required; do not pass a MongoDB ObjectId.');
    }
    if (!this.pool) throw new Error('Supabase PostgreSQL is not connected.');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // The database URL is a server-only connection. Downgrade each data
      // transaction to the NOLOGIN, NOBYPASSRLS application role.
      await client.query('SET LOCAL ROLE ricoz_app');
      await client.query('SET LOCAL search_path TO ricoz, public');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantUuid]);
      if (userUuid) {
        await client.query("SELECT set_config('app.user_id', $1, true)", [userUuid]);
      }
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    if (!this.pool) return;
    const pool = this.pool;
    this.pool = null;
    await pool.end();
  }
}

export const postgresDatabase = new PostgresDatabase();
