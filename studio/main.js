// /studio/main.js
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import {
  GameEngine,
  updateBarrierUVs,
  updateSignTexture,
  generateObjectId
} from '../engine/engine.js';
import { RoomMultiplayer, normalizeRoomCode } from '../engine/multiplayer.js';
import {
  openScriptEditor,
  closeScriptEditor,
  isScriptEditorOpen,
  setScriptEditorStatus
} from './blockly.js';

const bundledEngineSource = import.meta.glob('../engine/engine.js', {
  eager: true,
  query: '?raw',
  import: 'default'
});
const bundledMpSource = import.meta.glob('../engine/multiplayer.js', {
  eager: true,
  query: '?raw',
  import: 'default'
});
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

const viewport = document.getElementById('viewport');
const sceneTreeEl = document.getElementById('scene-tree');
const propertiesPanel = document.getElementById('properties-panel');
const snapStatusEl = document.getElementById('snap-status');
const playtestHud = document.getElementById('playtest-hud');
const crosshairDotEl = document.getElementById('crosshair-dot');
const handIconEl = document.getElementById('hand-icon');
const pickupPromptEl = document.getElementById('pickup-prompt');
const sayBubbleEl = document.getElementById('say-bubble');

const playtestMenuEl = document.getElementById('playtest-menu');
const playtestMenuBgEl = document.getElementById('playtest-menu-bg');
const playtestMenuTitleEl = document.getElementById('playtest-menu-title');
const menuSingleplayerBtn = document.getElementById('menu-singleplayer');
const menuHostBtn = document.getElementById('menu-host');
const menuJoinBtn = document.getElementById('menu-join');
const menuRoomCodeInput = document.getElementById('menu-room-code');
const menuStatusEl = document.getElementById('menu-status');

const btnPlaytest = document.getElementById('btn-playtest');
const btnTranslate = document.getElementById('btn-mode-translate');
const btnRotate = document.getElementById('btn-mode-rotate');
const btnScale = document.getElementById('btn-mode-scale');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const btnCopy = document.getElementById('btn-copy');
const btnPaste = document.getElementById('btn-paste');
const btnDelete = document.getElementById('btn-delete');
const btnExportHtml = document.getElementById('btn-export-html');
const btnSaveProject = document.getElementById('btn-save-project');
const btnLoadProject = document.getElementById('btn-load-project');
const projectFileInput = document.getElementById('project-file-input');
const btnLogin = document.getElementById('btn-login');
const btnRegister = document.getElementById('btn-register');
const studioAuthStatus = document.getElementById('studio-auth-status');
const btnPublishGame = document.getElementById('btn-publish-game');
const btnMyGames = document.getElementById('btn-my-games');
const myGamesListEl = document.getElementById('my-games-list');
const authModalEl = document.getElementById('auth-modal');
const authTitleEl = document.getElementById('auth-title');
const authFormEl = document.getElementById('auth-form');
const authUsernameEl = document.getElementById('auth-username');
const authPasswordEl = document.getElementById('auth-password');
const authErrorEl = document.getElementById('auth-error');
const authSubmitEl = document.getElementById('auth-submit');
const authSwitchEl = document.getElementById('auth-switch');
const authCloseEl = document.getElementById('auth-close');

const roomCodeInput = document.getElementById('room-code-input');
const btnHostRoom = document.getElementById('btn-host-room');
const btnJoinRoom = document.getElementById('btn-join-room');
const btnLeaveRoom = document.getElementById('btn-leave-room');
const mpStatusEl = document.getElementById('mp-status');

const gameNameInput = document.getElementById('game-name-input');
const bpEnabledEl = document.getElementById('bp-enabled');
const bpWidthEl = document.getElementById('bp-width');
const bpDepthEl = document.getElementById('bp-depth');

const resolvedHandSvg = bundledHandSvg['../asset/hand.svg'];
if (resolvedHandSvg) {
  handIconEl.src = resolvedHandSvg;
}

const skyFaces = ['px.png', 'nx.png', 'py.png', 'ny.png', 'pz.png', 'nz.png'];
const hasAllBundledSkyFaces = skyFaces.every(
  (face) => typeof bundledSkyFaces[`../asset/skybox/${face}`] === 'string'
);

const skyboxConfig = hasAllBundledSkyFaces
  ? { urls: skyFaces.map((face) => bundledSkyFaces[`../asset/skybox/${face}`]) }
  : '';

const resolvedNzUrl = bundledSkyFaces['../asset/skybox/pz.png'] || '/asset/skybox/pz.png';
playtestMenuBgEl.style.backgroundImage = `url("${resolvedNzUrl}")`;

const engine = new GameEngine(
  viewport,
  ({ text, showHand }) => {
    handIconEl.style.display = showHand ? 'block' : 'none';
    crosshairDotEl.style.display = showHand ? 'none' : 'block';
    if (text) {
      pickupPromptEl.textContent = text;
      pickupPromptEl.style.display = 'inline-block';
    } else {
      pickupPromptEl.style.display = 'none';
    }
  },
  skyboxConfig
);

engine.onSay = (text) => {
  if (!sayBubbleEl) return;
  if (text) {
    sayBubbleEl.textContent = text;
    sayBubbleEl.style.display = 'block';
  } else {
    sayBubbleEl.style.display = 'none';
  }
};

let isApplyingRemote = false;

function captureEditorPayload() {
  return {
    scene: serializeSceneData(),
    typeCounters: { ...typeCounters }
  };
}

function broadcastEditorScene() {
  if (isPlaying || isRestoringHistory || isApplyingRemote) return;
  mp.broadcastScene(captureEditorPayload());
}

function applyRemoteScene(payload) {
  if (isPlaying || !payload || !payload.scene) return;
  isApplyingRemote = true;
  const currentIdx = selectedObject ? editorObjects.indexOf(selectedObject) : -1;
  restoreSnapshot(JSON.stringify({
    scene: payload.scene,
    typeCounters: payload.typeCounters || typeCounters,
    selectedIndex: currentIdx
  }));
  isApplyingRemote = false;
}

const mp = new RoomMultiplayer(
  engine,
  (status) => {
    mpStatusEl.textContent = status;
    menuStatusEl.textContent = status;
    btnLeaveRoom.disabled = !mp.isConnected;
  },
  applyRemoteScene,
  captureEditorPayload
);

const orbitControls = new OrbitControls(engine.camera, engine.renderer.domElement);
orbitControls.enableDamping = true;

const transformControls = new TransformControls(engine.camera, engine.renderer.domElement);
const gizmoHelper = transformControls.getHelper ? transformControls.getHelper() : transformControls;
engine.scene.add(gizmoHelper);

const SNAP_TRANSLATE = 0.25;
const SNAP_ROTATE = THREE.MathUtils.degToRad(15);
const SNAP_SCALE = 0.25;

let shiftHeld = false;
let ghostAttach = null;
let isPlaying = false;
let isMenuOpen = false;
let isBlocklyOpen = false;
let isRestoringHistory = false;
let typeCounters = {};
const editorObjects = [];
let selectedObject = null;
let clipboardData = null;
let savedCameraPos = new THREE.Vector3();
let savedCameraTarget = new THREE.Vector3();

const MAX_HISTORY = 75;
const undoStack = [];
const redoStack = [];

let scaleDragStart = null;

let currentUser = null;
let myGames = [];
let loadedGameId = null;
let authMode = 'login';

function getGameName() {
  return (gameNameInput.value || '').trim() || 'My Game';
}

function updateSnap() {
  if (isBlocklyOpen) {
    snapStatusEl.textContent = 'EDITING SCRIPT';
    return;
  }
  if (isPlaying && isMenuOpen) {
    snapStatusEl.textContent = 'MAIN MENU';
    return;
  }
  if (isPlaying) {
    snapStatusEl.textContent = 'PLAYTEST RUNNING (1st Person)';
    return;
  }
  if (ghostAttach) {
    snapStatusEl.textContent = `ATTACH: move the cursor onto a face and click (Esc to cancel)`;
    return;
  }
  if (shiftHeld) {
    transformControls.setTranslationSnap(null);
    transformControls.setRotationSnap(null);
    transformControls.setScaleSnap(null);
    snapStatusEl.textContent = 'Snap: OFF (Shift held)';
  } else {
    transformControls.setTranslationSnap(SNAP_TRANSLATE);
    transformControls.setRotationSnap(SNAP_ROTATE);
    transformControls.setScaleSnap(null);
    snapStatusEl.textContent = 'Snap: ON (0.25, Hold Shift for free)';
  }
}
updateSnap();

function updateActionButtons() {
  const locked = isPlaying;
  btnUndo.disabled = locked || undoStack.length <= 1;
  btnRedo.disabled = locked || redoStack.length === 0;
  btnCopy.disabled = locked || !selectedObject;
  btnPaste.disabled = locked || !clipboardData;
  btnDelete.disabled = locked || !selectedObject;
  btnExportHtml.disabled = locked;
  btnSaveProject.disabled = locked;
  btnLoadProject.disabled = locked;
  btnPublishGame.disabled = locked || !currentUser;
  btnMyGames.disabled = locked || !currentUser;
  btnLeaveRoom.disabled = !mp.isConnected;
}

function getEditorRoot(obj) {
  let cur = obj;
  while (cur && cur.parent && editorObjects.includes(cur.parent)) cur = cur.parent;
  return cur;
}

function getAttachedChildren(obj) {
  return editorObjects.filter((o) => o.parent === obj);
}

function localBoxOf(obj) {
  obj.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  const box = new THREE.Box3();
  const tmp = new THREE.Matrix4();
  let has = false;
  const unionBox = (b) => {
    if (has) box.union(b);
    else {
      box.copy(b);
      has = true;
    }
  };
  obj.traverse((child) => {
    if (child.isSprite) {
      tmp.multiplyMatrices(inv, child.matrixWorld);
      const b = new THREE.Box3(
        new THREE.Vector3(-0.5, -0.5, -0.5),
        new THREE.Vector3(0.5, 0.5, 0.5)
      ).applyMatrix4(tmp);
      unionBox(b);
      return;
    }
    if (!child.isMesh || !child.geometry) return;
    child.geometry.computeBoundingBox();
    if (!child.geometry.boundingBox) return;
    tmp.multiplyMatrices(inv, child.matrixWorld);
    const b = child.geometry.boundingBox.clone().applyMatrix4(tmp);
    unionBox(b);
  });
  return has ? box : null;
}

function makeUniqueObjectId(usedIds) {
  let id = generateObjectId();
  while (usedIds && usedIds.has(id)) id = generateObjectId();
  return id;
}

function getUsedObjectIds(exceptObj = null) {
  const set = new Set();
  editorObjects.forEach((o) => {
    if (o !== exceptObj && o.userData.id) set.add(o.userData.id);
  });
  return set;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openScriptEditorFor(obj) {
  if (!obj || obj.userData.type !== 'script' || isBlocklyOpen) return;
  isBlocklyOpen = true;
  if (document.pointerLockElement === engine.renderer.domElement) {
    document.exitPointerLock?.();
  }
  openScriptEditor(obj, {
    getObjects: () =>
      editorObjects
        .filter((o) => o.userData.type !== 'script')
        .map((o) => ({ id: o.userData.id || '', name: o.name || 'Object' })),
    onSave: (data) => {
      obj.userData.script = data;
      engine.reloadScript(obj);
      if (!isPlaying) pushHistory();
    },
    onRun: (data) => {
      obj.userData.script = data;
      engine.reloadScript(obj);
      if (isPlaying && engine.scriptRuntime && engine.scriptRuntime.active) {
        engine.runAllScriptHats(obj);
      } else {
        setScriptEditorStatus('Start Playtest to run.');
      }
    },
    onClose: () => {
      isBlocklyOpen = false;
      updateSnap();
      if (isPlaying && !isMenuOpen) {
        engine.renderer.domElement.requestPointerLock?.();
      }
    }
  });
  updateSnap();
}

function ghostMeshMaterial(mat) {
  const g = mat.clone();
  g.transparent = true;
  g.opacity = 0.4;
  g.depthWrite = false;
  return g;
}

function restoreGhostMaterials(g) {
  g.meshes.forEach((child) => {
    const orig = child.userData.__ghostOrigMat;
    if (!orig) return;
    const cur = child.material;
    if (Array.isArray(cur)) cur.forEach((m) => m.dispose());
    else cur?.dispose();
    child.material = orig;
    delete child.userData.__ghostOrigMat;
  });
}

function beginAttachGhost() {
  if (isPlaying || !selectedObject || ghostAttach) return;
  const source = selectedObject;
  if (!source || source.userData.type === 'light') return;
  if (source.parent && editorObjects.includes(source.parent)) return;

  // Turn the selected object into a see-through ghost.
  const meshes = [];
  source.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const orig = child.material;
    child.userData.__ghostOrigMat = orig;
    child.material = Array.isArray(orig)
      ? orig.map((m) => ghostMeshMaterial(m))
      : ghostMeshMaterial(orig);
    meshes.push(child);
  });

  ghostAttach = {
    source,
    target: null,
    localPos: new THREE.Vector3(),
    savedPos: source.position.clone(),
    savedQuat: source.quaternion.clone(),
    meshes
  };
  transformControls.detach();
  updateSnap();
  renderPropertiesPanel();
}

function cancelAttachGhost() {
  if (!ghostAttach) return;
  const g = ghostAttach;
  ghostAttach = null;
  restoreGhostMaterials(g);
  g.source.position.copy(g.savedPos);
  g.source.quaternion.copy(g.savedQuat);
  g.source.updateMatrixWorld(true);
  if (selectedObject && !isPlaying) transformControls.attach(selectedObject);
  updateSnap();
  if (selectedObject) renderPropertiesPanel();
}

function updateAttachGhost(clientX, clientY) {
  if (!ghostAttach) return;
  const g = ghostAttach;
  g.target = null;

  const rect = engine.renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, engine.camera);

  const targets = editorObjects.filter(
    (o) => getEditorRoot(o) === o && o !== g.source && o.userData.type !== 'light'
  );
  if (!targets.length) return;
  const hits = raycaster.intersectObjects(targets, true);
  if (!hits.length) return;
  const hit = hits[0];
  const hitObj = hit.object;
  if (!hit.face || !hitObj.geometry) return;
  const targetRoot = getEditorRoot(hitObj);
  if (!targetRoot || targetRoot === g.source) return;

  engine.scene.updateMatrixWorld(true);

  // World normal of the face under the cursor.
  const normalMat = new THREE.Matrix3().getNormalMatrix(hitObj.matrixWorld);
  const nWorld = hit.face.normal.clone().applyNormalMatrix(normalMat).normalize();

  // Center of the touched face, in world space.
  hitObj.geometry.computeBoundingBox();
  const objBox = hitObj.geometry.boundingBox;
  if (!objBox) return;
  const hitQ = hitObj.getWorldQuaternion(new THREE.Quaternion());
  const nHitLocal = nWorld.clone().applyQuaternion(hitQ.clone().invert());
  const hitAxis = ['x', 'y', 'z'].reduce(
    (bestA, a) => (Math.abs(nHitLocal[a]) > Math.abs(nHitLocal[bestA]) ? a : bestA),
    'x'
  );
  const hitSign = nHitLocal[hitAxis] >= 0 ? 1 : -1;
  const faceLocal = objBox.getCenter(new THREE.Vector3());
  faceLocal[hitAxis] = hitSign > 0 ? objBox.max[hitAxis] : objBox.min[hitAxis];
  const faceWorld = hitObj.localToWorld(faceLocal.clone());

  // Snap the source face to the touched face, in the target root's local frame.
  const targetQ = targetRoot.getWorldQuaternion(new THREE.Quaternion());
  const pTarget = targetRoot.worldToLocal(faceWorld.clone());
  const nLocal = nWorld.clone().applyQuaternion(targetQ.clone().invert());
  const k = ['x', 'y', 'z'].reduce(
    (bestA, a) => (Math.abs(nLocal[a]) > Math.abs(nLocal[bestA]) ? a : bestA),
    'x'
  );
  const s = nLocal[k] >= 0 ? 1 : -1;

  const sBox = localBoxOf(g.source);
  if (!sBox) return;
  const sCenter = sBox.getCenter(new THREE.Vector3());
  const localPos = new THREE.Vector3();
  ['x', 'y', 'z'].forEach((ax) => {
    if (ax === k) {
      localPos[ax] = pTarget[ax] - (s > 0 ? sBox.min[ax] : sBox.max[ax]);
    } else {
      localPos[ax] = pTarget[ax] - sCenter[ax];
    }
  });

  g.localPos.copy(localPos);
  g.target = targetRoot;
  g.source.quaternion.copy(targetQ);
  g.source.position.copy(targetRoot.localToWorld(localPos.clone()));
  g.source.updateMatrixWorld(true);
}

function commitAttachGhost() {
  const g = ghostAttach;
  if (!g || !g.target) return;
  ghostAttach = null;
  restoreGhostMaterials(g);
  const { source, target, localPos } = g;
  engine.scene.updateMatrixWorld(true);

  // Move the source's attached objects to the target so every group stays flat.
  getAttachedChildren(source).forEach((child) => {
    target.updateWorldMatrix(true, true);
    child.updateWorldMatrix(true, false);
    target.attach(child);
  });

  target.add(source);
  source.position.copy(localPos);
  source.quaternion.identity();
  source.updateMatrixWorld(true);
  updateSnap();
  selectObject(target);
  renderSceneTree();
  renderPropertiesPanel();
  pushHistory();
}

function detachEditorObject(child) {
  if (!child || !child.parent || !editorObjects.includes(child.parent)) return;
  engine.scene.updateMatrixWorld(true);
  engine.scene.attach(child);
  child.updateMatrixWorld(true);
  renderSceneTree();
  renderPropertiesPanel();
  pushHistory();
}

function serializeObject(obj) {
  const isLight = obj.userData.type === 'light';
  const isSign = obj.userData.type === 'sign';
  const isScript = obj.userData.type === 'script';
  const colorObj = isLight ? obj.userData.light.color : obj.material?.color;
  return {
    id: obj.userData.id || '',
    name: obj.name,
    type: obj.userData.type,
    script: isScript ? (obj.userData.script || null) : undefined,
    texture:
      obj.userData.texture && obj.userData.texture.src
        ? {
            src: obj.userData.texture.src,
            mode: obj.userData.texture.mode || 'stretch',
            tileSize:
              Number(obj.userData.texture.tileSize) > 0 ? obj.userData.texture.tileSize : 1
          }
        : undefined,
    color: isSign
      ? obj.userData.signColor
      : colorObj
        ? '#' + colorObj.getHexString()
        : '#b0b0b0',
    signText: isSign ? obj.userData.signText : undefined,
    signFontSize: isSign ? (obj.userData.signFontSize || 56) : undefined,
    physics: Boolean(obj.userData.physics),
    weight: typeof obj.userData.weight === 'number' && obj.userData.weight > 0 ? obj.userData.weight : 10,
    holdable: Boolean(obj.userData.holdable),
    material: obj.userData.material || 'smooth',
    shininess: typeof obj.userData.shininess === 'number' ? obj.userData.shininess : 0.5,
    attachedTo:
      obj.parent && editorObjects.includes(obj.parent)
        ? editorObjects.indexOf(obj.parent)
        : undefined,
    position: [obj.position.x, obj.position.y, obj.position.z],
    quaternion: [obj.quaternion.x, obj.quaternion.y, obj.quaternion.z, obj.quaternion.w],
    scale: [obj.scale.x, obj.scale.y, obj.scale.z]
  };
}

function serializeSceneData() {
  return {
    gameName: getGameName(),
    baseplate: {
      enabled: bpEnabledEl.checked,
      width: Math.max(1, parseFloat(bpWidthEl.value) || 20),
      depth: Math.max(1, parseFloat(bpDepthEl.value) || 20)
    },
    objects: editorObjects.map(serializeObject)
  };
}

function captureSnapshot() {
  const selectedIndex = selectedObject ? editorObjects.indexOf(selectedObject) : -1;
  return JSON.stringify({
    scene: serializeSceneData(),
    typeCounters: { ...typeCounters },
    selectedIndex
  });
}

function pushHistory() {
  if (isPlaying || isRestoringHistory) return;
  const snap = captureSnapshot();
  if (undoStack[undoStack.length - 1] === snap) return;
  undoStack.push(snap);
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0;
  updateActionButtons();
  broadcastEditorScene();
}

function clearEditorObjects() {
  transformControls.detach();
  editorObjects.forEach((obj) => {
    engine.scene.remove(obj);
    if (obj.userData.signTexture) obj.userData.signTexture.dispose();
    if (obj.userData.scriptTexture) obj.userData.scriptTexture.dispose();
    if (obj.userData._textureMap) obj.userData._textureMap.dispose();
    obj.traverse((child) => {
      if (child.geometry && !child.isSprite) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
  });
  editorObjects.length = 0;
  selectedObject = null;
}

function restoreSnapshot(snapJson) {
  isRestoringHistory = true;
  ghostAttach = null;
  const parsed = JSON.parse(snapJson);
  const { scene, typeCounters: counters, selectedIndex } = parsed;

  if (scene.gameName) gameNameInput.value = scene.gameName;
  bpEnabledEl.checked = Boolean(scene.baseplate.enabled);
  bpWidthEl.value = String(scene.baseplate.width);
  bpDepthEl.value = String(scene.baseplate.depth);
  engine.updateBaseplate(scene.baseplate.enabled, scene.baseplate.width, scene.baseplate.depth);

  clearEditorObjects();
  typeCounters = { ...(counters || {}) };

  const created = (scene.objects || []).map((data) => engine.createObjectMesh(data, true));
  const sceneObjects = scene.objects || [];
  const usedIds = new Set();
  created.forEach((obj, i) => {
    let id = sceneObjects[i].id;
    id = typeof id === 'string' ? id.trim() : '';
    if (!id || usedIds.has(id)) id = makeUniqueObjectId(usedIds);
    usedIds.add(id);
    obj.userData.id = id;
  });
  created.forEach((obj, i) => {
    const parentIndex = sceneObjects[i].attachedTo;
    const parent =
      Number.isInteger(parentIndex) &&
      parentIndex >= 0 &&
      parentIndex < created.length &&
      parentIndex !== i
        ? created[parentIndex]
        : null;
    if (parent) parent.add(obj);
    else engine.scene.add(obj);
    editorObjects.push(obj);
  });

  const nextSelected =
    selectedIndex >= 0 && selectedIndex < editorObjects.length
      ? editorObjects[selectedIndex]
      : null;

  selectedObject = nextSelected;
  if (selectedObject) transformControls.attach(selectedObject);
  else transformControls.detach();

  renderSceneTree();
  renderPropertiesPanel();
  isRestoringHistory = false;
  updateSnap();
  updateActionButtons();
}

function undo() {
  if (isPlaying || undoStack.length <= 1) return;
  const current = undoStack.pop();
  redoStack.push(current);
  restoreSnapshot(undoStack[undoStack.length - 1]);
}

function redo() {
  if (isPlaying || redoStack.length === 0) return;
  const next = redoStack.pop();
  undoStack.push(next);
  restoreSnapshot(next);
}

const RESIZE_ALIGN_DISTANCE = 0.3;

function snapStepValue(v, step) {
  const r = Math.round(v / step) * step;
  return Math.abs(r) < 1e-9 ? 0 : r;
}

function cleanNumber(v) {
  const r = Math.round(v * 1e6) / 1e6;
  return Math.abs(r) < 1e-9 ? 0 : r;
}

function getOtherRootBoxes(obj) {
  const boxes = [];
  editorObjects.forEach((o) => {
    if (o === obj || getEditorRoot(o) !== o) return;
    if (o.userData.type === 'light' || !o.visible) return;
    const box = new THREE.Box3().setFromObject(o);
    if (!box.isEmpty()) boxes.push(box);
  });
  return boxes;
}

function applyScaleSnap(obj, rawAxis) {
  const start = scaleDragStart;
  if (!start) return;
  const axis = String(rawAxis || start.axis || '').toUpperCase();
  const axes = ['x', 'y', 'z'].filter((a) => axis.includes(a.toUpperCase()));
  if (!axes.length) return;

  const step = SNAP_SCALE;
  const rawScale = obj.scale.clone();
  const nextScale = start.scale.clone();
  const box = start.box;

  // Which side of the object the dragged handle is on (+1 or -1 per axis).
  // TransformControls has a handle on both ends of each axis.
  const handleSigns = { x: 1, y: 1, z: 1 };
  if (transformControls.pointStart) {
    const invWorldQ = obj.getWorldQuaternion(new THREE.Quaternion()).invert();
    const localStart = transformControls.pointStart.clone().applyQuaternion(invWorldQ);
    ['x', 'y', 'z'].forEach((a) => {
      handleSigns[a] = localStart[a] < 0 ? -1 : 1;
    });
  }

  if (shiftHeld || !box) {
    // Free resize: keep the face opposite the handle fixed.
    axes.forEach((a) => (nextScale[a] = rawScale[a]));
    if (box) {
      const shift = new THREE.Vector3();
      axes.forEach((a) => {
        const fixedLocal = handleSigns[a] > 0 ? box.min[a] : box.max[a];
        shift[a] = (start.scale[a] - nextScale[a]) * fixedLocal;
      });
      obj.position.copy(start.position).add(shift.applyQuaternion(start.quaternion));
    }
    obj.scale.copy(nextScale);
    return;
  }

  // Snap world size to clean steps so big base shapes (barrier 4 x 3 x 0.5)
  // resize in 0.25 units per step like all other objects.
  axes.forEach((a) => {
    const len = box ? box.max[a] - box.min[a] : 1;
    if (len <= 1e-6) {
      nextScale[a] = rawScale[a];
      return;
    }
    const rawSize = rawScale[a] * len;
    let snappedSize = Math.round(rawSize / step) * step;
    if (Math.abs(snappedSize) < step) {
      snappedSize = rawScale[a] < 0 ? -step : step;
    }
    nextScale[a] = cleanNumber(snappedSize / len);
  });

  // Keep the face opposite the handle fixed, using the real box size.
  // (Barriers are 4 x 3 x 0.5, not 1 x 1 x 1.)
  const shift = new THREE.Vector3();
  axes.forEach((a) => {
    const fixedLocal = handleSigns[a] > 0 ? box.min[a] : box.max[a];
    shift[a] = (start.scale[a] - nextScale[a]) * fixedLocal;
  });
  const position = start.position.clone().add(shift.applyQuaternion(start.quaternion));

  // Face snapping needs an axis-aligned root object.
  const isRoot = !(obj.parent && editorObjects.includes(obj.parent));
  const alignedInfo = [];
  let aligned = isRoot;
  if (aligned) {
    axes.forEach((a) => {
      const dir = new THREE.Vector3(a === 'x' ? 1 : 0, a === 'y' ? 1 : 0, a === 'z' ? 1 : 0)
        .applyQuaternion(start.quaternion);
      const comps = ['x', 'y', 'z'].map((w) => Math.abs(dir[w]));
      const wIndex = comps.indexOf(Math.max(...comps));
      if (comps[wIndex] < 0.99) {
        aligned = false;
        return;
      }
      const w = ['x', 'y', 'z'][wIndex];
      alignedInfo.push({ a, w, cs: dir[w] >= 0 ? 1 : -1 });
    });
  }

  if (!aligned) {
    // Clean local coordinates when the object is rotated or attached.
    position.set(
      snapStepValue(position.x, step),
      snapStepValue(position.y, step),
      snapStepValue(position.z, step)
    );
    obj.scale.copy(nextScale);
    obj.position.copy(position);
    return;
  }

  const worldBoxes = getOtherRootBoxes(obj);
  alignedInfo.forEach(({ a, w, cs }) => {
    const bmin = box.min[a];
    const bmax = box.max[a];
    const len0 = bmax - bmin;
    if (len0 <= 1e-6) return;

    // Handle side (+1 or -1) and the face that must stay fixed.
    const h = handleSigns[a];
    const fixedLocal = h > 0 ? bmin : bmax;
    const fixedFace = start.position[w] + cs * start.scale[a] * fixedLocal;
    const rawMovingFace = fixedFace + cs * rawScale[a] * h * len0;

    // If the dragged face is near another object's face, align to it exactly.
    let target = null;
    let bestDist = RESIZE_ALIGN_DISTANCE;
    worldBoxes.forEach((b) => {
      [b.min[w], b.max[w]].forEach((faceValue) => {
        const d = Math.abs(faceValue - rawMovingFace);
        if (d <= bestDist) {
          target = faceValue;
          bestDist = d;
        }
      });
    });

    if (target !== null) {
      let s = (target - fixedFace) / (cs * h * len0);
      const minSize = step / len0;
      if (Math.abs(s) < minSize) {
        // Do not collapse to zero. Keep the drag direction so flips still work.
        s = (rawScale[a] < 0 ? -1 : 1) * minSize;
      }
      nextScale[a] = cleanNumber(s);
      position[w] = cleanNumber(fixedFace - cs * s * fixedLocal);
    }
  });

  obj.scale.copy(nextScale);
  obj.position.copy(position);
}

transformControls.addEventListener('dragging-changed', (event) => {
  orbitControls.enabled = !event.value;
  if (event.value && transformControls.mode === 'scale' && selectedObject) {
    selectedObject.updateWorldMatrix(true, true);
    scaleDragStart = {
      position: selectedObject.position.clone(),
      scale: selectedObject.scale.clone(),
      quaternion: selectedObject.quaternion.clone(),
      axis: transformControls.axis || '',
      box: localBoxOf(selectedObject)
    };
  } else {
    scaleDragStart = null;
    if (!event.value) pushHistory();
  }
});

transformControls.addEventListener('objectChange', () => {
  if (!selectedObject) return;

  if (transformControls.mode === 'scale' && scaleDragStart) {
    applyScaleSnap(selectedObject, transformControls.axis || scaleDragStart.axis);
  }

  if (selectedObject.userData.type === 'barrier') {
    updateBarrierUVs(selectedObject);
  }
  engine.updateObjectLook(selectedObject);
  syncPropertyInputs(selectedObject);
});

function spawnObject(type, recordHistory = true) {
  if (isPlaying) return;
  typeCounters[type] = (typeCounters[type] || 0) + 1;
  const label = type.charAt(0).toUpperCase() + type.slice(1);

  const obj = engine.createObjectMesh(
    {
      id: makeUniqueObjectId(getUsedObjectIds()),
      name: `${label} ${typeCounters[type]}`,
      type,
      script:
        type === 'script'
          ? { mode: 'blocks', js: '', blocks: null, compiled: { defs: '', hats: [] } }
          : undefined,
      color: type === 'light' ? '#fff2cc' : type === 'sign' ? '#f5f0e1' : '#b0b0b0',
      signText: type === 'sign' ? 'SIGN' : undefined,
      signFontSize: type === 'sign' ? 56 : undefined,
      physics: false,
      weight: 10,
      holdable: false,
      material: 'smooth',
      shininess: 0.5,
      position:
        type === 'light'
          ? [0, 2.5, 0]
          : type === 'barrier' || type === 'script'
            ? [0, 1.5, 0]
            : [0, 0.5, 0],
      quaternion: [0, 0, 0, 1],
      scale: [1, 1, 1]
    },
    true
  );

  engine.scene.add(obj);
  editorObjects.push(obj);
  renderSceneTree();
  selectObject(obj);
  if (recordHistory) pushHistory();
}

function copySelected() {
  if (isPlaying || !selectedObject) return;
  clipboardData = { ...serializeObject(selectedObject), attachedTo: undefined };
  updateActionButtons();
}

function pasteClipboard() {
  if (isPlaying || !clipboardData) return;
  const type = clipboardData.type;
  typeCounters[type] = (typeCounters[type] || 0) + 1;
  const label = type.charAt(0).toUpperCase() + type.slice(1);

  const data = {
    ...clipboardData,
    id: makeUniqueObjectId(getUsedObjectIds()),
    name: `${label} ${typeCounters[type]}`,
    position: [
      clipboardData.position[0] + 1,
      clipboardData.position[1],
      clipboardData.position[2]
    ],
    quaternion: [...clipboardData.quaternion],
    scale: [...clipboardData.scale]
  };

  const obj = engine.createObjectMesh(data, true);
  engine.scene.add(obj);
  editorObjects.push(obj);
  clipboardData = { ...data, name: clipboardData.name };

  renderSceneTree();
  selectObject(obj);
  pushHistory();
}

function deleteSelected() {
  if (isPlaying || !selectedObject) return;
  cancelAttachGhost();
  const root = selectedObject;
  const isChild = Boolean(root.parent && editorObjects.includes(root.parent));
  transformControls.detach();
  const toRemove = isChild
    ? [root]
    : editorObjects.filter((o) => o === root || o.parent === root);
  toRemove.forEach((obj) => {
    engine.scene.remove(obj);
    if (obj.userData.signTexture) {
      obj.userData.signTexture.dispose();
    }
    if (obj.userData.scriptTexture) obj.userData.scriptTexture.dispose();
    if (obj.userData._textureMap) obj.userData._textureMap.dispose();
    obj.traverse((child) => {
      if (child.geometry && !child.isSprite) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
  });

  for (let i = editorObjects.length - 1; i >= 0; i--) {
    if (toRemove.includes(editorObjects[i])) editorObjects.splice(i, 1);
  }

  selectedObject = null;
  renderSceneTree();
  renderPropertiesPanel();
  updateActionButtons();
  pushHistory();
}

function selectObject(obj) {
  if (isPlaying) return;
  if (obj && !editorObjects.includes(obj)) obj = null;
  if (obj !== selectedObject) cancelAttachGhost();
  selectedObject = obj;
  if (selectedObject) transformControls.attach(selectedObject);
  else transformControls.detach();
  renderSceneTree();
  renderPropertiesPanel();
  updateActionButtons();
}

function setMode(mode) {
  if (isPlaying) return;
  transformControls.setMode(mode);
  btnTranslate.classList.toggle('active', mode === 'translate');
  btnRotate.classList.toggle('active', mode === 'rotate');
  btnScale.classList.toggle('active', mode === 'scale');
}

function enterGameFromMenu() {
  isMenuOpen = false;
  playtestMenuEl.classList.remove('open');
  playtestHud.style.display = 'block';
  engine.startScripts();
  engine.renderer.domElement.requestPointerLock?.();
  updateSnap();
}

function togglePlaytest() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  if (!isPlaying) {
    cancelAttachGhost();
    if (isScriptEditorOpen()) closeScriptEditor();
    isPlaying = true;
    isMenuOpen = true;
    const sceneData = serializeSceneData();

    savedCameraPos.copy(engine.camera.position);
    savedCameraTarget.copy(orbitControls.target);
    transformControls.detach();
    orbitControls.enabled = false;

    editorObjects.forEach((obj) => (obj.visible = false));

    engine.initPhysicsFromScene(sceneData, false);

    playtestMenuTitleEl.textContent = sceneData.gameName;
    playtestMenuEl.classList.add('open');
    playtestHud.style.display = 'none';

    btnPlaytest.textContent = 'Stop';
    btnPlaytest.classList.add('active');
    btnTranslate.disabled = true;
    btnRotate.disabled = true;
    btnScale.disabled = true;
    gameNameInput.disabled = true;
    bpEnabledEl.disabled = true;
    bpWidthEl.disabled = true;
    bpDepthEl.disabled = true;
  } else {
    if (isScriptEditorOpen()) closeScriptEditor();
    isPlaying = false;
    isMenuOpen = false;
    playtestMenuEl.classList.remove('open');
    engine.stopPlaytest();
    playtestHud.style.display = 'none';

    editorObjects.forEach((obj) => (obj.visible = true));
    engine.camera.position.copy(savedCameraPos);
    orbitControls.target.copy(savedCameraTarget);
    orbitControls.enabled = true;
    if (selectedObject) transformControls.attach(selectedObject);

    btnPlaytest.textContent = 'Playtest';
    btnPlaytest.classList.remove('active');
    btnTranslate.disabled = false;
    btnRotate.disabled = false;
    btnScale.disabled = false;
    gameNameInput.disabled = false;
    bpEnabledEl.disabled = false;
    bpWidthEl.disabled = false;
    bpDepthEl.disabled = false;
  }
  updateSnap();
  updateActionButtons();
}

async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function fetchAsDataUrl(url, fallbackMime = 'application/octet-stream') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  const mime = res.headers.get('content-type')?.split(';')[0] || fallbackMime;
  return blobToDataUrl(new Blob([buf], { type: mime }));
}

function inlineModuleSource(source) {
  return source
    .replace(/^\s*import\s+.*?;?\s*$/gm, '')
    .replace(/\bexport function /g, 'function ')
    .replace(/\bexport class /g, 'class ');
}

async function buildStandaloneHtml() {
  if (isPlaying) return '';

  const origin = window.location.origin;
  const rawEngineSource =
    bundledEngineSource['../engine/engine.js'] ||
    (await fetch(new URL('../engine/engine.js', import.meta.url).href).then((r) => {
      if (!r.ok) throw new Error(`Failed to fetch engine.js: ${r.status}`);
      return r.text();
    }));

  const rawMpSource =
    bundledMpSource['../engine/multiplayer.js'] ||
    (await fetch(new URL('../engine/multiplayer.js', import.meta.url).href).then((r) => {
      if (!r.ok) throw new Error(`Failed to fetch multiplayer.js: ${r.status}`);
      return r.text();
    }));

  const handDataUrl =
    resolvedHandSvg || (await fetchAsDataUrl(`${origin}/asset/hand.svg`, 'image/svg+xml'));

  const skyboxDataUrls = await Promise.all(
    skyFaces.map((face) => {
      const bundled = bundledSkyFaces[`../asset/skybox/${face}`];
      if (bundled) return Promise.resolve(bundled);
      return fetchAsDataUrl(`${origin}/asset/skybox/${face}`, 'image/png');
    })
  );

  const nzIndex = skyFaces.indexOf('nz.png');
  const nzDataUrl = skyboxDataUrls[nzIndex] || '';

  const embeddedEngineCode = inlineModuleSource(rawEngineSource).replace(/<\/script/gi, '<\\/script');
  const embeddedMpCode = inlineModuleSource(rawMpSource).replace(/<\/script/gi, '<\\/script');
  const sceneData = serializeSceneData();
  const sceneJson = JSON.stringify(sceneData).replace(/</g, '\\u003c');
  const typeCountersJson = JSON.stringify(typeCounters).replace(/</g, '\\u003c');
  const skyboxJson = JSON.stringify(skyboxDataUrls).replace(/</g, '\\u003c');
  const gameNameJson = JSON.stringify(sceneData.gameName).replace(/</g, '\\u003c');
  const nzJson = JSON.stringify(nzDataUrl).replace(/</g, '\\u003c');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${sceneData.gameName}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #app { width: 100%; height: 100%; overflow: hidden; background: #000; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13px;
    }
    canvas { display: block; width: 100%; height: 100%; }
    #hud { position: fixed; inset: 0; pointer-events: none; display: none; }
    #crosshair-dot {
      position: absolute; left: 50%; top: 50%; width: 8px; height: 8px;
      transform: translate(-50%, -50%); border-radius: 50%;
      background: #ffffff; mix-blend-mode: difference;
    }
    #hand-icon {
      position: absolute; left: 50%; top: 50%; width: 24px; height: 24px;
      transform: translate(-50%, -50%); display: none;
      mix-blend-mode: difference; filter: invert(1);
    }
    #pickup-prompt {
      position: absolute; left: calc(50% + 18px); top: 50%;
      transform: translateY(-50%); display: none;
      background: transparent; border: none; padding: 0;
      color: #ffffff; font-size: 13px; font-weight: 700; white-space: nowrap;
      mix-blend-mode: difference;
    }
        #say-bubble {
      position: absolute;
      left: 50%;
      bottom: 14%;
      transform: translateX(-50%);
      display: none;
      max-width: 72%;
      padding: 8px 14px;
      background: #ffffff; color: #000000;
      border: 2px solid #888888; border-radius: 8px;
      font-size: 16px; font-weight: 700; text-align: center; white-space: pre-wrap;
      pointer-events: none;
    }
    #main-menu {
      position: fixed; inset: 0; z-index: 20;
      display: flex; align-items: center; justify-content: center;
      overflow: hidden; background-color: #1b2230;
    }
    #main-menu-bg {
      position: absolute; inset: 0;
      background-size: 100% 200%; background-position: center top; background-repeat: no-repeat;
      z-index: 0;
    }
    #main-menu-body {
      position: relative; z-index: 1;
      display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 14px;
      padding: 28px 34px;
      background: rgba(24, 24, 24, 0.522);
      border-radius: 24px;
      color: #ffffff; text-align: center;
    }
    #main-menu-title { font-size: 30px; font-weight: 700; letter-spacing: 0.4px; }
    #main-menu-actions {
      display: flex; flex-direction: column;
      align-items: center; gap: 5px;
    }
    #main-menu-actions button {
      width: 350px; height: 36px; padding: 0 12px;
      background: #ffffff; color: #222222;
      border: 2px solid #888888; border-radius: 5px;
      font-size: 13px; font-weight: 600; cursor: pointer;
    }
    #main-menu-actions input {
      box-sizing: border-box; width: 350px;
      padding: 4px 6px; background: #ffffff;
      border: 2px solid #888888; border-radius: 5px;
      font-size: 13px; font-family: 'Courier New', Courier, monospace;
      color: #222222; outline: none;
    }
    #exp-status {
      color: #e2e8f0; font-size: 11px; font-weight: 600; text-transform: uppercase;
    }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://esm.sh/three@0.170.0",
        "cannon-es": "https://esm.sh/cannon-es@0.20.0"
      }
    }
  </script>
</head>
<body>
  <div id="app"></div>
  <div id="main-menu">
    <div id="main-menu-bg"></div>
    <div id="main-menu-body">
      <div id="main-menu-title"></div>
      <div id="main-menu-actions">
        <button id="exp-single">Singleplayer</button>
        <input id="exp-room" type="text" inputmode="numeric" maxlength="6" placeholder="Room code" />
        <button id="exp-join">Join</button>
        <button id="exp-host">Host</button>
      </div>
      <div id="exp-status">Offline</div>
    </div>
  </div>
  <div id="hud">
    <div id="crosshair-dot"></div>
    <img id="hand-icon" src="${handDataUrl}" alt="" />
    <span id="pickup-prompt">E to pickup</span>
    <div id="say-bubble"></div>
  </div>
  <script type="module">
    import * as THREE from 'three';
    import * as CANNON from 'cannon-es';
    import { Peer } from 'https://esm.sh/peerjs@1.5.5?bundle';

    ${embeddedEngineCode}
    ${embeddedMpCode}

    const SCENE_DATA = ${sceneJson};
    const TYPE_COUNTERS = ${typeCountersJson};
    const SKYBOX_URLS = ${skyboxJson};
    const GAME_NAME = ${gameNameJson};
    const NZ_URL = ${nzJson};

    const app = document.getElementById('app');
    const menuEl = document.getElementById('main-menu');
    const menuBg = document.getElementById('main-menu-bg');
    const hudEl = document.getElementById('hud');
    const dot = document.getElementById('crosshair-dot');
    const hand = document.getElementById('hand-icon');
    const prompt = document.getElementById('pickup-prompt');
    const sayBubble = document.getElementById('say-bubble');

    document.title = GAME_NAME;
    document.getElementById('main-menu-title').textContent = GAME_NAME;
    if (NZ_URL) menuBg.style.backgroundImage = 'url("' + NZ_URL + '")';

    const engine = new GameEngine(app, ({ text, showHand }) => {
      hand.style.display = showHand ? 'block' : 'none';
      dot.style.display = showHand ? 'none' : 'block';
      if (text) {
        prompt.textContent = text;
        prompt.style.display = 'inline-block';
      } else {
        prompt.style.display = 'none';
      }
    }, { urls: SKYBOX_URLS });

    engine.onSay = (text) => {
      if (text) {
        sayBubble.textContent = text;
        sayBubble.style.display = 'block';
      } else {
        sayBubble.style.display = 'none';
      }
    };

    engine.loadStandaloneScene(SCENE_DATA);

    const statusEl = document.getElementById('exp-status');
    const roomInput = document.getElementById('exp-room');
    const mp = new RoomMultiplayer(engine, (s) => { statusEl.textContent = s; });

    let started = false;
    function startGame() {
      started = true;
      menuEl.style.display = 'none';
      hudEl.style.display = 'block';
      engine.startScripts();
      engine.renderer.domElement.requestPointerLock?.();
    }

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
      engine.renderer.domElement.requestPointerLock?.();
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
  </script>
</body>
</html>`;

  return html;
}

async function exportStandaloneHtml() {
  if (isPlaying) return;
  const html = await buildStandaloneHtml();
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'game.html';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderSceneTree() {
  sceneTreeEl.innerHTML = '';
  const addItem = (obj, isChild) => {
    const li = document.createElement('li');
    li.className =
      'tree-item' +
      (isChild ? ' tree-child' : '') +
      (obj === selectedObject ? ' selected' : '');
    const nameSpan = document.createElement('span');
    nameSpan.textContent = obj.name;
    li.appendChild(nameSpan);
    li.addEventListener('click', () => selectObject(obj));
    sceneTreeEl.appendChild(li);
  };
  editorObjects.forEach((obj) => {
    if (obj.parent && editorObjects.includes(obj.parent)) return;
    addItem(obj, false);
    getAttachedChildren(obj).forEach((child) => addItem(child, true));
  });
}

function renderPropertiesPanel() {
  if (!selectedObject) {
    propertiesPanel.innerHTML = '<div class="empty-state">Select an object to edit its properties.</div>';
    return;
  }

  const obj = selectedObject;
  const isLight = obj.userData.type === 'light';
  const isBarrier = obj.userData.type === 'barrier';
  const isSign = obj.userData.type === 'sign';
  const isScript = obj.userData.type === 'script';
  const canPickMaterial = !isLight && !isBarrier && !isSign && !isScript;
  const materialVal = obj.userData.material || 'smooth';
  const shininessVal =
    typeof obj.userData.shininess === 'number' ? obj.userData.shininess : 0.5;
  const colorTarget = isLight ? obj.userData.light.color : obj.material?.color;
  const hexColor = isSign
    ? obj.userData.signColor
    : colorTarget
      ? '#' + colorTarget.getHexString()
      : '#b0b0b0';
  const weightVal = typeof obj.userData.weight === 'number' && obj.userData.weight > 0 ? obj.userData.weight : 10;
  const fontSizeVal =
    typeof obj.userData.signFontSize === 'number' && obj.userData.signFontSize > 0
      ? obj.userData.signFontSize
      : 56;
  const texData = obj.userData.texture && obj.userData.texture.src ? obj.userData.texture : null;
  const texMode =
    texData && texData.mode === 'tile'
      ? 'tile'
      : texData && texData.mode === 'fit'
        ? 'fit'
        : 'stretch';
  const texTile = texData && Number(texData.tileSize) > 0 ? texData.tileSize : 1;
  const attachChildren = getAttachedChildren(obj);
  const parentObj = obj.parent && editorObjects.includes(obj.parent) ? obj.parent : null;

  propertiesPanel.innerHTML = `
    <div class="prop-group">
      <label>ID</label>
      <input type="text" id="prop-id" value="${escapeHtml(obj.userData.id || '')}" />
      <span class="empty-state" id="prop-id-error"></span>
    </div>
    <div class="prop-group">
      <label>Name</label>
      <input type="text" id="prop-name" value="${escapeHtml(obj.name)}" />
    </div>
    ${isScript ? `
    <div class="prop-group">
      <label>Script</label>
      <button type="button" id="btn-edit-script">Edit Script</button>
    </div>` : ''}
    ${isSign ? `
    <div class="prop-group">
      <label>Sign Text</label>
      <textarea id="prop-sign-text">${obj.userData.signText}</textarea>
    </div>
    <div class="prop-group">
      <label>Font Size</label>
      <input type="number" id="prop-font-size" min="8" max="240" step="2" value="${fontSizeVal}" />
    </div>` : ''}
    ${!isScript ? `
    <div class="prop-group">
      <label>Color</label>
      <input type="color" id="prop-color" value="${hexColor}" />
    </div>` : ''}
    ${canPickMaterial ? `
    <div class="prop-group">
      <label>Material</label>
      <select id="prop-material">
        <option value="smooth" ${materialVal === 'smooth' ? 'selected' : ''}>Smooth</option>
        <option value="bricks" ${materialVal === 'bricks' ? 'selected' : ''}>Bricks</option>
        <option value="grass" ${materialVal === 'grass' ? 'selected' : ''}>Grass</option>
        <option value="dots" ${materialVal === 'dots' ? 'selected' : ''}>Dots (Baseplate)</option>
      </select>
    </div>
    <div class="prop-group">
      <label>Texture</label>
      <input type="file" id="prop-texture-file" accept="image/*" />
      ${
        texData
          ? `
      <div class="attach-row"><span>Custom texture</span><button type="button" id="btn-remove-texture">Remove</button></div>
      <label>Texture Mode</label>
      <select id="prop-texture-mode">
        <option value="stretch" ${texMode === 'stretch' ? 'selected' : ''}>Stretch</option>
        <option value="tile" ${texMode === 'tile' ? 'selected' : ''}>Tile</option>
        <option value="fit" ${texMode === 'fit' ? 'selected' : ''}>Fit</option>
      </select>
      <div id="prop-texture-tile-group" style="display: ${texMode === 'tile' ? 'flex' : 'none'}; flex-direction: column; gap: 5px; margin-top: 6px;">
        <label>Tile Distance</label>
        <input type="number" id="prop-texture-tile" min="0.05" step="0.05" value="${texTile}" />
      </div>`
          : '<span class="empty-state">No texture</span>'
      }
    </div>` : ''}
    ${!isLight && !isScript ? `
    <div class="prop-group">
      <label>Shininess <span id="prop-shininess-value">${round(shininessVal)}</span></label>
      <input type="range" id="prop-shininess" min="0" max="1" step="0.05" value="${shininessVal}" />
    </div>` : ''}
    ${!isLight && !isBarrier && !isScript ? `
    <div class="prop-group">
      <label>Physics</label>
      <label class="checkbox-row">
        <input type="checkbox" id="prop-physics" ${obj.userData.physics ? 'checked' : ''} />
        <span>Physics?</span>
      </label>
    </div>
    ${obj.userData.physics ? `
    <div class="prop-group" id="prop-weight-group">
      <label>Weight (pounds)</label>
      <input type="number" id="prop-weight" min="0.1" step="1" value="${weightVal}" />
    </div>` : ''}` : ''}
    ${!isLight && !isScript ? `
    <div class="prop-group">
      <label>Holdable</label>
      <label class="checkbox-row">
        <input type="checkbox" id="prop-holdable" ${obj.userData.holdable ? 'checked' : ''} />
        <span>Holdable?</span>
      </label>
    </div>` : ''}
    ${parentObj ? `
    <div class="prop-group">
      <label>Attached To</label>
      <div class="attach-row"><span>${parentObj.name}</span><button type="button" id="btn-detach-self">Detach</button></div>
    </div>` : `
    <div class="prop-group">
      <label>Attached Objects (${attachChildren.length})</label>
      ${
        attachChildren.length
          ? attachChildren
              .map(
                (c, idx) =>
                  `<div class="attach-row"><span>${c.name}</span><button type="button" data-detach="${idx}">Detach</button></div>`
              )
              .join('')
          : '<span class="empty-state">None</span>'
      }
      <button type="button" id="btn-attach-object">${ghostAttach ? 'Move cursor onto a face... (Esc to cancel)' : 'Attach Object'}</button>
    </div>`}
    <div class="prop-group">
      <label>Position</label>
      <div class="vec3-row">
        <div><span>X</span><input type="number" step="0.25" id="pos-x" /></div>
        <div><span>Y</span><input type="number" step="0.25" id="pos-y" /></div>
        <div><span>Z</span><input type="number" step="0.25" id="pos-z" /></div>
      </div>
    </div>
    <div class="prop-group">
      <label>Rotation (deg)</label>
      <div class="vec3-row">
        <div><span>X</span><input type="number" step="15" id="rot-x" /></div>
        <div><span>Y</span><input type="number" step="15" id="rot-y" /></div>
        <div><span>Z</span><input type="number" step="15" id="rot-z" /></div>
      </div>
    </div>
    <div class="prop-group">
      <label>Scale</label>
      <div class="vec3-row">
        <div><span>X</span><input type="number" step="0.25" id="scl-x" /></div>
        <div><span>Y</span><input type="number" step="0.25" id="scl-y" /></div>
        <div><span>Z</span><input type="number" step="0.25" id="scl-z" /></div>
      </div>
    </div>
  `;

  syncPropertyInputs(obj);

  const idInput = document.getElementById('prop-id');
  const idErrorEl = document.getElementById('prop-id-error');
  if (idInput) {
    idInput.addEventListener('input', () => {
      const val = idInput.value.trim();
      if (!val) {
        idErrorEl.textContent = 'ID cannot be empty.';
        return;
      }
      if (getUsedObjectIds(obj).has(val)) {
        idErrorEl.textContent = 'This ID is already used.';
        return;
      }
      idErrorEl.textContent = '';
      obj.userData.id = val;
    });
    idInput.addEventListener('change', () => {
      const val = idInput.value.trim();
      const problem = !val
        ? 'ID cannot be empty.'
        : getUsedObjectIds(obj).has(val)
          ? 'This ID is already used.'
          : '';
      if (problem) {
        idErrorEl.textContent = '';
        idInput.value = obj.userData.id || '';
        return;
      }
      obj.userData.id = val;
      idInput.value = val;
      pushHistory();
    });
  }

  document.getElementById('prop-name').addEventListener('input', (e) => {
    obj.name = e.target.value;
    renderSceneTree();
  });
  document.getElementById('prop-name').addEventListener('change', pushHistory);

  const editScriptBtn = document.getElementById('btn-edit-script');
  if (editScriptBtn) {
    editScriptBtn.addEventListener('click', () => openScriptEditorFor(obj));
  }

  const signTextEl = document.getElementById('prop-sign-text');
  if (signTextEl) {
    signTextEl.addEventListener('input', (e) => {
      updateSignTexture(obj, e.target.value, obj.userData.signColor, obj.userData.signFontSize);
    });
    signTextEl.addEventListener('change', pushHistory);
  }

  const fontSizeEl = document.getElementById('prop-font-size');
  if (fontSizeEl) {
    fontSizeEl.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val) && val > 0) {
        updateSignTexture(obj, obj.userData.signText, obj.userData.signColor, val);
      }
    });
    fontSizeEl.addEventListener('change', pushHistory);
  }

  const colorEl = document.getElementById('prop-color');
  if (colorEl) {
    colorEl.addEventListener('input', (e) => {
      if (isLight) obj.userData.light.color.set(e.target.value);
      else if (isSign) updateSignTexture(obj, obj.userData.signText, e.target.value, obj.userData.signFontSize);
      else if (obj.material?.color) obj.material.color.set(e.target.value);
    });
    colorEl.addEventListener('change', pushHistory);
  }

  const materialEl = document.getElementById('prop-material');
  if (materialEl) {
    materialEl.addEventListener('change', (e) => {
      obj.userData.material = e.target.value;
      engine.updateObjectLook(obj);
      pushHistory();
    });
  }

  const textureFileEl = document.getElementById('prop-texture-file');
  if (textureFileEl) {
    textureFileEl.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || !obj.material || Array.isArray(obj.material)) return;
      try {
        const src = await blobToDataUrl(file);
        if (selectedObject !== obj) return;
        const prev = obj.userData.texture || {};
        obj.userData.texture = {
          src,
          mode: prev.mode === 'tile' || prev.mode === 'fit' ? prev.mode : 'stretch',
          tileSize: Number(prev.tileSize) > 0 ? prev.tileSize : 1
        };
        if (obj.material.color) obj.material.color.set('#ffffff');
        engine.updateObjectLook(obj);
        renderPropertiesPanel();
        pushHistory();
      } catch (err) {
        console.warn('Could not read texture image:', err);
      }
    });
  }

  const removeTextureBtn = document.getElementById('btn-remove-texture');
  if (removeTextureBtn) {
    removeTextureBtn.addEventListener('click', () => {
      obj.userData.texture = null;
      engine.updateObjectLook(obj);
      renderPropertiesPanel();
      pushHistory();
    });
  }

  const textureModeEl = document.getElementById('prop-texture-mode');
  if (textureModeEl) {
    textureModeEl.addEventListener('change', (e) => {
      if (!obj.userData.texture) return;
      obj.userData.texture.mode = e.target.value;
      engine.updateObjectLook(obj);
      const tileGroup = document.getElementById('prop-texture-tile-group');
      if (tileGroup) tileGroup.style.display = e.target.value === 'tile' ? 'flex' : 'none';
      pushHistory();
    });
  }

  const textureTileEl = document.getElementById('prop-texture-tile');
  if (textureTileEl) {
    textureTileEl.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!obj.userData.texture || Number.isNaN(val) || val <= 0) return;
      obj.userData.texture.tileSize = val;
      engine.updateObjectLook(obj);
    });
    textureTileEl.addEventListener('change', pushHistory);
  }

  const shininessEl = document.getElementById('prop-shininess');
  if (shininessEl) {
    shininessEl.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (Number.isNaN(val)) return;
      obj.userData.shininess = val;
      engine.updateObjectLook(obj);
      const label = document.getElementById('prop-shininess-value');
      if (label) label.textContent = round(val);
    });
    shininessEl.addEventListener('change', pushHistory);
  }

  const physCheckbox = document.getElementById('prop-physics');
  if (physCheckbox) {
    physCheckbox.addEventListener('change', (e) => {
      obj.userData.physics = e.target.checked;
      renderPropertiesPanel();
      pushHistory();
    });
  }

  const weightInput = document.getElementById('prop-weight');
  if (weightInput) {
    weightInput.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val) && val > 0) {
        obj.userData.weight = val;
      }
    });
    weightInput.addEventListener('change', pushHistory);
  }

  const holdCheckbox = document.getElementById('prop-holdable');
  if (holdCheckbox) {
    holdCheckbox.addEventListener('change', (e) => {
      obj.userData.holdable = e.target.checked;
      pushHistory();
    });
  }

  const attachBtn = document.getElementById('btn-attach-object');
  if (attachBtn) {
    attachBtn.addEventListener('click', () => {
      if (ghostAttach) cancelAttachGhost();
      else beginAttachGhost();
    });
  }
  const detachSelfBtn = document.getElementById('btn-detach-self');
  if (detachSelfBtn) {
    detachSelfBtn.addEventListener('click', () => detachEditorObject(obj));
  }
  propertiesPanel.querySelectorAll('[data-detach]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const child = attachChildren[Number(btn.dataset.detach)];
      if (child) detachEditorObject(child);
    });
  });

  ['x', 'y', 'z'].forEach((axis) => {
    const posInput = document.getElementById(`pos-${axis}`);
    posInput.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val)) obj.position[axis] = val;
    });
    posInput.addEventListener('change', pushHistory);

    const rotInput = document.getElementById(`rot-${axis}`);
    rotInput.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val)) obj.rotation[axis] = THREE.MathUtils.degToRad(val);
    });
    rotInput.addEventListener('change', pushHistory);

    const sclInput = document.getElementById(`scl-${axis}`);
    sclInput.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val)) {
        obj.scale[axis] = val;
        if (obj.userData.type === 'barrier') updateBarrierUVs(obj);
        engine.updateObjectLook(obj);
      }
    });
    sclInput.addEventListener('change', pushHistory);
  });
}

function syncPropertyInputs(obj) {
  const posX = document.getElementById('pos-x');
  if (!posX) return;

  posX.value = round(obj.position.x);
  document.getElementById('pos-y').value = round(obj.position.y);
  document.getElementById('pos-z').value = round(obj.position.z);

  document.getElementById('rot-x').value = round(THREE.MathUtils.radToDeg(obj.rotation.x));
  document.getElementById('rot-y').value = round(THREE.MathUtils.radToDeg(obj.rotation.y));
  document.getElementById('rot-z').value = round(THREE.MathUtils.radToDeg(obj.rotation.z));

  document.getElementById('scl-x').value = round(obj.scale.x);
  document.getElementById('scl-y').value = round(obj.scale.y);
  document.getElementById('scl-z').value = round(obj.scale.z);
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}

function syncBaseplate() {
  const enabled = bpEnabledEl.checked;
  const w = Math.max(1, parseFloat(bpWidthEl.value) || 20);
  const d = Math.max(1, parseFloat(bpDepthEl.value) || 20);
  engine.updateBaseplate(enabled, w, d);
}
gameNameInput.addEventListener('change', pushHistory);
bpEnabledEl.addEventListener('change', () => {
  syncBaseplate();
  pushHistory();
});
bpWidthEl.addEventListener('input', syncBaseplate);
bpWidthEl.addEventListener('change', pushHistory);
bpDepthEl.addEventListener('input', syncBaseplate);
bpDepthEl.addEventListener('change', pushHistory);

document.querySelectorAll('#spawner-list button').forEach((btn) => {
  btn.addEventListener('click', () => spawnObject(btn.dataset.spawn));
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

engine.renderer.domElement.addEventListener('pointerdown', (e) => {
  if (isPlaying && !isMenuOpen) {
    engine.handlePrimaryClick();
    engine.renderer.domElement.requestPointerLock?.();
    return;
  }
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

engine.renderer.domElement.addEventListener('pointerup', (e) => {
  if (isPlaying) return;
  if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 4) return;
  if (transformControls.dragging) return;

  if (ghostAttach) {
    updateAttachGhost(e.clientX, e.clientY);
    if (ghostAttach.target) commitAttachGhost();
    return;
  }

  const rect = engine.renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, engine.camera);
  const hits = raycaster.intersectObjects(editorObjects, true);
  let hitObj = null;
  if (hits.length > 0) {
    hitObj = hits[0].object;
    while (hitObj && !editorObjects.includes(hitObj)) {
      hitObj = hitObj.parent;
    }
    if (!editorObjects.includes(hitObj)) hitObj = null;
  }
  selectObject(hitObj);
});

engine.renderer.domElement.addEventListener('dblclick', (e) => {
  if (isPlaying || ghostAttach) return;
  const rect = engine.renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, engine.camera);
  const hits = raycaster.intersectObjects(editorObjects, true);
  let hitObj = null;
  if (hits.length > 0) {
    hitObj = hits[0].object;
    while (hitObj && !editorObjects.includes(hitObj)) hitObj = hitObj.parent;
    if (!editorObjects.includes(hitObj)) hitObj = null;
  }
  const root = hitObj ? getEditorRoot(hitObj) : null;
  if (root && root.userData.type === 'script') {
    openScriptEditorFor(root);
  }
});

engine.renderer.domElement.addEventListener('pointermove', (e) => {
  if (isPlaying || !ghostAttach) return;
  updateAttachGhost(e.clientX, e.clientY);
});

window.addEventListener('mousemove', (e) => {
  if (isPlaying && !isMenuOpen) engine.handleMouseMove(e.movementX, e.movementY);
});

btnPlaytest.addEventListener('click', togglePlaytest);
menuSingleplayerBtn.addEventListener('click', enterGameFromMenu);
menuHostBtn.addEventListener('click', () => {
  mp.hostRoom(menuRoomCodeInput.value);
  menuRoomCodeInput.value = mp.roomCode;
  roomCodeInput.value = mp.roomCode;
  updateActionButtons();
  enterGameFromMenu();
});
menuJoinBtn.addEventListener('click', () => {
  const code = normalizeRoomCode(menuRoomCodeInput.value);
  menuRoomCodeInput.value = code;
  roomCodeInput.value = code;
  mp.joinRoom(code);
  updateActionButtons();
  enterGameFromMenu();
});

btnTranslate.addEventListener('click', () => setMode('translate'));
btnRotate.addEventListener('click', () => setMode('rotate'));
btnScale.addEventListener('click', () => setMode('scale'));
btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);
btnCopy.addEventListener('click', copySelected);
btnPaste.addEventListener('click', pasteClipboard);
btnDelete.addEventListener('click', deleteSelected);
btnExportHtml.addEventListener('click', () => {
  exportStandaloneHtml().catch((err) => {
    console.error('Export failed:', err);
  });
});

function saveProjectFile() {
  if (isPlaying) return;
  const payload = {
    format: 'cbz-project',
    version: 1,
    scene: serializeSceneData(),
    typeCounters: { ...typeCounters }
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const baseName = (getGameName() || 'project').replace(/[^a-zA-Z0-9_-]+/g, '_');
  a.href = url;
  a.download = `${baseName}.cbz`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function loadProjectFile(file) {
  if (isPlaying || !file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const scene = parsed && parsed.scene ? parsed.scene : parsed;
      if (!scene || !Array.isArray(scene.objects)) throw new Error('Not a valid project file.');
      scene.baseplate = scene.baseplate || { enabled: true, width: 20, depth: 20 };
      cancelAttachGhost();
      restoreSnapshot(
        JSON.stringify({
          scene,
          typeCounters: (parsed && parsed.typeCounters) || {},
          selectedIndex: -1
        })
      );
      loadedGameId = null;
      undoStack.length = 0;
      redoStack.length = 0;
      pushHistory();
      updateActionButtons();
    } catch (err) {
      alert('Could not load project: ' + err.message);
    }
  };
  reader.onerror = () => alert('Could not read the file.');
  reader.readAsText(file);
}

async function apiRequest(url, options = {}) {
  const opts = { ...options, headers: { Accept: 'application/json', ...(options.headers || {}) } };
  if (opts.body !== undefined) opts.headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(url, opts);
  } catch {
    throw new Error('Cannot reach the server. Run npm start and open the Studio from that server.');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) throw new Error(data && data.error ? data.error : `Request failed (${res.status}).`);
  return data;
}

function setAuthMode(mode) {
  authMode = mode;
  authErrorEl.textContent = '';
  authPasswordEl.value = '';
  if (mode === 'register') {
    authTitleEl.textContent = 'Register';
    authSubmitEl.textContent = 'Register';
    authPasswordEl.autocomplete = 'new-password';
    authSwitchEl.textContent = 'Already have an account? Login';
  } else {
    authTitleEl.textContent = 'Login';
    authSubmitEl.textContent = 'Login';
    authPasswordEl.autocomplete = 'current-password';
    authSwitchEl.textContent = 'Need an account? Register';
  }
}

function openAuthModal(mode) {
  if (currentUser) return;
  setAuthMode(mode);
  authModalEl.classList.add('open');
  setTimeout(() => authUsernameEl.focus(), 0);
}

function closeAuthModal() {
  authModalEl.classList.remove('open');
}

function renderAuthButtons() {
  if (currentUser) {
    btnLogin.textContent = 'Logout';
    btnRegister.style.display = 'none';
  } else {
    btnLogin.textContent = 'Login';
    btnRegister.style.display = '';
  }
}

function renderMyGamesMessage(text) {
  myGamesListEl.innerHTML = '';
  const span = document.createElement('span');
  span.className = 'server-empty';
  span.textContent = text;
  myGamesListEl.appendChild(span);
}

function readFileAsDataUrlIcon(file, width, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const aspect = 16 / 10;
      const outW = width;
      const outH = Math.round(width / aspect);
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0b4a47';
      ctx.fillRect(0, 0, outW, outH);
      const srcAspect = img.naturalWidth / img.naturalHeight;
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (srcAspect > aspect) {
        sw = sh * aspect;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = sw / aspect;
        sy = (img.naturalHeight - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read this image.'));
    };
    img.src = url;
  });
}

function dataUrlSize(dataUrl) {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return 0;
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4);
}

async function resizeAndCompressIcon(file) {
  const maxBytes = 400 * 1024;
  let width = 640;
  let quality = 0.8;
  let dataUrl = await readFileAsDataUrlIcon(file, width, quality);
  while (dataUrlSize(dataUrl) > maxBytes && quality > 0.35) {
    quality = Math.max(0.35, quality - 0.1);
    dataUrl = await readFileAsDataUrlIcon(file, width, quality);
  }
  while (dataUrlSize(dataUrl) > maxBytes && width > 200) {
    width = Math.round(width / 2);
    dataUrl = await readFileAsDataUrlIcon(file, width, quality);
  }
  if (dataUrlSize(dataUrl) > maxBytes) throw new Error('The icon image is too large.');
  return dataUrl;
}

function chooseGameIcon(game) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp,image/gif';
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    studioAuthStatus.textContent = `Updating icon for "${game.title}"...`;
    try {
      const icon = await resizeAndCompressIcon(file);
      await apiRequest(`/api/games/${encodeURIComponent(game.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ icon })
      });
      studioAuthStatus.textContent = `Icon updated for "${game.title}"`;
      await loadMyGames();
    } catch (err) {
      studioAuthStatus.textContent = 'Icon update failed: ' + err.message;
    }
  });
  input.click();
}

function renderMyGames() {
  myGamesListEl.innerHTML = '';
  if (!myGames.length) {
    renderMyGamesMessage('No uploaded games yet. Click Upload Game to publish this scene.');
    return;
  }
  myGames.forEach((game) => {
    const row = document.createElement('div');
    row.className = 'my-game-row';
    const name = document.createElement('span');
    name.textContent = game.title;
    name.title = game.hasProject ? game.title : `${game.title} (no project data)`;
    const iconBtn = document.createElement('button');
    iconBtn.type = 'button';
    iconBtn.textContent = 'Icon';
    iconBtn.title = 'Choose and resize a game icon';
    iconBtn.addEventListener('click', () => {
      chooseGameIcon(game);
    });
    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.textContent = 'Load';
    loadBtn.disabled = isPlaying || !game.hasProject;
    loadBtn.title = game.hasProject ? 'Load this game into the editor' : 'This game has no project data';
    loadBtn.addEventListener('click', () => {
      loadServerGame(game.id);
    });
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.textContent = 'Delete';
    deleteBtn.title = 'Delete this game from the server';
    deleteBtn.addEventListener('click', () => {
      deleteServerGame(game);
    });
    row.append(name, iconBtn, loadBtn, deleteBtn);
    myGamesListEl.appendChild(row);
  });
}

async function deleteServerGame(game) {
  if (isPlaying) return;
  if (!confirm(`Delete "${game.title}"? This cannot be undone.`)) return;
  studioAuthStatus.textContent = `Deleting "${game.title}"...`;
  try {
    await apiRequest(`/api/games/${encodeURIComponent(game.id)}`, { method: 'DELETE' });
    if (loadedGameId === game.id) loadedGameId = null;
    studioAuthStatus.textContent = `Deleted "${game.title}"`;
    await loadMyGames();
  } catch (err) {
    studioAuthStatus.textContent = 'Delete failed: ' + err.message;
  }
}

async function loadMyGames() {
  if (!currentUser) {
    myGames = [];
    renderMyGamesMessage('Login or add a user to upload and load your games.');
    return;
  }
  renderMyGamesMessage('Loading your games...');
  try {
    const data = await apiRequest('/api/me/games');
    myGames = data.games || [];
    renderMyGames();
  } catch (err) {
    myGames = [];
    renderMyGamesMessage(err.message);
  }
}

async function refreshSession() {
  try {
    const data = await apiRequest('/api/me');
    currentUser = data.user || null;
    studioAuthStatus.textContent = currentUser ? `User: ${currentUser.username}` : 'Not logged in';
  } catch (err) {
    currentUser = null;
    studioAuthStatus.textContent = err.message;
  }
  renderAuthButtons();
  updateActionButtons();
  await loadMyGames();
}

async function loadServerGame(id) {
  if (isPlaying || !currentUser) return;
  studioAuthStatus.textContent = 'Loading game...';
  try {
    const data = await apiRequest(`/api/games/${encodeURIComponent(id)}/project`);
    const scene = data.scene;
    if (!scene || !Array.isArray(scene.objects)) throw new Error('The game has no project data.');
    scene.baseplate = scene.baseplate || { enabled: true, width: 20, depth: 20 };
    cancelAttachGhost();
    restoreSnapshot(
      JSON.stringify({
        scene,
        typeCounters: data.typeCounters || {},
        selectedIndex: -1
      })
    );
    loadedGameId = data.game.id;
    undoStack.length = 0;
    redoStack.length = 0;
    pushHistory();
    updateActionButtons();
    studioAuthStatus.textContent = `Loaded "${data.game.title}"`;
  } catch (err) {
    studioAuthStatus.textContent = 'Load failed: ' + err.message;
  }
}

async function publishGameToServer() {
  if (isPlaying) return;
  if (!currentUser) {
    openAuthModal('login');
    return;
  }
  const updating = Boolean(loadedGameId);
  const oldLabel = btnPublishGame.textContent;
  btnPublishGame.disabled = true;
  btnPublishGame.textContent = 'Uploading...';
  studioAuthStatus.textContent = updating ? 'Saving game...' : 'Uploading game...';
  try {
    const cbz = JSON.stringify({
      format: 'cbz-project',
      version: 1,
      scene: serializeSceneData(),
      typeCounters: { ...typeCounters }
    });
    const payload = {
      title: getGameName(),
      description: '',
      category: 'newest',
      cbz
    };
    const data = updating
      ? await apiRequest(`/api/games/${encodeURIComponent(loadedGameId)}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        })
      : await apiRequest('/api/games', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
    loadedGameId = data.game.id;
    studioAuthStatus.textContent = `${updating ? 'Updated' : 'Uploaded'} "${data.game.title}"`;
    await loadMyGames();
  } catch (err) {
    studioAuthStatus.textContent = 'Upload failed: ' + err.message;
  } finally {
    btnPublishGame.textContent = oldLabel;
    updateActionButtons();
  }
}

btnLogin.addEventListener('click', async () => {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }
  try {
    await apiRequest('/api/logout', { method: 'POST' });
    currentUser = null;
    loadedGameId = null;
    studioAuthStatus.textContent = 'Logged out';
    await refreshSession();
    studioAuthStatus.textContent = 'Logged out';
  } catch (err) {
    studioAuthStatus.textContent = err.message;
  }
});
btnRegister.addEventListener('click', () => openAuthModal('register'));
btnPublishGame.addEventListener('click', publishGameToServer);
btnMyGames.addEventListener('click', loadMyGames);
authSwitchEl.addEventListener('click', () => setAuthMode(authMode === 'login' ? 'register' : 'login'));
authCloseEl.addEventListener('click', closeAuthModal);
authModalEl.addEventListener('mousedown', (e) => {
  if (e.target === authModalEl) closeAuthModal();
});
authFormEl.addEventListener('submit', async (e) => {
  e.preventDefault();
  authErrorEl.textContent = '';
  authSubmitEl.disabled = true;
  try {
    const endpoint = authMode === 'register' ? '/api/register' : '/api/login';
    const data = await apiRequest(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        username: authUsernameEl.value.trim(),
        password: authPasswordEl.value
      })
    });
    currentUser = data.user;
    authPasswordEl.value = '';
    closeAuthModal();
    await refreshSession();
    studioAuthStatus.textContent =
      authMode === 'register'
        ? `User added: ${currentUser.username}`
        : `Logged in as ${currentUser.username}`;
  } catch (err) {
    authErrorEl.textContent = err.message;
  } finally {
    authSubmitEl.disabled = false;
  }
});

btnSaveProject.addEventListener('click', saveProjectFile);
btnLoadProject.addEventListener('click', () => projectFileInput.click());
projectFileInput.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  loadProjectFile(file);
  projectFileInput.value = '';
});

btnHostRoom.addEventListener('click', () => {
  mp.hostRoom(roomCodeInput.value);
  roomCodeInput.value = mp.roomCode;
  menuRoomCodeInput.value = mp.roomCode;
  updateActionButtons();
});
btnJoinRoom.addEventListener('click', () => {
  const code = normalizeRoomCode(roomCodeInput.value);
  roomCodeInput.value = code;
  menuRoomCodeInput.value = code;
  mp.joinRoom(code);
  updateActionButtons();
});
btnLeaveRoom.addEventListener('click', () => {
  mp.disconnect();
  updateActionButtons();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && authModalEl.classList.contains('open')) {
    closeAuthModal();
    return;
  }
  if (isScriptEditorOpen()) return;

  if (isPlaying) {
    if (isMenuOpen || document.activeElement === roomCodeInput || document.activeElement === menuRoomCodeInput) {
      return;
    }
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) engine.notifyScriptKey(e.code);
    if (e.code === 'KeyE' && !e.repeat) {
      engine.toggleHold();
      return;
    }
    engine.keysPressed.add(e.code);
    return;
  }

  if (e.key === 'Shift') {
    shiftHeld = true;
    updateSnap();
  }
  const tag = document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  const key = e.key.toLowerCase();
  if (key === 'escape' && ghostAttach) {
    cancelAttachGhost();
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z' && e.shiftKey) {
      e.preventDefault();
      redo();
      return;
    }
    if (key === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (key === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (key === 'c') {
      e.preventDefault();
      copySelected();
      return;
    }
    if (key === 'v') {
      e.preventDefault();
      pasteClipboard();
      return;
    }
  }

  switch (key) {
    case 'w': setMode('translate'); break;
    case 'e': setMode('rotate'); break;
    case 'r': setMode('scale'); break;
    case 'delete':
    case 'backspace': deleteSelected(); break;
  }
});

window.addEventListener('keyup', (e) => {
  engine.keysPressed.delete(e.code);
  if (isPlaying) return;
  if (e.key === 'Shift') {
    shiftHeld = false;
    updateSnap();
  }
});

window.addEventListener('resize', () => engine.resize());

spawnObject('box', false);
pushHistory();
refreshSession();

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  if (isPlaying && !isMenuOpen && !isBlocklyOpen) {
    engine.step(dt);
  }
  if (isPlaying) {
    mp.update(now, dt);
  } else {
    orbitControls.update();
  }
  engine.render();
}
animate(performance.now());