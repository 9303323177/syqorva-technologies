/**
 * SYQORVA TECHNOLOGIES — Interactive 3D Digital Globe (Three.js)
 * Lazy-loaded only on WebGL-capable devices when reduced motion is not requested.
 * Features:
 *  - Procedural digital Earth lattice + geodesic wireframe + Fresnel atmosphere halo
 *  - Glowing network connection arcs with traveling data-pulse particles
 *  - Ambient 3D floating electric-blue & cyan light particles
 *  - 8 orbiting 3D-projected technology icon chips on tilted orbital planes
 *  - Mouse parallax, pointer/touch drag rotation, offscreen pause, and pause toggle
 */

import * as THREE from "../vendor/three.module.js";

const GLOBE_THEMES = {
  dark: {
    ambient: 0x1e4b8f,
    key: 0x00d8ff,
    rim: 0x0055ff,
    coreColor: 0x051430,
    coreEmissive: 0x041a44,
    wire: 0x0d74ff,
    atmos: 0x00c8ff,
    nodeA: 0x1a7cff,
    nodeB: 0x00e5ff,
    arcA: 0x00d8ff,
    arcB: 0x2563eb,
    pulse: 0xa5f3fc,
    ringA: 0x00c8ff,
    ringB: 0x2563eb,
    ringC: 0x38bdf8,
  },
  light: {
    ambient: 0x3b82f6,
    key: 0x38bdf8,
    rim: 0x1d4ed8,
    coreColor: 0x0b2a5c,
    coreEmissive: 0x0a224d,
    wire: 0x38bdf8,
    atmos: 0x0284c7,
    nodeA: 0x60a5fa,
    nodeB: 0x00e5ff,
    arcA: 0x38bdf8,
    arcB: 0x0284c7,
    pulse: 0xe0f2fe,
    ringA: 0x0284c7,
    ringB: 0x0052cc,
    ringC: 0x0369a1,
  },
  emerald: {
    ambient: 0x065f46,
    key: 0x14f1d9,
    rim: 0x059669,
    coreColor: 0x03201b,
    coreEmissive: 0x042b23,
    wire: 0x10b981,
    atmos: 0x14f1d9,
    nodeA: 0x059669,
    nodeB: 0x14f1d9,
    arcA: 0x14f1d9,
    arcB: 0x10b981,
    pulse: 0xa7f3d0,
    ringA: 0x14f1d9,
    ringB: 0x059669,
    ringC: 0x34d399,
  },
  violet: {
    ambient: 0x4c1d95,
    key: 0xe879f9,
    rim: 0x7c3aed,
    coreColor: 0x13082e,
    coreEmissive: 0x1c0b42,
    wire: 0x8b5cf6,
    atmos: 0xe879f9,
    nodeA: 0x7c3aed,
    nodeB: 0xe879f9,
    arcA: 0xe879f9,
    arcB: 0x8b5cf6,
    pulse: 0xf5d0fe,
    ringA: 0xe879f9,
    ringB: 0x7c3aed,
    ringC: 0xc084fc,
  },
  solar: {
    ambient: 0x9a3412,
    key: 0xfbbf24,
    rim: 0xea580c,
    coreColor: 0x211106,
    coreEmissive: 0x2e1708,
    wire: 0xf97316,
    atmos: 0xfbbf24,
    nodeA: 0xea580c,
    nodeB: 0xfbbf24,
    arcA: 0xfbbf24,
    arcB: 0xf97316,
    pulse: 0xfef3c7,
    ringA: 0xfbbf24,
    ringB: 0xea580c,
    ringC: 0xf59e0b,
  },
  crimson: {
    ambient: 0x9f1239,
    key: 0xfb7185,
    rim: 0xe11d48,
    coreColor: 0x240813,
    coreEmissive: 0x330b1b,
    wire: 0xf43f5e,
    atmos: 0xfb7185,
    nodeA: 0xe11d48,
    nodeB: 0xfb7185,
    arcA: 0xfb7185,
    arcB: 0xec4899,
    pulse: 0xffe4e6,
    ringA: 0xfb7185,
    ringB: 0xe11d48,
    ringC: 0xf472b6,
  },
};

/**
 * Pseudo-continent density mask so the glowing surface nodes evoke a realistic
 * planetary digital network rather than uniform noise.
 */
function getLandSignal(lat, lon) {
  const n1 =
    Math.sin(lon * 2.1 + 0.4) * Math.cos(lat * 2.4 - 0.2) +
    0.55 * Math.sin(lon * 4.3 - 1.1) * Math.sin(lat * 3.7 + 0.7) +
    0.3 * Math.cos(lon * 7.1 + lat * 5.2);
  const polarFade = Math.cos(lat * 0.9);
  return n1 * polarFade;
}

/**
 * Convert spherical coordinates (radius, lat, lon) to THREE.Vector3.
 */
function latLonToVec3(radius, lat, lon) {
  const x = radius * Math.cos(lat) * Math.cos(lon);
  const y = radius * Math.sin(lat);
  const z = radius * Math.cos(lat) * Math.sin(lon);
  return new THREE.Vector3(x, y, z);
}

/**
 * Create a circular soft-glow sprite texture in memory for crisp particles.
 */
function createGlowTexture() {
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
  grad.addColorStop(0.28, "rgba(255, 255, 255, 0.85)");
  grad.addColorStop(0.65, "rgba(255, 255, 255, 0.25)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function initHeroGlobe({
  stage,
  canvas,
  orbitItems,
  pauseButton,
  onReady,
  onError,
}) {
  if (!stage || !canvas) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch (err) {
    if (onError) onError(err);
    return null;
  }

  const isCompactViewport = window.innerWidth < 768;
  const maxDpr = isCompactViewport ? 1.5 : 1.85;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0.12, 6.45);

  // Lighting: deep navy base with electric blue + cyan rim lights
  const ambientLight = new THREE.AmbientLight(0x1e4b8f, 1.4);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0x00d8ff, 2.2);
  keyLight.position.set(5, 3, 5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x0055ff, 2.0);
  rimLight.position.set(-5, -2, -4);
  scene.add(rimLight);

  const glowTexture = createGlowTexture();
  const globeRadius = 1.68;

  // Root group controlled by continuous spin + mouse/touch interaction
  const globeGroup = new THREE.Group();
  globeGroup.rotation.x = 0.22;
  globeGroup.rotation.z = -0.1;
  scene.add(globeGroup);

  // 1. Dark navy metallic core sphere
  const coreGeom = new THREE.SphereGeometry(globeRadius * 0.985, 48, 48);
  const coreMat = new THREE.MeshPhongMaterial({
    color: 0x051430,
    emissive: 0x041a44,
    emissiveIntensity: 0.7,
    specular: 0x00c8ff,
    shininess: 32,
    transparent: true,
    opacity: 0.94,
  });
  const coreMesh = new THREE.Mesh(coreGeom, coreMat);
  globeGroup.add(coreMesh);

  // 2. Subtle geodesic wireframe shell
  const wireGeom = new THREE.IcosahedronGeometry(globeRadius * 1.003, 3);
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x0d74ff,
    wireframe: true,
    transparent: true,
    opacity: 0.16,
  });
  const wireMesh = new THREE.Mesh(wireGeom, wireMat);
  globeGroup.add(wireMesh);

  // 3. Fresnel atmosphere rim glow shader
  const atmosGeom = new THREE.SphereGeometry(globeRadius * 1.13, 48, 48);
  const atmosMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(0x00c8ff) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewPos = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float intensity = pow(0.68 - dot(vNormal, -viewDir), 3.4);
        gl_FragColor = vec4(uColor, clamp(intensity, 0.0, 0.75));
      }
    `,
  });
  const atmosMesh = new THREE.Mesh(atmosGeom, atmosMat);
  scene.add(atmosMesh);

  // 4. Procedural land/network surface nodes (Fibonacci lattice)
  const totalSamplePoints = isCompactViewport ? 950 : 1650;
  const nodePositions = [];
  const nodeColors = [];
  const nodeMixFactors = [];
  const hubNodes = [];
  const goldenRatio = (1 + Math.sqrt(5)) / 2;

  const cyanColor = new THREE.Color(0x00e5ff);
  const blueColor = new THREE.Color(0x1a7cff);

  for (let i = 0; i < totalSamplePoints; i++) {
    const t = i / totalSamplePoints;
    const inclination = Math.acos(1 - 2 * t);
    const azimuth = (2 * Math.PI * i) / goldenRatio;
    const lat = Math.PI / 2 - inclination;
    const lon = (azimuth % (Math.PI * 2)) - Math.PI;

    const signal = getLandSignal(lat, lon);
    // Keep land clusters dense + sparse ocean network beacons
    if (signal > 0.04 || i % 19 === 0) {
      const pos = latLonToVec3(globeRadius * 1.012, lat, lon);
      nodePositions.push(pos.x, pos.y, pos.z);

      const mixFactor = THREE.MathUtils.clamp((signal + 0.3) * 0.85, 0, 1);
      nodeMixFactors.push(mixFactor);
      const col = blueColor.clone().lerp(cyanColor, mixFactor);
      nodeColors.push(col.r, col.g, col.b);

      if (signal > 0.42 && hubNodes.length < 24 && i % 7 === 0) {
        hubNodes.push(pos.clone());
      }
    }
  }

  const nodesGeom = new THREE.BufferGeometry();
  nodesGeom.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(nodePositions, 3)
  );
  nodesGeom.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(nodeColors, 3)
  );

  const nodesMat = new THREE.PointsMaterial({
    size: isCompactViewport ? 0.055 : 0.062,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const nodesPoints = new THREE.Points(nodesGeom, nodesMat);
  globeGroup.add(nodesPoints);

  // 5. Digital network arcs + animated glowing data pulses across the globe
  const arcCurves = [];
  const arcLines = [];
  const arcPulseData = [];
  const pulseGeom = new THREE.SphereGeometry(0.032, 10, 10);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xa5f3fc,
    transparent: true,
    opacity: 0.95,
  });

  const arcCount = Math.min(hubNodes.length, isCompactViewport ? 10 : 16);
  for (let i = 0; i < arcCount; i++) {
    const start = hubNodes[i];
    const end = hubNodes[(i * 5 + 3) % hubNodes.length];
    if (!start || !end || start.distanceTo(end) < 0.9) continue;

    const mid = start.clone().add(end).multiplyScalar(0.5);
    const arcHeight = globeRadius + 0.18 + start.distanceTo(end) * 0.16;
    mid.normalize().multiplyScalar(arcHeight);

    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    arcCurves.push(curve);

    const arcPoints = curve.getPoints(36);
    const arcGeom = new THREE.BufferGeometry().setFromPoints(arcPoints);
    const arcMat = new THREE.LineBasicMaterial({
      color: i % 2 === 0 ? 0x00d8ff : 0x2563eb,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
    });
    const arcLine = new THREE.Line(arcGeom, arcMat);
    globeGroup.add(arcLine);
    arcLines.push({ mat: arcMat, isA: i % 2 === 0 });

    const pulseMesh = new THREE.Mesh(pulseGeom, pulseMat);
    globeGroup.add(pulseMesh);
    arcPulseData.push({
      curve,
      mesh: pulseMesh,
      progress: (i / arcCount) % 1,
      speed: 0.18 + (i % 4) * 0.055,
    });
  }

  // 6. Tilted orbital energy rings around the globe
  const orbitalRings = [];
  const ringConfigs = [
    { radius: globeRadius * 1.32, tiltX: 1.15, tiltY: 0.35, color: 0x00c8ff, opacity: 0.24 },
    { radius: globeRadius * 1.46, tiltX: -0.95, tiltY: -0.45, color: 0x2563eb, opacity: 0.22 },
    { radius: globeRadius * 1.56, tiltX: 0.42, tiltY: 1.1, color: 0x38bdf8, opacity: 0.16 },
  ];

  ringConfigs.forEach((cfg) => {
    const ringGeom = new THREE.TorusGeometry(cfg.radius, 0.008, 8, 120);
    const ringMat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: cfg.opacity,
      blending: THREE.AdditiveBlending,
    });
    const ringMesh = new THREE.Mesh(ringGeom, ringMat);
    ringMesh.rotation.set(cfg.tiltX, cfg.tiltY, 0);
    scene.add(ringMesh);
    orbitalRings.push(ringMesh);
  });

  // 7. Ambient floating cyan & blue 3D light particles
  const particleCount = isCompactViewport ? 90 : 190;
  const pPos = new Float32Array(particleCount * 3);
  const pCol = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const r = 2.1 + Math.random() * 2.2;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pPos[i * 3 + 1] = r * Math.cos(phi) * 0.85;
    pPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const col = i % 3 === 0 ? cyanColor : blueColor;
    pCol[i * 3] = col.r;
    pCol[i * 3 + 1] = col.g;
    pCol[i * 3 + 2] = col.b;
  }

  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  starGeom.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const starMat = new THREE.PointsMaterial({
    size: 0.075,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starField = new THREE.Points(starGeom, starMat);
  scene.add(starField);

  // 8. Orbiting technology icons configuration (separate tilted 3D orbital paths
  // sized cleanly inside the stage so labels never clip at the viewport edge)
  const orbitPaths = [
    { rx: 1.98, rz: 1.85, tiltX: 0.42, tiltZ: 0.24, speed: 0.22, angle: 0.1 },
    { rx: 2.08, rz: 1.9, tiltX: -0.46, tiltZ: -0.3, speed: 0.19, angle: 1.75 },
    { rx: 2.02, rz: 1.94, tiltX: 0.22, tiltZ: -0.52, speed: 0.24, angle: 3.1 },
    { rx: 2.12, rz: 1.84, tiltX: -0.26, tiltZ: 0.5, speed: 0.18, angle: 4.5 },
    { rx: 1.94, rz: 1.98, tiltX: 0.58, tiltZ: -0.18, speed: 0.21, angle: 0.9 },
    { rx: 2.06, rz: 1.88, tiltX: -0.54, tiltZ: 0.32, speed: 0.19, angle: 2.55 },
    { rx: 1.96, rz: 1.92, tiltX: 0.34, tiltZ: 0.56, speed: 0.23, angle: 3.95 },
    { rx: 2.04, rz: 1.86, tiltX: -0.36, tiltZ: -0.48, speed: 0.2, angle: 5.35 },
  ];

  const tempVec = new THREE.Vector3();
  const tempEuler = new THREE.Euler();

  // Resize handling & cached badge half-widths for exact boundary clamping
  let stageWidth = 1;
  let stageHeight = 1;
  let iconHalfWidths = orbitItems.map((el) => el.offsetWidth * 0.5 + 8);

  function updateSize() {
    const rect = stage.getBoundingClientRect();
    stageWidth = Math.max(1, rect.width);
    stageHeight = Math.max(1, rect.height);
    camera.aspect = stageWidth / stageHeight;
    // Scale camera distance gracefully on narrow mobile containers
    camera.position.z = stageWidth < 420 ? 7.2 : 6.45;
    camera.updateProjectionMatrix();
    renderer.setSize(stageWidth, stageHeight, false);
    iconHalfWidths = orbitItems.map((el) => el.offsetWidth * 0.5 + 8);
  }

  updateSize();
  const resizeObserver = new ResizeObserver(updateSize);
  resizeObserver.observe(stage);

  // Mouse parallax + drag / touch rotation interaction
  let targetMouseX = 0;
  let targetMouseY = 0;
  let currentMouseX = 0;
  let currentMouseY = 0;

  let isDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let dragVelocityX = 0;
  let dragVelocityY = 0;

  function onPointerMove(e) {
    const rect = stage.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    targetMouseX = THREE.MathUtils.clamp(nx, -1.2, 1.2);
    targetMouseY = THREE.MathUtils.clamp(ny, -1.2, 1.2);

    if (isDragging) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      dragVelocityY = dx * 0.006;
      dragVelocityX = dy * 0.004;
      globeGroup.rotation.y += dragVelocityY;
      globeGroup.rotation.x = THREE.MathUtils.clamp(
        globeGroup.rotation.x + dragVelocityX,
        -0.85,
        0.95
      );
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    }
  }

  function onPointerDown(e) {
    // Allow clicking icon badges cleanly without starting drag hijack
    if (e.target.closest(".orbit-icon")) return;
    isDragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  }

  function onPointerUp() {
    isDragging = false;
  }

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  stage.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointerup", onPointerUp, { passive: true });

  // Animation state & offscreen/pause handling
  let isPausedByUser = false;
  let isInViewport = true;
  let rafId = null;
  let lastTime = performance.now();
  let elapsed = 0;

  // Hovering an icon chip gently slows its orbital group for easier reading
  let hoveredIconIndex = -1;
  orbitItems.forEach((item, idx) => {
    item.addEventListener("mouseenter", () => {
      hoveredIconIndex = idx;
    });
    item.addEventListener("mouseleave", () => {
      if (hoveredIconIndex === idx) hoveredIconIndex = -1;
    });
    item.addEventListener("focus", () => {
      hoveredIconIndex = idx;
    });
    item.addEventListener("blur", () => {
      if (hoveredIconIndex === idx) hoveredIconIndex = -1;
    });
  });

  if (pauseButton) {
    pauseButton.addEventListener("click", () => {
      isPausedByUser = !isPausedByUser;
      pauseButton.textContent = isPausedByUser ? "Resume 3D" : "Pause 3D";
      stage.classList.toggle("is-paused", isPausedByUser);
      if (!isPausedByUser && isInViewport && rafId === null) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    });
  }

  const visibilityObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.some((entry) => entry.isIntersecting);
      isInViewport = visible;
      if (visible && !isPausedByUser && rafId === null) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    },
    { threshold: 0.05 }
  );
  visibilityObserver.observe(stage);

  function updateOrbitingIcons(dt, speedMultiplier) {
    if (!orbitItems.length) return;
    const radiusScale = stageWidth < 480 ? 0.78 : 1.0;

    orbitItems.forEach((el, idx) => {
      const path = orbitPaths[idx % orbitPaths.length];
      path.angle += path.speed * dt * speedMultiplier;

      const localX = Math.cos(path.angle) * path.rx * radiusScale;
      const localZ = Math.sin(path.angle) * path.rz * radiusScale;
      const bobY = Math.sin(elapsed * 1.4 + idx) * 0.09;

      tempVec.set(localX, bobY, localZ);
      tempEuler.set(path.tiltX, 0, path.tiltZ);
      tempVec.applyEuler(tempEuler);

      // Subtle mouse parallax response on orbital plane
      tempVec.x += currentMouseX * 0.14;
      tempVec.y -= currentMouseY * 0.12;

      const depthZ = tempVec.z; // > 0 is closer to camera (in front of globe)
      tempVec.project(camera);

      const screenX = (tempVec.x * 0.5 + 0.5) * stageWidth;
      const screenY = (-tempVec.y * 0.5 + 0.5) * stageHeight;

      const depthFactor = THREE.MathUtils.clamp((depthZ + 2.5) / 5.0, 0, 1);
      const scale = 0.78 + depthFactor * 0.24;
      const opacity = 0.48 + depthFactor * 0.52;
      const zIndex = depthZ >= -0.15 ? 24 + Math.round(depthFactor * 10) : 4;

      // Keep projected badge centers safely padded inside stage bounds using exact pill width
      const padX = Math.min(iconHalfWidths[idx] || 92, stageWidth * 0.42);
      const padY = 26;
      const clampedX = THREE.MathUtils.clamp(screenX, padX, stageWidth - padX);
      const clampedY = THREE.MathUtils.clamp(screenY, padY, stageHeight - padY);

      el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(zIndex);
    });
  }

  function animate(now) {
    if (!isInViewport || isPausedByUser) {
      rafId = null;
      return;
    }

    const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    // Smooth mouse interpolation
    currentMouseX += (targetMouseX - currentMouseX) * 0.06;
    currentMouseY += (targetMouseY - currentMouseY) * 0.06;

    // Continuous globe rotation + inertia + subtle mouse follow
    if (!isDragging) {
      globeGroup.rotation.y += dt * 0.22 + dragVelocityY;
      dragVelocityY *= 0.92;
      dragVelocityX *= 0.92;

      const targetTiltX = 0.22 + currentMouseY * 0.16;
      globeGroup.rotation.x += (targetTiltX - globeGroup.rotation.x) * 0.04;
      const targetTiltZ = -0.1 - currentMouseX * 0.08;
      globeGroup.rotation.z += (targetTiltZ - globeGroup.rotation.z) * 0.04;
    }

    // Camera subtle parallax
    camera.position.x = currentMouseX * 0.22;
    camera.position.y = 0.15 - currentMouseY * 0.16;
    camera.lookAt(0, 0, 0);

    // Animate orbital rings & ambient particle field
    orbitalRings.forEach((ring, i) => {
      ring.rotation.z += dt * (0.09 + i * 0.04) * (i % 2 === 0 ? 1 : -1);
    });
    starField.rotation.y -= dt * 0.045;
    starField.rotation.x = Math.sin(elapsed * 0.2) * 0.06;

    // Animate glowing data pulses traveling across globe network arcs
    arcPulseData.forEach((p) => {
      const next = ((p.progress + p.speed * dt) % 1 + 1) % 1;
      p.progress = Math.max(0, Math.min(0.9999, next));
      p.curve.getPointAt(p.progress, p.mesh.position);
      const pulseScale = 0.75 + Math.sin(p.progress * Math.PI) * 0.65;
      p.mesh.scale.setScalar(pulseScale);
    });

    // Slow orbital icon speed slightly when hovered/focused for readability
    const iconSpeedMultiplier = hoveredIconIndex >= 0 ? 0.25 : 1.0;
    updateOrbitingIcons(dt, iconSpeedMultiplier);

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  // Initial synchronous frame + live theme sync + start loop
  function applyGlobeTheme() {
    const key = document.documentElement.getAttribute("data-theme") || "dark";
    const pal = GLOBE_THEMES[key] || GLOBE_THEMES.dark;

    ambientLight.color.setHex(pal.ambient);
    keyLight.color.setHex(pal.key);
    rimLight.color.setHex(pal.rim);
    coreMat.color.setHex(pal.coreColor);
    coreMat.emissive.setHex(pal.coreEmissive);
    coreMat.specular.setHex(pal.key);
    wireMat.color.setHex(pal.wire);
    atmosMat.uniforms.uColor.value.setHex(pal.atmos);
    pulseMat.color.setHex(pal.pulse);

    const cA = new THREE.Color(pal.nodeA);
    const cB = new THREE.Color(pal.nodeB);
    const nColAttr = nodesGeom.attributes.color;
    for (let i = 0; i < nodeMixFactors.length; i++) {
      const c = cA.clone().lerp(cB, nodeMixFactors[i]);
      nColAttr.setXYZ(i, c.r, c.g, c.b);
    }
    nColAttr.needsUpdate = true;

    arcLines.forEach((a) => a.mat.color.setHex(a.isA ? pal.arcA : pal.arcB));

    const ringCols = [pal.ringA, pal.ringB, pal.ringC];
    orbitalRings.forEach((ring, idx) => {
      ring.material.color.setHex(ringCols[idx % ringCols.length]);
    });

    const sColAttr = starGeom.attributes.color;
    for (let i = 0; i < particleCount; i++) {
      const c = i % 3 === 0 ? cB : cA;
      sColAttr.setXYZ(i, c.r, c.g, c.b);
    }
    sColAttr.needsUpdate = true;
  }

  applyGlobeTheme();
  const globeThemeObserver = new MutationObserver(applyGlobeTheme);
  globeThemeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  updateOrbitingIcons(0, 1);
  renderer.render(scene, camera);
  if (onReady) onReady();
  rafId = requestAnimationFrame(animate);

  return {
    destroy() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      globeThemeObserver.disconnect();
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      renderer.dispose();
    },
  };
}
