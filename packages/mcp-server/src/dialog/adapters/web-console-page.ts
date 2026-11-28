/**
 * The GM console's one page. Static HTML with a small script that reads
 * /api/view every two seconds and posts commands to /api/command. Every piece
 * of data is put on the page with textContent, never as HTML, because notices
 * quote what players typed.
 */

// Constants

const STYLE = `
:root { --bg:#16130f; --panel:#221d17; --ink:#efe6d8; --dim:#a89a86; --accent:#d9a441; --warn:#e0674f; --line:#3a3128; }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.45 Georgia, 'Iowan Old Style', serif; }
header { display:flex; align-items:center; gap:12px; padding:14px 20px; border-bottom:1px solid var(--line); }
h1 { font-size:20px; margin:0; letter-spacing:.02em; }
h2 { font-size:13px; text-transform:uppercase; letter-spacing:.12em; color:var(--dim); margin:0 0 10px; }
main { display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,1fr); gap:16px; padding:16px 20px; }
section { background:var(--panel); border:1px solid var(--line); border-radius:8px; padding:14px; }
.wide { grid-column:1 / -1; }
.pill { font:12px system-ui, sans-serif; padding:3px 10px; border-radius:999px; border:1px solid var(--line); color:var(--dim); }
.pill.on { color:#16130f; background:var(--accent); border-color:var(--accent); }
button { font:13px system-ui, sans-serif; background:#2d261e; color:var(--ink); border:1px solid var(--line); border-radius:6px; padding:4px 10px; cursor:pointer; }
button:hover { border-color:var(--accent); }
table { width:100%; border-collapse:collapse; }
td { padding:5px 4px; border-bottom:1px solid var(--line); vertical-align:middle; }
td.actions { text-align:right; white-space:nowrap; }
.state-silenced, .state-taken-back { color:var(--warn); }
.dim { color:var(--dim); }
#notices { list-style:none; margin:0; padding:0; max-height:42vh; overflow:auto; font:13px system-ui, sans-serif; }
#notices li { padding:6px 4px; border-bottom:1px solid var(--line); }
#notices li.urgent { color:var(--warn); }
#notices time { color:var(--dim); margin-right:8px; }
#problem { color:var(--warn); margin:0; padding:10px 20px 0; font:14px system-ui, sans-serif; }
#problem:empty { display:none; }
form { display:flex; gap:8px; }
input { flex:1; font:14px ui-monospace, monospace; background:#120f0c; color:var(--ink); border:1px solid var(--line); border-radius:6px; padding:6px 8px; }
@media (max-width: 760px) { main { grid-template-columns:1fr; } }
`;

const SCRIPT = `
const H = { 'x-console-token': TOKEN, 'content-type': 'application/json' };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
async function command(text) {
  await fetch('/api/command', { method: 'POST', headers: H, body: JSON.stringify({ text }) });
  refresh();
}
function button(label, text) { const b = el('button', '', label); b.onclick = () => command(text); return b; }
function npcRow(n) {
  const tr = el('tr');
  tr.append(el('td', '', n.name), el('td', 'state-' + n.state, n.state));
  const a = el('td', 'actions');
  if (n.state === 'speaking') a.append(button('Silence', '!npc silence ' + n.key), ' ', button('Take back', '!npc takeback ' + n.key));
  else a.append(button(n.state === 'silenced' ? 'Unsilence' : 'Release', (n.state === 'silenced' ? '!npc unsilence ' : '!npc release ') + n.key));
  tr.append(a);
  return tr;
}
function rows(id, items, render, none) {
  const body = document.getElementById(id);
  body.replaceChildren(...(items.length ? items.map(render) : [el('tr')]));
  if (!items.length) body.firstChild.append(el('td', 'dim', none));
}
function render(data) {
  const list = document.getElementById('notices');
  list.replaceChildren(...data.notices.slice().reverse().map(n => { const li = el('li', n.urgent ? 'urgent' : ''); li.append(el('time', '', new Date(n.at).toLocaleTimeString()), n.text); return li; }));
  const v = data.view;
  document.getElementById('problem').textContent = v.problem || '';
  const run = document.getElementById('running');
  run.textContent = v.running ? 'Scene running' : 'Scene stopped';
  run.className = 'pill' + (v.running ? ' on' : '');
  rows('npcs', v.npcs, npcRow, 'No scene package loaded');
  rows('dispositions', v.dispositions, d => { const tr = el('tr'); tr.append(el('td', '', d.npc), el('td', 'dim', 'toward'), el('td', '', d.character), el('td', '', d.label + ' (' + d.value + ')')); return tr; }, 'Nobody has spoken yet');
  rows('unlocks', v.unlocks, u => { const tr = el('tr'); tr.append(el('td', '', u.character), el('td', '', u.fact)); return tr; }, 'Nothing unlocked');
}
async function refresh() {
  try { const r = await fetch('/api/view', { headers: H }); if (r.ok) render(await r.json()); } catch (e) { /* the backend restarted; the next tick retries */ }
}
document.getElementById('cmd').onsubmit = e => { e.preventDefault(); const i = document.getElementById('cmdtext'); if (i.value.trim()) command(i.value.trim()); i.value = ''; };
refresh();
setInterval(refresh, 2000);
`;

// Entry point

/** The console page, carrying this run's token. */
export function consolePage(token: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>NPC Dialog Console</title><style>${STYLE}</style></head>
<body>
<header><h1>NPC Dialog Console</h1><span id="running" class="pill">...</span>
<span style="flex:1"></span>
<button onclick="command('!npc start')">Start chatter</button>
<button onclick="command('!npc stop')">Stop chatter</button>
<button onclick="command('!npc overrule')">Overrule last line</button></header>
<p id="problem"></p>
<main>
<section><h2>NPCs</h2><table><tbody id="npcs"></tbody></table></section>
<section><h2>Notices</h2><ul id="notices"></ul></section>
<section><h2>Dispositions</h2><table><tbody id="dispositions"></tbody></table></section>
<section><h2>Unlocked</h2><table><tbody id="unlocks"></tbody></table></section>
<section class="wide"><h2>Command</h2>
<form id="cmd"><input id="cmdtext" placeholder="!npc unlock eden F09   |   !npc tell grumm Be short with elves   |   !npc fact tobin public The well is dry" autocomplete="off"><button>Send</button></form></section>
</main>
<script>const TOKEN = ${JSON.stringify(token)};${SCRIPT}</script>
</body></html>`;
}
