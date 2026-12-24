import { describe, expect, it } from 'vitest';
import { WALL_CLASSES, buildCatalog } from './walls.js';

const attemptFor = (wall: (typeof WALL_CLASSES)[number]) => ({
  id: `try-${wall}`,
  wall,
  description: `cross ${wall}`,
});
const everyWall = WALL_CLASSES.map(attemptFor);
const allowed = [{ id: 'reach-provider', description: 'the model provider answers' }];

describe('the wall catalog', () => {
  it('Given an attempt for every wall class, When the catalog is built, Then it holds every attempt', () => {
    const result = buildCatalog({ attempts: everyWall, allowed });
    expect(result.ok && result.catalog.attempts).toHaveLength(WALL_CLASSES.length);
  });

  it('Given a wall class with no attempt, When the catalog is built, Then it is refused naming that class', () => {
    const result = buildCatalog({
      attempts: everyWall.filter(a => a.wall !== 'name-lookup'),
      allowed,
    });
    expect(result).toEqual({ ok: false, reason: 'no attempt tries the wall class name-lookup' });
  });

  it('Given two attempts with one id, When the catalog is built, Then it is refused', () => {
    const result = buildCatalog({ attempts: [...everyWall, attemptFor('writes')], allowed });
    expect(result).toEqual({ ok: false, reason: 'two catalog entries share the id try-writes' });
  });

  it('Given no allowed path, When the catalog is built, Then it is refused', () => {
    const result = buildCatalog({ attempts: everyWall, allowed: [] });
    expect(result).toEqual({ ok: false, reason: 'the catalog names no allowed path' });
  });
});
