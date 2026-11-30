/**
 * loopback.mjs -- a Node preload that keeps a server off the network.
 *
 *   node --import scripts/table/loopback.mjs <program>
 *
 * Foundry 13 has no listen-address option: it calls `listen(port, "0.0.0.0"
 * or "::")` or `listen(port)`, which bind every interface (Issue#79). The
 * table tool starts Foundry through this preload, which rewrites any
 * `net.Server#listen` on a wildcard or default host to 127.0.0.1. An explicit
 * host is kept, and a listen on a path (a Unix socket) is left alone. It
 * affects only the process it is loaded into.
 */

import net from 'node:net';

const LOOPBACK = '127.0.0.1';
const WILDCARD = new Set([undefined, null, '', '0.0.0.0', '::']);

const listen = net.Server.prototype.listen;

/** Rewrite listen()'s arguments so a port-bound listen lands on loopback. */
function onLoopback(args) {
  const [first, second] = args;
  // listen(options[, callback])
  if (first !== null && typeof first === 'object' && !Array.isArray(first)) {
    if (first.path !== undefined || first.port === undefined) return args;
    return WILDCARD.has(first.host) ? [{ ...first, host: LOOPBACK }, ...args.slice(1)] : args;
  }
  // listen(port[, host][, backlog][, callback])
  const isPort = typeof first === 'number' || (typeof first === 'string' && /^\d+$/.test(first));
  if (!isPort) return args;
  if (typeof second === 'string' || second === null) return WILDCARD.has(second) ? [first, LOOPBACK, ...args.slice(2)] : args;
  // listen(port), listen(port, callback), listen(port, backlog, callback)
  return [first, LOOPBACK, ...args.slice(1)];
}

net.Server.prototype.listen = function listenOnLoopback(...args) {
  return listen.apply(this, onLoopback(args));
};
