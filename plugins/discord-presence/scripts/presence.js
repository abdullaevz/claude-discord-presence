// Discord Rich Presence for Claude Code. No dependencies.
//   node presence.js                 hook mode: reads hook JSON from stdin
//   node presence.js daemon          background process that talks to Discord
//   node presence.js status|on|off   show state / toggle
//   node presence.js set <key> <value> [<key> <value> ...]
'use strict';
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

// Kept outside the plugin folder so settings survive plugin updates.
const DIR = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'discord-presence');
const SESSIONS = path.join(DIR, 'sessions');
const CONFIG = path.join(DIR, 'config.json');
const LOG = path.join(DIR, 'daemon.log');
const WIN = process.platform === 'win32';
const LOCK = WIN ? '\\\\.\\pipe\\claude-code-discord-presence' : path.join(DIR, 'daemon.sock');

const POLL_MS = 4000; // Discord allows about 5 updates per 20 s
const IDLE_LIMIT_MS = 15 * 60 * 1000; // hide a session waiting for the user this long
const BUSY_LIMIT_MS = 60 * 60 * 1000; // hide a "working" session with no events (crash)

// Discord activity types; other numbers are not accepted over local RPC.
const TYPES = { playing: 0, listening: 2, watching: 3, competing: 5 };

// state "auto" = live status, anything else is shown as fixed text
// extraHours is added to the elapsed time shown on the profile
const DEFAULTS = { enabled: true, clientId: '1586187532255760486', showProject: false, showState: true, details: 'Coding with Claude', state: 'auto', type: 'playing', extraHours: 0 };

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return fallback; }
}
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}
const config = () => ({ ...DEFAULTS, ...readJson(CONFIG, {}) });
const ready = (c) => c.enabled && /^\d{17,20}$/.test(String(c.clientId));

// ---------- hook ----------
const TOOLS = {
  Bash: 'Running commands', PowerShell: 'Running commands',
  Edit: 'Editing code', Write: 'Editing code', NotebookEdit: 'Editing code',
  Read: 'Reading code', Grep: 'Searching code', Glob: 'Searching code',
  WebSearch: 'Searching the web', WebFetch: 'Searching the web',
  Agent: 'Running subagents', Task: 'Running subagents',
  AskUserQuestion: 'Waiting for input',
};

function handleHook(input) {
  const id = String(input.session_id || '').replace(/[^\w-]/g, '');
  if (!id) return;
  const file = path.join(SESSIONS, `${id}.json`);
  if (input.hook_event_name === 'SessionEnd') {
    fs.rmSync(file, { force: true });
    return;
  }
  if (!ready(config())) return;

  const now = Date.now();
  const prev = readJson(file, null);
  const session = { start: now, ...prev, updated: now, project: path.basename(input.cwd || '') };
  switch (input.hook_event_name) {
    case 'UserPromptSubmit': session.state = 'Thinking'; session.busy = true; break;
    case 'PreToolUse': session.state = TOOLS[input.tool_name] || 'Working'; session.busy = true; break;
    default: session.state = 'Waiting for input'; session.busy = false; // SessionStart, Stop
  }
  writeJson(file, session);
  startDaemon();
}

function startDaemon() {
  const probe = net.connect(LOCK);
  probe.on('connect', () => probe.destroy());
  probe.on('error', () => {
    spawn(process.execPath, [__filename, 'daemon'], {
      cwd: DIR, detached: true, stdio: 'ignore', windowsHide: true,
    }).unref();
  });
}

// ---------- daemon ----------
function liveSessions() {
  let names = [];
  try { names = fs.readdirSync(SESSIONS).filter((n) => n.endsWith('.json')); } catch {}
  const now = Date.now();
  return names
    .map((n) => readJson(path.join(SESSIONS, n), null))
    .filter((s) => s && now - s.updated < (s.busy ? BUSY_LIMIT_MS : IDLE_LIMIT_MS))
    .sort((a, b) => Number(b.busy) - Number(a.busy) || b.updated - a.updated);
}

function buildActivity(sessions, cfg) {
  const top = sessions[0];
  const activity = {
    type: TYPES[cfg.type] ?? 0,
    details: cfg.showProject && top.project ? `Project: ${top.project}`.slice(0, 128) : cfg.details,
    state: sessions.length > 1 ? `${top.state} (${sessions.length} sessions)` : top.state,
    timestamps: { start: Math.min(...sessions.map((s) => s.start)) - cfg.extraHours * 3600000 },
    instance: false,
  };
  if (cfg.state !== 'auto') activity.state = cfg.state;
  if (!cfg.showState) delete activity.state;
  return activity;
}

function ipcPaths() {
  const base = WIN ? '\\\\.\\pipe\\' : `${process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp'}/`;
  return Array.from({ length: 10 }, (_, i) => `${base}discord-ipc-${i}`);
}
function frame(op, data) {
  const body = Buffer.from(JSON.stringify(data));
  const head = Buffer.alloc(8);
  head.writeUInt32LE(op, 0);
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}
function log(message) {
  try {
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 100000) fs.rmSync(LOG);
    fs.appendFileSync(LOG, `${new Date().toISOString()} ${message}\n`);
  } catch {}
}

function runDaemon() {
  // The lock pipe guarantees a single daemon; the OS frees it if we die.
  const lock = net.createServer((s) => { s.on('error', () => {}); s.end(); });
  let retried = false;
  lock.on('error', () => {
    if (WIN || retried) process.exit(0);
    retried = true;
    // On macOS/Linux a crash leaves the socket file behind: remove it only if nobody answers.
    const probe = net.connect(LOCK);
    probe.on('connect', () => process.exit(0));
    probe.on('error', () => { fs.rmSync(LOCK, { force: true }); lock.listen(LOCK); });
  });
  lock.on('listening', loop);
  lock.listen(LOCK);

  const clientId = String(config().clientId);
  let socket = null;
  let connected = false;
  let lastSent = '';

  function connect(paths = ipcPaths()) {
    if (!paths.length) { socket = null; return; }
    const s = net.connect(paths[0]);
    socket = s;
    let buffer = Buffer.alloc(0);
    let opened = false;
    s.on('connect', () => { opened = true; s.write(frame(0, { v: 1, client_id: clientId })); });
    s.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 8 && buffer.length >= 8 + buffer.readUInt32LE(4)) {
        const op = buffer.readUInt32LE(0);
        const end = 8 + buffer.readUInt32LE(4);
        const text = buffer.subarray(8, end).toString();
        buffer = buffer.subarray(end);
        if (op === 3) { s.write(frame(4, JSON.parse(text))); continue; }
        if (op === 2) { log(`Discord closed: ${text}`); s.destroy(); return; }
        const msg = JSON.parse(text);
        if (msg.evt === 'READY') { connected = true; lastSent = ''; log('connected'); update(); }
        else if (msg.evt === 'ERROR') log(`Discord error: ${text}`);
        else if (msg.cmd === 'SET_ACTIVITY') log(`shown: ${msg.data && `type ${msg.data.type} | ${msg.data.details} | ${msg.data.state || '(no state)'} | start ${msg.data.timestamps?.start}`}`);
      }
    });
    s.on('error', () => {});
    s.on('close', () => {
      connected = false;
      if (!opened) connect(paths.slice(1));
      else if (socket === s) socket = null;
    });
  }

  function update() {
    const cfg = config();
    const sessions = liveSessions();
    // Closing the connection makes Discord clear the activity.
    if (!ready(cfg) || String(cfg.clientId) !== clientId || !sessions.length) {
      log('exit');
      process.exit(0);
    }
    if (!socket) connect();
    if (!connected) return;
    const activity = buildActivity(sessions, cfg);
    const key = JSON.stringify(activity);
    if (key === lastSent) return;
    lastSent = key;
    socket.write(frame(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce: String(Date.now()) }));
  }
  function loop() { update(); setInterval(update, POLL_MS); }
}

// ---------- settings ----------
function fail(message) {
  console.error(message);
  process.exit(1);
}
function parseSetting(key, value) {
  if (!Object.hasOwn(DEFAULTS, key)) fail(`Unknown setting: ${key}. Keys: ${Object.keys(DEFAULTS).join(', ')}`);
  if (typeof DEFAULTS[key] === 'boolean') {
    if (value !== 'true' && value !== 'false') fail(`${key} must be true or false`);
    return value === 'true';
  }
  if (key === 'extraHours') {
    if (!/^\d{1,5}$/.test(value)) fail('extraHours must be a whole number from 0 to 99999');
    return Number(value);
  }
  if (key === 'type' && !Object.hasOwn(TYPES, value)) fail(`type must be one of: ${Object.keys(TYPES).join(', ')}`);
  if (key === 'clientId' && !/^\d{17,20}$/.test(value)) fail('clientId must be the 17-20 digit Application ID');
  if ((key === 'details' || key === 'state') && (value.length < 2 || value.length > 128)) fail(`${key} must be 2-128 characters`);
  return value;
}

// ---------- entry ----------
const [mode, ...args] = process.argv.slice(2);
if (mode === 'daemon') {
  runDaemon();
} else if (mode === 'on' || mode === 'off') {
  writeJson(CONFIG, { ...config(), enabled: mode === 'on' });
  console.log(`Discord presence: ${mode}`);
} else if (mode === 'set') {
  const changes = {};
  if (!args.length || args.length % 2) fail(`Usage: set <key> <value> ... Keys: ${Object.keys(DEFAULTS).join(', ')}`);
  for (let i = 0; i < args.length; i += 2) changes[args[i]] = parseSetting(args[i], args[i + 1]);
  writeJson(CONFIG, { ...config(), ...changes });
  for (const [k, v] of Object.entries(changes)) console.log(`${k} = ${v}`);
} else if (mode === 'status') {
  console.log(JSON.stringify({ config: config(), sessions: liveSessions() }, null, 2));
  try { console.log(fs.readFileSync(LOG, 'utf8').trim().split('\n').slice(-8).join('\n')); } catch {}
} else {
  // Hook: must never print or fail, so it cannot disturb Claude Code.
  process.on('uncaughtException', () => process.exit(0));
  handleHook(JSON.parse(fs.readFileSync(0, 'utf8')));
}
