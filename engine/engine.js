// /engine/engine.js
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const STUD_SPACING = 0.25;
const BARRIER_BASE_W = 4;
const BARRIER_BASE_H = 3;
const BARRIER_BASE_D = 0.5;
const BARRIER_UV_DENSITY = 0.75;
const PICKUP_MAX_DISTANCE = 5.5;
const HOLD_DISTANCE = 2.0;
const HOLD_MAX_EXTENT = 0.9;
const LBS_TO_KG = 0.45359237;

function createStudTexture(width, depth, anisotropy) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#9b999c';
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = '#878588';
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(
    Math.max(1, Math.floor(width / STUD_SPACING)),
    Math.max(1, Math.floor(depth / STUD_SPACING))
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createBrickTexture(anisotropy) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f7f1e8';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const brickH = size / rows;
  const brickW = size / 2;
  const gap = 2;
  const shades = ['#ffb3a1', '#ffc2b0', '#f8a794', '#ffb9a8'];
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : -brickW / 2;
    for (let x = offset; x < size; x += brickW) {
      const color = shades[(r * 2 + Math.round((x - offset) / brickW)) % shades.length];
      ctx.fillStyle = color;
      ctx.fillRect(x + gap / 2, r * brickH + gap / 2, brickW - gap, brickH - gap);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = anisotropy;
  return tex;
}

function createGrassTexture(anisotropy) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#c8f7b2';
  ctx.fillRect(0, 0, size, size);

  const colors = ['#b0ee98', '#dcffcc', '#9fe484', '#c2f5ab'];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 4 + rand() * 8;
    const dx = (rand() - 0.5) * 4;
    const color = colors[i % colors.length];
    const lineWidth = 1 + rand() * 1.5;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        ctx.moveTo(x + ox * size, y + oy * size);
        ctx.lineTo(x + dx + ox * size, y - len + oy * size);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = anisotropy;
  return tex;
}

function createDotsTexture(anisotropy) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f0eef0';
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = '#d0ced2';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = anisotropy;
  return tex;
}

function attachWorldTiling(mat) {
  if (mat.userData.cbTilingAttached) return;
  mat.userData.cbTilingAttached = true;
  mat.onBeforeCompile = (shader) => {
    const p = mat.userData.cbParams || (mat.userData.cbParams = {});
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vCbWorldPos;\nvarying vec3 vCbWorldNormal;\nvarying vec3 vCbLocalPos;\nvarying vec3 vCbLocalNormal;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCbWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCbWorldNormal = normalize(mat3(modelMatrix) * objectNormal);\nvCbLocalPos = position;\nvCbLocalNormal = normalize(objectNormal);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vCbWorldPos;\nvarying vec3 vCbWorldNormal;\nvarying vec3 vCbLocalPos;\nvarying vec3 vCbLocalNormal;\nuniform mat3 mapTransform;\nuniform float cbWorldTiling;\nuniform float cbTexFit;\nuniform float cbFitAspect;\nuniform vec3 cbObjScale;'
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  if (cbTexFit > 0.5) {
    vec3 cbLN = abs(normalize(vCbLocalNormal));
    vec3 cbLW = pow(cbLN, vec3(6.0));
    cbLW /= max(cbLW.x + cbLW.y + cbLW.z, 1e-5);
    vec3 cbSC = max(abs(cbObjScale), vec3(0.001));
    vec2 cbUVX = vec2(vCbLocalPos.z, vCbLocalPos.y) + 0.5;
    vec2 cbUVY = vec2(vCbLocalPos.x, vCbLocalPos.z) + 0.5;
    vec2 cbUVZ = vec2(vCbLocalPos.x, vCbLocalPos.y) + 0.5;
    float cbF = (cbSC.z / cbSC.y) / max(cbFitAspect, 0.001);
    if (cbF > 1.0) cbUVX.x = (cbUVX.x - 0.5) * cbF + 0.5;
    else cbUVX.y = (cbUVX.y - 0.5) / max(cbF, 0.001) + 0.5;
    cbF = (cbSC.x / cbSC.z) / max(cbFitAspect, 0.001);
    if (cbF > 1.0) cbUVY.x = (cbUVY.x - 0.5) * cbF + 0.5;
    else cbUVY.y = (cbUVY.y - 0.5) / max(cbF, 0.001) + 0.5;
    cbF = (cbSC.x / cbSC.y) / max(cbFitAspect, 0.001);
    if (cbF > 1.0) cbUVZ.x = (cbUVZ.x - 0.5) * cbF + 0.5;
    else cbUVZ.y = (cbUVZ.y - 0.5) / max(cbF, 0.001) + 0.5;
    vec2 cbInX = step(vec2(0.0), cbUVX) * step(cbUVX, vec2(1.0));
    vec2 cbInY = step(vec2(0.0), cbUVY) * step(cbUVY, vec2(1.0));
    vec2 cbInZ = step(vec2(0.0), cbUVZ) * step(cbUVZ, vec2(1.0));
    float cbVX = cbInX.x * cbInX.y;
    float cbVY = cbInY.x * cbInY.y;
    float cbVZ = cbInZ.x * cbInZ.y;
    float cbTotal = cbLW.x * cbVX + cbLW.y * cbVY + cbLW.z * cbVZ;
    if (cbTotal > 0.001) {
      vec4 cbSum =
        texture2D(map, clamp(cbUVX, 0.0, 1.0)) * cbLW.x * cbVX +
        texture2D(map, clamp(cbUVY, 0.0, 1.0)) * cbLW.y * cbVY +
        texture2D(map, clamp(cbUVZ, 0.0, 1.0)) * cbLW.z * cbVZ;
      diffuseColor *= cbSum / cbTotal;
    }
  } else if (cbWorldTiling > 0.5) {
    vec3 cbN = abs(normalize(vCbWorldNormal));
    vec3 cbW = pow(cbN, vec3(6.0));
    cbW /= max(cbW.x + cbW.y + cbW.z, 1e-5);
    vec4 cbX = texture2D(map, (mapTransform * vec3(vCbWorldPos.zy, 1.0)).xy);
    vec4 cbY = texture2D(map, (mapTransform * vec3(vCbWorldPos.xz, 1.0)).xy);
    vec4 cbZ = texture2D(map, (mapTransform * vec3(vCbWorldPos.xy, 1.0)).xy);
    diffuseColor *= cbX * cbW.x + cbY * cbW.y + cbZ * cbW.z;
  } else {
    diffuseColor *= texture2D(map, vMapUv);
  }
#endif`
      );
    shader.uniforms.cbWorldTiling = { value: p.worldTiling ? 1 : 0 };
    shader.uniforms.cbTexFit = { value: p.fit ? 1 : 0 };
    shader.uniforms.cbFitAspect = { value: p.aspect || 1 };
    shader.uniforms.cbObjScale = {
      value: new THREE.Vector3(
        p.scale ? p.scale[0] : 1,
        p.scale ? p.scale[1] : 1,
        p.scale ? p.scale[2] : 1
      )
    };
    mat.userData._cbUniforms = shader.uniforms;
  };
  mat.needsUpdate = true;
}

function updateMaterialParams(mat, params) {
  if (!mat || Array.isArray(mat)) return;
  const wasAttached = Boolean(mat.userData.cbTilingAttached);
  attachWorldTiling(mat);
  const p = mat.userData.cbParams || (mat.userData.cbParams = {});
  if ('worldTiling' in params) p.worldTiling = params.worldTiling ? 1 : 0;
  if ('fit' in params) p.fit = params.fit ? 1 : 0;
  if ('aspect' in params) p.aspect = Number(params.aspect) || 1;
  if ('scale' in params && Array.isArray(params.scale)) p.scale = params.scale;
  const u = mat.userData._cbUniforms;
  if (u) {
    u.cbWorldTiling.value = p.worldTiling ? 1 : 0;
    u.cbTexFit.value = p.fit ? 1 : 0;
    u.cbFitAspect.value = p.aspect || 1;
    if (p.scale) u.cbObjScale.value.set(p.scale[0], p.scale[1], p.scale[2]);
  }
  if (!wasAttached) mat.needsUpdate = true;
}

function createBarrierTexture(anisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#e01b24';
  const period = 64;
  const bar = 24;

  for (let x = -size; x < size * 2; x += period) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + bar, 0);
    ctx.lineTo(x + bar + size, size);
    ctx.lineTo(x + size, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = anisotropy;
  return tex;
}

function createPlayerFaceTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(0, 0, size, size);

  // With CapsuleGeometry(0.38, 0.9, 6, 12):
  // - u = 0.5 is the front (-Z).
  // - The cylinder band (y -0.45..0.45) is canvas y 246..266.
  // - The top dome (head, y 0.45..0.83) is canvas y 0..246.
  // The dome stretches canvas y a lot, so eyes are drawn tall to look round.
  // Eye center at canvas y 190 is world y about 0.62 (upper dome).
  const eyeY = 190;
  const drawEye = (cx) => {
    ctx.beginPath();
    ctx.ellipse(cx, eyeY, 15, 22, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, eyeY + 2, 7, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#111111';
    ctx.fill();
  };
  drawEye(236);
  drawEye(276);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createScriptBillboardTexture(anisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#222222';
  ctx.font = '700 112px "Courier New", Courier, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('</>', size / 2, size / 2 + 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return { tex, canvas };
}

function createSayBubbleTexture(text, anisotropy) {
  const scale = 2;
  const fontSize = 40 * scale;
  const pad = 20 * scale;
  const border = 4;
  const maxTextWidth = 420 * scale;
  const font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  measureCtx.font = font;

  const rawLines = String(text == null ? '' : text).split('\n');
  const lines = [];
  for (const raw of rawLines) {
    const words = raw.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const attempt = line ? line + ' ' + word : word;
      if (measureCtx.measureText(attempt).width <= maxTextWidth || !line) {
        line = attempt;
      } else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }

  let maxLineWidth = 0;
  lines.forEach((line) => {
    maxLineWidth = Math.max(maxLineWidth, measureCtx.measureText(line).width);
  });
  const lineHeight = Math.round(fontSize * 1.25);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(4 * pad + Math.ceil(maxLineWidth), 180);
  canvas.height = Math.max(2 * pad + lines.length * lineHeight, 110);
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const r = 16 * scale;
  const inset = border / 2;
  ctx.beginPath();
  ctx.moveTo(inset + r, inset);
  ctx.arcTo(w - inset, inset, w - inset, h - inset, r);
  ctx.arcTo(w - inset, h - inset, inset, h - inset, r);
  ctx.arcTo(inset, h - inset, inset, inset, r);
  ctx.arcTo(inset, inset, w - inset, inset, r);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = border;
  ctx.strokeStyle = '#888888';
  ctx.stroke();

  ctx.font = font;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const startY = h / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => ctx.fillText(line, w / 2, startY + i * lineHeight));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, canvas };
}

let objectIdCounter = 0;
export function generateObjectId() {
  objectIdCounter = (objectIdCounter + 1) % 1679616;
  const rand = Math.floor(Math.random() * 1679616)
    .toString(36)
    .padStart(4, '0');
  return `obj_${Date.now().toString(36)}_${objectIdCounter.toString(36)}${rand}`;
}

function createStopError() {
  const err = new Error('Script stopped');
  err.__scriptStop = true;
  return err;
}

class ScriptRuntime {
  constructor(engine, entries) {
    this.engine = engine;
    this.active = false;
    this.contexts = [];
    this.api = {
      wait: (ms) => this.wait(ms),
      broadcast: (message) => this.broadcast(message),
      say: (text, seconds, target) =>
        this.engine.say(text, seconds, target && target.__entry ? target.__entry : null),
      getObjectById: (id) => this.getObjectById(id),
      createObject: (type, x, y, z, color) => this.createObject(type, x, y, z, color)
    };
    entries.forEach((entry) => {
      if (entry && entry.obj && entry.obj.userData.type === 'script') {
        this.addScript(entry);
      }
    });
  }

  requireActive() {
    if (!this.active) throw createStopError();
  }

  makeObjectHandle(targetEntry) {
    const runtime = this;
    const hasTarget = Boolean(targetEntry && targetEntry.obj);
    const call = (fn) => (...args) => {
      runtime.requireActive();
      if (!hasTarget) return undefined;
      return fn(...args);
    };
    return {
      __entry: hasTarget ? targetEntry : null,
      get id() {
        runtime.requireActive();
        return hasTarget ? targetEntry.obj.userData.id || '' : '';
      },
      get name() {
        runtime.requireActive();
        return hasTarget ? targetEntry.obj.name || '' : '';
      },
      get x() {
        runtime.requireActive();
        return hasTarget ? runtime.engine.getEntryPosition(targetEntry).x : 0;
      },
      get y() {
        runtime.requireActive();
        return hasTarget ? runtime.engine.getEntryPosition(targetEntry).y : 0;
      },
      get z() {
        runtime.requireActive();
        return hasTarget ? runtime.engine.getEntryPosition(targetEntry).z : 0;
      },
      getPosition: () => {
        runtime.requireActive();
        return hasTarget
          ? runtime.engine.getEntryPosition(targetEntry)
          : { x: 0, y: 0, z: 0 };
      },
      setPosition: call((x, y, z) => runtime.engine.setEntryPosition(targetEntry, x, y, z)),
      move: call((dx, dy, dz) => runtime.engine.moveEntry(targetEntry, dx, dy, dz)),
      turn: call((deg) => runtime.engine.turnEntry(targetEntry, deg)),
      setId: call((value) => {
        const id = value == null ? '' : String(value).trim();
        if (id) targetEntry.obj.userData.id = id;
      }),
      setName: call((value) => {
        targetEntry.obj.name = value == null ? '' : String(value);
      }),
      setColor: call((color) => runtime.engine.setEntryColor(targetEntry, color)),
      setMaterial: call((material) => runtime.engine.setEntryMaterial(targetEntry, material)),
      setShininess: call((value) => runtime.engine.setEntryShininess(targetEntry, value)),
      setPhysics: call((value) => runtime.engine.setEntryPhysics(targetEntry, Boolean(value))),
      setWeight: call((value) => runtime.engine.setEntryWeight(targetEntry, value)),
      setHoldable: call((value) => runtime.engine.setEntryHoldable(targetEntry, Boolean(value))),
      setScale: call((x, y, z) => runtime.engine.setEntryScale(targetEntry, x, y, z)),
      setRotation: call((x, y, z) => runtime.engine.setEntryRotation(targetEntry, x, y, z)),
      setSignText: call((text) => runtime.engine.setEntrySignText(targetEntry, text)),
      setFontSize: call((value) => runtime.engine.setEntryFontSize(targetEntry, value)),
      setTexture: call((src, mode, tile) => runtime.engine.setEntryTexture(targetEntry, src, mode, tile)),
      setTextureMode: call((mode) => runtime.engine.setEntryTextureMode(targetEntry, mode)),
      setTileDistance: call((value) => runtime.engine.setEntryTileDistance(targetEntry, value)),
      clearTexture: call(() => runtime.engine.clearEntryTexture(targetEntry)),
      attachTo: call((other) => {
        const otherEntry = other && other.__entry ? other.__entry : null;
        if (otherEntry) runtime.engine.attachEntry(targetEntry, otherEntry);
      }),
      detach: call(() => runtime.engine.detachEntry(targetEntry))
    };
  }

  getObjectById(id) {
    const key = id == null ? '' : String(id).trim();
    if (!key) return this.makeObjectHandle(null);
    const entry = this.engine.findEntryById ? this.engine.findEntryById(key) : null;
    return this.makeObjectHandle(entry || null);
  }

  createObject(type, x, y, z, color) {
    this.requireActive();
    const entry = this.engine.spawnRuntimeObject(type, x, y, z, { color });
    return this.makeObjectHandle(entry || null);
  }

  buildHats(compiled, handle) {
    if (compiled && compiled.mode === 'js' && typeof compiled.js === 'string') {
      return this.buildJsHats(compiled.js, handle);
    }
    const defs = compiled && typeof compiled.defs === 'string' ? compiled.defs : '';
    const list = compiled && Array.isArray(compiled.hats) ? compiled.hats : [];
    const hatSrc = list
      .map((hat) => {
        const kind = hat && typeof hat.kind === 'string' ? hat.kind : 'clicked';
        const key = hat && typeof hat.key === 'string' ? hat.key : '';
        const message = hat && typeof hat.message === 'string' ? hat.message : '';
        const target = hat && typeof hat.target === 'string' ? hat.target : 'global';
        const targetId = hat && typeof hat.targetId === 'string' ? hat.targetId : '';
        const code = hat && typeof hat.code === 'string' ? hat.code : '';
        return `{ kind: ${JSON.stringify(kind)}, key: ${JSON.stringify(key)}, message: ${JSON.stringify(message)}, target: ${JSON.stringify(target)}, targetId: ${JSON.stringify(targetId)}, fn: async function() {\n${code}\n} }`;
      })
      .join(',\n');
    const src = `${defs}\nreturn [\n${hatSrc}\n];`;
    const factory = new Function('object', 'api', src);
    const result = factory(handle, this.api);
    return Array.isArray(result) ? result : [];
  }

  buildJsHats(source, handle) {
    const hats = [];
    const normTarget = (target) => (target === 'attached' || target === 'id' ? target : 'global');
    const cleanId = (value) => (value == null ? '' : String(value).trim());
    const onStart = (fn) => {
      if (typeof fn === 'function') {
        hats.push({ kind: 'start', key: '', message: '', target: 'global', targetId: '', fn });
      }
    };
    const onClicked = (fn, target, targetId) => {
      if (typeof fn === 'function') {
        hats.push({
          kind: 'clicked',
          key: '',
          message: '',
          target: normTarget(target),
          targetId: cleanId(targetId),
          fn
        });
      }
    };
    const onKey = (key, fn, target, targetId) => {
      if (typeof fn === 'function') {
        hats.push({
          kind: 'key',
          key: key == null || key === '' ? 'Space' : String(key),
          message: '',
          target: normTarget(target),
          targetId: cleanId(targetId),
          fn
        });
      }
    };
    const onReceive = (message, fn) => {
      if (typeof fn === 'function') {
        hats.push({
          kind: 'receive',
          key: '',
          message: message == null ? '' : String(message),
          target: 'global',
          targetId: '',
          fn
        });
      }
    };
    const factory = new Function(
      'object',
      'api',
      'onStart',
      'onClicked',
      'onKey',
      'onReceive',
      source
    );
    factory(handle, this.api, onStart, onClicked, onKey, onReceive);
    return hats;
  }

  addScript(entry) {
    const obj = entry.obj;
    const script = obj.userData.script || {};
    const compiled = script.compiled || { defs: '', hats: [] };
    const targetEntry = entry.parent || entry;
    const handle = this.makeObjectHandle(targetEntry);
    let hats = [];
    try {
      hats = this.buildHats(compiled, handle);
    } catch (err) {
      console.warn(`Script build failed for "${obj.name || 'Script'}":`, err);
    }
    const context = { entry, obj, targetEntry, handle, hats };
    this.contexts.push(context);
    return context;
  }

  reloadScript(obj) {
    const entry = this.engine.physicsEntries.find((e) => e.obj === obj);
    if (!entry) return null;
    const idx = this.contexts.findIndex((c) => c.obj === obj);
    if (idx >= 0) this.contexts.splice(idx, 1);
    return this.addScript(entry);
  }

  wait(ms) {
    return new Promise((resolve, reject) => {
      if (!this.active) {
        reject(createStopError());
        return;
      }
      const delay = Math.max(0, Number(ms) || 0);
      setTimeout(() => {
        if (!this.active) reject(createStopError());
        else resolve();
      }, delay);
    });
  }

  async runHat(hat) {
    if (!this.active) return;
    try {
      await hat.fn();
    } catch (err) {
      if (!(err && err.__scriptStop)) {
        console.warn('Script error:', err);
      }
    }
  }

  triggerOnContext(context, kind, payload) {
    if (!this.active) return;
    context.hats.forEach((hat) => {
      if (!hat || hat.kind !== kind) return;
      if (kind === 'key' && String(hat.key) !== String(payload)) return;
      if (kind === 'receive' && String(hat.message) !== String(payload)) return;
      this.runHat(hat);
    });
  }

  findContext(entryOrObj) {
    if (!entryOrObj) return null;
    const obj = entryOrObj.obj ? entryOrObj.obj : entryOrObj;
    return this.contexts.find((c) => c.obj === obj || c.entry === entryOrObj) || null;
  }

  triggerScript(entryOrObj, kind, payload) {
    const context = this.findContext(entryOrObj);
    if (context) this.triggerOnContext(context, kind, payload);
  }

  entryMatchesId(entry, targetId) {
    const id = targetId == null ? '' : String(targetId).trim();
    if (!id) return false;
    let cur = entry;
    while (cur) {
      if (cur.obj && cur.obj.userData && String(cur.obj.userData.id || '') === id) return true;
      cur = cur.parent;
    }
    return false;
  }

  isEntryOrChild(entry, target) {
    if (!entry || !target) return false;
    let cur = entry;
    while (cur) {
      if (cur === target) return true;
      cur = cur.parent;
    }
    return false;
  }

  triggerClicked(hitEntry) {
    if (!this.active) return;
    this.contexts.forEach((context) => {
      context.hats.forEach((hat) => {
        if (!hat || hat.kind !== 'clicked') return;
        const target = hat.target || 'global';
        let ok = false;
        if (target === 'global') ok = true;
        else if (target === 'attached') ok = this.isEntryOrChild(hitEntry, context.targetEntry);
        else if (target === 'id') ok = this.entryMatchesId(hitEntry, hat.targetId);
        if (ok) this.runHat(hat);
      });
    });
  }

  triggerKey(code) {
    if (!this.active) return;
    const heldRoot = this.engine.heldEntry || null;
    this.contexts.forEach((context) => {
      context.hats.forEach((hat) => {
        if (!hat || hat.kind !== 'key' || String(hat.key) !== String(code)) return;
        const target = hat.target || 'global';
        let ok = false;
        if (target === 'global') ok = true;
        else if (target === 'attached') {
          ok = Boolean(heldRoot) && this.engine.getRootEntry(context.targetEntry) === heldRoot;
        } else if (target === 'id') {
          const id = hat.targetId == null ? '' : String(hat.targetId).trim();
          if (id && heldRoot) {
            const targetEntry = this.engine.findEntryById(id);
            ok = Boolean(targetEntry) && this.engine.getRootEntry(targetEntry) === heldRoot;
          }
        }
        if (ok) this.runHat(hat);
      });
    });
  }

  runAllHats(entryOrObj) {
    const context = this.findContext(entryOrObj);
    if (!context || !this.active) return;
    context.hats.forEach((hat) => this.runHat(hat));
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.contexts.forEach((context) => this.triggerOnContext(context, 'start'));
  }

  stop() {
    this.active = false;
    this.contexts = [];
  }

  handleKey(code) {
    this.triggerKey(code);
  }

  broadcast(message) {
    if (!this.active) return;
    const msg = message == null ? '' : String(message);
    this.contexts.forEach((context) => this.triggerOnContext(context, 'receive', msg));
  }
}

function createSignCanvasTexture(text, bgColor, fontSize, anisotropy) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  drawSignCanvas(ctx, size, text, bgColor, fontSize);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return { tex, canvas, ctx };
}

function drawSignCanvas(ctx, size, text, bgColor, fontSize) {
  const bg = bgColor || '#f5f0e1';
  const resolvedFontSize =
    typeof fontSize === 'number' && fontSize > 0 ? fontSize : 56;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const c = new THREE.Color(bg);
  const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  ctx.fillStyle = lum > 0.5 ? '#1a1a1a' : '#f5f5f5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = String(text || '').split('\n');
  ctx.font = `700 ${resolvedFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

  const lineHeight = resolvedFontSize * 1.25;
  const startY = size / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, size / 2, startY + i * lineHeight, size - 48);
  });
}

export function updateSignTexture(mesh, text, bgColor, fontSize) {
  if (!mesh || mesh.userData.type !== 'sign') return;
  const { signCtx, signCanvas, signTexture } = mesh.userData;
  const nextFontSize =
    typeof fontSize === 'number' && fontSize > 0
      ? fontSize
      : mesh.userData.signFontSize || 56;

  mesh.userData.signText = text;
  mesh.userData.signColor = bgColor;
  mesh.userData.signFontSize = nextFontSize;
  drawSignCanvas(signCtx, signCanvas.width, text, bgColor, nextFontSize);
  signTexture.needsUpdate = true;
}

export function updateBarrierUVs(mesh) {
  if (!mesh || mesh.userData.type !== 'barrier') return;
  const w = BARRIER_BASE_W * Math.abs(mesh.scale.x) * BARRIER_UV_DENSITY;
  const h = BARRIER_BASE_H * Math.abs(mesh.scale.y) * BARRIER_UV_DENSITY;
  const d = BARRIER_BASE_D * Math.abs(mesh.scale.z) * BARRIER_UV_DENSITY;

  const uv = mesh.geometry.attributes.uv;
  const faceScales = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h]
  ];

  for (let face = 0; face < 6; face++) {
    const [su, sv] = faceScales[face];
    const base = face * 4;
    uv.setXY(base + 0, 0, sv);
    uv.setXY(base + 1, su, sv);
    uv.setXY(base + 2, 0, 0);
    uv.setXY(base + 3, su, 0);
  }
  uv.needsUpdate = true;
}

export function createRightTriangleSlopeGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, -0.5);
  shape.lineTo(0.5, -0.5);
  shape.lineTo(-0.5, 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geo.translate(0, 0, -0.5);
  geo.computeVertexNormals();
  return geo;
}

export function createEquilateralTriangleGeometry() {
  const h = Math.sqrt(3) / 2;
  const shape = new THREE.Shape();
  shape.moveTo(0, h * (2 / 3));
  shape.lineTo(-0.5, -h * (1 / 3));
  shape.lineTo(0.5, -h * (1 / 3));
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geo.translate(0, 0, -0.5);
  geo.computeVertexNormals();
  return geo;
}

function createPrismConvexPolyhedron(points2D, sx, sy, sz) {
  const halfZ = 0.5 * sz;
  const vertices = [];
  points2D.forEach(([x, y]) => vertices.push(new CANNON.Vec3(x * sx, y * sy, -halfZ)));
  points2D.forEach(([x, y]) => vertices.push(new CANNON.Vec3(x * sx, y * sy, halfZ)));

  const faces = [
    [0, 2, 1],
    [3, 4, 5],
    [0, 1, 4, 3],
    [1, 2, 5, 4],
    [2, 0, 3, 5]
  ];
  return new CANNON.ConvexPolyhedron({ vertices, faces });
}

export class GameEngine {
  constructor(container, onPromptChange = null, skyboxConfig = '') {
    this.container = container;
    this.onPromptChange = onPromptChange;
    this.scene = new THREE.Scene();

    const cubeTextureLoader = new THREE.CubeTextureLoader();
    let skyboxTexture;
    if (skyboxConfig && typeof skyboxConfig === 'object' && Array.isArray(skyboxConfig.urls)) {
      skyboxTexture = cubeTextureLoader.load(skyboxConfig.urls);
    } else {
      const assetBaseUrl = String(skyboxConfig || '').replace(/\/$/, '');
      cubeTextureLoader.setPath(
        assetBaseUrl ? `${assetBaseUrl}/asset/skybox/` : '../asset/skybox/'
      );
      skyboxTexture = cubeTextureLoader.load([
        'px.png',
        'nx.png',
        'py.png',
        'ny.png',
        'pz.png',
        'nz.png'
      ]);
    }
    skyboxTexture.colorSpace = THREE.SRGBColorSpace;
    skyboxTexture.generateMipmaps = true;
    skyboxTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.scene.background = skyboxTexture;
    this.scene.environment = skyboxTexture;

    this.camera = new THREE.PerspectiveCamera(
      60,
      container.clientWidth / container.clientHeight,
      0.1,
      1000
    );
    this.camera.position.set(6, 5, 6);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const hemiLight = new THREE.HemisphereLight(0xdbe9ff, 0x6e6c6f, 0.75);
    hemiLight.position.set(0, 20, 0);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    this.sunLight.position.set(12, 18, 10);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 80;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.baseplateEnabled = true;
    this.baseplateWidth = 20;
    this.baseplateDepth = 20;
    this.studTexture = createStudTexture(this.baseplateWidth, this.baseplateDepth, this.maxAniso);

    const baseplateTopMat = new THREE.MeshStandardMaterial({
      map: this.studTexture,
      roughness: 0.85,
      metalness: 0.0,
      envMapIntensity: 0.4,
      side: THREE.FrontSide
    });
    const baseplateSideMat = new THREE.MeshStandardMaterial({
      color: 0x878588,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.3,
      side: THREE.FrontSide
    });
    this.baseplate = new THREE.Mesh(
      new THREE.BoxGeometry(this.baseplateWidth, 0.5, this.baseplateDepth),
      [
        baseplateSideMat,
        baseplateSideMat,
        baseplateTopMat,
        baseplateSideMat,
        baseplateSideMat,
        baseplateSideMat
      ]
    );
    this.baseplate.position.set(0, -0.25, 0);
    this.baseplate.receiveShadow = true;
    this.baseplate.name = 'Baseplate';
    this.scene.add(this.baseplate);

    this.materialTextures = {
      bricks: createBrickTexture(this.maxAniso),
      grass: createGrassTexture(this.maxAniso),
      dots: createDotsTexture(this.maxAniso)
    };

    this.barrierMaterial = new THREE.MeshStandardMaterial({
      map: createBarrierTexture(this.maxAniso),
      roughness: 0.65,
      metalness: 0.05,
      envMapIntensity: 0.5,
      transparent: true,
      alphaTest: 0.1,
      side: THREE.FrontSide
    });

    this.runtimeObjects = [];
    this.isPlaying = false;
    this.world = null;
    this.physicsEntries = [];
    this.playerMaterial = new CANNON.Material('player');
    this.worldMaterial = new CANNON.Material('world');
    this.playerBody = null;
    this.playerShadowMesh = null;
    this.yaw = 0;
    this.pitch = 0;
    this.isGrounded = false;
    this.keysPressed = new Set();

    this.raycaster = new THREE.Raycaster();
    this.remotePlayers = new Map();
    this.hoveredEntry = null;
    this.heldEntry = null;
    this.hoveredRemotePlayerId = null;
    this.heldRemotePlayerId = null;
    this.carriedByOther = false;
    this.onCarryStart = null;
    this.onCarryEnd = null;
    this.heldOriginalScale = null;
    this.heldOriginalMass = 1;
    this.heldOriginalCollisionResponse = true;
    this.lastPromptText = '';
    this.lastCanPickup = false;

    this.walkSpeed = 5.5;
    this.sprintSpeed = 9.0;
    this.jumpSpeed = 9.5;

    this.scriptRuntime = null;
    this.onSay = null;
    this._sayTimer = null;
    this._sayBubble = null;
    this.textureLoader = null;
  }

  say(text, seconds = 2.5, targetEntry = null) {
    if (this._sayTimer) {
      clearTimeout(this._sayTimer);
      this._sayTimer = null;
    }
    this._clearSayBubble();
    const msg = text == null ? '' : String(text);
    if (!msg) {
      this.onSay?.(null);
      return;
    }
    const entry = targetEntry && targetEntry.obj ? targetEntry : null;
    if (entry) {
      this.onSay?.(null);
      this._showSayBubble(msg, entry);
    } else {
      this.onSay?.(msg);
    }
    const delay = Math.max(0.2, Number(seconds) || 2.5) * 1000;
    this._sayTimer = setTimeout(() => {
      this._sayTimer = null;
      this._clearSayBubble();
      this.onSay?.(null);
    }, delay);
  }

  _showSayBubble(text, entry) {
    const { tex, canvas } = createSayBubbleTexture(text, this.maxAniso);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 999;
    const worldWidth = canvas.width * 0.0032;
    const worldHeight = canvas.height * 0.0032;
    sprite.scale.set(worldWidth, worldHeight, 1);
    this.scene.add(sprite);
    this._sayBubble = {
      sprite,
      tex,
      entry,
      worldHeight
    };
    this._updateSayBubblePosition();
  }

  _updateSayBubblePosition() {
    const bubble = this._sayBubble;
    if (!bubble || !bubble.sprite) return;
    const entry = bubble.entry;
    if (!entry || !entry.obj) return;
    const root = entry.obj;
    root.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    root.traverse((child) => {
      if (!child.visible) return;
      if (!child.isMesh && !child.isSprite) return;
      if (!child.geometry) return;
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
      if (!child.geometry.boundingBox) return;
      const childBox = child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld);
      box.union(childBox);
    });
    if (box.isEmpty()) {
      const p = root.getWorldPosition(new THREE.Vector3());
      const sy = Math.abs(root.scale ? root.scale.y : 1) || 1;
      bubble.sprite.position.set(
        p.x,
        p.y + sy * 0.5 + bubble.worldHeight / 2 + 0.12,
        p.z
      );
      return;
    }
    const center = box.getCenter(new THREE.Vector3());
    bubble.sprite.position.set(
      center.x,
      box.max.y + bubble.worldHeight / 2 + 0.12,
      center.z
    );
  }

  _clearSayBubble() {
    const bubble = this._sayBubble;
    if (!bubble) return;
    this._sayBubble = null;
    if (bubble.sprite) {
      this.scene.remove(bubble.sprite);
      if (bubble.sprite.material) bubble.sprite.material.dispose();
    }
    if (bubble.tex) bubble.tex.dispose();
  }

  startScripts() {
    this.scriptRuntime?.start();
  }

  notifyScriptKey(code) {
    this.scriptRuntime?.handleKey(code);
  }

  findEntryById(id) {
    const key = id == null ? '' : String(id).trim();
    if (!key) return null;
    return (
      this.physicsEntries.find(
        (entry) => entry && entry.obj && String(entry.obj.userData.id || '') === key
      ) || null
    );
  }

  setEntryColor(entry, color) {
    if (!entry || !entry.obj) return;
    const hex = typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : null;
    if (!hex) return;
    const obj = entry.obj;
    if (obj.userData.type === 'light') {
      obj.userData.light?.color.set(hex);
      return;
    }
    if (obj.userData.type === 'sign') {
      updateSignTexture(obj, obj.userData.signText, hex, obj.userData.signFontSize);
      return;
    }
    if (obj.material && !Array.isArray(obj.material) && obj.material.color) {
      obj.material.color.set(hex);
    }
  }

  setEntryMaterial(entry, material) {
    if (!entry || !entry.obj) return;
    if (!['smooth', 'bricks', 'grass', 'dots'].includes(material)) return;
    const obj = entry.obj;
    if (['light', 'script', 'sign', 'barrier'].includes(obj.userData.type)) return;
    obj.userData.material = material;
    this.updateObjectLook(obj);
  }

  setEntryShininess(entry, value) {
    if (!entry || !entry.obj) return;
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    entry.obj.userData.shininess = Math.min(1, Math.max(0, n));
    this.updateObjectLook(entry.obj);
  }

  setEntryPhysics(entry, enabled) {
    if (!entry || !entry.obj) return;
    const obj = entry.obj;
    if (['light', 'script', 'barrier'].includes(obj.userData.type)) return;
    obj.userData.physics = Boolean(enabled);
    entry.isDynamic = Boolean(enabled);
    const weight =
      typeof obj.userData.weight === 'number' && obj.userData.weight > 0
        ? obj.userData.weight
        : 10;
    entry.baseMass = entry.isDynamic ? Math.max(0.01, weight * LBS_TO_KG) : 0;
    const root = this.getRootEntry(entry);
    if (root && root.body) this.rebuildGroupBody(root);
  }

  setEntryWeight(entry, value) {
    if (!entry || !entry.obj) return;
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return;
    const obj = entry.obj;
    obj.userData.weight = n;
    if (entry.isDynamic) entry.baseMass = Math.max(0.01, n * LBS_TO_KG);
    const root = this.getRootEntry(entry);
    if (root && root.body) this.rebuildGroupBody(root);
  }

  setEntryHoldable(entry, enabled) {
    if (!entry || !entry.obj) return;
    if (['light', 'script'].includes(entry.obj.userData.type)) return;
    entry.obj.userData.holdable = Boolean(enabled);
    entry.holdable = Boolean(enabled);
  }

  setEntryScale(entry, x, y, z) {
    if (!entry || !entry.obj) return;
    const obj = entry.obj;
    const nx = Number(x);
    const ny = Number(y);
    const nz = Number(z);
    obj.scale.set(
      Number.isFinite(nx) ? nx : obj.scale.x,
      Number.isFinite(ny) ? ny : obj.scale.y,
      Number.isFinite(nz) ? nz : obj.scale.z
    );
    if (obj.userData.type === 'barrier') updateBarrierUVs(obj);
    this.updateObjectLook(obj);
    const root = this.getRootEntry(entry);
    if (root && root.body) this.rebuildGroupBody(root);
  }

  setEntryRotation(entry, xDeg, yDeg, zDeg) {
    if (!entry || !entry.obj) return;
    const obj = entry.obj;
    const rx = Number(xDeg) || 0;
    const ry = Number(yDeg) || 0;
    const rz = Number(zDeg) || 0;
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(rx),
        THREE.MathUtils.degToRad(ry),
        THREE.MathUtils.degToRad(rz),
        'XYZ'
      )
    );
    obj.quaternion.copy(q);
    const body = !entry.parent ? entry.body : null;
    if (body) {
      body.quaternion.set(q.x, q.y, q.z, q.w);
      body.velocity.set(0, 0, 0);
      body.angularVelocity.set(0, 0, 0);
      if (typeof body.wakeUp === 'function') body.wakeUp();
    }
    obj.updateMatrixWorld(true);
  }

  setEntrySignText(entry, text) {
    if (!entry || !entry.obj || entry.obj.userData.type !== 'sign') return;
    const obj = entry.obj;
    updateSignTexture(obj, String(text ?? ''), obj.userData.signColor, obj.userData.signFontSize);
  }

  setEntryFontSize(entry, value) {
    if (!entry || !entry.obj || entry.obj.userData.type !== 'sign') return;
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return;
    const obj = entry.obj;
    updateSignTexture(obj, obj.userData.signText, obj.userData.signColor, n);
  }

  setEntryTexture(entry, src, mode, tileSize) {
    if (!entry || !entry.obj) return;
    const obj = entry.obj;
    if (['light', 'script', 'sign', 'barrier'].includes(obj.userData.type)) return;
    const s = src == null ? '' : String(src).trim();
    if (!s) {
      this.clearEntryTexture(entry);
      return;
    }
    const prev = obj.userData.texture || {};
    const nextMode =
      mode === 'tile' || mode === 'fit' || mode === 'stretch'
        ? mode
        : prev.mode || 'stretch';
    const nextTile =
      Number(tileSize) > 0
        ? Number(tileSize)
        : Number(prev.tileSize) > 0
          ? Number(prev.tileSize)
          : 1;
    obj.userData.texture = { src: s, mode: nextMode, tileSize: nextTile };
    if (obj.material && !Array.isArray(obj.material) && obj.material.color) {
      obj.material.color.set('#ffffff');
    }
    this.updateObjectLook(obj);
  }

  setEntryTextureMode(entry, mode) {
    if (!entry || !entry.obj) return;
    const obj = entry.obj;
    if (!obj.userData.texture || !obj.userData.texture.src) return;
    if (!['stretch', 'tile', 'fit'].includes(mode)) return;
    obj.userData.texture.mode = mode;
    this.updateObjectLook(obj);
  }

  setEntryTileDistance(entry, value) {
    if (!entry || !entry.obj) return;
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return;
    const obj = entry.obj;
    if (!obj.userData.texture || !obj.userData.texture.src) return;
    obj.userData.texture.tileSize = n;
    this.updateObjectLook(obj);
  }

  clearEntryTexture(entry) {
    if (!entry || !entry.obj) return;
    entry.obj.userData.texture = null;
    this.updateObjectLook(entry.obj);
  }

  attachEntry(childEntry, parentEntry) {
    if (!childEntry || !parentEntry || !childEntry.obj || !parentEntry.obj) return;
    if (childEntry === parentEntry) return;
    if (['script', 'light'].includes(childEntry.obj.userData.type)) return;
    let check = parentEntry;
    while (check) {
      if (check === childEntry) return;
      check = check.parent;
    }
    const oldRoot = childEntry.parent ? this.getRootEntry(childEntry.parent) : null;
    if (childEntry.parent) {
      const siblings = childEntry.parent.children;
      const idx = siblings.indexOf(childEntry);
      if (idx >= 0) siblings.splice(idx, 1);
    }
    if (childEntry.body && this.world) {
      this.world.removeBody(childEntry.body);
      childEntry.body = null;
    }
    this.scene.updateMatrixWorld(true);
    parentEntry.obj.attach(childEntry.obj);
    childEntry.parent = parentEntry;
    parentEntry.children.push(childEntry);
    childEntry.obj.updateMatrixWorld(true);
    if (oldRoot && oldRoot.body) this.rebuildGroupBody(oldRoot);
    const newRoot = this.getRootEntry(parentEntry);
    if (newRoot && newRoot.body) this.rebuildGroupBody(newRoot);
  }

  detachEntry(childEntry) {
    if (!childEntry || !childEntry.parent || !childEntry.obj) return;
    if (childEntry.obj.userData.type === 'script') return;
    const oldParent = childEntry.parent;
    const siblings = oldParent.children;
    const idx = siblings.indexOf(childEntry);
    if (idx >= 0) siblings.splice(idx, 1);
    this.scene.updateMatrixWorld(true);
    this.scene.attach(childEntry.obj);
    childEntry.parent = null;
    childEntry.obj.updateMatrixWorld(true);
    if (this.world && !childEntry.body && childEntry.obj.userData.type !== 'light') {
      const obj = childEntry.obj;
      const body = new CANNON.Body({
        mass: childEntry.baseMass || 0,
        material: this.worldMaterial,
        shape: this.buildCannonShape(obj),
        position: new CANNON.Vec3(obj.position.x, obj.position.y, obj.position.z),
        quaternion: new CANNON.Quaternion(
          obj.quaternion.x,
          obj.quaternion.y,
          obj.quaternion.z,
          obj.quaternion.w
        ),
        linearDamping: 0.05,
        angularDamping: 0.1
      });
      this.world.addBody(body);
      childEntry.body = body;
    }
    const oldRoot = this.getRootEntry(oldParent);
    if (oldRoot && oldRoot.body) this.rebuildGroupBody(oldRoot);
  }

  spawnRuntimeObject(type, x = 0, y = 0, z = 0, extra = {}) {
    if (!this.world) return null;
    const allowed = ['box', 'cylinder', 'sphere', 'slope', 'triangle', 'barrier', 'sign', 'light'];
    const objType = allowed.includes(type) ? type : 'box';
    const px = Number(x) || 0;
    const py = Number(y) || 0;
    const pz = Number(z) || 0;
    const id = generateObjectId();
    const color =
      typeof extra.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(extra.color)
        ? extra.color
        : '#b0b0b0';
    const label = objType.charAt(0).toUpperCase() + objType.slice(1);
    const data = {
      id,
      name: `${label} ${id.slice(-4)}`,
      type: objType,
      color,
      physics: false,
      weight: 10,
      holdable: false,
      material: 'smooth',
      shininess: 0.5,
      position: [px, py, pz],
      quaternion: [0, 0, 0, 1],
      scale: [1, 1, 1]
    };
    const obj = this.createObjectMesh(data, false);
    this.scene.add(obj);
    this.runtimeObjects.push(obj);
    const entry = {
      obj,
      body: null,
      isDynamic: false,
      holdable: false,
      baseMass: 0,
      parent: null,
      children: [],
      originalScale: obj.scale.clone(),
      remoteHeld: false,
      remoteHeldOriginal: null
    };
    if (objType !== 'light') {
      const body = new CANNON.Body({
        mass: 0,
        material: this.worldMaterial,
        shape: this.buildCannonShape(obj),
        position: new CANNON.Vec3(px, py, pz),
        quaternion: new CANNON.Quaternion(0, 0, 0, 1),
        linearDamping: 0.05,
        angularDamping: 0.1
      });
      this.world.addBody(body);
      entry.body = body;
    }
    this.physicsEntries.push(entry);
    return entry;
  }

  getEntryPosition(entry) {
    if (!entry || !entry.obj) return { x: 0, y: 0, z: 0 };
    const body = !entry.parent ? entry.body : null;
    const p = body ? body.position : entry.obj.position;
    return { x: p.x, y: p.y, z: p.z };
  }

  setEntryPosition(entry, x, y, z) {
    if (!entry || !entry.obj) return;
    const nx = Number(x) || 0;
    const ny = Number(y) || 0;
    const nz = Number(z) || 0;
    const body = !entry.parent ? entry.body : null;
    if (body) {
      body.position.set(nx, ny, nz);
      body.velocity.set(0, 0, 0);
      body.angularVelocity.set(0, 0, 0);
      if (typeof body.wakeUp === 'function') body.wakeUp();
    }
    entry.obj.position.set(nx, ny, nz);
    entry.obj.updateMatrixWorld(true);
  }

  moveEntry(entry, dx, dy, dz) {
    if (!entry || !entry.obj) return;
    const p = this.getEntryPosition(entry);
    this.setEntryPosition(
      entry,
      p.x + (Number(dx) || 0),
      p.y + (Number(dy) || 0),
      p.z + (Number(dz) || 0)
    );
  }

  turnEntry(entry, degrees) {
    if (!entry || !entry.obj) return;
    const rad = ((Number(degrees) || 0) * Math.PI) / 180;
    if (!rad) return;
    const body = !entry.parent ? entry.body : null;
    if (body) {
      const q = new CANNON.Quaternion();
      q.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rad);
      const next = q.mult(body.quaternion);
      body.quaternion.set(next.x, next.y, next.z, next.w);
      if (typeof body.wakeUp === 'function') body.wakeUp();
      entry.obj.quaternion.set(
        body.quaternion.x,
        body.quaternion.y,
        body.quaternion.z,
        body.quaternion.w
      );
    } else {
      entry.obj.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), rad);
    }
    entry.obj.updateMatrixWorld(true);
  }

  getScriptEntries() {
    return this.physicsEntries.filter(
      (entry) => entry && entry.obj && entry.obj.userData.type === 'script'
    );
  }

  pickScript(maxDistance = 9) {
    const scripts = this.getScriptEntries().filter((entry) => entry.obj.visible);
    if (!scripts.length) return null;
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.raycaster.far = maxDistance;
    const hits = this.raycaster.intersectObjects(
      scripts.map((entry) => entry.obj),
      true
    );
    if (!hits.length) return null;
    let hitObj = hits[0].object;
    while (hitObj) {
      const entry = scripts.find((e) => e.obj === hitObj);
      if (entry) return entry;
      hitObj = hitObj.parent;
    }
    return null;
  }

  triggerScriptClicked(hitEntry) {
    if (this.scriptRuntime) this.scriptRuntime.triggerClicked(hitEntry || null);
  }

  handlePrimaryClick(maxDistance = 100) {
    if (!this.isPlaying) return null;
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.raycaster.far = maxDistance;
    const roots = this.physicsEntries.filter(
      (entry) =>
        entry &&
        entry.obj &&
        !entry.parent &&
        entry.obj.visible &&
        entry.obj.userData.type !== 'script'
    );
    let hitEntry = null;
    if (roots.length) {
      const hits = this.raycaster.intersectObjects(roots.map((entry) => entry.obj), true);
      if (hits.length) hitEntry = this.findEntryForMesh(hits[0].object);
    }
    if (this.scriptRuntime) this.scriptRuntime.triggerClicked(hitEntry);
    return hitEntry;
  }

  reloadScript(obj) {
    if (this.scriptRuntime) this.scriptRuntime.reloadScript(obj);
  }

  runAllScriptHats(obj) {
    if (this.scriptRuntime) this.scriptRuntime.runAllHats(obj);
  }

  setPrompt(text, showHand) {
    if (text === this.lastPromptText && showHand === this.lastCanPickup) return;
    this.lastPromptText = text;
    this.lastCanPickup = showHand;
    this.onPromptChange?.({ text, showHand });
  }

  resize() {
    this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
  }

  updateBaseplate(enabled, width, depth) {
    this.baseplateEnabled = enabled;
    this.baseplateWidth = width;
    this.baseplateDepth = depth;
    this.baseplate.visible = enabled;
    this.baseplate.geometry.dispose();
    this.baseplate.geometry = new THREE.BoxGeometry(width, 0.5, depth);
    this.studTexture.repeat.set(
      Math.max(1, Math.floor(width / STUD_SPACING)),
      Math.max(1, Math.floor(depth / STUD_SPACING))
    );
    this.studTexture.needsUpdate = true;

    const shadowExtent = Math.max(14, Math.max(width, depth) * 0.75);
    this.sunLight.shadow.camera.left = -shadowExtent;
    this.sunLight.shadow.camera.right = shadowExtent;
    this.sunLight.shadow.camera.top = shadowExtent;
    this.sunLight.shadow.camera.bottom = -shadowExtent;
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  createObjectMesh(data, showEditorHelpers = false) {
    let obj;
    if (data.type === 'light') {
      const group = new THREE.Group();
      const pointLight = new THREE.PointLight(data.color, 8, 16);
      pointLight.castShadow = true;
      group.add(pointLight);
      if (showEditorHelpers) {
        const helperMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.25, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0xffdd55, side: THREE.FrontSide })
        );
        group.add(helperMesh);
        group.userData.helperMesh = helperMesh;
      }
      group.userData.light = pointLight;
      obj = group;
    } else if (data.type === 'barrier') {
      const geo = new THREE.BoxGeometry(BARRIER_BASE_W, BARRIER_BASE_H, BARRIER_BASE_D);
      const mesh = new THREE.Mesh(geo, this.barrierMaterial.clone());
      mesh.visible = showEditorHelpers;
      obj = mesh;
    } else if (data.type === 'sign') {
      const signText = data.signText ?? 'SIGN';
      const signColor = data.color || '#f5f0e1';
      const signFontSize =
        typeof data.signFontSize === 'number' && data.signFontSize > 0
          ? data.signFontSize
          : 56;
      const { tex, canvas, ctx } = createSignCanvasTexture(
        signText,
        signColor,
        signFontSize,
        this.maxAniso
      );
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.7,
        metalness: 0.0,
        envMapIntensity: 0.35,
        side: THREE.FrontSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.signText = signText;
      mesh.userData.signColor = signColor;
      mesh.userData.signFontSize = signFontSize;
      mesh.userData.signCanvas = canvas;
      mesh.userData.signCtx = ctx;
      mesh.userData.signTexture = tex;
      obj = mesh;
    } else if (data.type === 'script') {
      const { tex, canvas } = createScriptBillboardTexture(this.maxAniso);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.05,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.userData.scriptTexture = tex;
      sprite.userData.scriptCanvas = canvas;
      sprite.visible = showEditorHelpers;
      obj = sprite;
    } else {
      let geo;
      if (data.type === 'cylinder') geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
      else if (data.type === 'sphere') geo = new THREE.SphereGeometry(0.5, 20, 16);
      else if (data.type === 'slope') geo = createRightTriangleSlopeGeometry();
      else if (data.type === 'triangle') geo = createEquilateralTriangleGeometry();
      else geo = new THREE.BoxGeometry(1, 1, 1);

      const mat = new THREE.MeshStandardMaterial({
        color: data.color,
        roughness: 0.65,
        metalness: 0.05,
        envMapIntensity: 0.5,
        side: THREE.FrontSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      obj = mesh;
    }

    obj.name = data.name;
    obj.userData.type = data.type;
    obj.userData.id =
      typeof data.id === 'string' && data.id.trim() ? data.id.trim() : generateObjectId();
    if (data.type === 'script') {
      const script = data.script && typeof data.script === 'object' ? data.script : {};
      const compiled =
        script.compiled && typeof script.compiled === 'object'
          ? script.compiled
          : { defs: '', hats: [] };
      const mode = script.mode === 'js' || compiled.mode === 'js' ? 'js' : 'blocks';
      const js =
        typeof script.js === 'string'
          ? script.js
          : compiled.mode === 'js' && typeof compiled.js === 'string'
            ? compiled.js
            : '';
      obj.userData.script = {
        mode,
        js,
        blocks: script.blocks ?? null,
        compiled
      };
    }
    obj.userData.texture =
      data.texture &&
      typeof data.texture === 'object' &&
      typeof data.texture.src === 'string' &&
      data.texture.src
        ? {
            src: data.texture.src,
            mode:
              data.texture.mode === 'tile' || data.texture.mode === 'fit'
                ? data.texture.mode
                : 'stretch',
            tileSize: Number(data.texture.tileSize) > 0 ? Number(data.texture.tileSize) : 1
          }
        : null;
    obj.userData.physics = Boolean(data.physics);
    obj.userData.weight = typeof data.weight === 'number' && data.weight > 0 ? data.weight : 10;
    obj.userData.holdable = Boolean(data.holdable);
    obj.position.set(...data.position);
    obj.quaternion.set(...data.quaternion);
    obj.scale.set(...data.scale);

    obj.userData.material =
      typeof data.material === 'string' &&
      (data.material === 'smooth' || data.material === 'bricks' || data.material === 'grass' || data.material === 'dots')
        ? data.material
        : 'smooth';
    obj.userData.shininess =
      typeof data.shininess === 'number' && Number.isFinite(data.shininess)
        ? Math.min(1, Math.max(0, data.shininess))
        : 0.5;

    if (data.type === 'barrier') {
      updateBarrierUVs(obj);
    }
    this.updateObjectLook(obj);
    return obj;
  }

    updateObjectLook(obj) {
    if (!obj || obj.userData.type === 'light' || obj.userData.type === 'script') return;
    const mat = obj.material;
    if (!mat || Array.isArray(mat)) return;

    const type = obj.userData.type;
    const canUsePattern = type !== 'sign' && type !== 'barrier';
    const materialName = obj.userData.material || 'smooth';
    const shininess = Math.min(1, Math.max(0, Number(obj.userData.shininess) || 0));

    if (canUsePattern) {
      const hasTexture = Boolean(obj.userData.texture && obj.userData.texture.src);
      if (hasTexture) {
        this.applyObjectTexture(obj);
      } else {
        this.clearObjectTexture(obj);
        if (materialName !== (obj.userData._appliedMaterial || 'smooth')) {
          if (obj.userData._generatedMap) {
            obj.userData._generatedMap.dispose();
            obj.userData._generatedMap = null;
          }
          const base = this.materialTextures?.[materialName];
          if (base) {
            const tex = base.clone();
            // World-space tiling: one tile per 1 unit for bricks and grass,
            // one tile per stud spacing for dots. The shader maps by world
            // position, so scale and object position always tile correctly.
            const density = materialName === 'dots' ? 1 / STUD_SPACING : 1;
            tex.repeat.set(density, density);
            tex.offset.set(0, 0);
            tex.needsUpdate = true;
            updateMaterialParams(mat, { worldTiling: 1, fit: 0 });
            mat.map = tex;
            obj.userData._generatedMap = tex;
          } else {
            updateMaterialParams(mat, { worldTiling: 0, fit: 0 });
            mat.map = null;
          }
          mat.needsUpdate = true;
          obj.userData._appliedMaterial = materialName;
        }
      }
    }

    if ('roughness' in mat) mat.roughness = 1 - shininess;
    if ('envMapIntensity' in mat) mat.envMapIntensity = 0.35 + shininess * 1.65;
    if ('metalness' in mat) mat.metalness = 0.05 + shininess * 0.45;
  }

  clearObjectTexture(obj) {
    const mat = obj.material;
    if (!mat || Array.isArray(mat)) return;
    const hadTextureState =
      obj.userData._textureApplied ||
      obj.userData._textureMap ||
      obj.userData._textureSrc ||
      obj.userData._appliedMaterial === '__texture__';
    if (!hadTextureState) return;
    if (obj.userData._textureMap) {
      obj.userData._textureMap.dispose();
      obj.userData._textureMap = null;
    }
    obj.userData._textureSrc = '';
    obj.userData._textureToken = (obj.userData._textureToken || 0) + 1;
    obj.userData._textureModeApplied = '';
    obj.userData._textureApplied = false;
    if (obj.userData._appliedMaterial === '__texture__' || mat.map) {
      mat.map = null;
      mat.needsUpdate = true;
    }
    obj.userData._appliedMaterial = null;
  }

  applyObjectTexture(obj) {
    const mat = obj.material;
    if (!mat || Array.isArray(mat)) return;
    const data = obj.userData.texture;
    if (!data || !data.src) return;
    const src = String(data.src);
    const mode = data.mode === 'tile' ? 'tile' : data.mode === 'fit' ? 'fit' : 'stretch';
    const tileSize = Math.max(0.05, Number(data.tileSize) || 1);
    const scale = [
      Math.max(0.001, Math.abs(obj.scale.x)),
      Math.max(0.001, Math.abs(obj.scale.y)),
      Math.max(0.001, Math.abs(obj.scale.z))
    ];

    if (!obj.userData._textureMap || obj.userData._textureSrc !== src) {
      if (obj.userData._textureSrc === src) return;
      obj.userData._textureSrc = src;
      const token = (obj.userData._textureToken || 0) + 1;
      obj.userData._textureToken = token;
      const loader = this.textureLoader || (this.textureLoader = new THREE.TextureLoader());
      loader.load(
        src,
        (tex) => {
          if (obj.userData._textureToken !== token) {
            tex.dispose();
            return;
          }
          if (obj.userData._textureMap) obj.userData._textureMap.dispose();
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = this.maxAniso;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          obj.userData._textureMap = tex;
          obj.userData._textureModeApplied = '';
          if (obj.userData.texture && obj.userData.texture.src) {
            this.applyObjectTexture(obj);
          }
        },
        undefined,
        (err) => {
          console.warn('Could not load texture:', err);
        }
      );
      return;
    }

    const tex = obj.userData._textureMap;
    if (!tex) return;
    const modeKey = `${mode}|${tileSize}`;
    if (obj.userData._textureModeApplied !== modeKey) {
      obj.userData._textureModeApplied = modeKey;
      if (mode === 'tile') {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1 / tileSize, 1 / tileSize);
        tex.offset.set(0, 0);
      } else {
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.repeat.set(1, 1);
        tex.offset.set(0, 0);
      }
      tex.needsUpdate = true;
    }
    const img = tex.image;
    const aspect = img && img.width && img.height ? img.width / img.height : 1;
    updateMaterialParams(mat, {
      worldTiling: mode === 'tile' ? 1 : 0,
      fit: mode === 'fit' ? 1 : 0,
      aspect,
      scale
    });
    if (mat.map !== tex) {
      mat.map = tex;
      mat.needsUpdate = true;
    }
    obj.userData._textureApplied = true;
    obj.userData._appliedMaterial = '__texture__';
  }

  buildCannonShape(obj, scaleOverride = null) {
    const type = obj.userData.type;
    const sc = scaleOverride || obj.scale;
    const sx = Math.max(0.05, Math.abs(sc.x));
    const sy = Math.max(0.05, Math.abs(sc.y));
    const sz = Math.max(0.05, Math.abs(sc.z));

    if (type === 'sphere') return new CANNON.Sphere(0.5 * Math.max(sx, sy, sz));
    if (type === 'cylinder') return new CANNON.Cylinder(0.5 * sx, 0.5 * sz, 1 * sy, 16);
    if (type === 'slope') {
      return createPrismConvexPolyhedron(
        [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]],
        sx, sy, sz
      );
    }
    if (type === 'triangle') {
      const h = Math.sqrt(3) / 2;
      return createPrismConvexPolyhedron(
        [[0, h * (2 / 3)], [-0.5, -h * (1 / 3)], [0.5, -h * (1 / 3)]],
        sx, sy, sz
      );
    }
    if (type === 'barrier') {
      return new CANNON.Box(
        new CANNON.Vec3(
          (BARRIER_BASE_W / 2) * sx,
          (BARRIER_BASE_H / 2) * sy,
          (BARRIER_BASE_D / 2) * sz
        )
      );
    }
    return new CANNON.Box(new CANNON.Vec3(0.5 * sx, 0.5 * sy, 0.5 * sz));
  }

  clearRuntimeObjects() {
    this.runtimeObjects.forEach((obj) => {
      this.scene.remove(obj);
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
    this.runtimeObjects = [];
  }

  initPhysicsFromScene(sceneData, requestLock) {
    this.stopPlaytest();
    this.isPlaying = true;
    this.keysPressed.clear();

    const bp = sceneData.baseplate || { enabled: true, width: 20, depth: 20 };
    this.updateBaseplate(Boolean(bp.enabled), Number(bp.width) || 20, Number(bp.depth) || 20);

    this.world = new CANNON.World();
    this.world.gravity.set(0, -24, 0);
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.defaultContactMaterial.friction = 0.15;

    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.playerMaterial, this.worldMaterial, {
        friction: 0.0,
        restitution: 0.0,
        contactEquationStiffness: 1e7,
        contactEquationRelaxation: 3
      })
    );

    if (bp.enabled) {
      this.world.addBody(
        new CANNON.Body({
          mass: 0,
          material: this.worldMaterial,
          shape: new CANNON.Box(new CANNON.Vec3(bp.width / 2, 0.25, bp.depth / 2)),
          position: new CANNON.Vec3(0, -0.25, 0)
        })
      );
    }

    this.physicsEntries = [];
    const sceneDataList = sceneData.objects || [];
    const entriesBySceneIndex = [];
    sceneDataList.forEach((data, i) => {
      const obj = this.createObjectMesh(data, false);
      this.runtimeObjects.push(obj);

      const isDynamic = data.type === 'light' ? false : Boolean(data.physics);
      const weightLbs = typeof data.weight === 'number' && data.weight > 0 ? data.weight : 10;
      const massKg = isDynamic ? Math.max(0.01, weightLbs * LBS_TO_KG) : 0;
      const entry = {
        obj,
        body: null,
        isDynamic,
        holdable: data.type === 'light' ? false : Boolean(data.holdable),
        baseMass: massKg,
        parent: null,
        children: [],
        originalScale: obj.scale.clone(),
        remoteHeld: false,
        remoteHeldOriginal: null
      };
      this.physicsEntries.push(entry);
      entriesBySceneIndex[i] = entry;
    });

    const rootEntries = [];
    sceneDataList.forEach((data, i) => {
      const entry = entriesBySceneIndex[i];
      if (!entry) return;
      const parentIndex = Number.isInteger(data.attachedTo) ? data.attachedTo : -1;
      const parentEntry =
        parentIndex >= 0 && parentIndex !== i ? entriesBySceneIndex[parentIndex] : null;
      if (parentEntry) {
        parentEntry.obj.add(entry.obj);
        entry.parent = parentEntry;
        parentEntry.children.push(entry);
        return;
      }
      this.scene.add(entry.obj);
      const o = entry.obj;
      if (o.userData.type !== 'script' && o.userData.type !== 'light') {
        const body = new CANNON.Body({
          mass: entry.baseMass,
          material: this.worldMaterial,
          shape: this.buildCannonShape(o),
          position: new CANNON.Vec3(o.position.x, o.position.y, o.position.z),
          quaternion: new CANNON.Quaternion(
            o.quaternion.x,
            o.quaternion.y,
            o.quaternion.z,
            o.quaternion.w
          ),
          linearDamping: 0.05,
          angularDamping: 0.1
        });
        this.world.addBody(body);
        entry.body = body;
      }
      rootEntries.push(entry);
    });
    rootEntries.forEach((entry) => {
      if (entry.children.length) this.rebuildGroupBody(entry);
    });

    this.scriptRuntime = new ScriptRuntime(this, this.physicsEntries);

    this.playerBody = new CANNON.Body({
      mass: 6,
      fixedRotation: true,
      allowSleep: false,
      linearDamping: 0.01,
      material: this.playerMaterial
    });
    this.playerBody.addShape(new CANNON.Sphere(0.4), new CANNON.Vec3(0, 0.45, 0));
    this.playerBody.addShape(new CANNON.Sphere(0.4), new CANNON.Vec3(0, -0.45, 0));
    this.playerBody.position.set(0, 2.2, 6);
    this.world.addBody(this.playerBody);

    const shadowGroup = new THREE.Group();
    const shadowMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      side: THREE.FrontSide
    });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.9, 12), shadowMat);
    const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8), shadowMat);
    topCap.position.y = 0.45;
    const botCap = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8), shadowMat);
    botCap.position.y = -0.45;
    shadowGroup.add(cyl, topCap, botCap);
    shadowGroup.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = false;
      }
    });
    this.playerShadowMesh = shadowGroup;
    this.scene.add(this.playerShadowMesh);

    this.yaw = 0;
    this.pitch = 0;
    this.hoveredEntry = null;
    this.heldEntry = null;
    this.setPrompt('', false);
    if (requestLock) {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  startPlaytest(sceneData) {
    this.initPhysicsFromScene(sceneData, true);
  }

  loadStandaloneScene(sceneData) {
    this.initPhysicsFromScene(sceneData, false);
  }

  stopPlaytest() {
    this.isPlaying = false;
    this.keysPressed.clear();
    if (this._sayTimer) {
      clearTimeout(this._sayTimer);
      this._sayTimer = null;
    }
    this._clearSayBubble();
    this.onSay?.(null);
    this.hoveredEntry = null;
    this.heldEntry = null;
    this.heldOriginalScale = null;
    if (this._sayTimer) {
      clearTimeout(this._sayTimer);
      this._sayTimer = null;
    }
    this.onSay?.(null);
    if (this.scriptRuntime) {
      this.scriptRuntime.stop();
      this.scriptRuntime = null;
    }
    if (this.heldRemotePlayerId) {
      const id = this.heldRemotePlayerId;
      this.heldRemotePlayerId = null;
      this.onCarryEnd?.(id);
    }
    this.hoveredRemotePlayerId = null;
    this.carriedByOther = false;
    this.remotePlayers.forEach((entry) => {
      entry.carried = false;
      entry.body = null;
    });
    this.setPrompt('', false);

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    if (this.playerShadowMesh) {
      this.scene.remove(this.playerShadowMesh);
      this.playerShadowMesh = null;
    }
    this.clearRuntimeObjects();
    this.world = null;
    this.physicsEntries = [];
    this.playerBody = null;
  }

  getEntryNetState(entry) {
    if (!entry || !entry.body) return null;
    const b = entry.body;
    const o = entry.obj;
    return {
      p: [b.position.x, b.position.y, b.position.z],
      q: [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w],
      s: [o.scale.x, o.scale.y, o.scale.z]
    };
  }

  getRootEntry(entry) {
    return entry && entry.parent ? entry.parent : entry;
  }

  isEntryHoldable(entry) {
    if (!entry) return false;
    return entry.holdable || entry.children.some((c) => c.holdable);
  }

  isEntryDynamic(entry) {
    if (!entry) return false;
    return entry.isDynamic || entry.children.some((c) => c.isDynamic);
  }

  findEntryForMesh(mesh) {
    let node = mesh;
    while (node) {
      for (let i = 0; i < this.physicsEntries.length; i++) {
        if (this.physicsEntries[i].obj === node) return this.physicsEntries[i];
      }
      node = node.parent;
    }
    return null;
  }

  rebuildGroupBody(rootEntry) {
    if (!rootEntry || !rootEntry.body) return;
    const body = rootEntry.body;
    const rootScale = rootEntry.obj.scale;
    body.shapes.length = 0;
    if (body.shapeOffsets) body.shapeOffsets.length = 0;
    if (body.shapeOrientations) body.shapeOrientations.length = 0;
    body.addShape(this.buildCannonShape(rootEntry.obj));
    let mass = rootEntry.baseMass || 0;
    rootEntry.children.forEach((child) => {
      const o = child.obj;
      if (o.userData.type === 'script' || o.userData.type === 'light') return;
      const scaled = new THREE.Vector3(
        o.scale.x * rootScale.x,
        o.scale.y * rootScale.y,
        o.scale.z * rootScale.z
      );
      const shape = this.buildCannonShape(o, scaled);
      const offset = new CANNON.Vec3(
        o.position.x * rootScale.x,
        o.position.y * rootScale.y,
        o.position.z * rootScale.z
      );
      const orient = new CANNON.Quaternion(
        o.quaternion.x,
        o.quaternion.y,
        o.quaternion.z,
        o.quaternion.w
      );
      body.addShape(shape, offset, orient);
      mass += child.baseMass || 0;
    });
    body.mass = mass;
    body.type = mass > 0 ? CANNON.Body.DYNAMIC : CANNON.Body.STATIC;
    body.updateMassProperties();
    body.aabbNeedsUpdate = true;
    body.wakeUp();
  }

  getSyncState() {
    if (!this.world) return null;
    const heldRoot = this.heldEntry ? this.getRootEntry(this.heldEntry) : null;
    const heldIndex = heldRoot ? this.physicsEntries.indexOf(heldRoot) : -1;
    const entries = [];
    this.physicsEntries.forEach((entry, i) => {
      if (entry.parent) return;
      if (!this.isEntryDynamic(entry) && !this.isEntryHoldable(entry) && entry !== heldRoot) return;
      const es = this.getEntryNetState(entry);
      if (!es) return;
      es.i = i;
      entries.push(es);
    });
    return { entries, held: heldIndex };
  }

  applyNetEntryState(indexOrEntry, es) {
    if (!es || !Array.isArray(es.p) || !Array.isArray(es.q)) return;
    const entry =
      typeof indexOrEntry === 'number' ? this.physicsEntries[indexOrEntry] : indexOrEntry;
    if (!entry || !entry.body) return;
    const [px, py, pz] = es.p;
    const [qx, qy, qz, qw] = es.q;
    entry.obj.position.set(px, py, pz);
    entry.obj.quaternion.set(qx, qy, qz, qw);
    if (Array.isArray(es.s) && es.s.length >= 3) {
      entry.obj.scale.set(es.s[0], es.s[1], es.s[2]);
      if (entry.obj.userData.type === 'barrier') updateBarrierUVs(entry.obj);
      this.updateObjectLook(entry.obj);
    }
    const b = entry.body;
    b.position.set(px, py, pz);
    b.quaternion.set(qx, qy, qz, qw);
    b.velocity.set(0, 0, 0);
    b.angularVelocity.set(0, 0, 0);
    b.wakeUp();
  }

  applySyncState(state) {
    if (!state || !Array.isArray(state.entries) || !this.world) return;
    state.entries.forEach((es) => {
      const entry = this.physicsEntries[es.i];
      if (!entry || entry.parent) return;
      if (entry === this.heldEntry) return;
      this.applyNetEntryState(entry, es);
    });
  }

  applyEntryHeld(index, held) {
    let entry = this.physicsEntries[index];
    if (!entry) return;
    entry = this.getRootEntry(entry);
    if (!entry || !entry.body) return;
    const body = entry.body;
    if (held) {
      if (entry.remoteHeld) return;
      entry.remoteHeld = true;
      entry.remoteHeldOriginal = {
        mass: body.mass,
        collisionResponse: body.collisionResponse
      };
      body.mass = 0;
      body.type = CANNON.Body.KINEMATIC;
      body.collisionResponse = false;
      body.velocity.set(0, 0, 0);
      body.angularVelocity.set(0, 0, 0);
      body.updateMassProperties();
    } else {
      if (!entry.remoteHeld) return;
      entry.remoteHeld = false;
      const orig = entry.remoteHeldOriginal || { mass: 0, collisionResponse: true };
      entry.remoteHeldOriginal = null;
      entry.obj.scale.copy(entry.originalScale);
      if (entry.obj.userData.type === 'barrier') updateBarrierUVs(entry.obj);
      this.rebuildGroupBody(entry);
      body.mass = orig.mass;
      body.type = orig.mass > 0 ? CANNON.Body.DYNAMIC : CANNON.Body.STATIC;
      body.collisionResponse = orig.collisionResponse;
      body.updateMassProperties();
      body.wakeUp();
    }
  }

  createRemotePlayer(id, pos, yaw) {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.38, 0.9, 6, 12),
      new THREE.MeshStandardMaterial({
        map: createPlayerFaceTexture(),
        roughness: 0.5
      })
    );
    mesh.castShadow = true;
    group.add(mesh);
    group.position.set(pos[0], pos[1], pos[2]);
    group.rotation.y = yaw;
    this.scene.add(group);
    const entry = {
      id,
      group,
      targetPos: new THREE.Vector3(pos[0], pos[1], pos[2]),
      targetYaw: yaw,
      body: null,
      carried: false
    };
    this.remotePlayers.set(id, entry);
    return entry;
  }

  upsertRemotePlayer(id, pos, yaw = 0) {
    if (!Array.isArray(pos) || pos.length < 3) return;
    let entry = this.remotePlayers.get(id);
    if (!entry) {
      entry = this.createRemotePlayer(id, pos, yaw);
    }
    entry.targetPos.set(pos[0], pos[1], pos[2]);
    entry.targetYaw = yaw;
  }

  removeRemotePlayer(id) {
    const entry = this.remotePlayers.get(id);
    if (!entry) return;
    if (entry.body && this.world) {
      try {
        this.world.removeBody(entry.body);
      } catch {
        // ignore
      }
    }
    this.scene.remove(entry.group);
    entry.group.traverse((c) => {
      if (c.geometry) c.geometry.dispose();
      if (c.material) {
        if (c.material.map) c.material.map.dispose();
        c.material.dispose();
      }
    });
    this.remotePlayers.delete(id);
    if (this.heldRemotePlayerId === id) this.heldRemotePlayerId = null;
    if (this.hoveredRemotePlayerId === id) this.hoveredRemotePlayerId = null;
  }

  clearRemotePlayers() {
    Array.from(this.remotePlayers.keys()).forEach((id) => this.removeRemotePlayer(id));
  }

  setRemotePlayerCarried(id, carried) {
    const entry = this.remotePlayers.get(id);
    if (!entry) return;
    entry.carried = carried;
    if (!carried) entry.targetPos.copy(entry.group.position);
  }

  ensureRemoteBody(entry) {
    if (!this.world) return null;
    if (entry.body) return entry.body;
    const body = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: this.worldMaterial
    });
    body.addShape(new CANNON.Sphere(0.4), new CANNON.Vec3(0, 0.45, 0));
    body.addShape(new CANNON.Sphere(0.4), new CANNON.Vec3(0, -0.45, 0));
    const p = entry.group.position;
    body.position.set(p.x, p.y, p.z);
    this.world.addBody(body);
    entry.body = body;
    return body;
  }

  updateRemotePlayers(dt) {
    const alpha = Math.min(1, dt * 14);
    this.remotePlayers.forEach((entry) => {
      if (entry.id !== this.heldRemotePlayerId) {
        entry.group.position.lerp(entry.targetPos, alpha);
        entry.group.rotation.y = entry.targetYaw;
      }
      if (!this.world) return;
      const body = this.ensureRemoteBody(entry);
      if (!body) return;
      const p = entry.group.position;
      body.position.set(p.x, p.y, p.z);
      body.velocity.set(0, 0, 0);
      body.angularVelocity.set(0, 0, 0);
    });
  }

  setLocalPlayerCarried(carried) {
    this.carriedByOther = Boolean(carried);
    if (!this.playerBody) return;
    const body = this.playerBody;
    if (this.carriedByOther) {
      body.type = CANNON.Body.KINEMATIC;
      body.mass = 0;
    } else {
      body.type = CANNON.Body.DYNAMIC;
      body.mass = 6;
    }
    body.velocity.set(0, 0, 0);
    body.angularVelocity.set(0, 0, 0);
    body.updateMassProperties();
    if (!this.carriedByOther) body.wakeUp();
  }

  setLocalPlayerPose(pos, yaw) {
    if (!this.playerBody || !Array.isArray(pos) || pos.length < 3) return;
    this.playerBody.position.set(pos[0], pos[1], pos[2]);
    this.playerBody.velocity.set(0, 0, 0);
    this.playerBody.angularVelocity.set(0, 0, 0);
    if (typeof yaw === 'number') this.yaw = yaw;
  }

  toggleHold() {
    if (!this.isPlaying || !this.world || this.carriedByOther) return;

    if (this.heldEntry) {
      const entry = this.heldEntry;
      entry.obj.scale.copy(this.heldOriginalScale || entry.originalScale);
      if (entry.obj.userData.type === 'barrier') updateBarrierUVs(entry.obj);
      this.rebuildGroupBody(entry);
      entry.body.mass = this.heldOriginalMass;
      entry.body.type = this.heldOriginalMass > 0 ? CANNON.Body.DYNAMIC : CANNON.Body.STATIC;
      entry.body.collisionResponse = this.heldOriginalCollisionResponse;
      entry.body.updateMassProperties();
      entry.body.position.set(entry.obj.position.x, entry.obj.position.y, entry.obj.position.z);
      entry.body.quaternion.set(
        entry.obj.quaternion.x,
        entry.obj.quaternion.y,
        entry.obj.quaternion.z,
        entry.obj.quaternion.w
      );
      entry.body.velocity.set(0, 0, 0);
      entry.body.angularVelocity.set(0, 0, 0);
      entry.body.wakeUp();

      this.heldEntry = null;
      this.heldOriginalScale = null;
      return;
    }

    if (this.heldRemotePlayerId) {
      const id = this.heldRemotePlayerId;
      const entry = this.remotePlayers.get(id);
      if (entry) {
        entry.carried = false;
        entry.targetPos.copy(entry.group.position);
      }
      this.heldRemotePlayerId = null;
      this.setPrompt('', false);
      this.onCarryEnd?.(id);
      return;
    }

    if (this.hoveredRemotePlayerId) {
      const entry = this.remotePlayers.get(this.hoveredRemotePlayerId);
      if (entry) {
        this.heldRemotePlayerId = entry.id;
        entry.carried = true;
        this.hoveredRemotePlayerId = null;
        this.setPrompt('E to drop', false);
        this.onCarryStart?.(entry.id);
      }
      return;
    }

    if (this.hoveredEntry) {
      const entry = this.hoveredEntry;
      this.heldEntry = entry;
      this.heldOriginalScale = entry.obj.scale.clone();
      this.heldOriginalMass = entry.body.mass;
      this.heldOriginalCollisionResponse = entry.body.collisionResponse;

      const box = new THREE.Box3().setFromObject(entry.obj);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      if (maxDim > HOLD_MAX_EXTENT) {
        const factor = HOLD_MAX_EXTENT / maxDim;
        entry.obj.scale.multiplyScalar(factor);
        if (entry.obj.userData.type === 'barrier') updateBarrierUVs(entry.obj);
      }

      entry.body.mass = 0;
      entry.body.type = CANNON.Body.KINEMATIC;
      entry.body.collisionResponse = false;
      entry.body.velocity.set(0, 0, 0);
      entry.body.angularVelocity.set(0, 0, 0);
      entry.body.updateMassProperties();
      this.setPrompt('E to drop', false);
    }
  }

  updateHoverAndHold() {
    if (this.carriedByOther) {
      this.hoveredEntry = null;
      this.hoveredRemotePlayerId = null;
      this.setPrompt('', false);
      return;
    }

    if (this.heldRemotePlayerId) {
      const entry = this.remotePlayers.get(this.heldRemotePlayerId);
      if (entry) {
        const holdPos = new THREE.Vector3(0, 0, -HOLD_DISTANCE).applyMatrix4(this.camera.matrixWorld);
        entry.group.position.copy(holdPos);
        entry.targetPos.copy(holdPos);
        if (entry.body) {
          entry.body.position.set(holdPos.x, holdPos.y, holdPos.z);
          entry.body.velocity.set(0, 0, 0);
          entry.body.angularVelocity.set(0, 0, 0);
        }
      }
      this.setPrompt('E to drop', false);
      return;
    }

    if (this.heldEntry) {
      const holdPos = new THREE.Vector3(0, 0, -HOLD_DISTANCE).applyMatrix4(this.camera.matrixWorld);
      this.heldEntry.obj.position.copy(holdPos);
      this.heldEntry.obj.quaternion.copy(this.camera.quaternion);
      this.heldEntry.body.position.set(holdPos.x, holdPos.y, holdPos.z);
      this.heldEntry.body.quaternion.set(
        this.camera.quaternion.x,
        this.camera.quaternion.y,
        this.camera.quaternion.z,
        this.camera.quaternion.w
      );
      this.heldEntry.obj.updateMatrixWorld(true);
      this.setPrompt('E to drop', false);
      return;
    }

    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.raycaster.far = PICKUP_MAX_DISTANCE;
    const holdableMeshes = this.physicsEntries
      .filter((e) => !e.parent && this.isEntryHoldable(e) && !e.remoteHeld && !e.heldEntry && e.body)
      .map((e) => e.obj);

    const remoteCandidates = [];
    this.remotePlayers.forEach((entry) => {
      if (!entry.carried && entry.id !== this.heldRemotePlayerId) {
        remoteCandidates.push(entry);
      }
    });

    const targets = holdableMeshes.concat(remoteCandidates.map((e) => e.group));
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const remote = remoteCandidates.find(
        (e) => e.group === hitObj || e.group.children.includes(hitObj)
      );
      if (remote) {
        this.hoveredEntry = null;
        this.hoveredRemotePlayerId = remote.id;
        this.setPrompt('E to pickup', true);
        return;
      }
      const entry = this.findEntryForMesh(hitObj);
      const root = entry ? this.getRootEntry(entry) : null;
      this.hoveredRemotePlayerId = null;
      this.hoveredEntry = root && root.body ? root : null;
      this.setPrompt(this.hoveredEntry ? 'E to pickup' : '', Boolean(this.hoveredEntry));
    } else {
      this.hoveredEntry = null;
      this.hoveredRemotePlayerId = null;
      this.setPrompt('', false);
    }
  }

  handleMouseMove(movementX, movementY) {
    if (!this.isPlaying || document.pointerLockElement !== this.renderer.domElement) return;
    const sensitivity = 0.0022;
    this.yaw -= movementX * sensitivity;
    this.pitch -= movementY * sensitivity;
    const limit = Math.PI / 2 - 0.05;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  step(dt) {
    if (!this.isPlaying || !this.world || !this.playerBody) return;

    const clampedDt = Math.min(dt, 0.05);
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const moveDir = new THREE.Vector3();

    if (!this.carriedByOther) {
      if (this.keysPressed.has('KeyW')) moveDir.add(forward);
      if (this.keysPressed.has('KeyS')) moveDir.sub(forward);
      if (this.keysPressed.has('KeyD')) moveDir.add(right);
      if (this.keysPressed.has('KeyA')) moveDir.sub(right);
      if (moveDir.lengthSq() > 0) moveDir.normalize();
    }

    const speed =
      this.keysPressed.has('ShiftLeft') || this.keysPressed.has('ShiftRight')
        ? this.sprintSpeed
        : this.walkSpeed;

    const targetVx = moveDir.x * speed;
    const targetVz = moveDir.z * speed;
    const accel = this.isGrounded ? 18 : 6;
    const blend = Math.min(1, accel * clampedDt);
    this.playerBody.velocity.x += (targetVx - this.playerBody.velocity.x) * blend;
    this.playerBody.velocity.z += (targetVz - this.playerBody.velocity.z) * blend;

    const rayFrom = new CANNON.Vec3(
      this.playerBody.position.x,
      this.playerBody.position.y - 0.45,
      this.playerBody.position.z
    );
    const rayTo = new CANNON.Vec3(
      this.playerBody.position.x,
      this.playerBody.position.y - 0.98,
      this.playerBody.position.z
    );
    const result = new CANNON.RaycastResult();
    this.world.raycastClosest(rayFrom, rayTo, { skipBackfaces: true }, result);
    this.isGrounded = result.hasHit && result.body !== this.playerBody;

    if (!this.carriedByOther && this.keysPressed.has('Space') && this.isGrounded) {
      this.playerBody.velocity.y = this.jumpSpeed;
    }

    this.world.step(1 / 120, clampedDt, 6);

    this.physicsEntries.forEach((entry) => {
      if (entry.parent || entry === this.heldEntry || !entry.body) return;
      if (!this.isEntryDynamic(entry)) return;
      entry.obj.position.set(entry.body.position.x, entry.body.position.y, entry.body.position.z);
      entry.obj.quaternion.set(
        entry.body.quaternion.x,
        entry.body.quaternion.y,
        entry.body.quaternion.z,
        entry.body.quaternion.w
      );
    });

    if (this.playerShadowMesh) {
      this.playerShadowMesh.position.set(
        this.playerBody.position.x,
        this.playerBody.position.y,
        this.playerBody.position.z
      );
    }
    this.camera.position.set(
      this.playerBody.position.x,
      this.playerBody.position.y + 0.65,
      this.playerBody.position.z
    );
    this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    this.camera.updateMatrixWorld();

    this.updateHoverAndHold();
    this._updateSayBubblePosition();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}