import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { TANK, reef } from './state.js';
import { WAVE_FN, applySurface } from './shaders.js';

const WATER_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vWave;
uniform float uTime;
uniform float uFlow;
${WAVE_FN}
void main() {
  vec3 pos = position;
  float tt = uTime * (0.85 + uFlow * 0.35);
  float h = waveN(pos.xz * 2.15, tt);
  pos.y += h * 0.011;
  float e = 0.04;
  float hx = waveN((pos.xz + vec2(e, 0.0)) * 2.15, tt);
  float hz = waveN((pos.xz + vec2(0.0, e)) * 2.15, tt);
  vec3 n = normalize(vec3((h - hx) * 0.28, 1.0, (h - hz) * 0.28));
  vec4 world = modelMatrix * vec4(pos, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  vWave = h;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const WATER_FRAG = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vWave;
uniform sampler2D tScene;
uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uFogColor;
uniform vec3 uTankMin;
uniform vec3 uTankMax;
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormalW);
  if (dot(N, V) < 0.0) N = -N;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = mix(0.02, 1.0, pow(1.0 - ndv, 5.0));
  vec2 off = N.xz * (0.006 + 0.012 * ndv);
  vec3 refr = texture2D(tScene, clamp(uv + off, 0.001, 0.999)).rgb;
  float glance = pow(1.0 - abs(V.y), 1.4);
  vec3 deep = uFogColor;
  vec3 through = mix(refr * vec3(0.82, 0.95, 0.98), deep, mix(0.08, 0.42, glance));
  vec3 L = normalize(uLightDir);
  vec3 R = reflect(-V, N);
  float spec = pow(clamp(dot(R, L), 0.0, 1.0), 180.0);
  float broad = pow(clamp(dot(R, L), 0.0, 1.0), 10.0);
  vec3 refl = uLightColor * (spec * 1.15 + broad * 0.18);
  float edge = min(uTankMax.x - abs(vWorld.x), uTankMax.z - abs(vWorld.z));
  float meniscus = smoothstep(0.07, 0.0, edge);
  vec3 col = mix(through, refl + deep * 0.35, fres);
  col += uLightColor * meniscus * 0.18;
  col += vec3(0.85, 0.92, 0.95) * smoothstep(0.55, 1.25, vWave) * 0.05;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

const GLASS_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const GLASS_FRAG = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vUv;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform float uTime;
uniform vec4 uRippleA;
uniform vec4 uRippleB;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormalW);
  if (dot(N, V) < 0.0) N = -N;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = 0.035 + 0.85 * pow(1.0 - ndv, 5.0);
  vec3 L = normalize(uLightDir);
  vec3 R = reflect(-V, N);
  float spec = pow(clamp(dot(R, L), 0.0, 1.0), 28.0);
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float rim = smoothstep(0.035, 0.0, edge);
  float rip = 0.0;
  vec4 rips[2];
  rips[0] = uRippleA;
  rips[1] = uRippleB;
  for (int i = 0; i < 2; i++) {
    if (rips[i].w < 0.0) continue;
    float age = uTime - rips[i].w;
    if (age < 0.0 || age > 2.4) continue;
    float d = distance(vWorld.xy, rips[i].xy);
    rip += sin(d * 70.0 - age * 18.0) * exp(-age * 1.6) * exp(-d * 4.5);
  }
  vec3 col = uLightColor * spec * 0.9;
  col += vec3(0.62, 0.86, 0.8) * rim * 0.55;
  col += vec3(0.8, 0.9, 0.95) * rip * 0.25;
  float alpha = clamp(fres * 0.55 + rim * 0.42 + abs(rip) * 0.18, 0.0, 0.72);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

function sandMaps() {
  const size = 512;
  const color = document.createElement('canvas');
  color.width = size;
  color.height = size;
  const cg = color.getContext('2d');
  cg.fillStyle = '#6f5b45';
  cg.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 60 + Math.random() * 140;
    const r = 1.5 + Math.random() * 7;
    cg.fillStyle = `rgba(${shade + 24}, ${shade + 6}, ${Math.max(shade - 22, 0)}, ${0.18 + Math.random() * 0.35})`;
    cg.beginPath();
    cg.ellipse(x, y, r, r * (0.45 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
    cg.fill();
  }
  for (let i = 0; i < 6000; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 80 + Math.random() * 100;
    cg.fillStyle = `rgba(${shade + 20}, ${shade}, ${Math.max(shade - 16, 0)}, 0.45)`;
    cg.fillRect(x, y, 1 + Math.random() * 2.2, 1 + Math.random() * 1.4);
  }
  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4.5, 2.2);
  map.anisotropy = 8;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bg = bumpCanvas.getContext('2d');
  const pixels = bg.createImageData(size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = 100 + Math.random() * 70;
    pixels.data[i] = n;
    pixels.data[i + 1] = n;
    pixels.data[i + 2] = n;
    pixels.data[i + 3] = 255;
  }
  bg.putImageData(pixels, 0, 0);
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(4.5, 2.2);
  bump.anisotropy = 8;
  return { map, bump };
}

function pane(w, h, mat) {
  const geo = new THREE.PlaneGeometry(w, h);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.kind = 'glass';
  return mesh;
}

export function createTank(scene, renderer) {
  RectAreaLightUniformsLib.init();

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;
  pmrem.dispose();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshStandardMaterial({ color: '#050607', roughness: 1, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.58;
  floor.receiveShadow = true;
  scene.add(floor);

  const cabinetMat = new THREE.MeshStandardMaterial({ color: '#121418', roughness: 0.62, metalness: 0.08 });
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(TANK.hx * 2 + 0.08, 0.54, TANK.hz * 2 + 0.06), cabinetMat);
  cabinet.position.y = -0.29;
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  scene.add(cabinet);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(TANK.hx * 2 + 0.16, 0.045, TANK.hz * 2 + 0.12),
    new THREE.MeshStandardMaterial({ color: '#1c1916', roughness: 0.48, metalness: 0.12 }),
  );
  plinth.position.y = -0.01;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  scene.add(plinth);

  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.012, 0.02),
    new THREE.MeshStandardMaterial({ color: '#8d9298', roughness: 0.35, metalness: 0.7 }),
  );
  handle.position.set(0, -0.22, TANK.hz + 0.04);
  scene.add(handle);

  const sandGeo = new THREE.PlaneGeometry(TANK.hx * 2 - 0.03, TANK.hz * 2 - 0.03, 70, 36);
  sandGeo.rotateX(-Math.PI / 2);
  const grains = sandMaps();
  const sandMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: grains.map,
    bumpMap: grains.bump,
    bumpScale: 0.018,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.18,
  });
  applySurface(sandMat, 'sand');
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.position.y = TANK.sand;
  sand.receiveShadow = true;
  sand.userData.kind = 'sand';
  scene.add(sand);

  const backMat = new THREE.MeshStandardMaterial({
    color: '#071820',
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.05,
  });
  applySurface(backMat, 'rock');
  const back = new THREE.Mesh(new THREE.PlaneGeometry(TANK.hx * 2 - 0.04, TANK.water - TANK.floor - 0.02), backMat);
  back.position.set(0, (TANK.water + TANK.floor) * 0.5, -TANK.hz + 0.012);
  back.receiveShadow = true;
  scene.add(back);

  const trimMat = new THREE.MeshStandardMaterial({ color: '#0c0e11', roughness: 0.4, metalness: 0.55 });
  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: '#b7d4cc',
    roughness: 0.12,
    metalness: 0,
    transparent: true,
    opacity: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const glassMat = new THREE.ShaderMaterial({
    uniforms: {
      uLightDir: reef.uLightDir,
      uLightColor: reef.uLightColor,
      uTime: reef.uTime,
      uRippleA: { value: new THREE.Vector4(0, 0, 0, -1) },
      uRippleB: { value: new THREE.Vector4(0, 0, 0, -1) },
    },
    vertexShader: GLASS_VERT,
    fragmentShader: GLASS_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const innerH = TANK.top - TANK.floor;
  const front = pane(TANK.hx * 2 + TANK.glass * 2, innerH, glassMat);
  front.position.set(0, TANK.floor + innerH / 2, TANK.hz + TANK.glass * 0.5);
  front.renderOrder = 8;
  scene.add(front);

  const sideL = pane(TANK.hz * 2, innerH, glassMat);
  sideL.position.set(-TANK.hx - TANK.glass * 0.5, TANK.floor + innerH / 2, 0);
  sideL.rotation.y = Math.PI / 2;
  sideL.renderOrder = 8;
  scene.add(sideL);

  const sideR = sideL.clone();
  sideR.position.x = TANK.hx + TANK.glass * 0.5;
  sideR.userData.kind = 'glass';
  scene.add(sideR);

  const glasses = [front, sideL, sideR];

  function brace(x, z, sx, sz) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.028, sz), trimMat);
    bar.position.set(x, TANK.top + 0.012, z);
    bar.castShadow = true;
    scene.add(bar);
  }
  brace(0, TANK.hz, TANK.hx * 2 + 0.08, 0.034);
  brace(0, -TANK.hz, TANK.hx * 2 + 0.08, 0.034);
  brace(-TANK.hx, 0, 0.034, TANK.hz * 2);
  brace(TANK.hx, 0, 0.034, TANK.hz * 2);

  const corners = [
    [-TANK.hx, -TANK.hz],
    [TANK.hx, -TANK.hz],
    [-TANK.hx, TANK.hz],
    [TANK.hx, TANK.hz],
  ];
  for (let i = 0; i < corners.length; i += 1) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(TANK.glass, innerH, TANK.glass), edgeMat);
    post.position.set(corners[i][0], TANK.floor + innerH / 2, corners[i][1]);
    post.renderOrder = 7;
    scene.add(post);
  }

  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(TANK.hx * 2 + TANK.glass * 2, TANK.glass, TANK.glass),
    edgeMat,
  );
  lip.position.set(0, TANK.floor + TANK.glass * 0.2, TANK.hz);
  lip.renderOrder = 7;
  scene.add(lip);

  const waterGeo = new THREE.PlaneGeometry(TANK.hx * 2 - 0.02, TANK.hz * 2 - 0.02, 64, 32);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uTime: reef.uTime,
      uFlow: reef.uFlow,
      uLightDir: reef.uLightDir,
      uLightColor: reef.uLightColor,
      uFogColor: reef.uFogColor,
      uTankMin: reef.uTankMin,
      uTankMax: reef.uTankMax,
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = TANK.water;
  water.userData.kind = 'water';
  water.renderOrder = 1;
  scene.add(water);

  const fixtureMat = new THREE.MeshStandardMaterial({
    color: '#14161a',
    roughness: 0.45,
    metalness: 0.4,
    emissive: new THREE.Color('#d7e7ff'),
    emissiveIntensity: 0.15,
  });
  const housing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.055, 0.16), fixtureMat);
  housing.position.set(0, TANK.top + 0.07, 0);
  scene.add(housing);
  const emitterMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: new THREE.Color('#f4f8ff'),
    emissiveIntensity: 3.2,
    roughness: 0.35,
  });
  const emitter = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.008, 0.07), emitterMat);
  emitter.position.set(0, TANK.top + 0.04, 0);
  scene.add(emitter);

  const key = new THREE.SpotLight('#f3f7ff', 58, 8, 1.35, 1, 2);
  key.position.set(0, TANK.top + 0.055, 0.02);
  key.target.position.set(0, 0.35, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.00018;
  key.shadow.normalBias = 0.02;
  key.shadow.camera.near = 0.12;
  key.shadow.camera.far = 3.4;
  key.shadow.radius = 3;
  scene.add(key);
  scene.add(key.target);

  const rect = new THREE.RectAreaLight('#f7fbff', 8, 1.55, 0.22);
  rect.position.set(0, TANK.top + 0.045, 0);
  rect.lookAt(0, 0.2, 0);
  scene.add(rect);

  const fill = new THREE.DirectionalLight('#d5e4ff', 2.4);
  fill.position.set(0.15, 0.72, 2.4);
  scene.add(fill);

  const hemi = new THREE.HemisphereLight('#d7ecff', '#3a2c22', 0.38);
  scene.add(hemi);

  let rippleSlot = 0;
  function tap(point) {
    const slot = rippleSlot % 2 === 0 ? glassMat.uniforms.uRippleA : glassMat.uniforms.uRippleB;
    slot.value.set(point.x, point.y, point.z, reef.uTime.value);
    rippleSlot += 1;
  }

  return {
    water,
    glasses,
    sand,
    key,
    rect,
    fill,
    hemi,
    emitterMat,
    tap,
  };
}
