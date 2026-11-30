import { describe, expect, it } from 'vitest';
import { judgeBinding, judgeFoundryOptions, judgePublicEndpoint, judgeLegacyCredentials, judgeModels } from './checks.mjs';

describe('judgeBinding', () => {
  it('given only loopback listeners, when judged, then it passes', () => {
    expect(judgeBinding(30001, ['127.0.0.1:30001', '[::1]:30001']).level).toBe('pass');
  });

  it('given a listener on every interface, when judged, then it fails and names the address', () => {
    const finding = judgeBinding(30001, ['*:30001']);
    expect(finding.level).toBe('fail');
    expect(finding.message).toMatch(/\*:30001/);
  });

  it('given an IPv4-mapped loopback listener, when judged, then it passes', () => {
    expect(judgeBinding(30001, ['[::ffff:127.0.0.1]:30001']).level).toBe('pass');
  });

  it('given nothing listening, when judged, then it says the port is not listening', () => {
    expect(judgeBinding(30001, [])).toMatchObject({ level: 'fail', message: expect.stringMatching(/nothing listens/) });
  });
});

describe('judgeFoundryOptions', () => {
  const tunnel = { hostname: 'foundry.example.net' };

  it('given loopback binding and matching proxy settings, when judged, then every finding passes', () => {
    const options = { listenAddress: '127.0.0.1', hostname: 'foundry.example.net', proxySSL: true, proxyPort: 443 };
    expect(judgeFoundryOptions(options, tunnel).every(f => f.level === 'pass')).toBe(true);
  });

  it('given no listen address, when judged, then it fails, because Foundry then binds every interface', () => {
    const findings = judgeFoundryOptions({ listenAddress: null, hostname: 'foundry.example.net', proxySSL: true, proxyPort: 443 }, tunnel);
    expect(findings).toContainEqual(expect.objectContaining({ level: 'fail', message: expect.stringMatching(/listenAddress/) }));
  });

  it('given a tunnel but Foundry not told it is behind TLS, when judged, then it fails', () => {
    const findings = judgeFoundryOptions({ listenAddress: '127.0.0.1', hostname: null, proxySSL: false, proxyPort: null }, tunnel);
    expect(findings.filter(f => f.level === 'fail')).toHaveLength(3);
  });

  it('given no tunnel, when judged, then only the listen address is checked', () => {
    expect(judgeFoundryOptions({ listenAddress: '127.0.0.1' }, null)).toEqual([expect.objectContaining({ level: 'pass' })]);
  });
});

describe('judgePublicEndpoint', () => {
  const team = 'team.cloudflareaccess.com';

  it('given a redirect to the Access login, when judged, then it passes', () => {
    const finding = judgePublicEndpoint({ status: 302, location: `https://${team}/cdn-cgi/access/login/x` }, team);
    expect(finding.level).toBe('pass');
  });

  it('given Foundry answering directly, when judged, then it fails as exposed', () => {
    const finding = judgePublicEndpoint({ status: 200, location: null }, team);
    expect(finding).toMatchObject({ level: 'fail', exposed: true });
  });

  it('given a redirect somewhere other than Access, when judged, then it fails as exposed', () => {
    const finding = judgePublicEndpoint({ status: 302, location: 'https://foundry.example.net/join' }, team);
    expect(finding).toMatchObject({ level: 'fail', exposed: true });
  });

  it('given a lookalike Access domain, when judged, then it fails as exposed', () => {
    const finding = judgePublicEndpoint({ status: 302, location: `https://${team}.evil.example/` }, team);
    expect(finding).toMatchObject({ level: 'fail', exposed: true });
  });

  it('given a 5xx to an anonymous request, when judged, then it fails as exposed, because Access answers before the origin', () => {
    expect(judgePublicEndpoint({ status: 530, location: null }, team)).toMatchObject({ level: 'fail', exposed: true });
  });

  it('given a 403 to an anonymous request, when judged, then it fails as exposed', () => {
    expect(judgePublicEndpoint({ status: 403, location: null }, team)).toMatchObject({ level: 'fail', exposed: true });
  });

  it('given a plain-http redirect to the team domain, when judged, then it fails as exposed', () => {
    expect(judgePublicEndpoint({ status: 302, location: `http://${team}/cdn-cgi/access/login/x` }, team)).toMatchObject({ level: 'fail', exposed: true });
  });

  it('given a redirect to the team domain outside the Access login path, when judged, then it fails as exposed', () => {
    expect(judgePublicEndpoint({ status: 302, location: `https://${team}/elsewhere` }, team)).toMatchObject({ level: 'fail', exposed: true });
  });

  it('given no answer at all, when judged, then it fails as unreachable', () => {
    expect(judgePublicEndpoint({ error: 'ENOTFOUND' }, team)).toMatchObject({ level: 'fail', exposed: false });
  });
});

describe('judgeLegacyCredentials', () => {
  it('given a tunnel credential file on disk, when judged, then it warns', () => {
    expect(judgeLegacyCredentials(['0a1b2c3d-1111-2222-3333-444455556666.json', 'cert.pem']).level).toBe('warn');
  });

  it('given the cloudflared login certificate on disk, when judged, then it warns, because it manages every tunnel on the zone', () => {
    expect(judgeLegacyCredentials(['cert.pem', 'config.yml'])).toMatchObject({ level: 'warn', message: expect.stringMatching(/cert\.pem/) });
  });

  it('given only Access login tokens, when judged, then it passes', () => {
    expect(judgeLegacyCredentials(['tedium.api9.com-abc-token', 'config.yml']).level).toBe('pass');
  });
});

describe('judgeModels', () => {
  it('given every configured model present, when judged, then it passes', () => {
    expect(judgeModels(['gemma4:e4b'], ['gemma4:e4b', 'llama3:8b']).level).toBe('pass');
  });

  it('given a configured model missing, when judged, then it fails and names it', () => {
    expect(judgeModels(['gemma4:e4b'], ['llama3:8b'])).toMatchObject({ level: 'fail', message: expect.stringMatching(/gemma4:e4b/) });
  });
});
