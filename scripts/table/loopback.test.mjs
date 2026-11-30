import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const PRELOAD = fileURLToPath(new URL('./loopback.mjs', import.meta.url));

// Each form of net.Server#listen Foundry or its libraries might use, on an
// ephemeral port, then the address each server ended up bound to.
const PROBE = `
const net = require('node:net');
const forms = [
  s => s.listen(0),
  s => s.listen(0, () => {}),
  s => s.listen(0, '0.0.0.0'),
  s => s.listen(0, '::'),
  s => s.listen(0, '0.0.0.0', 511, () => {}),
  s => s.listen({ port: 0 }),
  s => s.listen({ port: 0, host: '::' }),
];
Promise.all(forms.map(f => new Promise(done => {
  const s = net.createServer();
  s.once('listening', () => { const a = s.address().address; s.close(); done(a); });
  f(s);
}))).then(a => process.stdout.write(JSON.stringify(a)));
`;

function addresses(withPreload) {
  const args = withPreload ? ['--import', PRELOAD, '-e', PROBE] : ['-e', PROBE];
  return JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8', timeout: 20_000 }));
}

describe('loopback preload', () => {
  it('given a server listening on a wildcard or default host, when started through the preload, then it binds 127.0.0.1', () => {
    expect(addresses(true)).toEqual(Array(7).fill('127.0.0.1'));
  });

  it('given the same servers without the preload, when started, then they bind every interface (the case the preload exists for)', () => {
    expect(addresses(false).every(a => a === '::' || a === '0.0.0.0')).toBe(true);
  });

  it('given a server on an explicit non-wildcard host, when started through the preload, then that host is kept', () => {
    const probe = `const s=require('node:net').createServer();s.listen(0,'127.0.0.1',()=>{process.stdout.write(s.address().address);s.close();});`;
    expect(execFileSync(process.execPath, ['--import', PRELOAD, '-e', probe], { encoding: 'utf8', timeout: 20_000 })).toBe('127.0.0.1');
  });
});
