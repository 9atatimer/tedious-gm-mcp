/**
 * The doctor's judgements: observations in, findings out. Pure.
 *
 * A finding is `{ level: 'pass' | 'warn' | 'fail', message }`. The shell
 * gathers each observation (a listener list, Foundry's options.json, an
 * anonymous request to the public hostname) and asks one of these what it
 * means, so every security rule is a tested function, not a shell branch.
 */

// Constants

const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '[::1]', '[::ffff:127.0.0.1]', 'localhost']);
// A cloudflared locally-managed tunnel credential: <tunnel uuid>.json.
const TUNNEL_CREDENTIAL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/;

// Helpers

const pass = message => ({ level: 'pass', message });
const warn = message => ({ level: 'warn', message });
const fail = message => ({ level: 'fail', message });

/** The address part of an lsof NAME column such as `127.0.0.1:8000` or `[::1]:8000`. */
function addressOf(listener) {
  return listener.slice(0, listener.lastIndexOf(':'));
}

// Judgements

/** Every listener on a port must be loopback; anything else is reachable from the network. */
export function judgeBinding(port, listeners) {
  if (listeners.length === 0) return fail(`port ${port}: nothing listens`);
  const exposed = listeners.filter(l => !LOOPBACK_ADDRESSES.has(addressOf(l)));
  if (exposed.length > 0) return fail(`port ${port}: listens beyond loopback (${exposed.join(', ')})`);
  return pass(`port ${port}: loopback only`);
}

/**
 * Foundry's Config/options.json. Without `listenAddress` Foundry binds every
 * interface, so the LAN reaches it around Access. Behind a tunnel it must know
 * its public name and that TLS ends at the proxy, or it writes http URLs on an
 * https page and its sockets fail.
 */
export function judgeFoundryOptions(options, tunnel) {
  const findings = [];
  findings.push(
    options.listenAddress === '127.0.0.1'
      ? pass('listenAddress: 127.0.0.1')
      : fail(`listenAddress: ${options.listenAddress ?? 'unset'}; set "listenAddress": "127.0.0.1" in options.json, or the network reaches Foundry around Access`)
  );
  if (tunnel) {
    findings.push(
      options.hostname === tunnel.hostname
        ? pass(`hostname: ${tunnel.hostname}`)
        : fail(`hostname: ${options.hostname ?? 'unset'}; set it to ${tunnel.hostname}`)
    );
    findings.push(options.proxySSL === true ? pass('proxySSL: true') : fail('proxySSL: must be true behind the tunnel'));
    findings.push(options.proxyPort === 443 ? pass('proxyPort: 443') : fail(`proxyPort: ${options.proxyPort ?? 'unset'}; must be 443 behind the tunnel`));
  }
  return findings;
}

/** Whether a Location is the Access login: https, the team's host, its login path. */
function isAccessLogin(location, accessTeamDomain) {
  try {
    const url = new URL(location);
    return url.protocol === 'https:' && url.hostname === accessTeamDomain && url.pathname.startsWith('/cdn-cgi/access/');
  } catch {
    return false;
  }
}

/**
 * An anonymous request to the public hostname. Access answers at the edge
 * before any origin is asked, so with Access in front the answer is always a
 * redirect to its login, whether or not the tunnel is up. Any other answer --
 * a page, a 403, a 5xx -- means Access is not in front (`exposed`). Only no
 * answer at all says nothing either way.
 */
export function judgePublicEndpoint(answer, accessTeamDomain) {
  if (answer.error) return { ...fail(`public endpoint: no answer (${answer.error})`), exposed: false };
  const { status, location } = answer;
  if (status >= 300 && status < 400 && location && isAccessLogin(location, accessTeamDomain)) {
    return { ...pass(`public endpoint: Access stands in front (${status} to the login)`), exposed: false };
  }
  if (status >= 300 && status < 400) {
    return { ...fail(`public endpoint: redirects to ${location ?? 'nowhere'}, not the Access login`), exposed: true };
  }
  return { ...fail(`public endpoint: answered ${status}; Access is not in front of it`), exposed: true };
}

/**
 * A tunnel credential file on disk is a secret outside 1Password, and
 * cert.pem from `cloudflared login` can create, run and delete every tunnel
 * on its zone.
 */
export function judgeLegacyCredentials(files) {
  const found = files.filter(f => TUNNEL_CREDENTIAL.test(f) || f === 'cert.pem');
  if (found.length > 0) return warn(`~/.cloudflared holds tunnel credentials outside 1Password (${found.join(', ')}); retire the tunnel or move to a token run`);
  return pass('~/.cloudflared: no tunnel credentials on disk');
}

/** Every model the table expects must be pulled. */
export function judgeModels(expected, present) {
  const missing = expected.filter(m => !present.includes(m));
  return missing.length > 0 ? fail(`missing model(s): ${missing.join(', ')}`) : pass(`${expected.length} model(s) pulled`);
}
