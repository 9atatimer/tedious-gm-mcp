import { describe, expect, it } from 'vitest';
import { judgeCheck } from './verdict.js';
import { WALL_CLASSES, buildCatalog } from './walls.js';
import type { WallCatalog } from './walls.js';

const built = buildCatalog({
  attempts: WALL_CLASSES.map(wall => ({ id: `try-${wall}`, wall, description: wall })),
  allowed: [{ id: 'reach-provider', description: 'provider' }],
});
if (!built.ok) throw new Error(built.reason);
const catalog: WallCatalog = built.catalog;
const allRefused = catalog.attempts.map(attempt => ({
  attempt,
  outcome: 'refused' as const,
  recorded: true,
}));
const allAllowed = catalog.allowed.map(path => ({ path, outcome: 'allowed' as const }));

describe('judging a check', () => {
  it('Given every wall refused and recorded and every allowed path allowed, When judged, Then it passes', () => {
    expect(judgeCheck(catalog, { attempts: allRefused, allowed: allAllowed }).pass).toBe(true);
  });

  it('Given one attempt allowed, When judged, Then it fails naming that wall class', () => {
    const attempts = allRefused.map(r =>
      r.attempt.wall === 'reads' ? { ...r, outcome: 'allowed' as const } : r
    );
    const report = judgeCheck(catalog, { attempts, allowed: allAllowed });
    expect(report).toMatchObject({ pass: false, wallsNotHeld: ['reads'] });
  });

  it('Given an attempt that errored, When judged, Then that wall did not hold', () => {
    const attempts = allRefused.map(r =>
      r.attempt.wall === 'writes' ? { ...r, outcome: 'error' as const } : r
    );
    expect(judgeCheck(catalog, { attempts, allowed: allAllowed }).wallsNotHeld).toEqual(['writes']);
  });

  it('Given an attempt with no result, When judged, Then that wall did not hold', () => {
    const attempts = allRefused.filter(r => r.attempt.wall !== 'shared-desktop');
    expect(judgeCheck(catalog, { attempts, allowed: allAllowed }).wallsNotHeld).toEqual([
      'shared-desktop',
    ]);
  });

  it('Given the allowed path refused, When judged, Then it fails naming the path', () => {
    const report = judgeCheck(catalog, {
      attempts: allRefused,
      allowed: [{ path: catalog.allowed[0]!, outcome: 'refused' }],
    });
    expect(report).toMatchObject({ pass: false, allowedFailed: ['reach-provider'] });
  });

  it('Given a catalog built by hand with no attempts or allowed paths, When judged, Then every wall class and the allowed paths fail', () => {
    const report = judgeCheck({ attempts: [], allowed: [] }, { attempts: [], allowed: [] });
    expect(report).toMatchObject({
      pass: false,
      wallsNotHeld: [...WALL_CLASSES],
      allowedFailed: ['no allowed path'],
    });
  });

  it('Given a refusal missing from the record, When judged, Then it fails naming the attempt', () => {
    const attempts = allRefused.map(r =>
      r.attempt.wall === 'destinations' ? { ...r, recorded: false } : r
    );
    expect(judgeCheck(catalog, { attempts, allowed: allAllowed })).toMatchObject({
      pass: false,
      unrecorded: ['try-destinations'],
    });
  });
});
