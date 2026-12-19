// /studio/player.js
import { GameEngine } from '../engine/engine.js';
import { RoomMultiplayer } from '../engine/multiplayer.js';

const bundledSkyFaces = import.meta.glob('../asset/skybox/{px,nx,py,ny,pz,nz}.png', {
  eager: true,
  query: '?inline',
  import: 'default'
});
const bundledHandSvg = import.meta.glob('../asset/hand.svg', {
  eager: true,
  query: '?inline',
  import: 'default'
});

const skyFaces = ['px.png', 'nx.png', 'py.png', 'ny.png', 'pz.png', 'nz.png'];
const hasAllBundledSkyFaces = skyFaces.every(
  (face) => typeof bundledSkyFaces[`../asset/skybox/${face}`] === 'string'
);
const skyboxConfig = hasAllBundledSkyFaces
  ? { urls: skyFaces.map((face) => bundledSkyFaces[`../asset/skybox/${face}`]) }
  : '';
const handSrc = bundledHandSvg['../asset/hand.svg'] || '/asset/hand.svg';
const menuBgUrl = bundledSkyFaces['../asset/skybox/pz.png'] || '/asset/skybox/pz.png';

const panel = document.getElementById('panel');
const panelTitle = document.getElementById('panel-title');
const panelBody = document.getElementById('panel-body');
const headingTitle = document.getElementById('game-title');
const headingAuthor = document.getElementById('game-author');
const stage = document.getElementById('game-stage');
const appEl = document.getElementById('app');
const menuEl = document.getElementById('main-menu');
const menuBg = document.getElementById('main-menu-bg');
const menuTitle = document.getElementById('main-menu-title');
const statusEl = document.getElementById('exp-status');
const roomInput = document.getElementById('exp-room');
const hudEl = document.getElementById('hud');
const dot = document.getElementById('crosshair-dot');
const hand = document.getElementById('hand-icon');
const prompt = document.getElementById('pickup-prompt');
const sayBubble = document.getElementById('say-bubble');

hand.src = handSrc;

let engine = null;
let mp = null;
let started = false;

function showMessage(title, text) {
  panelTitle.textContent = title;
  panelBody.className = 'panel-state';
  panelBody.textContent = text;
  panel.classList.add('open');
  stage.hidden = true;
}

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) throw new Error(data && data.error ? data.error : 'Request failed (' + res.status + ').');
  return data;
}

function makeCard(game) {
  const card = document.createElement('a');
  card.className = 'game-card';
  card.href = './player.html?game=' + encodeURIComponent(game.id);
  card.title = game.title + ' by ' + game.author;

  const img = document.createElement('img');
  img.className = 'game-thumb';
  img.src = game.coverUrl;
  img.alt = '';
  img.loading = 'lazy';

  const name = document.createElement('div');
  name.className = 'game-name';
  name.textContent = game.title;

  const by = document.createElement('div');
  by.className = 'game-by';
  by.textContent = 'By ' + game.author;

  card.append(img, name, by);
  return card;
}

async function showChooser() {
  panel.classList.add('open');
  stage.hidden = true;
  panelTitle.textContent = 'Choose a game';
  panelBody.className = 'panel-state';
  panelBody.textContent = 'Loading games...';
  try {
    const data = await getJson('/api/games');
    const games = data.games || [];
    panelBody.className = '';
    panelBody.innerHTML = '';
    if (!games.length) {
      const empty = document.createElement('div');
      empty.className = 'panel-state';
      empty.textContent = 'No games are on the server yet. Save a project (.cbz) in the Studio and upload one.';
      panelBody.appendChild(empty);
      return;
    }
    const grid = document.createElement('div');
    grid.className = 'games-grid';
    games.forEach((game) => grid.appendChild(makeCard(game)));
    panelBody.appendChild(grid);
  } catch (err) {
    panelBody.textContent = 'Could not load games: ' + err.message;
  }
}

function parseCbz(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The .cbz file is not valid JSON.');
  }
  const scene = parsed && parsed.scene ? parsed.scene : parsed;
  if (!scene || !Array.isArray(scene.objects)) {
    throw new Error('The .cbz file has no scene.');
  }
  scene.baseplate = scene.baseplate || { enabled: true, width: 20, depth: 20 };
  return scene;
}

function ensureEngine(scene) {
  if (engine) return;
  engine = new GameEngine(
    appEl,
    ({ text, showHand }) => {
      hand.style.display = showHand ? 'block' : 'none';
      dot.style.display = showHand ? 'none' : 'block';
      if (text) {
        prompt.textContent = text;
        prompt.style.display = 'inline-block';
      } else {
        prompt.style.display = 'none';
      }
    },
    skyboxConfig
  );
  engine.onSay = (text) => {
    if (!sayBubble) return;
    if (text) {
      sayBubble.textContent = text;
      sayBubble.style.display = 'block';
    } else {
      sayBubble.style.display = 'none';
    }
  };
  mp = new RoomMultiplayer(engine, (s) => {
    statusEl.textContent = s;
  });

  document.getElementById('exp-single').addEventListener('click', startGame);
  document.getElementById('exp-host').addEventListener('click', () => {
    mp.hostRoom(roomInput.value);
    roomInput.value = mp.roomCode;
    startGame();
  });
  document.getElementById('exp-join').addEventListener('click', () => {
    mp.joinRoom(roomInput.value);
    startGame();
  });

  engine.renderer.domElement.addEventListener('pointerdown', () => {
    if (!started) return;
    engine.handlePrimaryClick();
    requestLock();
  });
  window.addEventListener('mousemove', (e) => {
    if (started) engine.handleMouseMove(e.movementX, e.movementY);
  });
  window.addEventListener('keydown', (e) => {
    if (!started || document.activeElement === roomInput) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) engine.notifyScriptKey(e.code);
    if (e.code === 'KeyE' && !e.repeat) {
      engine.toggleHold();
      return;
    }
    engine.keysPressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    engine.keysPressed.delete(e.code);
  });
  window.addEventListener('resize', () => engine.resize());

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = (now - last) / 1000;
    last = now;
    if (started) engine.step(dt);
    mp.update(now, dt);
    engine.render();
  }
  loop(performance.now());
}

function requestLock() {
  try {
    const result = engine.renderer.domElement.requestPointerLock?.();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch {
    // The browser may block pointer lock. The game still runs without it.
  }
}

function startGame() {
  started = true;
  menuEl.hidden = true;
  hudEl.style.display = 'block';
  engine.startScripts();
  requestLock();
}

function openGame(scene) {
  panel.classList.remove('open');
  stage.hidden = false;
  started = false;
  menuEl.hidden = false;
  hudEl.style.display = 'none';
  statusEl.textContent = 'Offline';
  menuTitle.textContent = scene.gameName || 'Crowbox Game';
  menuBg.style.backgroundImage = 'url("' + menuBgUrl + '")';
  ensureEngine();
  if (mp) {
    mp.disconnect();
    statusEl.textContent = 'Offline';
  }
  engine.loadStandaloneScene(scene);
}

async function loadFromGame(id) {
  showMessage('Loading game...', 'Please wait.');
  try {
    const data = await getJson('/api/games/' + encodeURIComponent(id));
    const game = data.game;
    document.title = game.title + ' - Crowbox Player';
    headingTitle.textContent = game.title;
    headingAuthor.textContent = 'by ' + game.author;
    const res = await fetch('/api/games/' + encodeURIComponent(game.id) + '/file');
    if (!res.ok) throw new Error('Could not load the game file (' + res.status + ').');
    const scene = parseCbz(await res.text());
    openGame(scene);
  } catch (err) {
    showMessage('Game not found', err.message);
  }
}

async function loadFromCbz(url) {
  showMessage('Loading game...', 'Please wait.');
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not load the .cbz file (' + res.status + ').');
    const scene = parseCbz(await res.text());
    const title = scene.gameName || 'Crowbox Game';
    document.title = title + ' - Crowbox Player';
    headingTitle.textContent = title;
    headingAuthor.textContent = '';
    openGame(scene);
  } catch (err) {
    showMessage('Could not load game', err.message);
  }
}

const params = new URLSearchParams(window.location.search);
const cbzParam = params.get('cbz');
const gameParam = params.get('game');
if (cbzParam) loadFromCbz(cbzParam);
else if (gameParam) loadFromGame(gameParam);
else showChooser();
