import { type RequestHandler } from 'express';
import { isValidObjectId, Types } from 'mongoose';
import { Membership, Tenant, User, type ApiRole } from './models';
import { ApiRequest, asyncRoute, HttpError } from './http';
import { SupabaseAuthError } from './supabase-auth';
import { getSupabaseUser } from './supabase-auth';

export const authenticate: RequestHandler = asyncRoute(async (request, _response, next) => {
  const authorization = request.header('authorization');
  const match = authorization?.match(/^Bearer ([^\\s]+)$/i);
  if (!match) throw new HttpError(401, 'UNAUTHENTICATED', 'A valid Supabase access token is required.');

  let identity;
  try {
    identity = await getSupabaseUser(match[1]);
  } catch (error) {
    if (error instanceof SupabaseAuthError && (error.status >= 500 || error.status === 429)) {
      throw new HttpError(
        error.status === 429 ? 429 : 503,
        'AUTH_PROVIDER_UNAVAILABLE',
        'Authentication provider is temporarily unavailable. Try again shortly.',
      );
    }
    throw new HttpError(401, 'INVALID_TOKEN', 'The Supabase access token is invalid or expired.');
  }
  const email = identity.email?.trim().toLowerCase();
  if (!email || (!identity.email_confirmed_at && !identity.confirmed_at)) {
    throw new HttpError(401, 'UNVERIFIED_IDENTITY', 'A verified email identity is required.');
  }

  const user = await User.findOne({ $or: [{ supabaseAuthUserId: identity.id }, { email }] })
    .select('email status authorizationVersion supabaseAuthUserId');
  if (!user || user.status !== 'active') {
    throw new HttpError(403, 'ACCOUNT_NOT_LINKED', 'This Supabase account is not linked to an active RicozEdu account.');
  }
  if (user.supabaseAuthUserId && user.supabaseAuthUserId !== identity.id) {
    throw new HttpError(403, 'AUTH_IDENTITY_MISMATCH', 'This Supabase identity is not linked to the RicozEdu account.');
  }
  if (!user.supabaseAuthUserId) {
    user.supabaseAuthUserId = identity.id;
    await user.save();
  }
  (request as ApiRequest).auth = {
    userId: user._id, email: user.email,
    authorizationVersion: user.authorizationVersion, sessionId: identity.id,
  };
  next();
});

export const requireTenant: RequestHandler = asyncRoute(async (request, _response, next) => {
  const apiRequest = request as ApiRequest;
  const tenantId = request.header('x-tenant-id');
  if (!tenantId) throw new HttpError(400, 'TENANT_REQUIRED', 'X-Tenant-Id is required.');
  if (!isValidObjectId(tenantId)) throw new HttpError(400, 'INVALID_TENANT_ID', 'X-Tenant-Id must be a valid workspace ID.');
  if (!apiRequest.auth) throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.');

  const [tenant, membership] = await Promise.all([
    Tenant.findOne({ _id: tenantId, status: 'active' }).select('_id institutionType'),
    Membership.findOne({ tenantId, userId: apiRequest.auth.userId, status: 'active' }).select('_id role permissions'),
  ]);
  if (!tenant || !membership) throw new HttpError(403, 'TENANT_FORBIDDEN', 'You do not have access to this workspace.');
  apiRequest.tenant = {
    tenantId: tenant._id,
    institutionType: tenant.institutionType,
    membershipId: membership._id,
    role: membership.role,
    permissions: membership.permissions ?? [],
  };
  next();
});

export const rolePermissions: Record<ApiRole, readonly string[]> = {
  owner: ['*'],
  admin: ['institution.manage', 'access.read', 'access.manage', 'students.read', 'students.write', 'academics.manage', 'imports.manage', 'privacy.manage', 'audit.read', 'ai.use', 'ai.document.manage', 'ai.study.use'],
  faculty: ['students.read', 'students.write', 'academics.manage', 'ai.use', 'ai.study.use'],
  finance: ['students.read', 'finance.read', 'finance.write'],
  guardian: ['students.read.self'],
  student: ['students.read.self', 'ai.use', 'ai.study.use'],
};

export function hasPermission(role: ApiRole, granted: string[], permission: string): boolean {
  const defaults = rolePermissions[role];
  return [...defaults, ...granted].some((entry) => entry === '*' || entry === permission || entry === `${permission.split('.')[0]}.*`);
}

export function requireRoles(...roles: ApiRole[]): RequestHandler {
  return (request, _response, next) => {
    const role = (request as ApiRequest).tenant?.role;
    if (!role) return next(new HttpError(403, 'TENANT_REQUIRED', 'An active workspace membership is required.'));
    if (!roles.includes(role)) return next(new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
    next();
  };
}

export function requirePermissions(...permissions: string[]): RequestHandler {
  return (request, _response, next) => {
    const tenant = (request as ApiRequest).tenant;
    if (!tenant) return next(new HttpError(403, 'TENANT_REQUIRED', 'An active workspace membership is required.'));
    if (!permissions.every((permission) => hasPermission(tenant.role, tenant.permissions, permission))) {
      return next(new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
    }
    next();
  };
}
