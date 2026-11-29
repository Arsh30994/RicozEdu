import { User } from './models';

describe('Supabase identity mapping', () => {
  it('allows a verified Supabase identity to be linked to an existing RicozEdu user', () => {
    const identityPath = User.schema.path('supabaseAuthUserId');
    expect(identityPath).toBeDefined();
    expect(identityPath?.options.immutable).not.toBe(true);
  });

  it('keeps Supabase identity IDs unique when present', () => {
    const indexes = User.schema.indexes();
    expect(indexes).toContainEqual([
      { supabaseAuthUserId: 1 },
      { unique: true, sparse: true },
    ]);
  });
});
