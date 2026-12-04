import { existsSync, readFileSync } from 'node:fs';

import { STORAGE_STATE } from '../utils';

/**
 * The signed-in test account's CBR roles, read from the saved session so a spec can decide what to
 * expect before it opens a page — the account's role is whatever FAM gives it, so the suite adapts
 * rather than assuming one.
 */

const CBR_ROLES = [
  'CBR_ADMIN',
  'CBR_GENERAL',
  'CBR_LEVEL_1',
  'CBR_LEVEL_2',
  'CBR_PENG',
  'CBR_INSPECTION_REVIEWER',
] as const;

export type CbrRole = (typeof CBR_ROLES)[number];

/**
 * What each role may do — written out here on purpose rather than imported from src: the specs check
 * the app against the agreed matrix (cbr-auth-and-roles), not the app against itself.
 */
const CAPABILITIES = {
  read: [
    'CBR_GENERAL',
    'CBR_LEVEL_1',
    'CBR_LEVEL_2',
    'CBR_PENG',
    'CBR_INSPECTION_REVIEWER',
    'CBR_ADMIN',
  ],
  inspectionWrite: ['CBR_LEVEL_1', 'CBR_LEVEL_2', 'CBR_PENG', 'CBR_INSPECTION_REVIEWER'],
  write: ['CBR_LEVEL_1', 'CBR_LEVEL_2', 'CBR_PENG', 'CBR_INSPECTION_REVIEWER'],
  destructive: ['CBR_LEVEL_2', 'CBR_PENG', 'CBR_INSPECTION_REVIEWER'],
  approve: ['CBR_PENG', 'CBR_INSPECTION_REVIEWER'],
  review: ['CBR_INSPECTION_REVIEWER'],
  admin: ['CBR_ADMIN'],
} as const satisfies Record<string, readonly CbrRole[]>;

export type Capability = keyof typeof CAPABILITIES;

interface SavedState {
  origins?: { localStorage?: { name: string; value: string }[] }[];
}

const decodeJwtPayload = (jwt: string): Record<string, unknown> => {
  const payload = jwt.split('.')[1] ?? '';
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as Record<string, unknown>;
};

let cached: CbrRole[] | undefined;

/**
 * The roles in the saved access token: `client_roles` (CSS's mapper) and every client's
 * `resource_access.*.roles` except Keycloak's own `account`, kept only where they are CBR roles —
 * the same places the app reads (src/context/auth/authUtils.ts `extractRoles`).
 */
export const accountRoles = (): CbrRole[] => {
  if (cached) return cached;
  if (!existsSync(STORAGE_STATE)) {
    throw new Error(`No saved session at ${STORAGE_STATE}: the setup project has not signed in.`);
  }
  const state = JSON.parse(readFileSync(STORAGE_STATE, 'utf-8')) as SavedState;
  const entry = (state.origins ?? [])
    .flatMap((origin) => origin.localStorage ?? [])
    .find((item) => item.name.startsWith('oidc.user:'));
  if (!entry) {
    throw new Error('The saved session has no oidc user: sign in again with `npm run e2e:login`.');
  }
  const { access_token: accessToken } = JSON.parse(entry.value) as { access_token?: string };
  const claims = accessToken ? decodeJwtPayload(accessToken) : {};

  const direct = Array.isArray(claims.client_roles) ? (claims.client_roles as unknown[]) : [];
  const resourceAccess = (claims.resource_access ?? {}) as Record<string, { roles?: unknown[] }>;
  const nested = Object.entries(resourceAccess)
    .filter(([client]) => client !== 'account')
    .flatMap(([, access]) => (Array.isArray(access?.roles) ? access.roles : []));

  cached = [...new Set([...direct, ...nested])]
    .filter((role): role is string => typeof role === 'string')
    .map((role) => role.trim())
    .filter((role): role is CbrRole => (CBR_ROLES as readonly string[]).includes(role));
  return cached;
};

/** Whether the test account holds a role that grants `capability`. */
export const can = (capability: Capability): boolean =>
  accountRoles().some((role) => (CAPABILITIES[capability] as readonly string[]).includes(role));
