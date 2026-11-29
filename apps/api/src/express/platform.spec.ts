import { buildIntegrationReadiness, buildPlatformCapabilities } from './platform';

describe('RicozEdu unified platform manifest', () => {
  it('keeps school and higher-education workflows distinct', () => {
    const school = buildPlatformCapabilities('school', 'admin', []);
    const higherEd = buildPlatformCapabilities('higher_ed', 'admin', []);

    expect(school.find((module) => module.id === 'school-operations')?.applicability).toBe('applicable');
    expect(school.find((module) => module.id === 'higher-ed-academics')?.applicability).toBe('not_applicable');
    expect(higherEd.find((module) => module.id === 'higher-ed-academics')?.applicability).toBe('applicable');
    expect(higherEd.find((module) => module.id === 'school-operations')?.applicability).toBe('not_applicable');
  });

  it('does not describe legacy-only learning or AI routes as active Express capabilities', () => {
    const modules = buildPlatformCapabilities('higher_ed', 'student', []);
    expect(modules.find((module) => module.id === 'learning')?.status).toBe('legacy_not_mounted');
    expect(modules.find((module) => module.id === 'ai-learning')?.status).toBe('legacy_not_mounted');
  });

  it('never exposes secret values in the integration readiness manifest', () => {
    const integrations = buildIntegrationReadiness({
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'publishable',
      SUPABASE_SECRET_KEY: 'secret',
      DATABASE_URL: 'postgres://app',
      DATABASE_MIGRATE_URL: 'postgres://migrator',
      AI_PROVIDER: 'groq',
      GROQ_API_KEY: 'private-key',
    } as NodeJS.ProcessEnv);
    expect(integrations.find((item) => item.id === 'supabase-auth')?.status).toBe('active');
    expect(integrations.every((item) => item.secretValuesExposed === false)).toBe(true);
    expect(JSON.stringify(integrations)).not.toContain('private-key');
  });

  it('applies permission checks to module discovery', () => {
    const student = buildPlatformCapabilities('school', 'student', []);
    const owner = buildPlatformCapabilities('school', 'owner', []);
    expect(student.find((module) => module.id === 'institutional-core')?.canAccess).toBe(false);
    expect(owner.find((module) => module.id === 'institutional-core')?.canAccess).toBe(true);
  });
});
