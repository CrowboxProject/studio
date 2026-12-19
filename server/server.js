import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const GAMES_DIR = path.join(DATA_DIR, 'games');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY_BYTES = 20 * 1024 * 1024;
const MAX_HTML_CHARS = 15 * 1024 * 1024;
const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const CATEGORIES = new Set(['newest', 'featured', 'multiplayer']);

fs.mkdirSync(GAMES_DIR, { recursive: true });

function loadDb() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      games: Array.isArray(parsed.games) ? parsed.games : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
    };
  } catch {
    return { users: [], games: [], sessions: [] };
  }
}

let db = loadDb();

function saveDb() {
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function publicUser(user) {
  return { id: user.id, username: user.username, createdAt: user.createdAt };
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx < 0) return;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

function sessionUser(req) {
  const token = parseCookies(req).cb_session;
  if (!token) return null;
  const now = Date.now();
  const session = db.sessions.find((s) => s.token === token && s.expiresAt > now);
  if (!session) return null;
  return db.users.find((u) => u.id === session.userId) || null;
}

function setSessionCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `cb_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DAYS * 24 * 60 * 60}`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'cb_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
}

function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  db.sessions.push({ token, userId, expiresAt: now + SESSION_MS });
  saveDb();
  setSessionCookie(res, token);
}

function sendJson(res, status, body, headers = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers
  });
  res.end(text);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > MAX_BODY_BYTES) {
      reject(Object.assign(new Error('The request is too large.'), { status: 413 }));
      return;
    }
    const chunks = [];
    let size = 0;
    let failed = false;
    req.on('data', (chunk) => {
      if (failed) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        failed = true;
        reject(Object.assign(new Error('The request is too large.'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (failed) return;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', () => {
      if (failed) return;
      failed = true;
      reject(Object.assign(new Error('Could not read the request.'), { status: 400 }));
    });
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad');
    return parsed;
  } catch {
    throw Object.assign(new Error('The request must be valid JSON.'), { status: 400 });
  }
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(value, max) {
  const text = String(value || '');
  return text.length > max ? `${text.slice(0, max - 1)}...` : text;
}

function publicGame(game) {
  return {
    id: game.id,
    title: game.title,
    description: game.description,
    author: game.authorName,
    category: game.category,
    createdAt: game.createdAt,
    updatedAt: game.updatedAt,
    isNew: Date.now() - Date.parse(game.createdAt) < 7 * 24 * 60 * 60 * 1000,
    coverUrl: `/api/games/${game.id}/cover`,
    playerUrl: `/player.html?game=${encodeURIComponent(game.id)}`
  };
}

function makeGameId() {
  let id;
  do {
    id = `g_${crypto.randomBytes(6).toString('hex')}`;
  } while (db.games.some((g) => g.id === id) || fs.existsSync(path.join(GAMES_DIR, `${id}.html`)));
  return id;
}

function extractAssignedJson(html, variableName) {
  const marker = `const ${variableName} = `;
  const start = html.indexOf(marker);
  if (start < 0) return undefined;
  const valueStart = start + marker.length;
  let i = valueStart;
  while (i < html.length && /\s/.test(html[i])) i++;
  const open = html[i];
  const close = open === '{' ? '}' : open === '[' ? ']' : null;
  if (!close) return undefined;

  let depth = 0;
  let inString = false;
  let quote = '';
  let escaped = false;
  for (; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quote = ch;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(valueStart, i + 1));
        } catch {
          return undefined;
        }
      }
    }
  }
  return undefined;
}

function cleanScene(scene) {
  if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return null;
  if (!Array.isArray(scene.objects)) return null;
  let size = 0;
  try {
    size = JSON.stringify(scene).length;
  } catch {
    return null;
  }
  if (size > 2 * 1024 * 1024) return null;

  const bp = scene.baseplate && typeof scene.baseplate === 'object' ? scene.baseplate : {};
  const width = Math.min(500, Math.max(1, Number(bp.width) || 20));
  const depth = Math.min(500, Math.max(1, Number(bp.depth) || 20));
  return {
    gameName: truncate(scene.gameName || 'My Game', 80),
    baseplate: { enabled: bp.enabled !== false, width, depth },
    objects: scene.objects
  };
}

function cleanTypeCounters(counters) {
  const out = {};
  if (!counters || typeof counters !== 'object' || Array.isArray(counters)) return out;
  Object.keys(counters).slice(0, 50).forEach((key) => {
    const value = Number(counters[key]);
    if (Number.isFinite(value) && value >= 0) out[String(key).slice(0, 40)] = Math.floor(value);
  });
  return out;
}

function validateHtml(html) {
  if (typeof html !== 'string') return 'The game file is missing.';
  if (Buffer.byteLength(html, 'utf8') > MAX_HTML_CHARS) return 'The game file is larger than 15 MB.';
  if (!/<html[\s>]/i.test(html) || !/<script[\s>]/i.test(html)) {
    return 'Upload a standalone HTML game exported from Crowbox Studio.';
  }
  return null;
}

function normalizeGameInput(body, existing) {
  const title = truncate(String(body.title ?? existing?.title ?? '').trim(), 80);
  if (!title) return { error: 'Enter a game title.' };
  const description = truncate(String(body.description ?? existing?.description ?? '').trim(), 500);
  const rawCategory = String(body.category ?? existing?.category ?? 'newest');
  const category = CATEGORIES.has(rawCategory) ? rawCategory : 'newest';

  const html = typeof body.html === 'string' ? body.html : null;
  if (!html && !existing) return { error: 'Choose an HTML game file.' };
  if (html) {
    const htmlError = validateHtml(html);
    if (htmlError) return { error: htmlError };
  }

  let scene = body.scene !== undefined ? cleanScene(body.scene) : undefined;
  if (body.scene !== undefined && !scene) return { error: 'The project scene data is not valid.' };
  let typeCounters = body.typeCounters !== undefined ? cleanTypeCounters(body.typeCounters) : undefined;

  if (html) {
    if (scene === undefined) scene = cleanScene(extractAssignedJson(html, 'SCENE_DATA'));
    if (typeCounters === undefined) typeCounters = cleanTypeCounters(extractAssignedJson(html, 'TYPE_COUNTERS'));
  }

  return {
    title,
    description,
    category,
    html,
    scene: scene === undefined ? existing?.scene ?? null : scene,
    typeCounters:
      typeCounters === undefined ? existing?.typeCounters ?? {} : typeCounters
  };
}

function makeCoverSvg(game) {
  const palettes = [
    ['#39e5e5', '#19827d', '#0b4a47'],
    ['#87b5d6', '#466f91', '#1e3a52'],
    ['#ffb3a1', '#d06a57', '#6b2a20'],
    ['#c8f7b2', '#5b9b50', '#264a20'],
    ['#e1b3ff', '#7a4a99', '#37204a']
  ];
  let hash = 0;
  for (const ch of game.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const [c1, c2, c3] = palettes[hash % palettes.length];
  const title = escapeXml(truncate(game.title, 34));
  const author = escapeXml(truncate(game.authorName, 30));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/>
      <stop offset="1" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="640" height="400" fill="url(#bg)"/>
  <g opacity="0.28" fill="${c3}">
    <rect x="42" y="190" width="130" height="36" rx="6"/>
    <rect x="220" y="128" width="130" height="36" rx="6"/>
    <rect x="410" y="72" width="130" height="36" rx="6"/>
    <rect x="480" y="232" width="110" height="30" rx="6"/>
    <circle cx="560" cy="330" r="42"/>
  </g>
  <rect x="0" y="270" width="640" height="130" fill="rgba(0,0,0,0.45)"/>
  <text x="32" y="326" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="800" fill="#ffffff">${title}</text>
  <text x="32" y="366" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="600" fill="#d8f7f6">By ${author}</text>
</svg>`;
}

function contentDisposition(title) {
  const safe = String(title).replace(/[^a-zA-Z0-9 _-]+/g, '_').trim().slice(0, 60) || 'game';
  return `inline; filename="${safe}.html"`;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

const STATIC_ALIASES = {
  '/': 'studio/home.html',
  '/home.html': 'studio/home.html',
  '/studio/index.html': 'dist/studio/index.html',
  '/index.html': 'dist/studio/index.html',
  '/player.html': 'studio/player.html'
};

function serveStatic(req, res, pathname) {
  let rel = STATIC_ALIASES[pathname];
  if (!rel) {
    if (!/^\/(studio|engine|asset)\//.test(pathname)) return false;
    rel = pathname.slice(1);
  }
  const filePath = path.resolve(ROOT, rel);
  const relNorm = path.relative(ROOT, filePath).split(path.sep).join('/');
  const allowed =
    relNorm.startsWith('studio/') ||
    relNorm.startsWith('engine/') ||
    relNorm.startsWith('asset/') ||
    relNorm === 'dist/studio/index.html';
  if (!allowed) return false;

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  fs.createReadStream(filePath).pipe(res);
  return true;
}

async function handleApi(req, res, pathname) {
  const method = req.method || 'GET';

  if (pathname === '/api/health' && method === 'GET') {
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname === '/api/me' && method === 'GET') {
    const user = sessionUser(req);
    sendJson(res, 200, { user: user ? publicUser(user) : null });
    return true;
  }

  if (pathname === '/api/register' && method === 'POST') {
    const body = await readJson(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) {
      sendError(res, 400, 'Use 3 to 24 letters, numbers, _ or - for the username.');
      return true;
    }
    if (password.length < 6 || password.length > 200) {
      sendError(res, 400, 'Use a password with at least 6 characters.');
      return true;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      sendError(res, 409, 'That username is already in use.');
      return true;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: `u_${crypto.randomBytes(6).toString('hex')}`,
      username,
      salt,
      passwordHash: hashPassword(password, salt),
      createdAt: new Date().toISOString()
    };
    db.users.push(user);
    createSession(res, user.id);
    sendJson(res, 201, { user: publicUser(user) });
    return true;
  }

  if (pathname === '/api/login' && method === 'POST') {
    const body = await readJson(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!user) {
      sendError(res, 401, 'Wrong username or password.');
      return true;
    }
    const expected = Buffer.from(user.passwordHash, 'hex');
    const actual = Buffer.from(hashPassword(password, user.salt), 'hex');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      sendError(res, 401, 'Wrong username or password.');
      return true;
    }
    createSession(res, user.id);
    sendJson(res, 200, { user: publicUser(user) });
    return true;
  }

  if (pathname === '/api/logout' && method === 'POST') {
    const token = parseCookies(req).cb_session;
    if (token) {
      db.sessions = db.sessions.filter((s) => s.token !== token);
      saveDb();
    }
    clearSessionCookie(res);
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname === '/api/games' && method === 'GET') {
    const games = [...db.games]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map(publicGame);
    sendJson(res, 200, { games });
    return true;
  }

  if (pathname === '/api/me/games' && method === 'GET') {
    const user = sessionUser(req);
    if (!user) {
      sendError(res, 401, 'Log in to see your games.');
      return true;
    }
    const games = db.games
      .filter((g) => g.authorId === user.id)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .map((g) => ({ ...publicGame(g), hasProject: Boolean(g.scene) }));
    sendJson(res, 200, { games });
    return true;
  }

  if (pathname === '/api/games' && method === 'POST') {
    const user = sessionUser(req);
    if (!user) {
      sendError(res, 401, 'Log in before you upload a game.');
      return true;
    }
    const body = await readJson(req);
    const input = normalizeGameInput(body, null);
    if (input.error) {
      sendError(res, 400, input.error);
      return true;
    }
    const id = makeGameId();
    fs.writeFileSync(path.join(GAMES_DIR, `${id}.html`), input.html, 'utf8');
    const now = new Date().toISOString();
    const game = {
      id,
      title: input.title,
      description: input.description,
      category: input.category,
      authorId: user.id,
      authorName: user.username,
      scene: input.scene,
      typeCounters: input.typeCounters,
      createdAt: now,
      updatedAt: now
    };
    db.games.push(game);
    saveDb();
    sendJson(res, 201, { game: publicGame(game) });
    return true;
  }

  const gameMatch = pathname.match(/^\/api\/games\/(g_[a-f0-9]+)(?:\/(file|cover|project))?$/);
  if (gameMatch) {
    const id = gameMatch[1];
    const action = gameMatch[2] || '';
    const game = db.games.find((g) => g.id === id);
    if (!game) {
      sendError(res, 404, 'Game not found.');
      return true;
    }
    const filePath = path.join(GAMES_DIR, `${id}.html`);

    if (action === 'file' && method === 'GET') {
      let stat;
      try {
        stat = fs.statSync(filePath);
      } catch {
        sendError(res, 404, 'Game file not found.');
        return true;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': stat.size,
        'Content-Disposition': contentDisposition(game.title),
        'Content-Security-Policy': 'sandbox allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock allow-downloads',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      });
      if (req.method === 'HEAD') res.end();
      else fs.createReadStream(filePath).pipe(res);
      return true;
    }

    if (action === 'cover' && method === 'GET') {
      const svg = makeCoverSvg(game);
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(svg);
      return true;
    }

    if (action === '' && method === 'GET') {
      sendJson(res, 200, { game: publicGame(game) });
      return true;
    }

    if (action === 'project' && method === 'GET') {
      const user = sessionUser(req);
      if (!user) {
        sendError(res, 401, 'Log in to load your game.');
        return true;
      }
      if (game.authorId !== user.id) {
        sendError(res, 403, 'You can only load your own games.');
        return true;
      }
      if (!game.scene) {
        sendError(res, 400, 'This game has no project data. Upload a file exported from Crowbox Studio.');
        return true;
      }
      sendJson(res, 200, {
        game: publicGame(game),
        scene: game.scene,
        typeCounters: game.typeCounters || {}
      });
      return true;
    }

    if (action === '' && method === 'PUT') {
      const user = sessionUser(req);
      if (!user) {
        sendError(res, 401, 'Log in to save this game.');
        return true;
      }
      if (game.authorId !== user.id) {
        sendError(res, 403, 'You can only change your own games.');
        return true;
      }
      const body = await readJson(req);
      const input = normalizeGameInput(body, game);
      if (input.error) {
        sendError(res, 400, input.error);
        return true;
      }
      if (input.html) fs.writeFileSync(filePath, input.html, 'utf8');
      game.title = input.title;
      game.description = input.description;
      game.category = input.category;
      game.scene = input.scene;
      game.typeCounters = input.typeCounters;
      game.updatedAt = new Date().toISOString();
      saveDb();
      sendJson(res, 200, { game: publicGame(game) });
      return true;
    }

    if (action === '' && method === 'DELETE') {
      const user = sessionUser(req);
      if (!user) {
        sendError(res, 401, 'Log in to delete a game.');
        return true;
      }
      if (game.authorId !== user.id) {
        sendError(res, 403, 'You can only delete your own games.');
        return true;
      }
      db.games = db.games.filter((g) => g.id !== id);
      saveDb();
      try {
        fs.unlinkSync(filePath);
      } catch {
        // The file may already be gone.
      }
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  sendError(res, 404, 'Not found.');
  return true;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'DELETE') {
      sendError(res, 405, 'Method not allowed.');
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      sendError(res, 400, 'Bad request.');
      return;
    }
    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, pathname);
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (serveStatic(req, res, pathname)) return;
    }
    sendError(res, 404, 'Not found.');
  } catch (err) {
    if (res.headersSent) {
      res.end();
      return;
    }
    const status = typeof err?.status === 'number' ? err.status : 500;
    if (status >= 500) console.error(err);
    sendError(res, status, status >= 500 ? 'Server error.' : err.message);
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Set PORT to use another port.`);
  } else {
    console.error(err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Crowbox server is running at http://localhost:${PORT}`);
  console.log(`Home:   http://localhost:${PORT}/`);
  console.log(`Studio: http://localhost:${PORT}/studio/index.html`);
  console.log(`Player: http://localhost:${PORT}/player.html`);
});
