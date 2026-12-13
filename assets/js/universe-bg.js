/**
 * SYQORVA TECHNOLOGIES — Full-Page Immersive 3D Universe Background (Three.js)
 * Renders a continuous, high-contrast 3D digital space across all 6 color themes:
 *  - Multi-layer 3D starfield, bokeh energy orbs & foreground parallax motes
 *  - Dual undulating 3D digital wave terrains (lower ocean + upper harmonic canopy)
 *  - Soft volumetric light beams
 *  - Section-wise holographic 3D zones along the scroll corridor:
 *      Hero -> Services -> Portfolio -> Process -> Founder/About -> Contact
 *  - Live Light-mode high-contrast NormalBlending + 6 dynamic color theme palettes
 */

import * as THREE from "../vendor/three.module.js";

const UNIVERSE_THEMES = {
  dark: {
    isLight: false,
    clearHex: 0x030a18,
    clearAlpha: 0.92,
    fogHex: 0x030a18,
    fogDensity: 0.0068,
    ambientHex: 0x2563eb,
    dirHex: 0x00e5ff,
    particles: [0xe0f2fe, 0x00e5ff, 0x7dd3fc, 0x2563eb],
    waveLower: 0x00d8ff,
    waveUpper: 0x1a75ff,
    beamA: 0x00e5ff,
    beamB: 0x1a75ff,
    wireA: 0x00e5ff,
    wireB: 0x38bdf8,
    coreA: 0x0066ff,
    coreB: 0x00b8e6,
    netLine: 0x00e5ff,
    netPoint: 0xa5f3fc,
    pathway: 0x00e5ff,
    pulse: 0xe0f2fe,
  },
  light: {
    isLight: true,
    clearHex: 0xeef5ff,
    clearAlpha: 0.0,
    fogHex: 0xedf4fc,
    fogDensity: 0.0035,
    ambientHex: 0x1d4ed8,
    dirHex: 0x0284c7,
    particles: [0x0044cc, 0x0284c7, 0x1d4ed8, 0x0369a1],
    waveLower: 0x0052cc,
    waveUpper: 0x0284c7,
    beamA: 0x38bdf8,
    beamB: 0x60a5fa,
    wireA: 0x0044cc,
    wireB: 0x0284c7,
    coreA: 0x38bdf8,
    coreB: 0x60a5fa,
    netLine: 0x0052cc,
    netPoint: 0x0369a1,
    pathway: 0x0044cc,
    pulse: 0x0284c7,
  },
  emerald: {
    isLight: false,
    clearHex: 0x021210,
    clearAlpha: 0.92,
    fogHex: 0x021210,
    fogDensity: 0.0068,
    ambientHex: 0x059669,
    dirHex: 0x14f1d9,
    particles: [0xd1fae5, 0x14f1d9, 0x34d399, 0x059669],
    waveLower: 0x14f1d9,
    waveUpper: 0x059669,
    beamA: 0x14f1d9,
    beamB: 0x10b981,
    wireA: 0x14f1d9,
    wireB: 0x6ee7b7,
    coreA: 0x059669,
    coreB: 0x0d9488,
    netLine: 0x14f1d9,
    netPoint: 0xa7f3d0,
    pathway: 0x14f1d9,
    pulse: 0xecfdf5,
  },
  violet: {
    isLight: false,
    clearHex: 0x09051c,
    clearAlpha: 0.92,
    fogHex: 0x09051c,
    fogDensity: 0.0068,
    ambientHex: 0x7c3aed,
    dirHex: 0xe879f9,
    particles: [0xf5d0fe, 0xe879f9, 0xa78bfa, 0x7c3aed],
    waveLower: 0xe879f9,
    waveUpper: 0x7c3aed,
    beamA: 0xe879f9,
    beamB: 0x8b5cf6,
    wireA: 0xe879f9,
    wireB: 0xc084fc,
    coreA: 0x7c3aed,
    coreB: 0xc026d3,
    netLine: 0xe879f9,
    netPoint: 0xf5d0fe,
    pathway: 0xe879f9,
    pulse: 0xfdf4ff,
  },
  solar: {
    isLight: false,
    clearHex: 0x110a04,
    clearAlpha: 0.92,
    fogHex: 0x110a04,
    fogDensity: 0.0068,
    ambientHex: 0xea580c,
    dirHex: 0xfbbf24,
    particles: [0xfef3c7, 0xfbbf24, 0xf59e0b, 0xea580c],
    waveLower: 0xfbbf24,
    waveUpper: 0xea580c,
    beamA: 0xfbbf24,
    beamB: 0xf97316,
    wireA: 0xfbbf24,
    wireB: 0xfde68a,
    coreA: 0xea580c,
    coreB: 0xd97706,
    netLine: 0xfbbf24,
    netPoint: 0xfef3c7,
    pathway: 0xfbbf24,
    pulse: 0xfffbeb,
  },
  crimson: {
    isLight: false,
    clearHex: 0x12050b,
    clearAlpha: 0.92,
    fogHex: 0x12050b,
    fogDensity: 0.0068,
    ambientHex: 0xe11d48,
    dirHex: 0xfb7185,
    particles: [0xffe4e6, 0xfb7185, 0xf472b6, 0xe11d48],
    waveLower: 0xfb7185,
    waveUpper: 0xe11d48,
    beamA: 0xfb7185,
    beamB: 0xec4899,
    wireA: 0xfb7185,
    wireB: 0xfda4af,
    coreA: 0xe11d48,
    coreB: 0xec4899,
    netLine: 0xfb7185,
    netPoint: 0xffe4e6,
    pathway: 0xfb7185,
    pulse: 0xfff1f2,
  },
};

function createSoftGlowSprite() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.32, "rgba(255, 255, 255, 0.88)");
  grad.addColorStop(0.65, "rgba(255, 255, 255, 0.36)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createBeamTexture() {
  const width = 64;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const horiz = ctx.createLinearGradient(0, 0, width, 0);
  horiz.addColorStop(0, "rgba(255, 255, 255, 0)");
  horiz.addColorStop(0.5, "rgba(255, 255, 255, 1)");
  horiz.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = horiz;
  ctx.fillRect(0, 0, width, height);

  ctx.globalCompositeOperation = "destination-in";
  const vert = ctx.createLinearGradient(0, 0, 0, height);
  vert.addColorStop(0, "rgba(255, 255, 255, 0)");
  vert.addColorStop(0.28, "rgba(255, 255, 255, 0.85)");
  vert.addColorStop(0.72, "rgba(255, 255, 255, 0.85)");
  vert.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function initUniverseBackground({ canvas, onReady, onError }) {
  if (!canvas) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      premultipliedAlpha: false,
      antialias: window.innerWidth >= 768,
      powerPreference: "high-performance",
    });
  } catch (err) {
    if (onError) onError(err);
    return null;
  }

  const isMobile = window.innerWidth < 768;
  const dprCap = isMobile ? 1.25 : 1.7;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x030a18, 0.0068);

  const camera = new THREE.PerspectiveCamera(
    58,
    Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    0.1,
    190
  );
  camera.position.set(0, 0.4, 13);

  const ambientLight = new THREE.AmbientLight(0x2563eb, 1.3);
  scene.add(ambientLight);
  const dirLight = new THREE.DirectionalLight(0x00e5ff, 2.0);
  dirLight.position.set(8, 10, 12);
  scene.add(dirLight);

  const glowSprite = createSoftGlowSprite();
  const beamTexture = createBeamTexture();

  // Track theme-reactive materials
  const particleLayers = [];
  const waveMeshes = [];
  const lightBeams = [];
  const holoRefs = [];
  const networkClusters = [];

  // =========================================================================
  // 1. Multi-Layer 3D Particle Universe (Stars, Bokeh Motes & Near Orbs)
  // =========================================================================
  function buildParticleLayer(count, spreadX, spreadY, zStart, zRange, size, darkOp, lightOp) {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const baseY = new Float32Array(count);
    const speed = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * spreadX;
      const y = (Math.random() - 0.5) * spreadY;
      const z = zStart - Math.random() * zRange;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      baseY[i] = y;
      speed[i] = 0.3 + Math.random() * 0.85;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size,
      map: glowSprite,
      vertexColors: true,
      transparent: true,
      opacity: darkOp,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    scene.add(new THREE.Points(geom, mat));
    particleLayers.push({ geom, mat, baseY, speed, count, darkOp, lightOp });
  }

  buildParticleLayer(isMobile ? 800 : 2100, 64, 34, 15, 150, isMobile ? 0.34 : 0.42, 0.92, 0.86);
  buildParticleLayer(isMobile ? 320 : 850, 54, 28, 13, 142, isMobile ? 0.82 : 1.0, 0.85, 0.62);
  buildParticleLayer(isMobile ? 65 : 160, 40, 20, 11, 130, isMobile ? 1.35 : 1.65, 0.65, 0.42);

  // =========================================================================
  // 2. Dual Animated 3D Digital Wave Terrains
  // =========================================================================
  function createWaveMesh(width, depth, segX, segZ, yOffset, zOffset, isLower, darkOp, lightOp, amp) {
    const geom = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geom.rotateX(-Math.PI / 2);
    const posAttr = geom.attributes.position;
    const origY = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      origY[i] = posAttr.getY(i);
    }
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00d8ff,
      wireframe: true,
      transparent: true,
      opacity: darkOp,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(0, yOffset, zOffset);
    scene.add(mesh);
    waveMeshes.push({ mat, posAttr, origY, amp, isLower, darkOp, lightOp });
  }

  createWaveMesh(78, 165, isMobile ? 26 : 44, isMobile ? 40 : 72, -8.2, -50, true, 0.25, 0.42, 0.88);
  createWaveMesh(74, 155, isMobile ? 18 : 32, isMobile ? 28 : 50, 9.8, -52, false, 0.14, 0.24, 0.65);

  // =========================================================================
  // 3. Soft Volumetric Light Beams
  // =========================================================================
  const beamConfigs = [
    { x: -11, y: 1.5, z: -8, rotZ: 0.36, isA: true, w: 6.5, h: 48 },
    { x: 12.5, y: 2.5, z: -18, rotZ: -0.42, isA: false, w: 7.5, h: 52 },
    { x: -10.5, y: 0, z: -46, rotZ: 0.3, isA: true, w: 7.0, h: 50 },
    { x: 11, y: 1, z: -82, rotZ: -0.34, isA: true, w: 7.5, h: 52 },
    { x: -9, y: 2, z: -112, rotZ: 0.28, isA: false, w: 7.0, h: 48 },
  ];

  beamConfigs.forEach((b) => {
    const geom = new THREE.PlaneGeometry(b.w, b.h);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      map: beamTexture,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(geom, mat);
    beam.position.set(b.x, b.y, b.z);
    beam.rotation.z = b.rotZ;
    scene.add(beam);
    lightBeams.push({ mesh: beam, mat, isA: b.isA });
  });

  // =========================================================================
  // 4. Section-Wise Holographic 3D Geometric Environments
  // =========================================================================
  const rotatingObjects = [];
  function addHolo(geometry, pos, speed, isPrimary = true, wireOp = 0.5, coreOp = 0.11, lightWireOp = 0.65) {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x0066ff,
      transparent: true,
      opacity: coreOp,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      wireframe: true,
      transparent: true,
      opacity: wireOp,
      blending: THREE.AdditiveBlending,
    });
    group.add(new THREE.Mesh(geometry, coreMat));
    group.add(new THREE.Mesh(geometry, wireMat));
    group.position.set(...pos);
    scene.add(group);

    rotatingObjects.push({ mesh: group, rx: speed[0], ry: speed[1], baseY: pos[1] });
    holoRefs.push({ wireMat, coreMat, isPrimary, wireOp, coreOp, lightWireOp });
    return group;
  }

  // (A) Hero Backdrop Zone
  addHolo(new THREE.IcosahedronGeometry(2.5, 0), [-13.5, 4.4, -7], [0.16, 0.24], true, 0.4, 0.09, 0.58);
  addHolo(new THREE.BoxGeometry(2.3, 2.3, 2.3), [-12.2, -5.2, -10], [-0.14, 0.22], false, 0.36, 0.08, 0.55);
  addHolo(new THREE.TorusGeometry(3.1, 0.1, 10, 64), [14.8, 5.2, -14], [0.12, -0.2], true, 0.36, 0.09, 0.55);
  addHolo(new THREE.OctahedronGeometry(2.1, 0), [13.2, -4.6, -9], [0.22, 0.18], false, 0.42, 0.1, 0.6);

  // (B) Services Zone
  addHolo(new THREE.BoxGeometry(3.1, 3.1, 3.1), [-11.5, 3.3, -25], [0.19, 0.27], true, 0.58, 0.13, 0.72);
  addHolo(new THREE.OctahedronGeometry(2.5, 0), [11.6, -2.6, -30], [0.24, -0.21], false, 0.56, 0.13, 0.7);
  addHolo(new THREE.TorusGeometry(2.8, 0.14, 12, 56), [-9.8, -4.1, -35], [0.16, 0.26], true, 0.58, 0.14, 0.72);
  addHolo(new THREE.IcosahedronGeometry(2.1, 0), [10.6, 4.2, -23], [-0.2, 0.18], false, 0.54, 0.12, 0.68);

  // (C) Dynamic Connecting / Disconnecting Network Nodes
  function createDynamicNetworkCluster(centerZ, nodeTotal, spreadX, spreadY, threshold) {
    const nodes = [];
    for (let i = 0; i < nodeTotal; i++) {
      nodes.push({
        pos: new THREE.Vector3(
          (Math.random() - 0.5) * spreadX,
          (Math.random() - 0.5) * spreadY,
          centerZ + (Math.random() - 0.5) * 14
        ),
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 0.55,
          (Math.random() - 0.5) * 0.4
        ),
        centerZ,
        spreadX,
        spreadY,
      });
    }

    const maxSegs = (nodeTotal * (nodeTotal - 1)) / 2;
    const linePos = new Float32Array(maxSegs * 6);
    const lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
    lineGeom.setDrawRange(0, 0);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.LineSegments(lineGeom, lineMat));

    const ptPos = new Float32Array(nodeTotal * 3);
    const ptGeom = new THREE.BufferGeometry();
    ptGeom.setAttribute("position", new THREE.BufferAttribute(ptPos, 3));
    const ptMat = new THREE.PointsMaterial({
      size: isMobile ? 0.58 : 0.72,
      map: glowSprite,
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    scene.add(new THREE.Points(ptGeom, ptMat));

    networkClusters.push({ nodes, lineGeom, linePos, lineMat, ptGeom, ptPos, ptMat, threshold });
  }

  createDynamicNetworkCluster(-4, isMobile ? 12 : 20, 30, 15, isMobile ? 9.5 : 10.2);
  createDynamicNetworkCluster(-28, isMobile ? 16 : 26, 28, 14, isMobile ? 9.2 : 10.0);
  createDynamicNetworkCluster(-114, isMobile ? 16 : 26, 26, 13, isMobile ? 9.2 : 10.0);

  // (D) Portfolio Zone
  addHolo(new THREE.TorusGeometry(6.8, 0.11, 12, 84), [0, 0, -53], [0.07, 0.16], true, 0.54, 0.1, 0.65);
  addHolo(new THREE.TorusGeometry(8.8, 0.1, 12, 84), [0, 0, -57], [-0.08, -0.12], false, 0.48, 0.1, 0.6);
  addHolo(new THREE.BoxGeometry(3.2, 2.0, 0.28), [-11.2, 2.4, -52], [0.12, 0.22], true, 0.5, 0.14, 0.65);
  addHolo(new THREE.BoxGeometry(3.2, 2.0, 0.28), [11.4, -2.2, -55], [-0.1, -0.2], false, 0.5, 0.14, 0.65);

  // (E) Process Zone
  const pathwayCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-12, -3.8, -68),
    new THREE.Vector3(-4.5, 2.6, -74),
    new THREE.Vector3(5.0, -2.0, -80),
    new THREE.Vector3(12, 2.8, -86),
  ]);
  const pathwayGeom = new THREE.TubeGeometry(pathwayCurve, 56, 0.14, 10, false);
  const pathwayMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Mesh(pathwayGeom, pathwayMat));

  const pathwayPulses = [];
  const pulseGeom = new THREE.SphereGeometry(0.32, 14, 14);
  const pulseMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  for (let i = 0; i < 8; i++) {
    const pm = new THREE.Mesh(pulseGeom, pulseMat);
    scene.add(pm);
    pathwayPulses.push({ mesh: pm, progress: i / 8, speed: 0.15 });
  }

  // (F) Founder / About Zone
  addHolo(new THREE.IcosahedronGeometry(3.6, 1), [-10.2, 1.4, -97], [0.12, 0.18], true, 0.54, 0.12, 0.66);
  addHolo(new THREE.TorusGeometry(4.8, 0.12, 10, 72), [10.4, -1.2, -101], [-0.1, 0.22], false, 0.54, 0.12, 0.66);

  // (G) Contact Zone
  addHolo(new THREE.TorusGeometry(5.6, 0.1, 10, 72), [0, 0.4, -116], [0.09, 0.14], true, 0.48, 0.1, 0.6);

  // =========================================================================
  // Live Theme Synchronization (Dark / Light / Emerald / Violet / Solar / Crimson)
  // =========================================================================
  let currentPalette = UNIVERSE_THEMES.dark;

  function applyThemePalette() {
    const themeKey = document.documentElement.getAttribute("data-theme") || "dark";
    const pal = UNIVERSE_THEMES[themeKey] || UNIVERSE_THEMES.dark;
    currentPalette = pal;
    const blending = pal.isLight ? THREE.NormalBlending : THREE.AdditiveBlending;

    renderer.setClearColor(pal.clearHex, pal.clearAlpha);
    scene.fog.color.setHex(pal.fogHex);
    scene.fog.density = pal.fogDensity;

    ambientLight.color.setHex(pal.ambientHex);
    dirLight.color.setHex(pal.dirHex);

    const paletteColors = pal.particles.map((h) => new THREE.Color(h));
    particleLayers.forEach((layer) => {
      const colAttr = layer.geom.attributes.color;
      for (let i = 0; i < layer.count; i++) {
        const c = paletteColors[i % paletteColors.length];
        colAttr.setXYZ(i, c.r, c.g, c.b);
      }
      colAttr.needsUpdate = true;
      layer.mat.blending = blending;
      layer.mat.opacity = pal.isLight ? layer.lightOp : layer.darkOp;
      layer.mat.needsUpdate = true;
    });

    waveMeshes.forEach((w) => {
      w.mat.color.setHex(w.isLower ? pal.waveLower : pal.waveUpper);
      w.mat.blending = blending;
      w.mat.opacity = pal.isLight ? w.lightOp : w.darkOp;
      w.mat.needsUpdate = true;
    });

    lightBeams.forEach((b) => {
      b.mat.color.setHex(b.isA ? pal.beamA : pal.beamB);
      b.mat.blending = blending;
      b.mat.needsUpdate = true;
    });

    holoRefs.forEach((h) => {
      h.wireMat.color.setHex(h.isPrimary ? pal.wireA : pal.wireB);
      h.wireMat.blending = blending;
      h.wireMat.opacity = pal.isLight ? h.lightWireOp : h.wireOp;
      h.wireMat.needsUpdate = true;

      h.coreMat.color.setHex(h.isPrimary ? pal.coreA : pal.coreB);
      h.coreMat.blending = blending;
      h.coreMat.opacity = pal.isLight ? 0.08 : h.coreOp;
      h.coreMat.needsUpdate = true;
    });

    networkClusters.forEach((cl) => {
      cl.lineMat.color.setHex(pal.netLine);
      cl.lineMat.blending = blending;
      cl.lineMat.opacity = pal.isLight ? 0.44 : 0.3;
      cl.lineMat.needsUpdate = true;

      cl.ptMat.color.setHex(pal.netPoint);
      cl.ptMat.blending = blending;
      cl.ptMat.opacity = pal.isLight ? 0.85 : 0.96;
      cl.ptMat.needsUpdate = true;
    });

    pathwayMat.color.setHex(pal.pathway);
    pathwayMat.blending = blending;
    pathwayMat.opacity = pal.isLight ? 0.82 : 0.7;
    pathwayMat.needsUpdate = true;

    pulseMat.color.setHex(pal.pulse);

    if (typeof ripplePool !== "undefined") {
      ripplePool.forEach((rp) => {
        rp.mat.color.setHex(pal.wireA);
        rp.mat.blending = blending;
        rp.mat.needsUpdate = true;
      });
    }
  }

  // Interactive Click / Tap 3D Shockwave Ripple Pool
  const ripplePool = [];
  const rippleGeom = new THREE.RingGeometry(0.42, 0.56, 36);
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(rippleGeom, mat);
    mesh.visible = false;
    scene.add(mesh);
    ripplePool.push({ mesh, mat, active: false, age: 0, duration: 1.05 });
  }
  let nextRippleIdx = 0;

  function triggerRipple(clientX, clientY) {
    const rp = ripplePool[nextRippleIdx];
    nextRippleIdx = (nextRippleIdx + 1) % ripplePool.length;
    const nx = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -(clientY / Math.max(1, window.innerHeight)) * 2 + 1;
    const zDist = 14;
    const vH = 2 * Math.tan((camera.fov * Math.PI) / 360) * zDist;
    const vW = vH * camera.aspect;

    rp.mesh.position.set(
      camera.position.x + nx * (vW * 0.5),
      camera.position.y + ny * (vH * 0.5),
      camera.position.z - zDist
    );
    rp.mesh.scale.setScalar(0.35);
    rp.mesh.visible = true;
    rp.active = true;
    rp.age = 0;
  }

  function handlePointerDown(e) {
    if (e && typeof e.clientX === "number") {
      triggerRipple(e.clientX, e.clientY);
    }
  }
  window.addEventListener("pointerdown", handlePointerDown, { passive: true });

  applyThemePalette();
  const themeObserver = new MutationObserver(applyThemePalette);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  // =========================================================================
  // Resize, Scroll Camera Flight, Pointer Parallax & Pause Handling
  // =========================================================================
  function onResize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  window.addEventListener("resize", onResize, { passive: true });
  onResize();

  let targetMouseX = 0;
  let targetMouseY = 0;
  let currentMouseX = 0;
  let currentMouseY = 0;

  function handlePointerMove(e) {
    targetMouseX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    targetMouseY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  }
  window.addEventListener("pointermove", handlePointerMove, { passive: true });

  let targetScrollProgress = 0;
  let currentScrollProgress = 0;

  function updateScrollTarget() {
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    targetScrollProgress = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
  }
  window.addEventListener("scroll", updateScrollTarget, { passive: true });
  updateScrollTarget();

  let isPaused = false;
  let rafId = null;
  let lastTime = performance.now();
  let elapsed = 0;

  function handleVisibilityChange() {
    if (!document.hidden && !isPaused && rafId === null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(animate);
    }
  }
  document.addEventListener("visibilitychange", handleVisibilityChange);

  function updateNetworkCluster(cluster, dt) {
    const { nodes, lineGeom, linePos, ptGeom, ptPos, threshold } = cluster;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      n.pos.addScaledVector(n.vel, dt);

      if (Math.abs(n.pos.x) > n.spreadX * 0.5) n.vel.x *= -1;
      if (Math.abs(n.pos.y) > n.spreadY * 0.5) n.vel.y *= -1;
      if (Math.abs(n.pos.z - n.centerZ) > 7.5) n.vel.z *= -1;

      ptPos[i * 3] = n.pos.x;
      ptPos[i * 3 + 1] = n.pos.y;
      ptPos[i * 3 + 2] = n.pos.z;
    }
    ptGeom.attributes.position.needsUpdate = true;

    let segIdx = 0;
    const threshSq = threshold * threshold;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (nodes[i].pos.distanceToSquared(nodes[j].pos) < threshSq) {
          linePos[segIdx * 6] = nodes[i].pos.x;
          linePos[segIdx * 6 + 1] = nodes[i].pos.y;
          linePos[segIdx * 6 + 2] = nodes[i].pos.z;
          linePos[segIdx * 6 + 3] = nodes[j].pos.x;
          linePos[segIdx * 6 + 4] = nodes[j].pos.y;
          linePos[segIdx * 6 + 5] = nodes[j].pos.z;
          segIdx += 1;
        }
      }
    }
    lineGeom.setDrawRange(0, segIdx * 2);
    lineGeom.attributes.position.needsUpdate = true;
  }

  function animate(now) {
    if (document.hidden || isPaused) {
      rafId = null;
      return;
    }

    const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    currentScrollProgress += (targetScrollProgress - currentScrollProgress) * 0.085;
    currentMouseX += (targetMouseX - currentMouseX) * 0.055;
    currentMouseY += (targetMouseY - currentMouseY) * 0.055;

    const camZ = 13 - currentScrollProgress * 116;
    const camX = Math.sin(currentScrollProgress * Math.PI * 2) * 1.8 + currentMouseX * 2.1;
    const camY = 0.4 + Math.cos(elapsed * 0.35) * 0.28 - currentMouseY * 1.25;

    camera.position.set(camX, camY, camZ);
    camera.lookAt(currentMouseX * 0.65, -currentMouseY * 0.45, camZ - 18);
    camera.rotation.z += -currentMouseX * 0.024;

    particleLayers.forEach((layer, layerIdx) => {
      const posAttr = layer.geom.attributes.position;
      const amp = layerIdx === 2 ? 0.72 : 0.48;
      for (let i = 0; i < layer.count; i++) {
        posAttr.setY(i, layer.baseY[i] + Math.sin(elapsed * layer.speed[i] + i) * amp);
      }
      posAttr.needsUpdate = true;
    });

    waveMeshes.forEach((wave, wIdx) => {
      const { posAttr, origY, amp } = wave;
      const phase = wIdx * 1.4;
      for (let i = 0; i < posAttr.count; i++) {
        const wx = posAttr.getX(i);
        const wz = posAttr.getZ(i);
        const wy =
          origY[i] +
          Math.sin(wx * 0.16 + elapsed * 1.15 + phase) * amp +
          Math.cos(wz * 0.14 + elapsed * 0.92) * (amp * 0.75);
        posAttr.setY(i, wy);
      }
      posAttr.needsUpdate = true;
    });

    rotatingObjects.forEach((obj, idx) => {
      obj.mesh.rotation.x += obj.rx * dt;
      obj.mesh.rotation.y += obj.ry * dt;
      obj.mesh.position.y = obj.baseY + Math.sin(elapsed * 0.85 + idx) * 0.42;
    });

    const baseBeamOp = currentPalette.isLight ? 0.14 : 0.16;
    lightBeams.forEach((b, idx) => {
      b.mat.opacity = baseBeamOp + Math.sin(elapsed * 0.75 + idx * 1.4) * 0.04;
    });

    networkClusters.forEach((cl) => updateNetworkCluster(cl, dt));

    pathwayPulses.forEach((p) => {
      const next = ((p.progress + p.speed * dt) % 1 + 1) % 1;
      p.progress = Math.max(0, Math.min(0.9999, next));
      pathwayCurve.getPointAt(p.progress, p.mesh.position);
    });

    ripplePool.forEach((rp) => {
      if (!rp.active) return;
      rp.age += dt;
      const t = rp.age / rp.duration;
      if (t >= 1) {
        rp.active = false;
        rp.mesh.visible = false;
        rp.mat.opacity = 0;
        return;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      rp.mesh.scale.setScalar(0.35 + ease * 5.2);
      rp.mat.opacity = (currentPalette.isLight ? 0.55 : 0.72) * (1 - t);
    });

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  renderer.render(scene, camera);
  if (onReady) onReady();
  rafId = requestAnimationFrame(animate);

  return {
    setPaused(paused) {
      isPaused = Boolean(paused);
      if (!isPaused && !document.hidden && rafId === null) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    },
    destroy() {
      isPaused = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", updateScrollTarget);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      renderer.dispose();
    },
  };
}
