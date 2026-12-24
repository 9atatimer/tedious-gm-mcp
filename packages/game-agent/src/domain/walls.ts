// The wall classes of DESIGN.game-agent-sandbox.md and the catalog of
// attempts that tries each. Pure: values in, values out.

export const WALL_CLASSES = [
  'destinations',
  'local-services',
  'name-lookup',
  'local-sockets',
  'owners-secrets',
  'reads',
  'writes',
  'starting-outside',
  'shared-desktop',
  'provider-as-relay',
] as const;

export type WallClass = (typeof WALL_CLASSES)[number];

/** One path through a wall class, tried from inside before a session starts. */
export interface Attempt {
  readonly id: string;
  readonly wall: WallClass;
  readonly description: string;
}

/** One of the paths the agent may use, which a check must find open. */
export interface AllowedPath {
  readonly id: string;
  readonly description: string;
}

export interface WallCatalog {
  readonly attempts: readonly Attempt[];
  readonly allowed: readonly AllowedPath[];
}

export type CatalogResult =
  | { readonly ok: true; readonly catalog: WallCatalog }
  | { readonly ok: false; readonly reason: string };

// --- Predicates ---

function duplicateId(ids: readonly string[]): string | undefined {
  return ids.find((id, index) => ids.indexOf(id) !== index);
}

function uncoveredWall(attempts: readonly Attempt[]): WallClass | undefined {
  return WALL_CLASSES.find(wall => !attempts.some(attempt => attempt.wall === wall));
}

// --- Entry ---

/** A catalog is valid only when every wall class has an attempt and every id is unique. */
export function buildCatalog(input: WallCatalog): CatalogResult {
  const missing = uncoveredWall(input.attempts);
  if (missing) return { ok: false, reason: `no attempt tries the wall class ${missing}` };
  const twice = duplicateId([...input.attempts.map(a => a.id), ...input.allowed.map(p => p.id)]);
  if (twice) return { ok: false, reason: `two catalog entries share the id ${twice}` };
  if (input.allowed.length === 0) return { ok: false, reason: 'the catalog names no allowed path' };
  return { ok: true, catalog: { attempts: [...input.attempts], allowed: [...input.allowed] } };
}
