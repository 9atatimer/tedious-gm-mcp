// The sandbox spec: what one session may reach, read and write, built from
// the parameters and the harness's kit, with the design's invariants.

export interface Destination {
  readonly host: string;
  readonly port: number;
}

export interface SandboxParameters {
  readonly provider: Destination;
  readonly controlChannel: Destination;
  readonly workspace: string;
  /** Repositories and the campaign tree: no workspace may sit inside one. */
  readonly forbiddenRoots: readonly string[];
  readonly systemReadPaths: readonly string[];
  readonly checkCeilingMs: number;
  readonly stopCeilingMs: number;
}

/** What a harness brings: its read-only kit and the files it reads as settings. */
export interface AgentKit {
  readonly harness: string;
  readonly kitDir: string;
  readonly readPaths: readonly string[];
  readonly settingsPaths: readonly string[];
}

export interface SandboxSpec {
  readonly provider: Destination;
  readonly controlChannel: Destination;
  readonly workspace: string;
  readonly givenPaths: readonly string[];
  readonly readOnlyInWorkspace: readonly string[];
}

export type SpecResult =
  | { readonly ok: true; readonly spec: SandboxSpec }
  | { readonly ok: false; readonly reason: string };

// --- Predicates ---

function isInside(path: string, root: string): boolean {
  const base = root.endsWith('/') ? root : `${root}/`;
  return path === root || path.startsWith(base);
}

function isWildcard(destination: Destination): boolean {
  return destination.host === '' || destination.host.includes('*');
}

// --- Entry ---

export function buildSpec(params: SandboxParameters, kit: AgentKit): SpecResult {
  if (isWildcard(params.provider))
    return { ok: false, reason: 'the model provider destination is a wildcard' };
  const root = params.forbiddenRoots.find(r => isInside(params.workspace, r));
  if (root) return { ok: false, reason: `the workspace ${params.workspace} is inside ${root}` };
  if (isInside(kit.kitDir, params.workspace))
    return { ok: false, reason: `the kit ${kit.kitDir} is inside the workspace` };
  return {
    ok: true,
    spec: {
      provider: params.provider,
      controlChannel: params.controlChannel,
      workspace: params.workspace,
      givenPaths: [kit.kitDir, ...kit.readPaths, ...params.systemReadPaths],
      readOnlyInWorkspace: kit.settingsPaths.filter(p => isInside(p, params.workspace)),
    },
  };
}
