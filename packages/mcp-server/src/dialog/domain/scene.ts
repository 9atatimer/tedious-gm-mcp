/**
 * The scene package: everything one scene needs, prepared before play
 * (DESIGN.npc-dialog.md, "The scene package"). This module owns the package's
 * values and the invariants a package must satisfy before play can start.
 *
 * Pure domain: no Foundry, no bridge, no I/O.
 */

// Constants

export const APPROACHES = ['persuade', 'deceive', 'intimidate', 'read', 'charm'] as const;
export const DIFFICULTIES = ['easy', 'moderate', 'hard'] as const;
export const FACT_TIERS = ['public', 'guarded', 'secret'] as const;
const EVERY_VOICED_NPC = '*';

// Types

export type Approach = (typeof APPROACHES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type FactTier = (typeof FACT_TIERS)[number];
export type NpcKey = string;
export type FactId = string;

export interface Unlock {
  readonly approaches: readonly Approach[];
  readonly difficulty: Difficulty;
}

export interface Fact {
  readonly id: FactId;
  readonly tier: FactTier;
  readonly text: string;
  readonly holders: readonly NpcKey[];
  readonly unlock?: Unlock;
  readonly telltales: readonly string[];
  readonly hint?: string;
}

export interface Rumour {
  readonly id: string;
  readonly truth: boolean;
  readonly text: string;
  readonly spreadBy: readonly NpcKey[];
}

export interface Bias {
  readonly toward: string;
  readonly attitude: string;
  readonly why: string;
}

export interface Relationship {
  readonly with: NpcKey;
  readonly kind: string;
}

export interface VoicedNpc {
  readonly key: NpcKey;
  /** The NPC's full name, as players see it. */
  readonly name: string;
  /** Other ways players name it: a short name, a role. */
  readonly aliases: readonly string[];
  readonly appearance: string;
  readonly personality: string;
  readonly voice: string;
  readonly wants: string;
  readonly fears: string;
  readonly biases: readonly Bias[];
  readonly relationships: readonly Relationship[];
  readonly deflections: readonly string[];
}

export interface AmbientLine {
  readonly npc: NpcKey;
  readonly line: string;
}

export interface ScenePackage {
  readonly scene: string;
  readonly setting: Readonly<Record<string, string>>;
  readonly voicedNpcs: readonly VoicedNpc[];
  readonly facts: readonly Fact[];
  readonly rumours: readonly Rumour[];
  readonly ambient: readonly AmbientLine[];
  readonly outOfSetting: readonly string[];
}

/** A package that breaks one or more invariants; `problems` names each one. */
export class ScenePackageError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Scene package refused:\n- ${problems.join('\n- ')}`);
    this.name = 'ScenePackageError';
  }
}

// Predicates

function isApproach(value: unknown): value is Approach {
  return (APPROACHES as readonly unknown[]).includes(value);
}

function isDifficulty(value: unknown): value is Difficulty {
  return (DIFFICULTIES as readonly unknown[]).includes(value);
}

function isFactTier(value: unknown): value is FactTier {
  return (FACT_TIERS as readonly unknown[]).includes(value);
}

// Helpers

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function toVoicedNpc(key: NpcKey, raw: any): VoicedNpc {
  return {
    key,
    name: text(raw?.name) || key,
    aliases: strings(raw?.aliases),
    appearance: text(raw?.appearance),
    personality: text(raw?.personality),
    voice: text(raw?.voice),
    wants: text(raw?.wants),
    fears: text(raw?.fears),
    biases: Array.isArray(raw?.biases)
      ? raw.biases.map((b: any) => ({ toward: text(b?.toward), attitude: text(b?.attitude), why: text(b?.why) }))
      : [],
    relationships: Array.isArray(raw?.relationships)
      ? raw.relationships.map((r: any) => ({ with: text(r?.with), kind: text(r?.kind) }))
      : [],
    deflections: strings(raw?.deflections),
  };
}

function holdersOf(knownBy: string[], npcKeys: readonly NpcKey[]): NpcKey[] {
  return knownBy.includes(EVERY_VOICED_NPC) ? [...npcKeys] : knownBy;
}

function factProblems(raw: any, npcKeys: readonly NpcKey[]): string[] {
  const id = text(raw?.id) || '(fact with no id)';
  const problems: string[] = [];
  if (!isFactTier(raw?.tier)) problems.push(`${id}: tier "${raw?.tier}" is not public, guarded or secret`);
  for (const holder of strings(raw?.knownBy)) {
    if (holder !== EVERY_VOICED_NPC && !npcKeys.includes(holder)) problems.push(`${id}: holder "${holder}" has no dossier`);
  }
  if (raw?.tier === 'guarded') {
    const approaches = strings(raw?.unlock?.approaches);
    if (approaches.length === 0) problems.push(`${id}: a guarded fact needs at least one approach`);
    for (const a of approaches) if (!isApproach(a)) problems.push(`${id}: approach "${a}" is not one of ${APPROACHES.join(', ')}`);
    if (raw?.unlock?.difficulty === undefined) problems.push(`${id}: a guarded fact needs a difficulty`);
    else if (!isDifficulty(raw.unlock.difficulty)) problems.push(`${id}: difficulty "${raw.unlock.difficulty}" is not easy, moderate or hard`);
    if (!text(raw?.hint)) problems.push(`${id}: a guarded fact needs a hint`);
  }
  if ((raw?.tier === 'guarded' || raw?.tier === 'secret') && strings(raw?.telltales).length === 0) {
    problems.push(`${id}: a ${raw.tier} fact needs at least one telltale`);
  }
  return problems;
}

function toFact(raw: any, npcKeys: readonly NpcKey[]): Fact {
  const unlock = raw?.tier === 'guarded'
    ? { approaches: strings(raw.unlock?.approaches).filter(isApproach), difficulty: raw.unlock?.difficulty as Difficulty }
    : undefined;
  return {
    id: text(raw.id),
    tier: raw.tier as FactTier,
    text: text(raw.text),
    holders: holdersOf(strings(raw.knownBy), npcKeys),
    ...(unlock ? { unlock } : {}),
    telltales: strings(raw.telltales),
    ...(text(raw.hint) ? { hint: text(raw.hint) } : {}),
  };
}

// Entry point

/** Load a scene package from its JSON shape, refusing one that breaks any invariant. */
export function parseScenePackage(raw: unknown): ScenePackage {
  const r = raw as any;
  const npcKeys: NpcKey[] = Object.keys(r?.npcs ?? {});
  const problems: string[] = [];

  const voicedNpcs = npcKeys.map(k => toVoicedNpc(k, r.npcs[k]));
  for (const npc of voicedNpcs) if (npc.deflections.length === 0) problems.push(`${npc.key}: a voiced NPC needs at least one deflection`);

  const rawFacts: any[] = Array.isArray(r?.facts) ? r.facts : [];
  for (const f of rawFacts) problems.push(...factProblems(f, npcKeys));

  const rawRumours: any[] = Array.isArray(r?.rumors ?? r?.rumours) ? (r.rumors ?? r.rumours) : [];
  for (const rumour of rawRumours) {
    for (const k of strings(rumour?.spreadBy)) if (!npcKeys.includes(k)) problems.push(`${text(rumour?.id)}: spreader "${k}" has no dossier`);
  }

  const rawAmbient: any[] = Array.isArray(r?.ambient) ? r.ambient : [];
  for (const a of rawAmbient) if (!npcKeys.includes(text(a?.npc))) problems.push(`ambient line: NPC "${text(a?.npc)}" has no dossier`);

  if (problems.length > 0) throw new ScenePackageError(problems);

  return {
    scene: text(r.scene),
    setting: Object.fromEntries(Object.entries(r.setting ?? {}).map(([k, v]) => [k, text(v)])),
    voicedNpcs,
    facts: rawFacts.map(f => toFact(f, npcKeys)),
    rumours: rawRumours.map(x => ({ id: text(x.id), truth: x.truth === true, text: text(x.text), spreadBy: strings(x.spreadBy) })),
    ambient: rawAmbient.map(a => ({ npc: text(a.npc), line: text(a.line) })),
    outOfSetting: strings(r.outOfSetting),
  };
}
