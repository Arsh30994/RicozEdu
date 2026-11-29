import 'dotenv/config';
import mongoose, { isValidObjectId } from 'mongoose';
import { Pool } from 'pg';
import {
  AcademicPeriod,
  Campus,
  Course,
  Department,
  Membership,
  Programme,
  SchoolGrade,
  SchoolSection,
  Student,
  Tenant,
  User,
} from './express/models';

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  if (!process.argv.includes('--dry-run')) {
    throw new Error('This command is read-only. Pass --dry-run; data writes are deliberately not enabled in the preflight tool.');
  }

  const mongoUri = process.env.MONGODB_URI?.trim();
  const postgresUrl = process.env.DATABASE_MIGRATE_URL?.trim();
  if (!mongoUri) throw new Error('MONGODB_URI is required for migration preflight.');
  if (!postgresUrl) throw new Error('DATABASE_MIGRATE_URL is required for migration preflight.');

  const tenantId = argument('--tenant');
  if (tenantId && !isValidObjectId(tenantId)) {
    throw new Error('--tenant must be a valid MongoDB ObjectId.');
  }

  const pool = new Pool({ connectionString: postgresUrl, max: 1, connectionTimeoutMillis: 10000 });
  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000, autoIndex: false });

    const tenantFilter = tenantId ? { _id: new mongoose.Types.ObjectId(tenantId) } : {};
    const tenants = await Tenant.find(tenantFilter).select('_id slug name institutionType status').lean();
    const tenantIds = tenants.map((tenant) => tenant._id);

    const [users, memberships, campuses, periods, grades, sections, departments, programmes, courses, students] =
      await Promise.all([
        User.countDocuments({}),
        Membership.countDocuments(tenantId ? { tenantId: { $in: tenantIds } } : {}),
        Campus.countDocuments(tenantId ? { tenantId: { $in: tenantIds } } : {}),
        AcademicPeriod.countDocuments(tenantId ? { tenantId: { $in: tenantIds } } : {}),
        SchoolGrade.countDocuments(tenantId ? { tenantId: { $in: tenantIds } } : {}),
        SchoolSection.countDocuments(tenantId ? { tenantId: { $in: tenantIds } } : {}),
        Department.countDocuments(tenantId ? { tenantId: { $in: tenantIds } } : {}),
        Programme.countDocuments(tenantId ? { tenantId: { $in: tenantIds } } : {}),
        Course.countDocuments(tenantId ? { tenantId: { $in: tenantIds } } : {}),
        Student.countDocuments(tenantId ? { tenantId: { $in: tenantIds } } : {}),
      ]);

    const duplicateStudentNumbers = await Student.aggregate([
      ...(tenantId ? [{ $match: { tenantId: new mongoose.Types.ObjectId(tenantId) } }] : []),
      { $group: { _id: { tenantId: '$tenantId', studentNo: '$studentNo' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $count: 'count' },
    ]);
    const missingMembershipUsers = await Membership.countDocuments({
      ...(tenantId ? { tenantId: { $in: tenantIds } } : {}),
      userId: { $nin: await User.distinct('_id') },
    });
    const missingStudentTenants = await Student.countDocuments({
      ...(tenantId ? { tenantId: { $in: tenantIds } } : {}),
      tenantId: { $nin: tenantIds },
    });

    const client = await pool.connect();
    let postgresChecks: Record<string, unknown> = {};
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE ricoz_migrator');
      const target = await client.query<{
        legacy_map_exists: boolean;
        migration_runs_exists: boolean;
        migrator_role: string;
        rls_control_tables: number;
      }>(`
        SELECT
          to_regclass('ricoz.legacy_id_map') IS NOT NULL AS legacy_map_exists,
          to_regclass('ricoz.migration_runs') IS NOT NULL AS migration_runs_exists,
          current_user AS migrator_role,
          (
            SELECT count(*)::int
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'ricoz'
              AND c.relname IN ('legacy_id_map', 'migration_runs')
              AND c.relrowsecurity
              AND c.relforcerowsecurity
          ) AS rls_control_tables
      `);
      postgresChecks = target.rows[0] ?? {};
      await client.query('ROLLBACK');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    const summary = {
      mode: 'read-only-preflight',
      tenantFilter: tenantId ?? 'all-tenants',
      source: {
        database: 'MongoDB',
        tenants: tenants.map((tenant) => ({
          id: tenant._id.toString(),
          slug: tenant.slug,
          institutionType: tenant.institutionType,
          status: tenant.status,
        })),
        counts: {
          tenants: tenants.length,
          users,
          memberships,
          campuses,
          academicPeriods: periods,
          schoolGrades: grades,
          schoolSections: sections,
          departments,
          programmes,
          courses,
          students,
        },
        anomalies: {
          duplicateStudentNumberGroups: duplicateStudentNumbers[0]?.count ?? 0,
          membershipsWithMissingUsers: missingMembershipUsers,
          studentsOutsideSelectedTenantSet: missingStudentTenants,
        },
      },
      target: {
        database: 'Supabase PostgreSQL',
        ...postgresChecks,
      },
      writesPerformed: 0,
      nextGate: 'Review counts and anomalies, take/verify backups, then approve a tenant-scoped phase adapter. This command never copies or changes records.',
    };

    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    const anomalies = summary.source.anomalies;
    if (
      anomalies.duplicateStudentNumberGroups > 0
      || anomalies.membershipsWithMissingUsers > 0
      || anomalies.studentsOutsideSelectedTenantSet > 0
    ) {
      process.exitCode = 2;
    }
  } finally {
    await Promise.allSettled([mongoose.disconnect(), pool.end()]);
  }
}

main().catch((error: unknown) => {
  console.error('Legacy migration preflight failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
