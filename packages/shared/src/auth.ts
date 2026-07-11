import { z } from 'zod';

/**
 * Roles are ordered. `superadmin` is a strict superset of `admin`, which is a
 * strict superset of `user`. Compare with `atLeast()` rather than `===` so a
 * superadmin never fails an admin check.
 */
export const ROLES = ['user', 'admin', 'superadmin'] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

const RANK: Readonly<Record<Role, number>> = { user: 0, admin: 1, superadmin: 2 };

export function atLeast(role: Role, required: Role): boolean {
  return RANK[role] >= RANK[required];
}

export function isAdmin(role: Role | undefined | null): boolean {
  return role != null && atLeast(role, 'admin');
}

export function isSuperadmin(role: Role | undefined | null): boolean {
  return role === 'superadmin';
}

/**
 * The superadmin is defined by email, not by a database flag, so that revoking
 * it requires an environment change and a redeploy rather than a stray UPDATE.
 * The account is reconciled to `superadmin` on every sign-in.
 */
export function resolveRoleForEmail(email: string, currentRole: Role, superadminEmail: string): Role {
  const normalise = (value: string) => value.trim().toLowerCase();
  if (superadminEmail && normalise(email) === normalise(superadminEmail)) return 'superadmin';
  // A stale `superadmin` row for an email that is no longer the configured
  // superadmin is demoted to `admin`, never silently left in place.
  return currentRole === 'superadmin' ? 'admin' : currentRole;
}

/* -------------------------------------------------------------------------- */
/*                              Permission matrix                              */
/* -------------------------------------------------------------------------- */

export const PERMISSIONS = [
  'benchmark.create',
  'benchmark.update',
  'benchmark.delete',
  'benchmark.run',
  'benchmark.retry',
  'benchmark.publish',
  'benchmark.feature',
  /**
   * Enter a model's answer by hand, and decide whether a result's metrics are
   * shown to the public.
   *
   * Separate from `benchmark.retry` because it is a different kind of act. A
   * retry re-asks the model and records what came back; a paste asserts what
   * came back. The person who can do the second one can, in principle, put words
   * in a model's mouth — so it gets its own permission and its own audit entry.
   */
  'result.paste',
  'model.manage',
  'comment.moderate',
  'submission.moderate',
  'user.view',
  'user.moderate',
  'user.promote',
  'analytics.view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  user: [],
  admin: [
    'benchmark.create',
    'benchmark.update',
    'benchmark.delete',
    'benchmark.run',
    'benchmark.retry',
    'benchmark.publish',
    'benchmark.feature',
    'result.paste',
    'model.manage',
    'comment.moderate',
    'submission.moderate',
    'user.view',
    'user.moderate',
    'analytics.view',
  ],
  // Only a superadmin can change who else is an admin.
  superadmin: [...PERMISSIONS],
};

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

/* -------------------------------------------------------------------------- */
/*                                    User                                     */
/* -------------------------------------------------------------------------- */

export const USER_STATUSES = ['active', 'suspended', 'banned'] as const;
export const userStatusSchema = z.enum(USER_STATUSES);
export type UserStatus = z.infer<typeof userStatusSchema>;

export const publicUserSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  handle: z.string(),
  image: z.string().nullable(),
  role: roleSchema,
  createdAt: z.date(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

/** Suspended users can read but not write. Banned users cannot sign in. */
export function canParticipate(status: UserStatus): boolean {
  return status === 'active';
}
