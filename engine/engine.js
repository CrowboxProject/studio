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

function enableWorldTiling(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vCbWorldPos;\nvarying vec3 vCbWorldNormal;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCbWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCbWorldNormal = normalize(mat3(modelMatrix) * objectNormal);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vCbWorldPos;\nvarying vec3 vCbWorldNormal;\nuniform mat3 mapTransform;'
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  vec3 cbN = abs(normalize(vCbWorldNormal));
  vec3 cbW = pow(cbN, vec3(6.0));
  cbW /= max(cbW.x + cbW.y + cbW.z, 1e-5);
  vec4 cbX = texture2D(map, (mapTransform * vec3(vCbWorldPos.zy, 1.0)).xy);
  vec4 cbY = texture2D(map, (mapTransform * vec3(vCbWorldPos.xz, 1.0)).xy);
  vec4 cbZ = texture2D(map, (mapTransform * vec3(vCbWorldPos.xy, 1.0)).xy);
  diffuseColor *= cbX * cbW.x + cbY * cbW.y + cbZ * cbW.z;
#endif`
      );
  };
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
    if (!obj || obj.userData.type === 'light') return;
    const mat = obj.material;
    if (!mat || Array.isArray(mat)) return;

    const type = obj.userData.type;
    const canUsePattern = type !== 'sign' && type !== 'barrier';
    const materialName = obj.userData.material || 'smooth';
    const shininess = Math.min(1, Math.max(0, Number(obj.userData.shininess) || 0));

    if (canUsePattern && materialName !== (obj.userData._appliedMaterial || 'smooth')) {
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
        if (!mat.userData.cbWorldTiling) {
          mat.userData.cbWorldTiling = true;
          enableWorldTiling(mat);
        }
        mat.map = tex;
        obj.userData._generatedMap = tex;
      } else {
        mat.map = null;
      }
      mat.needsUpdate = true;
      obj.userData._appliedMaterial = materialName;
    }

    if ('roughness' in mat) mat.roughness = 1 - shininess;
    if ('envMapIntensity' in mat) mat.envMapIntensity = 0.35 + shininess * 1.65;
    if ('metalness' in mat) mat.metalness = 0.05 + shininess * 0.45;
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
      obj.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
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
      if (data.type === 'light') return;

      const isDynamic = Boolean(data.physics);
      const weightLbs = typeof data.weight === 'number' && data.weight > 0 ? data.weight : 10;
      const massKg = isDynamic ? Math.max(0.01, weightLbs * LBS_TO_KG) : 0;
      const entry = {
        obj,
        body: null,
        isDynamic,
        holdable: Boolean(data.holdable),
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
      rootEntries.push(entry);
    });
    rootEntries.forEach((entry) => {
      if (entry.children.length) this.rebuildGroupBody(entry);
    });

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
    this.hoveredEntry = null;
    this.heldEntry = null;
    this.heldOriginalScale = null;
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
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}