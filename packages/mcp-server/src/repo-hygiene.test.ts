import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// What must never be committed to this public repo, checked against what git
// actually tracks. Local hooks can be skipped; this runs in `gate`.

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

function tracked(): string[] {
  return execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
}

// A checkout's .env holds its credentials and machine paths; only the
// committed templates of it may be tracked.
const ENV_TEMPLATES = new Set(['.env.example', '.env.sample', '.env.template']);

function isEnvFile(path: string): boolean {
  const name = basename(path);
  if (ENV_TEMPLATES.has(name)) return false;
  return name === '.env' || name.startsWith('.env.') || name.endsWith('.env');
}

describe('repo hygiene', () => {
  it('tracks no .env file but its templates', () => {
    expect(tracked().filter(isEnvFile)).toEqual([]);
  });

  it('tracks no compiled Python', () => {
    expect(tracked().filter(p => p.endsWith('.pyc') || p.includes('__pycache__/'))).toEqual([]);
  });
});

describe('isEnvFile', () => {
  it('flags .env and its copies, and spares the templates', () => {
    expect(['.env', 'a/.env', '.env.local', '.env.bak', 'prod.env'].filter(isEnvFile)).toHaveLength(
      5
    );
    expect(
      ['.env.example', 'a/.env.sample', '.envrc', 'env.ts', 'src/environment.ts'].filter(isEnvFile)
    ).toEqual([]);
  });
});
