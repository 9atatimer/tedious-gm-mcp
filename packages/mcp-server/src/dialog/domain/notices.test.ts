import { describe, expect, it } from 'vitest';
import { describeNotice } from './notices.js';

const names = {
  npc: (k: string) => ({ tobin: 'Tobin' })[k] ?? k,
  character: (k: string) => ({ a1: 'Eden' })[k] ?? k,
};

describe('describeNotice', () => {
  it('Given an escalation, When described, Then it names who asked whom about which secret, and stays until dismissed', () => {
    expect(
      describeNotice(
        { kind: 'escalation', npc: 'tobin', character: 'a1', fact: 'F12', line: 'Who paid?' },
        names
      )
    ).toEqual({
      text: 'Eden asked Tobin about secret F12: "Who paid?"',
      urgent: true,
    });
  });

  it('Given a judged check, When described, Then each fact and its outcome is listed', () => {
    expect(
      describeNotice(
        {
          kind: 'check',
          npc: 'tobin',
          character: 'a1',
          approach: 'persuade',
          outcomes: { F04: 'success' },
        },
        names
      )
    ).toEqual({
      text: 'Eden tried to persuade Tobin: F04 success',
      urgent: false,
    });
  });

  it('Given a GM command reply, When described, Then it stays until dismissed', () => {
    expect(describeNotice({ kind: 'gm-command', message: 'no fact "F99"' }, names)).toEqual({
      text: '!npc: no fact "F99"',
      urgent: true,
    });
  });

  it('Given every other notice, When described, Then the GM reads who and what in plain words', () => {
    const ref = { npc: 'tobin', character: 'a1' };
    expect(describeNotice({ kind: 'replaced', ...ref, rule: 'names a secret' }, names).text).toBe(
      "Tobin's reply to Eden was replaced: it names a secret"
    );
    expect(describeNotice({ kind: 'taken-back-addressed', ...ref, line: 'Hi' }, names).text).toBe(
      'Eden spoke to Tobin, whom you have taken back: "Hi"'
    );
    expect(describeNotice({ kind: 'unjudged-roll', ...ref }, names).text).toBe(
      "Eden's roll against Tobin could not be judged"
    );
    expect(describeNotice({ kind: 'ai-unavailable', ...ref }, names).text).toBe(
      'Tobin had no answer in time for Eden; a deflection was posted'
    );
  });
});
