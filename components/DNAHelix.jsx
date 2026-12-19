import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * Conventional right-handed B-DNA double helix geometry.
 * Normalized parameters:
 * - Helix radius: 1.0 unit (backbone centerline-to-centerline diameter: 2.0 units)
 * - Helical pitch: 3.4 units per full turn
 * - Base-pair rise: 0.34 units vertically (10 base pairs per turn)
 */
const HELIX_RADIUS = 1.0;
const HELIX_PITCH = 3.4;
const BASE_PAIRS_PER_TURN = 10;
const BASE_PAIR_RISE = HELIX_PITCH / BASE_PAIRS_PER_TURN; // 0.34
const TWIST_PER_STEP = (Math.PI * 2) / BASE_PAIRS_PER_TURN; // 36 deg
const STRAND_B_PHASE = Math.PI; // Opposite each other across the 2.0-unit diameter
const BASE_PAIR_COUNT = 44; // 4.4 full helical turns (~14.6 units vertical span)

const BACKBONE_TUBE_RADIUS = 0.068;
const RUNG_RADIUS = 0.032;
const HBOND_RADIUS = 0.011;

// Purine (A, G) + Pyrimidine (T, C) + compact central H-bond gap = 2.00 units
const PURINE_SPAN = 0.94;
const PYRIMIDINE_SPAN = 0.64;
const HBOND_GAP = 2.0 * HELIX_RADIUS - PURINE_SPAN - PYRIMIDINE_SPAN; // 0.42

const SEQUENCE_A = 'GCGAATTCGCGTACGTAGCGGAATTCGCATGCCGCTAGACGTGC';

const COMPLEMENT = {
  A: 'T',
  T: 'A',
  G: 'C',
  C: 'G',
};

const IS_PURINE = {
  A: true,
  G: true,
  T: false,
  C: false,
};

// Organic turquoise/mint base colors differentiating A, T, G, C softly
const BASE_COLORS = {
  A: new THREE.Color('#6AD4C5'), // Adenine — soft turquoise-mint
  T: new THREE.Color('#4EB5B2'), // Thymine — muted blue-green teal
  G: new THREE.Color('#39A896'), // Guanine — deep organic emerald-teal
  C: new THREE.Color('#80DDD0'), // Cytosine — pale cyan-mint
};

// Pre-allocated math helpers for zero-GC animation loop
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

function detectSoftwareWebGL() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const CAMERA_FOV = 35;

function getLayoutConfig(width, height) {
  const aspect = width / Math.max(height, 1);
  const cameraZ = width >= 1024 ? 17.6 : width >= 640 ? 18.2 : 19.0;
  const hVis = 2 * cameraZ * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
  const wVis = hVis * aspect;
  const pxPerUnit = height / Math.max(hVis, 1e-4);

  if (width >= 1024) {
    // Place helix cleanly in the left lane beside the centered max-w-[680px] registration panel
    const panelWidth = Math.min(680, width - 48);
    const leftLanePx = Math.max((width - panelWidth) / 2, 0);
    const centerPx = Math.max(leftLanePx * 0.5, width * 0.13);
    const helixX = (centerPx / width - 0.5) * wVis;

    // Fit cleanly inside the left lane while capping scale to keep ~2.7–3.0 helical turns visible
    const targetOuterPx = THREE.MathUtils.clamp(leftLanePx * 0.68, 150, 260);
    const maxScaleByLane = targetOuterPx / (2.14 * pxPerUnit);
    const helixScale = THREE.MathUtils.clamp(maxScaleByLane, 0.78, 1.2);

    return {
      helixX,
      helixY: 0,
      helixScale,
      cameraZ,
      tiltZ: -0.09,
    };
  }

  if (width >= 768) {
    const helixX = -wVis * 0.34;
    return {
      helixX,
      helixY: 0,
      helixScale: 0.88,
      cameraZ,
      tiltZ: -0.08,
    };
  }

  // Mobile: centered subdued backdrop so the registration form stays dominant
  return {
    helixX: 0,
    helixY: 0,
    helixScale: 0.72,
    cameraZ,
    tiltZ: -0.07,
  };
}

function composeSegmentMatrix(target, start, end, radiusScale = 1) {
  _dir.subVectors(end, start);
  const length = _dir.length();
  _dir.divideScalar(Math.max(length, 1e-6));

  // Align local +Y axis of CylinderGeometry strictly along (end - start)
  _quat.setFromUnitVectors(_up, _dir);
  _pos.addVectors(start, end).multiplyScalar(0.5);
  _scale.set(radiusScale, length, radiusScale);
  target.compose(_pos, _quat, _scale);
}

/**
 * Generates seamless tileable multi-octave organic noise (periodic in 0..1)
 * for microscopic biological fibrous ridges and globular molecular texture.
 */
function createPeriodicNoiseSampler(seed) {
  const tableSize = 32;
  const table = new Float32Array(tableSize * tableSize);
  let state = seed >>> 0;
  for (let i = 0; i < table.length; i++) {
    state = (state * 1664525 + 1013904223) >>> 0;
    table[i] = state / 4294967296;
  }

  const hash = (ix, iy) => {
    const x = ((ix % tableSize) + tableSize) % tableSize;
    const y = ((iy % tableSize) + tableSize) % tableSize;
    return table[y * tableSize + x];
  };

  const smooth = (t) => t * t * (3 - 2 * t);

  const valueNoise = (x, y, freqX, freqY) => {
    const px = x * freqX;
    const py = y * freqY;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const fx = smooth(px - x0);
    const fy = smooth(py - y0);

    const a = hash(x0 % freqX, y0 % freqY);
    const b = hash((x0 + 1) % freqX, y0 % freqY);
    const c = hash(x0 % freqX, (y0 + 1) % freqY);
    const d = hash((x0 + 1) % freqX, (y0 + 1) % freqY);

    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };

  return (u, v) => {
    // Organic globular molecular clusters (cryo-EM biological relief)
    const n1 = valueNoise(u, v, 8, 4);
    const n2 = valueNoise(u, v, 16, 8);
    const n3 = valueNoise(u, v, 32, 16);
    // Fine longitudinal fibrous striations flowing along backbone axis u
    const stria = valueNoise(u, v, 6, 32);
    const micro = valueNoise(u, v, 32, 32);
    return n1 * 0.34 + n2 * 0.24 + n3 * 0.14 + stria * 0.2 + micro * 0.08;
  };
}

function createOrganicBiotechTextures(seed, repeatX, repeatY, maxAnisotropy) {
  const width = 512;
  const height = 256;
  const sample = createPeriodicNoiseSampler(seed);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d');
  const aImg = aCtx.createImageData(width, height);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(width, height);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const idx = (y * width + x) * 4;
      const raw = sample(u, v);
      // Contrast-shape softly so fibrous ridges and organic pockets read naturally
      const h = THREE.MathUtils.clamp((raw - 0.18) / 0.64, 0, 1);
      const ridge = Math.pow(h, 1.12);

      // Rich deep blue-green crevice (#0A3C3A) -> vibrant emerald-turquoise (#238F86) -> bright cyan-mint ridge (#8AECE0)
      const r = Math.round(10 + ridge * 76 + Math.pow(ridge, 2.1) * 52);
      const g = Math.round(62 + ridge * 134 + Math.pow(ridge, 1.7) * 44);
      const b = Math.round(62 + ridge * 124 + Math.pow(ridge, 1.8) * 42);

      aImg.data[idx] = Math.min(r, 255);
      aImg.data[idx + 1] = Math.min(g, 255);
      aImg.data[idx + 2] = Math.min(b, 255);
      aImg.data[idx + 3] = 255;

      const bumpVal = Math.round(h * 255);
      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;

      // Velvety biological roughness (0.86 crevices – 0.44 ridges), zero plastic mirror sheen
      const roughVal = Math.round((0.86 - ridge * 0.42) * 255);
      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const configureTex = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    albedoMap: configureTex(albedoCanvas, true),
    bumpMap: configureTex(bumpCanvas, false),
    roughnessMap: configureTex(roughCanvas, false),
  };
}

/**
 * Generates soft radial sprites for floating specks and out-of-focus turquoise bokeh orbs.
 */
function createParticleSpriteTexture(isBokeh) {
  const size = isBokeh ? 128 : 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);

  if (isBokeh) {
    grad.addColorStop(0.0, 'rgba(130, 240, 224, 0.55)');
    grad.addColorStop(0.45, 'rgba(42, 198, 178, 0.28)');
    grad.addColorStop(0.76, 'rgba(16, 128, 118, 0.11)');
    grad.addColorStop(1.0, 'rgba(2, 13, 12, 0)');
  } else {
    grad.addColorStop(0.0, 'rgba(218, 255, 248, 1.0)');
    grad.addColorStop(0.24, 'rgba(84, 242, 214, 0.78)');
    grad.addColorStop(0.58, 'rgba(20, 172, 152, 0.22)');
    grad.addColorStop(1.0, 'rgba(2, 13, 12, 0)');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a smooth travelling-glow ShaderMaterial for delicate spiral filaments and orbital wisps.
 */
function createFilamentMaterial(baseColorHex, highlightColorHex, opacity, speed, phaseOffset, fadeEnds) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseColorHex) },
      uHighlightColor: { value: new THREE.Color(highlightColorHex) },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uPhase: { value: phaseOffset },
      uFadeEnds: { value: fadeEnds ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uHighlightColor;
      uniform float uOpacity;
      uniform float uSpeed;
      uniform float uPhase;
      uniform float uFadeEnds;
      varying vec2 vUv;

      void main() {
        // Gentle travelling luminous pulse along the filament arc
        float waveA = pow(max(0.0, sin((vUv.x * 6.2831853) - uTime * uSpeed + uPhase) * 0.5 + 0.5), 5.0);
        float waveB = pow(max(0.0, sin((vUv.x * 12.56637) + uTime * (uSpeed * 0.6) - uPhase) * 0.5 + 0.5), 8.0) * 0.45;
        float glow = clamp(waveA + waveB, 0.0, 1.0);

        float endFade = mix(1.0, smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x)), uFadeEnds);
        vec3 col = mix(uBaseColor, uHighlightColor, glow);
        float alpha = uOpacity * endFade * (0.36 + glow * 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Adds a silky soft Fresnel-faded additive turquoise halo strictly hugging the DNA backbone curve.
 * Never produces hard outer edges or thick neon tubes.
 */
function createBackboneAuraMaterial(colorHex, phaseOffset) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uPhase: { value: phaseOffset },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uPhase;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;

      void main() {
        float ndotv = abs(dot(normalize(vNormalV), normalize(vViewPos)));
        // Peak softly through center and dissolve completely at silhouette edge
        float edgeFade = pow(ndotv, 2.35);
        float band = 0.55 + 0.45 * pow(max(0.0, sin(vUv.x * 18.8495 - uTime * 0.55 + uPhase) * 0.5 + 0.5), 2.4);
        float alpha = edgeFade * band * 0.19;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Soft radial volumetric forest-green / turquoise atmospheric light haze positioned behind the DNA.
 */
function createAtmosphericHazeMaterial(innerColor, midColor, strength) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uInnerColor: { value: new THREE.Color(innerColor) },
      uMidColor: { value: new THREE.Color(midColor) },
      uStrength: { value: strength },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uInnerColor;
      uniform vec3 uMidColor;
      uniform float uStrength;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        // Elongated vertical ellipse behind the tall DNA column, fading cleanly to 0 before edges
        float d = length(vec2(p.x * 1.18, p.y * 1.02));
        float pulse = 0.92 + 0.08 * sin(uTime * 0.35);
        float falloff = exp(-d * d * 2.45) * (1.0 - smoothstep(0.32, 1.0, d));
        vec3 col = mix(uMidColor, uInnerColor, exp(-d * d * 4.5));
        gl_FragColor = vec4(col, falloff * uStrength * pulse);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Adds organic subsurface scattering / Fresnel rim diffusion to a PBR material
 * so pale cyan-mint highlights softly wrap around the curved biological backbones.
 */
function applySubsurfaceRimShader(
  material,
  { rimColor, rimStrength, coreColor, coreStrength, wavePhase, timeUniform },
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSssRimColor = { value: new THREE.Color(rimColor) };
    shader.uniforms.uSssRimStrength = { value: rimStrength };
    shader.uniforms.uSssCoreColor = { value: new THREE.Color(coreColor) };
    shader.uniforms.uSssCoreStrength = { value: coreStrength };
    shader.uniforms.uSssTime = timeUniform;
    shader.uniforms.uSssPhase = { value: wavePhase };

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `
      #include <common>
      varying float vStrandU;
      `,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vStrandU = uv.x;
      `,
    );

    shader.fragmentShader =
      `
      uniform vec3 uSssRimColor;
      uniform float uSssRimStrength;
      uniform vec3 uSssCoreColor;
      uniform float uSssCoreStrength;
      uniform float uSssTime;
      uniform float uSssPhase;
      varying float vStrandU;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 sssViewDir = normalize(vViewPosition);
      float sssNdotV = clamp(dot(normalize(normal), sssViewDir), 0.0, 1.0);
      float sssFresnel = pow(1.0 - sssNdotV, 1.95);
      // Organic localized traveling highlight waves along curved backbone sections
      float travelWave = pow(max(0.0, sin(vStrandU * 16.0 - uSssTime * 0.48 + uSssPhase) * 0.5 + 0.5), 2.8);
      float regionMod = 0.62 + 0.72 * travelWave;
      float sssWrap = smoothstep(0.0, 0.85, 1.0 - sssNdotV) * 0.74 + 0.26;
      outgoingLight += uSssCoreColor * (uSssCoreStrength * sssNdotV * (0.78 + 0.55 * travelWave));
      outgoingLight += uSssRimColor * (uSssRimStrength * sssFresnel * sssWrap * regionMod);
      #include <opaque_fragment>
      `,
    );
  };
  material.customProgramCacheKey = () =>
    `sss-rim-v3-${rimColor}-${rimStrength}-${coreColor}-${coreStrength}-${wavePhase}`;
}

/**
 * Adds a delicate organic subsurface glow gradient along each nucleotide half-rung
 * (deep turquoise near backbone vUv.y=0, soft cyan-mint internal glow toward center junction vUv.y=1).
 */
function applyBasePairGradientShader(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `
      #include <common>
      varying float vRungAlong;
      `,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vRungAlong = clamp(uv.y, 0.0, 1.0);
      `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `
      #include <common>
      varying float vRungAlong;
      `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 rungViewDir = normalize(vViewPosition);
      float rungNdotV = clamp(dot(normalize(normal), rungViewDir), 0.0, 1.0);
      float rungFresnel = pow(1.0 - rungNdotV, 2.0);
      // Concentrate soft luminous bioluminescence cleanly toward the inner pairing tip
      float tipGlow = pow(vRungAlong, 3.2);
      float midDiffusion = smoothstep(0.25, 1.0, vRungAlong);
      outgoingLight += vec3(0.08, 0.34, 0.30) * (0.26 + 0.34 * rungFresnel);
      outgoingLight += vec3(0.56, 0.96, 0.90) * (tipGlow * 0.95 + midDiffusion * 0.14);
      #include <opaque_fragment>
      `,
    );
  };
  material.customProgramCacheKey = () => 'dna-rung-sss-gradient-v2';
}

function buildDNAHelix(maxAnisotropy) {
  const rootGroup = new THREE.Group();
  const parallaxGroup = new THREE.Group();
  const helixGroup = new THREE.Group();
  const filamentGroup = new THREE.Group();
  const envGroup = new THREE.Group();
  rootGroup.add(parallaxGroup);
  parallaxGroup.add(helixGroup);
  parallaxGroup.add(filamentGroup);

  const disposables = [];
  const register = (resource) => {
    disposables.push(resource);
    return resource;
  };

  // Shared live animation clock uniform for traveling backbone glow, filaments, and haze
  const sharedTimeUniform = { value: 0 };

  // Procedural organic fibrous cryo-EM textures for both backbones and base-pair rungs
  const backboneTexA = createOrganicBiotechTextures(11407, 18, 2, maxAnisotropy);
  const backboneTexB = createOrganicBiotechTextures(27943, 18, 2, maxAnisotropy);
  const rungTex = createOrganicBiotechTextures(51019, 3, 1, maxAnisotropy);
  [backboneTexA, backboneTexB, rungTex].forEach((set) => {
    register(set.albedoMap);
    register(set.bumpMap);
    register(set.roughnessMap);
  });

  const speckTex = register(createParticleSpriteTexture(false));
  const bokehTex = register(createParticleSpriteTexture(true));

  const totalHeight = (BASE_PAIR_COUNT - 1) * BASE_PAIR_RISE;
  const halfHeight = totalHeight / 2;

  // 1. Two exact continuous helical curves sharing one vertical central axis (STRICTLY PRESERVED)
  const curveSamplesA = [];
  const curveSamplesB = [];
  const samplesPerStep = 4;
  const startStep = -2;
  const endStep = BASE_PAIR_COUNT + 1;

  for (let s = startStep * samplesPerStep; s <= endStep * samplesPerStep; s++) {
    const step = s / samplesPerStep;
    const theta = step * TWIST_PER_STEP;
    const y = step * BASE_PAIR_RISE - halfHeight;

    curveSamplesA.push(
      new THREE.Vector3(Math.cos(theta) * HELIX_RADIUS, y, Math.sin(theta) * HELIX_RADIUS),
    );
    curveSamplesB.push(
      new THREE.Vector3(
        Math.cos(theta + STRAND_B_PHASE) * HELIX_RADIUS,
        y,
        Math.sin(theta + STRAND_B_PHASE) * HELIX_RADIUS,
      ),
    );
  }

  const curveA = new THREE.CatmullRomCurve3(curveSamplesA);
  const curveB = new THREE.CatmullRomCurve3(curveSamplesB);

  const backboneGeoA = register(
    new THREE.TubeGeometry(curveA, BASE_PAIR_COUNT * 8, BACKBONE_TUBE_RADIUS, 20, false),
  );
  const backboneGeoB = register(
    new THREE.TubeGeometry(curveB, BASE_PAIR_COUNT * 8, BACKBONE_TUBE_RADIUS, 20, false),
  );

  // Rich organic velvety turquoise/emerald biological backbone materials with localized glowing highlights
  const backboneMatA = register(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#D5F8F1'),
      map: backboneTexA.albedoMap,
      bumpMap: backboneTexA.bumpMap,
      bumpScale: 0.025,
      roughnessMap: backboneTexA.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.9,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color('#7EF5E4'),
      envMapIntensity: 0.16,
      emissive: new THREE.Color('#0E5E56'),
      emissiveIntensity: 0.56,
      transparent: true,
      opacity: 0.95,
      depthWrite: true,
    }),
  );
  applySubsurfaceRimShader(backboneMatA, {
    rimColor: '#76F5E4',
    rimStrength: 1.25,
    coreColor: '#16786D',
    coreStrength: 0.34,
    wavePhase: 0.4,
    timeUniform: sharedTimeUniform,
  });

  const backboneMatB = register(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#BCEEE9'),
      map: backboneTexB.albedoMap,
      bumpMap: backboneTexB.bumpMap,
      bumpScale: 0.025,
      roughnessMap: backboneTexB.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.86,
      sheenRoughness: 0.64,
      sheenColor: new THREE.Color('#64E5D8'),
      envMapIntensity: 0.14,
      emissive: new THREE.Color('#0A4847'),
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.93,
      depthWrite: true,
    }),
  );
  applySubsurfaceRimShader(backboneMatB, {
    rimColor: '#56E2D6',
    rimStrength: 1.12,
    coreColor: '#106260',
    coreStrength: 0.3,
    wavePhase: 2.3,
    timeUniform: sharedTimeUniform,
  });

  const strandMeshA = new THREE.Mesh(backboneGeoA, backboneMatA);
  const strandMeshB = new THREE.Mesh(backboneGeoB, backboneMatB);
  helixGroup.add(strandMeshA);
  helixGroup.add(strandMeshB);

  // Subtle soft Fresnel-faded additive turquoise bloom hugging each exact backbone curve
  const auraMatA = register(createBackboneAuraMaterial('#3DF0CE', 0.4));
  const auraMatB = register(createBackboneAuraMaterial('#24D4CA', 2.3));
  const auraMeshA = new THREE.Mesh(
    register(new THREE.TubeGeometry(curveA, BASE_PAIR_COUNT * 4, BACKBONE_TUBE_RADIUS * 1.65, 12, false)),
    auraMatA,
  );
  const auraMeshB = new THREE.Mesh(
    register(new THREE.TubeGeometry(curveB, BASE_PAIR_COUNT * 4, BACKBONE_TUBE_RADIUS * 1.65, 12, false)),
    auraMatB,
  );
  helixGroup.add(auraMeshA);
  helixGroup.add(auraMeshB);

  // Delicate secondary spiral filaments & tilted orbital loops surrounding the main DNA
  const animatedFilaments = [];
  const filamentMaterials = [auraMatA, auraMatB];
  const nodeGeo = register(new THREE.SphereGeometry(0.026, 8, 8));
  const nodeMat = register(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#BFFFF2'),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const haloSpriteMat = register(
    new THREE.SpriteMaterial({
      map: speckTex,
      color: new THREE.Color('#5EFCE2'),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  // 3 partial tight secondary spiral wisps gracefully hugging selected regions
  const spiralSpecs = [
    { yStart: -4.2, yEnd: 0.8, turns: 1.55, rBase: 1.32, rAmp: 0.14, phase: 0.2, tube: 0.011, speed: 0.09, dir: 1, opacity: 0.56, color: '#1FC4AF', hi: '#B0FFF0' },
    { yStart: -0.9, yEnd: 4.5, turns: 1.7, rBase: 1.48, rAmp: 0.18, phase: 2.4, tube: 0.013, speed: 0.07, dir: -1, opacity: 0.5, color: '#14A8A4', hi: '#8CF8EE' },
    { yStart: -5.4, yEnd: 3.6, turns: 2.4, rBase: 1.78, rAmp: 0.22, phase: 4.2, tube: 0.0085, speed: 0.045, dir: 1, opacity: 0.34, color: '#138F82', hi: '#70EEDB' },
  ];

  spiralSpecs.forEach((spec, idx) => {
    const pts = [];
    const steps = 72;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = THREE.MathUtils.lerp(spec.yStart, spec.yEnd, t);
      const angle = spec.phase + t * Math.PI * 2 * spec.turns * spec.dir;
      const r = spec.rBase + Math.sin(t * Math.PI) * spec.rAmp;
      pts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const mat = register(createFilamentMaterial(spec.color, spec.hi, spec.opacity, 0.75 + idx * 0.22, idx * 1.9, true));
    filamentMaterials.push(mat);

    const mesh = new THREE.Mesh(register(new THREE.TubeGeometry(curve, 96, spec.tube, 6, false)), mat);
    const holder = new THREE.Group();
    holder.add(mesh);

    const tracer = new THREE.Mesh(nodeGeo, nodeMat);
    const tracerHalo = new THREE.Sprite(haloSpriteMat);
    tracerHalo.scale.setScalar(0.24);
    tracer.add(tracerHalo);
    holder.add(tracer);

    filamentGroup.add(holder);
    animatedFilaments.push({
      holder,
      curve,
      tracer,
      rotSpeed: spec.speed * spec.dir,
      tracerSpeed: 0.08 + idx * 0.025,
      tracerOffset: idx * 0.31,
      driftPhase: idx * 1.4,
      closed: false,
    });
  });

  // 4 delicate tilted elliptical orbital loops around selected heights of the helix
  const orbitSpecs = [
    { y: 2.35, rx: 1.56, rz: 1.38, tiltX: 0.42, tiltZ: -0.22, tube: 0.01, rotSpeed: -0.1, opacity: 0.46, color: '#1CC4B2', hi: '#B3FFF2' },
    { y: 0.2, rx: 1.92, rz: 1.52, tiltX: -0.34, tiltZ: 0.28, tube: 0.009, rotSpeed: 0.065, opacity: 0.38, color: '#13A39C', hi: '#82F4E8' },
    { y: -2.15, rx: 1.64, rz: 1.42, tiltX: 0.54, tiltZ: 0.16, tube: 0.011, rotSpeed: 0.082, opacity: 0.48, color: '#1FBFA8', hi: '#9DFCEB' },
    { y: -3.9, rx: 2.18, rz: 1.78, tiltX: -0.46, tiltZ: -0.18, tube: 0.008, rotSpeed: -0.052, opacity: 0.28, color: '#12857C', hi: '#6CEAD8' },
  ];

  orbitSpecs.forEach((spec, idx) => {
    const pts = [];
    const segs = 72;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * spec.rx, 0, Math.sin(a) * spec.rz));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const mat = register(createFilamentMaterial(spec.color, spec.hi, spec.opacity, 0.55 + idx * 0.18, idx * 1.5, false));
    filamentMaterials.push(mat);

    const holder = new THREE.Group();
    holder.position.y = spec.y;
    holder.rotation.x = spec.tiltX;
    holder.rotation.z = spec.tiltZ;

    const mesh = new THREE.Mesh(register(new THREE.TubeGeometry(curve, 84, spec.tube, 6, true)), mat);
    holder.add(mesh);

    const tracer = new THREE.Mesh(nodeGeo, nodeMat);
    const tracerHalo = new THREE.Sprite(haloSpriteMat);
    tracerHalo.scale.setScalar(0.2);
    tracer.add(tracerHalo);
    holder.add(tracer);

    filamentGroup.add(holder);
    animatedFilaments.push({
      holder,
      curve,
      tracer,
      rotSpeed: spec.rotSpeed,
      tracerSpeed: 0.065 + idx * 0.02,
      tracerOffset: idx * 0.27,
      driftPhase: idx * 2.1,
      closed: true,
    });
  });

  // Volumetric atmospheric forest-green / turquoise haze behind the DNA
  const hazeMatPrimary = register(createAtmosphericHazeMaterial('#1BA896', '#06332D', 0.36));
  const hazeMatSecondary = register(createAtmosphericHazeMaterial('#127A74', '#031C1A', 0.24));
  filamentMaterials.push(hazeMatPrimary, hazeMatSecondary);

  const hazePlaneA = new THREE.Mesh(register(new THREE.PlaneGeometry(14, 18)), hazeMatPrimary);
  hazePlaneA.position.set(0, 0, -2.8);
  envGroup.add(hazePlaneA);

  const hazePlaneB = new THREE.Mesh(register(new THREE.PlaneGeometry(20, 22)), hazeMatSecondary);
  hazePlaneB.position.set(0.6, 0.4, -4.4);
  envGroup.add(hazePlaneB);

  // Subtle distant environmental molecular wisps (low opacity, zero competition with main DNA)
  const distantSpecs = [
    [new THREE.Vector3(-4.6, -5.8, -4.1), new THREE.Vector3(-2.6, -1.5, -3.7), new THREE.Vector3(-0.2, 2.4, -4.3), new THREE.Vector3(2.8, 6.2, -4.0)],
    [new THREE.Vector3(5.2, -5.2, -4.6), new THREE.Vector3(3.4, -0.4, -4.0), new THREE.Vector3(1.6, 3.2, -4.5), new THREE.Vector3(-0.6, 6.5, -4.2)],
    [new THREE.Vector3(-2.2, 5.4, -3.9), new THREE.Vector3(1.5, 1.8, -4.3), new THREE.Vector3(4.2, -2.4, -3.8), new THREE.Vector3(6.4, -5.6, -4.2)],
  ];
  distantSpecs.forEach((points, idx) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const mat = register(createFilamentMaterial('#0E6860', '#2BBFA9', 0.14 - idx * 0.015, 0.25, idx * 2.1, true));
    filamentMaterials.push(mat);
    const wisp = new THREE.Mesh(register(new THREE.TubeGeometry(curve, 64, 0.016, 5, false)), mat);
    envGroup.add(wisp);
  });

  // Deterministic PRNG for multi-depth atmospheric particle & bokeh field
  let pSeed = 91307;
  const pRand = () => {
    pSeed = (pSeed * 1664525 + 1013904223) >>> 0;
    return pSeed / 4294967296;
  };

  const makeParticleLayer = (count, spreadX, spreadY, zMin, zMax, size, opacity, colorHex, useBokeh) => {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Cluster slightly richer around the DNA region while filling dark surrounding space softly
      const bias = pRand() < 0.58 ? (pRand() - 0.5) * spreadX * 0.52 : (pRand() - 0.5) * spreadX;
      positions[i * 3] = bias;
      positions[i * 3 + 1] = (pRand() - 0.5) * spreadY;
      positions[i * 3 + 2] = zMin + pRand() * (zMax - zMin);
    }
    const geo = register(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = register(
      new THREE.PointsMaterial({
        size,
        map: useBokeh ? bokehTex : speckTex,
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    const pts = new THREE.Points(geo, mat);
    return pts;
  };

  // Three distinct depth layers: near specks, mid floating particles, distant soft turquoise bokeh
  const nearParticles = makeParticleLayer(48, 9.5, 13.5, 1.4, 4.2, 0.14, 0.72, '#9DFCEB', false);
  const midParticles = makeParticleLayer(165, 16.5, 16.0, -2.0, 1.4, 0.095, 0.56, '#48DEC6', false);
  const farBokeh = makeParticleLayer(22, 16.0, 14.0, -5.2, -2.0, 1.45, 0.24, '#1EA896', true);
  parallaxGroup.add(nearParticles);
  envGroup.add(midParticles);
  envGroup.add(farBokeh);

  // Subtle depth anchor for atmospheric haze & background field inside left-aligned DNA root
  rootGroup.add(envGroup);
  envGroup.position.set(0, 0, 0);

  // 2. Count exact hydrogen bonds (A–T: 2, G–C: 3)
  let totalHBonds = 0;
  for (let i = 0; i < BASE_PAIR_COUNT; i++) {
    const baseA = SEQUENCE_A[i % SEQUENCE_A.length];
    totalHBonds += baseA === 'G' || baseA === 'C' ? 3 : 2;
  }

  // Organic softly textured nucleotide half-rungs glowing delicately toward the center junction
  const rungGeo = register(new THREE.CylinderGeometry(RUNG_RADIUS, RUNG_RADIUS, 1, 16, 1, false));
  const rungMat = register(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFFFFF'),
      map: rungTex.albedoMap,
      bumpMap: rungTex.bumpMap,
      bumpScale: 0.012,
      roughnessMap: rungTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.65,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color('#A6F5E8'),
      envMapIntensity: 0.15,
      emissive: new THREE.Color('#0D4A43'),
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.92,
      depthWrite: true,
    }),
  );
  applyBasePairGradientShader(rungMat);
  const rungMesh = new THREE.InstancedMesh(rungGeo, rungMat, BASE_PAIR_COUNT * 2);
  rungMesh.frustumCulled = false;

  // Softly glowing inner nucleotide pairing junctions (matching internal cyan-mint diffusion)
  const tipGeo = register(new THREE.SphereGeometry(RUNG_RADIUS * 1.08, 12, 10));
  const tipMat = register(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#DCFFF8'),
      metalness: 0.0,
      roughness: 0.42,
      envMapIntensity: 0.14,
      emissive: new THREE.Color('#8CEEE0'),
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.92,
      depthWrite: true,
    }),
  );
  const tipMesh = new THREE.InstancedMesh(tipGeo, tipMat, BASE_PAIR_COUNT * 2);
  tipMesh.frustumCulled = false;

  // Subtle translucent hydrogen-bond filaments bridging the softly lit inner tips
  const hBondGeo = register(new THREE.CylinderGeometry(HBOND_RADIUS, HBOND_RADIUS, 1, 10, 1, false));
  const hBondMat = register(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9EF0E2'),
      emissive: new THREE.Color('#42C8B6'),
      emissiveIntensity: 0.55,
      roughness: 0.55,
      metalness: 0.0,
      envMapIntensity: 0.12,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  const hBondMesh = new THREE.InstancedMesh(hBondGeo, hBondMat, totalHBonds);
  hBondMesh.frustumCulled = false;
  hBondMesh.renderOrder = 1;

  let rungIdx = 0;
  let hBondIdx = 0;

  for (let i = 0; i < BASE_PAIR_COUNT; i++) {
    const theta = i * TWIST_PER_STEP;
    const y = i * BASE_PAIR_RISE - halfHeight;

    const pA = new THREE.Vector3(Math.cos(theta) * HELIX_RADIUS, y, Math.sin(theta) * HELIX_RADIUS);
    const pB = new THREE.Vector3(
      Math.cos(theta + STRAND_B_PHASE) * HELIX_RADIUS,
      y,
      Math.sin(theta + STRAND_B_PHASE) * HELIX_RADIUS,
    );

    const axisAB = new THREE.Vector3().subVectors(pB, pA).normalize();
    // In-plane perpendicular vector so the 2 or 3 hydrogen bonds sit cleanly side by side
    const perpXZ = new THREE.Vector3(-axisAB.z, 0, axisAB.x).normalize();

    const baseA = SEQUENCE_A[i % SEQUENCE_A.length];
    const baseB = COMPLEMENT[baseA];
    const spanA = IS_PURINE[baseA] ? PURINE_SPAN : PYRIMIDINE_SPAN;
    const spanB = IS_PURINE[baseB] ? PURINE_SPAN : PYRIMIDINE_SPAN;

    // Slight seat overlap (0.015) keeps both half-rungs embedded seamlessly into each backbone strand
    const innerA = pA.clone().addScaledVector(axisAB, spanA);
    const innerB = pB.clone().addScaledVector(axisAB, -spanB);

    // Base A half-rung
    composeSegmentMatrix(_mat4, pA, innerA, 1);
    rungMesh.setMatrixAt(rungIdx, _mat4);
    rungMesh.setColorAt(rungIdx, BASE_COLORS[baseA]);

    _quat.identity();
    _scale.setScalar(1);
    _mat4.compose(innerA, _quat, _scale);
    tipMesh.setMatrixAt(rungIdx, _mat4);
    tipMesh.setColorAt(rungIdx, BASE_COLORS[baseA]);
    rungIdx++;

    // Base B half-rung
    composeSegmentMatrix(_mat4, pB, innerB, 1);
    rungMesh.setMatrixAt(rungIdx, _mat4);
    rungMesh.setColorAt(rungIdx, BASE_COLORS[baseB]);

    _mat4.compose(innerB, _quat, _scale);
    tipMesh.setMatrixAt(rungIdx, _mat4);
    tipMesh.setColorAt(rungIdx, BASE_COLORS[baseB]);
    rungIdx++;

    // Hydrogen bonds: EXACTLY 2 for A–T pairs, EXACTLY 3 for G–C pairs
    const bondCount = baseA === 'G' || baseA === 'C' ? 3 : 2;
    const offsets = bondCount === 3 ? [-0.044, 0, 0.044] : [-0.028, 0.028];

    // Anchor cleanly into both inner nucleotide tips so bonds never appear disconnected
    const anchorA = innerA.clone().addScaledVector(axisAB, -0.02);
    const anchorB = innerB.clone().addScaledVector(axisAB, 0.02);

    for (let b = 0; b < offsets.length; b++) {
      const off = offsets[b];
      const hStart = anchorA.clone().addScaledVector(perpXZ, off);
      const hEnd = anchorB.clone().addScaledVector(perpXZ, off);
      composeSegmentMatrix(_mat4, hStart, hEnd, 1);
      hBondMesh.setMatrixAt(hBondIdx++, _mat4);
    }

    // Keep unused-var guard clean in case parameters change
    if (HBOND_GAP < 0) break;
  }

  rungMesh.instanceMatrix.needsUpdate = true;
  if (rungMesh.instanceColor) rungMesh.instanceColor.needsUpdate = true;
  tipMesh.instanceMatrix.needsUpdate = true;
  if (tipMesh.instanceColor) tipMesh.instanceColor.needsUpdate = true;
  hBondMesh.instanceMatrix.needsUpdate = true;

  helixGroup.add(rungMesh);
  helixGroup.add(tipMesh);
  helixGroup.add(hBondMesh);

  return {
    rootGroup,
    parallaxGroup,
    helixGroup,
    envGroup,
    nearParticles,
    midParticles,
    farBokeh,
    animatedFilaments,
    filamentMaterials,
    sharedTimeUniform,
    disposables,
  };
}

function StaticHelixFallback() {
  return (
    <svg
      viewBox="0 0 180 540"
      className="h-full w-auto max-w-[200px] opacity-35"
      aria-hidden="true"
    >
      <path
        d="M45 0 C135 60, 135 120, 45 180 C-10 240, 135 300, 45 360 C-10 420, 135 480, 45 540"
        fill="none"
        stroke="#8EEBD2"
        strokeWidth="3"
        strokeOpacity="0.65"
      />
      <path
        d="M135 0 C45 60, 45 120, 135 180 C190 240, 45 300, 135 360 C190 420, 45 480, 135 540"
        fill="none"
        stroke="#4AC8A4"
        strokeWidth="3"
        strokeOpacity="0.55"
      />
    </svg>
  );
}

export default function DNAHelix() {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const isSoftwareGl = detectSoftwareWebGL();
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = reducedMotionQuery.matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return undefined;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x020d0c, 0);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020d0c, 0.024);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.08);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, width / Math.max(height, 1), 0.1, 80);
    let layout = getLayoutConfig(width, height);
    camera.position.set(0, 0, layout.cameraZ);

    // Rich turquoise / emerald biological lighting (soft rim, blue-green shadows, zero grey flatness)
    const hemiLight = new THREE.HemisphereLight('#5EC4B8', '#052220', 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#AEE8DF', 1.38);
    keyLight.position.set(4.5, 6, 8);
    scene.add(keyLight);

    const rimLightLeft = new THREE.DirectionalLight('#42DFC8', 1.55);
    rimLightLeft.position.set(-8, 3.5, -5.5);
    scene.add(rimLightLeft);

    const rimLightRight = new THREE.DirectionalLight('#22AE9A', 0.95);
    rimLightRight.position.set(7, -2, -6.5);
    scene.add(rimLightRight);

    const fillLight = new THREE.DirectionalLight('#0E6B68', 0.78);
    fillLight.position.set(3, -6, 3);
    scene.add(fillLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const {
      rootGroup,
      parallaxGroup,
      helixGroup,
      envGroup,
      nearParticles,
      midParticles,
      farBokeh,
      animatedFilaments,
      filamentMaterials,
      sharedTimeUniform,
      disposables,
    } = buildDNAHelix(maxAnisotropy);
    rootGroup.position.set(layout.helixX, layout.helixY, 0);
    rootGroup.scale.setScalar(layout.helixScale);
    parallaxGroup.rotation.z = layout.tiltZ;
    helixGroup.rotation.y = 0.45;
    scene.add(rootGroup);

    // Initialize tracer node positions cleanly at frame 0 (also used in reduced-motion static render)
    for (let i = 0; i < animatedFilaments.length; i++) {
      const f = animatedFilaments[i];
      f.curve.getPointAt(f.tracerOffset % 1, f.tracer.position);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };

    const handlePointerMove = (e) => {
      if (prefersReducedMotion) return;
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      pointerTarget.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerTarget.y = THREE.MathUtils.clamp(ny, -1, 1);
    };

    const handlePointerLeave = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };

    const handleResize = () => {
      const nextW = container.clientWidth || window.innerWidth;
      const nextH = container.clientHeight || window.innerHeight;
      layout = getLayoutConfig(nextW, nextH);
      camera.aspect = nextW / Math.max(nextH, 1);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(nextW, nextH);
      rootGroup.position.set(layout.helixX, layout.helixY, 0);
      rootGroup.scale.setScalar(layout.helixScale);
      parallaxGroup.rotation.z = layout.tiltZ;
      if (prefersReducedMotion) {
        renderer.render(scene, camera);
      }
    };

    let frameId = 0;
    let isDisposed = false;
    let isContextLost = false;
    let isTabHidden = document.hidden;
    let lastTime = performance.now();
    let elapsedTime = 0;

    function afterDraw(cb) {
      const gl = renderer.getContext();
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed || isTabHidden || isContextLost) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function scheduleNextFrame() {
      if (isDisposed || isTabHidden || isContextLost || prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    function tick() {
      if (isDisposed || isTabHidden || isContextLost) return;

      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;
      elapsedTime += delta;

      // Continuous autonomous rotation around shared central vertical axis
      helixGroup.rotation.y += delta * 0.28;

      // Subtle vertical floating oscillation
      helixGroup.position.y = Math.sin(elapsedTime * 0.65) * 0.22;

      // Advance traveling luminous highlights on backbones, aura shells, filaments, and haze
      sharedTimeUniform.value = elapsedTime;
      for (let i = 0; i < filamentMaterials.length; i++) {
        filamentMaterials[i].uniforms.uTime.value = elapsedTime;
      }

      // Independent organic rotation, drift, and travelling tracer motion on secondary filaments
      for (let i = 0; i < animatedFilaments.length; i++) {
        const f = animatedFilaments[i];
        f.holder.rotation.y += delta * f.rotSpeed;
        if (!f.closed) {
          f.holder.position.y = Math.sin(elapsedTime * 0.42 + f.driftPhase) * 0.14;
        }
        const t = (elapsedTime * f.tracerSpeed + f.tracerOffset) % 1;
        f.curve.getPointAt(t, f.tracer.position);
      }

      // Gentle multi-depth particle & bokeh drift
      nearParticles.position.y = Math.sin(elapsedTime * 0.24) * 0.28;
      nearParticles.rotation.y = elapsedTime * 0.025;
      midParticles.position.y = Math.cos(elapsedTime * 0.18) * 0.2;
      midParticles.rotation.y = -elapsedTime * 0.012;
      farBokeh.position.x = Math.sin(elapsedTime * 0.14) * 0.35;
      farBokeh.position.y = Math.cos(elapsedTime * 0.16) * 0.24;

      // Smooth damped cursor parallax (kept restrained so helix never overlaps form)
      pointerSmooth.x = THREE.MathUtils.damp(pointerSmooth.x, pointerTarget.x, 3.0, delta);
      pointerSmooth.y = THREE.MathUtils.damp(pointerSmooth.y, pointerTarget.y, 3.0, delta);

      parallaxGroup.rotation.x = pointerSmooth.y * 0.055;
      parallaxGroup.rotation.y = pointerSmooth.x * 0.095;
      parallaxGroup.rotation.z = layout.tiltZ + pointerSmooth.x * 0.01;
      // Deeper parallax lag on distant volumetric haze & background layer
      envGroup.position.x = -pointerSmooth.x * 0.32;
      envGroup.position.y = pointerSmooth.y * 0.22;

      camera.position.x = pointerSmooth.x * 0.22;
      camera.position.y = -pointerSmooth.y * 0.14;
      camera.position.z = layout.cameraZ;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
      scheduleNextFrame();
    }

    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      if (!isTabHidden && !prefersReducedMotion && !isContextLost) {
        lastTime = performance.now();
        scheduleNextFrame();
      }
    };

    const handleReducedMotionChange = (e) => {
      prefersReducedMotion = e.matches;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      if (prefersReducedMotion) {
        pointerTarget.x = 0;
        pointerTarget.y = 0;
        parallaxGroup.rotation.set(0, 0, layout.tiltZ);
        envGroup.position.set(0, 0, 0);
        camera.position.set(0, 0, layout.cameraZ);
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      } else if (!isTabHidden && !isContextLost) {
        lastTime = performance.now();
        scheduleNextFrame();
      }
    };

    const handleContextLost = (e) => {
      e.preventDefault();
      isContextLost = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
    };

    const handleContextRestored = () => {
      isContextLost = false;
      renderer.render(scene, camera);
      if (!prefersReducedMotion && !isTabHidden) {
        lastTime = performance.now();
        scheduleNextFrame();
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionQuery.addEventListener('change', handleReducedMotionChange);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    if (!prefersReducedMotion && !isTabHidden) {
      lastTime = performance.now();
      scheduleNextFrame();
    }

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);

      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionQuery.removeEventListener('change', handleReducedMotionChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored, false);

      disposables.forEach((item) => item.dispose?.());
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        className="pointer-events-none fixed inset-0 z-0 flex items-center justify-start pl-6 md:pl-16"
        aria-hidden="true"
      >
        <StaticHelixFallback />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="pointer-events-none fixed inset-0 z-[1] h-full w-full opacity-95 max-md:opacity-25"
      aria-hidden="true"
    />
  );
}
