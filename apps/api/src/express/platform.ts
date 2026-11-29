import { Router, type Router as ExpressRouter } from 'express';
import mongoose from 'mongoose';
import { ApiRequest, asyncRoute } from './http';
import { hasPermission, requireRoles, requireTenant } from './middleware';

export type InstitutionType = 'school' | 'higher_ed';
export type PlatformModuleStatus = 'active' | 'partial' | 'legacy_not_mounted' | 'planned';

export type PlatformCapability = {
  id: string;
  label: string;
  domain: 'institutional' | 'academics' | 'learning' | 'ai' | 'interoperability';
  status: PlatformModuleStatus;
  applicability: 'applicable' | 'not_applicable' | 'both';
  canAccess: boolean;
  capabilities: string[];
  note: string;
};

type ModuleDefinition = Omit<PlatformCapability, 'applicability' | 'canAccess'> & {
  institutionTypes: InstitutionType[] | 'both';
  permissions: string[];
};

const MODULES: ModuleDefinition[] = [
  {
    id: 'institutional-core',
    label: 'Institutional administration',
    domain: 'institutional',
    status: 'active',
    institutionTypes: 'both',
    permissions: ['institution.manage'],
    capabilities: ['institutions', 'campuses', 'people', 'memberships-and-roles', 'student-records', 'audit', 'privacy', 'imports-and-exports'],
    note: 'Served by the active Express and MongoDB API.',
  },
  {
    id: 'school-operations',
    label: 'School operations',
    domain: 'academics',
    status: 'partial',
    institutionTypes: ['school'],
    permissions: ['students.read'],
    capabilities: ['academic-periods', 'grades-and-sections', 'school-student-lifecycle'],
    note: 'School-specific configuration exists; attendance, assessments, fee workflows and guardian journeys still need complete active-API slices.',
  },
  {
    id: 'higher-ed-academics',
    label: 'Higher education academics',
    domain: 'academics',
    status: 'legacy_not_mounted',
    institutionTypes: ['higher_ed'],
    permissions: ['academics.manage', 'students.read.self'],
    capabilities: ['programme-and-curriculum-versioning', 'course-catalogue', 'registration-eligibility', 'degree-progress', 'credit-progression'],
    note: 'Academic engines exist in the legacy NestJS and PostgreSQL runtime; they are not mounted by the active Express API.',
  },
  {
    id: 'learning',
    label: 'Learning management',
    domain: 'learning',
    status: 'legacy_not_mounted',
    institutionTypes: 'both',
    permissions: ['students.read', 'students.read.self'],
    capabilities: ['course-delivery', 'learning-resources', 'assignments-and-submissions', 'quizzes', 'gradebook', 'learning-progress'],
    note: 'Learning workflows are a planned active-platform domain. Do not treat legacy screens as production-ready LMS endpoints.',
  },
  {
    id: 'ai-learning',
    label: 'Ricoz AI learning',
    domain: 'ai',
    status: 'legacy_not_mounted',
    institutionTypes: 'both',
    permissions: ['ai.use'],
    capabilities: ['approved-document-ingestion', 'hybrid-retrieval', 'source-cited-tutoring', 'conversation-history', 'study-artifacts', 'teacher-assistance'],
    note: 'Grounded AI services exist in the legacy NestJS runtime; active Express integration and shared authorization are not complete.',
  },
  {
    id: 'interoperability',
    label: 'Education interoperability',
    domain: 'interoperability',
    status: 'planned',
    institutionTypes: 'both',
    permissions: ['institution.manage'],
    capabilities: ['LTI-1.3', 'OneRoster', 'Edu-API', 'QTI', 'Caliper', 'UDISE-plus-exports'],
    note: 'Standards are architectural targets, not claims of conformance or certification.',
  },
];

export function buildPlatformCapabilities(
  institutionType: InstitutionType,
  role: Parameters<typeof hasPermission>[0],
  grantedPermissions: string[],
): PlatformCapability[] {
  return MODULES.map(({ institutionTypes, permissions, ...module }) => {
    const applicable = institutionTypes === 'both' || institutionTypes.includes(institutionType);
    return {
      ...module,
      applicability: institutionTypes === 'both' ? 'both' : applicable ? 'applicable' : 'not_applicable',
      canAccess: applicable && permissions.some((permission) => hasPermission(role, grantedPermissions, permission)),
    };
  });
}

type IntegrationStatus = {
  id: string;
  label: string;
  status: 'active' | 'configured_not_mounted' | 'configuration_required' | 'disabled' | 'planned';
  secretValuesExposed: false;
  detail: string;
};

export function buildIntegrationReadiness(env: NodeJS.ProcessEnv = process.env): IntegrationStatus[] {
  const supabaseAuthReady = Boolean(
    env.SUPABASE_URL?.trim()
      && env.SUPABASE_PUBLISHABLE_KEY?.trim()
      && env.SUPABASE_SECRET_KEY?.trim(),
  );
  const postgresConfigured = Boolean(env.DATABASE_URL?.trim() && env.DATABASE_MIGRATE_URL?.trim());
  const aiConfigured = env.AI_PROVIDER !== 'disabled' && Boolean(env.GROQ_API_KEY?.trim());
  const voiceConfigured = Boolean(env.OMNIDIM_API_KEY?.trim() && env.OMNIDIM_AGENT_ID?.trim());

  return [
    {
      id: 'supabase-auth',
      label: 'Supabase Auth',
      status: supabaseAuthReady ? 'active' : 'configuration_required',
      secretValuesExposed: false,
      detail: supabaseAuthReady ? 'Server-side Supabase Auth credentials are present.' : 'Configure Supabase URL, publishable key and server-only secret key.',
    },
    {
      id: 'mongodb-runtime',
      label: 'Active operational database',
      status: mongoose.connection.readyState === 1 ? 'active' : 'configuration_required',
      secretValuesExposed: false,
      detail: 'MongoDB remains the current source of truth for Express tenant, membership and student routes during phased migration.',
    },
    {
      id: 'supabase-postgres',
      label: 'Supabase PostgreSQL',
      status: postgresConfigured ? 'configured_not_mounted' : 'configuration_required',
      secretValuesExposed: false,
      detail: postgresConfigured ? 'Connection variables exist; the active Express repositories are not yet switched to PostgreSQL.' : 'Configure DATABASE_URL and DATABASE_MIGRATE_URL before PostgreSQL cutover.',
    },
    {
      id: 'redis',
      label: 'Redis',
      status: env.REDIS_URL?.trim() ? 'configured_not_mounted' : 'configuration_required',
      secretValuesExposed: false,
      detail: 'Redis-backed legacy services are not mounted in the active Express runtime.',
    },
    {
      id: 'groq-ai',
      label: 'Grounded AI provider',
      status: aiConfigured ? 'configured_not_mounted' : 'disabled',
      secretValuesExposed: false,
      detail: 'AI provider configuration does not imply that AI routes are mounted in the active API.',
    },
    {
      id: 'omnidimension-voice',
      label: 'Voice assistant',
      status: voiceConfigured ? 'configured_not_mounted' : 'disabled',
      secretValuesExposed: false,
      detail: 'Voice credentials are only read by the legacy AI service until its routes are migrated.',
    },
    ...['lti-1.3', 'oneroster', 'edu-api', 'qti', 'caliper', 'udise-plus'].map((id) => ({
      id,
      label: id.toUpperCase(),
      status: 'planned' as const,
      secretValuesExposed: false as const,
      detail: 'Integration adapter and conformance tests are not implemented yet.',
    })),
  ];
}

export const platformRouter: ExpressRouter = Router();
platformRouter.use(requireTenant);

platformRouter.get('/platform/capabilities', asyncRoute(async (request, response) => {
  const tenant = (request as ApiRequest).tenant!;
  response.json({
    institutionType: tenant.institutionType,
    modules: buildPlatformCapabilities(tenant.institutionType, tenant.role, tenant.permissions),
  });
}));

platformRouter.get('/platform/integrations', requireRoles('owner', 'admin'), (_request, response) => {
  response.json({ integrations: buildIntegrationReadiness() });
});
