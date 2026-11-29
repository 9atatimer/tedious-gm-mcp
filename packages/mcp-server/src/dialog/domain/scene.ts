/**
 * The scene package: everything one scene needs, prepared before play
 * (DESIGN.npc-dialog.md, "The scene package"). This module owns the package's
 * values and the invariants a package must satisfy before play can start.
 *
 * Pure domain: no Foundry, no bridge, no I/O.
 */

import { containsPhrase, isBlank } from './text-match.js';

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
  /** What the GM has told this NPC during the scene; empty in a package. */
  readonly instructions: readonly string[];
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
      ? raw.biases.map((b: any) => ({
          toward: text(b?.toward),
          attitude: text(b?.attitude),
          why: text(b?.why),
        }))
      : [],
    relationships: Array.isArray(raw?.relationships)
      ? raw.relationships.map((r: any) => ({ with: text(r?.with), kind: text(r?.kind) }))
      : [],
    deflections: strings(raw?.deflections),
    instructions: [],
  };
}

function holdersOf(knownBy: string[], npcKeys: readonly NpcKey[]): NpcKey[] {
  return knownBy.includes(EVERY_VOICED_NPC) ? [...npcKeys] : knownBy;
}

/** Problems every fact can have: id, holders, tier. */
function basicFactProblems(raw: any, id: string, npcKeys: readonly NpcKey[]): string[] {
  const problems: string[] = [];
  if (!text(raw?.id).trim()) problems.push(`${id}: a fact needs an id`);
  if (strings(raw?.knownBy).length === 0) problems.push(`${id}: a fact needs at least one holder`);
  if (!isFactTier(raw?.tier))
    problems.push(`${id}: tier "${raw?.tier}" is not public, guarded or secret`);
  for (const holder of strings(raw?.knownBy)) {
    if (holder !== EVERY_VOICED_NPC && !npcKeys.includes(holder))
      problems.push(`${id}: holder "${holder}" has no dossier`);
  }
  return problems;
}

/** Problems only a guarded fact can have: how it is unlocked, and its hint. */
function guardedFactProblems(raw: any, id: string): string[] {
  if (raw?.tier !== 'guarded') return [];
  const problems: string[] = [];
  const approaches = strings(raw?.unlock?.approaches);
  if (approaches.length === 0) problems.push(`${id}: a guarded fact needs at least one approach`);
  for (const a of approaches.filter(x => !isApproach(x))) {
    problems.push(`${id}: approach "${a}" is not one of ${APPROACHES.join(', ')}`);
  }
  if (raw?.unlock?.difficulty === undefined)
    problems.push(`${id}: a guarded fact needs a difficulty`);
  else if (!isDifficulty(raw.unlock.difficulty)) {
    problems.push(`${id}: difficulty "${raw.unlock.difficulty}" is not easy, moderate or hard`);
  }
  if (!text(raw?.hint)) problems.push(`${id}: a guarded fact needs a hint`);
  return problems;
}

/** Problems a guarded or secret fact's telltales can have. */
function telltaleProblems(raw: any, id: string): string[] {
  if (raw?.tier !== 'guarded' && raw?.tier !== 'secret') return [];
  const telltales = strings(raw?.telltales);
  return [
    ...(telltales.length === 0 ? [`${id}: a ${raw.tier} fact needs at least one telltale`] : []),
    ...(telltales.some(t => isBlank(t)) ? [`${id}: a telltale is blank`] : []),
  ];
}

function factProblems(raw: any, npcKeys: readonly NpcKey[]): string[] {
  const id = text(raw?.id) || '(fact with no id)';
  return [
    ...basicFactProblems(raw, id, npcKeys),
    ...guardedFactProblems(raw, id),
    ...telltaleProblems(raw, id),
  ];
}

function toFact(raw: any, npcKeys: readonly NpcKey[]): Fact {
  const unlock =
    raw?.tier === 'guarded'
      ? {
          approaches: strings(raw.unlock?.approaches).filter(isApproach),
          difficulty: raw.unlock?.difficulty as Difficulty,
        }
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

/** Where a telltale of a guarded or secret fact already appears in text anyone may hear. */
function telltaleLeaks(rawFacts: any[], publicTexts: { where: string; text: string }[]): string[] {
  const problems: string[] = [];
  for (const f of rawFacts.filter(x => x?.tier === 'guarded' || x?.tier === 'secret')) {
    for (const t of strings(f?.telltales).filter(x => !isBlank(x))) {
      for (const p of publicTexts)
        if (containsPhrase(p.text, t))
          problems.push(`${text(f?.id)}: telltale "${t}" appears in ${p.where}`);
    }
  }
  return problems;
}

function listOf(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function deflectionProblems(voicedNpcs: readonly VoicedNpc[]): string[] {
  return voicedNpcs
    .filter(n => n.deflections.length === 0)
    .map(n => `${n.key}: a voiced NPC needs at least one deflection`);
}

function duplicateFactIds(rawFacts: readonly any[]): string[] {
  const seen = new Set<string>();
  const problems: string[] = [];
  for (const id of rawFacts.map(f => text(f?.id))) {
    if (id && seen.has(id)) problems.push(`${id}: duplicate fact id`);
    seen.add(id);
  }
  return problems;
}

function spreaderProblems(rawRumours: readonly any[], npcKeys: readonly NpcKey[]): string[] {
  return rawRumours.flatMap(rumour =>
    strings(rumour?.spreadBy)
      .filter(k => !npcKeys.includes(k))
      .map(k => `${text(rumour?.id)}: spreader "${k}" has no dossier`)
  );
}

function ambientProblems(rawAmbient: readonly any[], npcKeys: readonly NpcKey[]): string[] {
  return rawAmbient
    .filter(a => !npcKeys.includes(text(a?.npc)))
    .map(a => `ambient line: NPC "${text(a?.npc)}" has no dossier`);
}

/** Every text in the package that anyone at the table may hear. */
function publicTexts(
  rawFacts: readonly any[],
  rawRumours: readonly any[],
  rawAmbient: readonly any[],
  voicedNpcs: readonly VoicedNpc[]
): { where: string; text: string }[] {
  return [
    ...rawFacts
      .filter(f => f?.tier === 'public')
      .map(f => ({ where: text(f?.id), text: text(f?.text) })),
    ...rawRumours.map(x => ({ where: text(x?.id), text: text(x?.text) })),
    ...rawAmbient.map((a, i) => ({ where: `ambient line ${i + 1}`, text: text(a?.line) })),
    ...voicedNpcs.flatMap(n =>
      n.deflections.map((d, i) => ({ where: `${n.key} deflection ${i + 1}`, text: d }))
    ),
  ];
}

/** Load a scene package from its JSON shape, refusing one that breaks any invariant. */
export function parseScenePackage(raw: unknown): ScenePackage {
  if (raw === null || typeof raw !== 'object')
    throw new ScenePackageError(['a scene package must be an object']);
  const r = raw as any;
  const npcKeys: NpcKey[] = Object.keys(r?.npcs ?? {});
  const voicedNpcs = npcKeys.map(k => toVoicedNpc(k, r.npcs[k]));
  const rawFacts = listOf(r?.facts);
  const rawRumours = listOf(r?.rumors ?? r?.rumours);
  const rawAmbient = listOf(r?.ambient);

  const problems = [
    ...deflectionProblems(voicedNpcs),
    ...rawFacts.flatMap(f => factProblems(f, npcKeys)),
    ...duplicateFactIds(rawFacts),
    ...spreaderProblems(rawRumours, npcKeys),
    ...ambientProblems(rawAmbient, npcKeys),
    ...telltaleLeaks(rawFacts, publicTexts(rawFacts, rawRumours, rawAmbient, voicedNpcs)),
  ];
  if (problems.length > 0) throw new ScenePackageError(problems);

  return {
    scene: text(r.scene),
    setting: Object.fromEntries(Object.entries(r.setting ?? {}).map(([k, v]) => [k, text(v)])),
    voicedNpcs,
    facts: rawFacts.map(f => toFact(f, npcKeys)),
    rumours: rawRumours.map(x => ({
      id: text(x.id),
      truth: x.truth === true,
      text: text(x.text),
      spreadBy: strings(x.spreadBy),
    })),
    ambient: rawAmbient.map(a => ({ npc: text(a.npc), line: text(a.line) })),
    outOfSetting: strings(r.outOfSetting).filter(t => !isBlank(t)),
  };
}
