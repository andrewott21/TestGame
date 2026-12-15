import * as THREE from 'three';
import { ANEMONE, REEF, TANK, rand } from './state.js';
import { applySurface } from './shaders.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed) {
  const randn = mulberry32(seed);
  const p = new Uint8Array(512);
  const perm = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) perm[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(randn() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (let i = 0; i < 512; i += 1) p[i] = perm[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y, z) => {
    const g = h & 15;
    const u = g < 8 ? x : y;
    const v = g < 4 ? y : g === 12 || g === 14 ? x : z;
    return ((g & 1) ? -u : u) + ((g & 2) ? -v : v);
  };
  return (x, y, z) => {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const zf = z - Math.floor(z);
    const u = fade(xf);
    const v = fade(yf);
    const w = fade(zf);
    const A = p[X] + Y;
    const AA = p[A] + Z;
    const AB = p[A + 1] + Z;
    const B = p[X + 1] + Y;
    const BA = p[B] + Z;
    const BB = p[B + 1] + Z;
    return lerp(
      lerp(
        lerp(grad(p[AA], xf, yf, zf), grad(p[BA], xf - 1, yf, zf), u),
        lerp(grad(p[AB], xf, yf - 1, zf), grad(p[BB], xf - 1, yf - 1, zf), u),
        v,
      ),
      lerp(
        lerp(grad(p[AA + 1], xf, yf, zf - 1), grad(p[BA + 1], xf - 1, yf, zf - 1), u),
        lerp(grad(p[AB + 1], xf, yf - 1, zf - 1), grad(p[BB + 1], xf - 1, yf - 1, zf - 1), u),
        v,
      ),
      w,
    );
  };
}

function fbm(noise, x, y, z) {
  let f = 0;
  let a = 0.5;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < 4; i += 1) {
    f += a * noise(px, py, pz);
    px = px * 2.02 + 10;
    py = py * 2.02 + 10;
    pz = pz * 2.02 + 10;
    a *= 0.5;
  }
  return f;
}

const rockMat = applySurface(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.78,
  metalness: 0.04,
  envMapIntensity: 0.28,
}), 'rock');

const coralMat = applySurface(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.72,
  metalness: 0,
  envMapIntensity: 0.2,
}), 'rock');

const plantMat = applySurface(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.58,
  metalness: 0,
  side: THREE.DoubleSide,
  envMapIntensity: 0.15,
}), 'plant');

const anemoneMat = applySurface(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.48,
  metalness: 0,
  envMapIntensity: 0.2,
}), 'rock');

function paintRock(geo, noise) {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color('#3e3934');
  const dark = new THREE.Color('#221e1b');
  const pink = new THREE.Color('#8d5d72');
  const algae = new THREE.Color('#314628');
  const sand = new THREE.Color('#6d5c48');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = fbm(noise, x * 2.2, y * 2.2, z * 2.2);
    tmp.copy(base);
    if (y < -0.15) tmp.lerp(sand, 0.45);
    if (n > 0.18 && y > -0.05) tmp.lerp(pink, Math.min(1, (n - 0.18) * 2.4));
    if (n < -0.12) tmp.lerp(dark, Math.min(1, (-0.12 - n) * 2));
    if (n > 0.05 && y > 0.2) tmp.lerp(algae, 0.35);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function makeRock(seed, radius, detail) {
  const noise = makeNoise(seed);
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const n = fbm(noise, x * 1.6, y * 1.6, z * 1.6);
    const n2 = fbm(noise, x * 4.8, y * 4.8, z * 4.8);
    const s = 1 + n * 0.32 + n2 * 0.07;
    const squash = 0.62 + Math.abs(n) * 0.22;
    pos.setXYZ(i, (x / len) * radius * s, (y / len) * radius * s * squash, (z / len) * radius * s);
  }
  geo.computeVertexNormals();
  paintRock(geo, noise);
  const mesh = new THREE.Mesh(geo, rockMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function branchCoral(origin, seed) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  const baseCol = new THREE.Color('#c9a48a');
  const tipCol = new THREE.Color('#c45ad4');
  const branches = [];

  function add(start, dir, radius, depth) {
    const len = 0.07 + rng() * 0.07;
    const end = start.clone().add(dir.clone().multiplyScalar(len));
    const geo = new THREE.CylinderGeometry(Math.max(radius * 0.62, 0.006), radius, len, 8);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const y = (pos.getY(i) + len / 2) / len;
      col.copy(baseCol).lerp(tipCol, Math.pow(y, 1.4) * (0.35 + (3 - depth) * 0.2));
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geo, coralMat);
    mesh.position.copy(start);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    branches.push(mesh);
    if (depth > 0 && radius > 0.007) {
      const tilt = () => dir.clone().add(new THREE.Vector3(rng() - 0.5, rng() * 0.6, rng() - 0.5)).normalize();
      add(end, tilt(), radius * 0.64, depth - 1);
      if (rng() > 0.35) add(end, tilt(), radius * 0.6, depth - 1);
    }
  }

  add(origin.clone(), new THREE.Vector3(0.1, 1, 0.05).normalize(), 0.026, 4);
  return group;
}

function makePlant(width, height, c0, c1, bend) {
  const geo = new THREE.PlaneGeometry(width, height, 6, 16);
  geo.translate(0, height / 2, 0);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Color(c0);
  const b = new THREE.Color(c1);
  const col = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i) / height;
    const x = pos.getX(i) / (width * 0.5 || 1);
    col.copy(a).lerp(b, y);
    col.multiplyScalar(0.72 + 0.28 * (1 - Math.abs(x)));
    const curl = Math.sin(y * Math.PI) * (bend || 0.02);
    pos.setX(i, pos.getX(i) + curl + x * x * width * 0.18);
    pos.setZ(i, Math.sin(y * 2.4) * width * 0.35 + (1 - y) * 0.01);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, plantMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeAnemone() {
  const group = new THREE.Group();
  group.position.copy(ANEMONE);
  const tentacles = [];
  const count = 28;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + (i % 2) * 0.12;
    const len = 0.11 + (i % 5) * 0.012;
    const r = 0.028 + (i % 4) * 0.006;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.01, 0, Math.sin(a) * 0.01),
      new THREE.Vector3(Math.cos(a) * r, len * 0.45, Math.sin(a) * r),
      new THREE.Vector3(Math.cos(a) * r * 0.45, len * 0.82, Math.sin(a) * r * 0.45),
      new THREE.Vector3(Math.cos(a) * r * 0.7, len, Math.sin(a) * r * 0.7),
    ]);
    const geo = new THREE.TubeGeometry(curve, 16, 0.0055, 6, false);
    const pos = geo.attributes.position;
    let maxY = 0.001;
    for (let v = 0; v < pos.count; v += 1) maxY = Math.max(maxY, pos.getY(v));
    const colors = new Float32Array(pos.count * 3);
    const base = new THREE.Color('#c47a6a');
    const mid = new THREE.Color('#e08b78');
    const tip = new THREE.Color('#ffd4dc');
    const col = new THREE.Color();
    for (let v = 0; v < pos.count; v += 1) {
      const y = pos.getY(v) / maxY;
      const taper = 1.05 - y * 0.62;
      const bulb = y > 0.78 ? 1 + (y - 0.78) * 4.2 : 1;
      pos.setX(v, pos.getX(v) * taper * bulb);
      pos.setZ(v, pos.getZ(v) * taper * bulb);
      col.copy(base).lerp(mid, smooth(y));
      if (y > 0.72) col.lerp(tip, (y - 0.72) / 0.28);
      colors[v * 3] = col.r;
      colors[v * 3 + 1] = col.g;
      colors[v * 3 + 2] = col.b;
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geo, anemoneMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.phase = Math.random() * Math.PI * 2;
    group.add(mesh);
    tentacles.push(mesh);
  }
  const foot = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 14, 10),
    new THREE.MeshStandardMaterial({ color: '#5c4638', roughness: 0.8 }),
  );
  foot.scale.set(1, 0.45, 1);
  foot.position.y = 0.01;
  foot.castShadow = true;
  group.add(foot);
  return { group, tentacles };
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function makeShrimp(rockPos) {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#d23a32', roughness: 0.45, metalness: 0.05 });
  const white = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.4 });
  for (let i = 0; i < 6; i += 1) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.012 - i * 0.0012, 8, 6), i % 2 ? white : red);
    seg.scale.set(1.3, 0.8, 0.85);
    seg.position.x = -i * 0.014;
    group.add(seg);
  }
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.004, 0.006), white);
  stripe.position.set(-0.03, 0.01, 0);
  group.add(stripe);
  const antennaMat = new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.5 });
  const antennae = [];
  for (const s of [1, -1]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.09, 4), antennaMat);
    ant.position.set(0.03, 0.02, s * 0.008);
    ant.rotation.z = -1.1;
    ant.rotation.y = s * 0.4;
    group.add(ant);
    antennae.push(ant);
  }
  group.position.set(rockPos.x + 0.12, rockPos.y + 0.16, rockPos.z);
  return { group, home: rockPos, antennae };
}

export function createScape(scene) {
  const rocks = [
    { seed: 3, r: 0.28, d: 5, p: [0, 0.02, 0], rot: 0.4 },
    { seed: 11, r: 0.2, d: 5, p: [0.16, 0.1, -0.06], rot: 1.2 },
    { seed: 19, r: 0.16, d: 5, p: [-0.18, 0.0, 0.08], rot: 2.1 },
    { seed: 29, r: 0.12, d: 3, p: [0.22, -0.02, 0.12], rot: 0.2 },
  ];
  for (let i = 0; i < rocks.length; i += 1) {
    const spec = rocks[i];
    const mesh = makeRock(spec.seed, spec.r, spec.d);
    mesh.position.set(REEF.x + spec.p[0], TANK.sand + spec.p[1], REEF.z + spec.p[2]);
    mesh.rotation.y = spec.rot;
    scene.add(mesh);
  }

  const coralA = branchCoral(new THREE.Vector3(REEF.x + 0.04, TANK.sand + 0.2, REEF.z - 0.02), 7);
  scene.add(coralA);
  const coralB = branchCoral(new THREE.Vector3(REEF.x - 0.12, TANK.sand + 0.08, REEF.z + 0.08), 21);
  coralB.scale.setScalar(0.75);
  scene.add(coralB);

  const plateMat = applySurface(new THREE.MeshStandardMaterial({
    color: '#d45d78',
    roughness: 0.55,
    metalness: 0,
  }), 'rock');
  const plateMat2 = applySurface(new THREE.MeshStandardMaterial({
    color: '#6f9a62',
    roughness: 0.6,
  }), 'rock');
  for (let i = 0; i < 3; i += 1) {
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.045 + i * 0.008, 16, 10), i === 2 ? plateMat2 : plateMat);
    plate.scale.set(1, 0.38, 1);
    plate.position.set(REEF.x + 0.08 + i * 0.07, TANK.sand + 0.12 + i * 0.04, REEF.z + 0.06 - i * 0.05);
    plate.castShadow = true;
    plate.receiveShadow = true;
    scene.add(plate);
  }

  const plants = [
    { w: 0.07, h: 0.52, c0: '#1c4a30', c1: '#8fbf45', p: [-0.78, -0.28], rot: 0.4, bend: 0.02 },
    { w: 0.05, h: 0.4, c0: '#214e34', c1: '#d2dd6a', p: [-0.7, -0.22], rot: -0.5, bend: -0.03 },
    { w: 0.09, h: 0.62, c0: '#163828', c1: '#3f8f4e', p: [-0.86, -0.18], rot: 0.2, bend: 0.04 },
    { w: 0.045, h: 0.36, c0: '#5a2430', c1: '#d36a58', p: [0.72, -0.26], rot: 0.8, bend: 0.02 },
    { w: 0.06, h: 0.48, c0: '#1a4030', c1: '#b7c96a', p: [0.82, -0.2], rot: -0.4, bend: -0.02 },
    { w: 0.04, h: 0.33, c0: '#234434', c1: '#6aaa58', p: [-0.48, -0.3], rot: 1.1, bend: 0.01 },
    { w: 0.055, h: 0.44, c0: '#3a2030', c1: '#c45a78', p: [0.35, -0.32], rot: 0.3, bend: 0.03 },
  ];
  for (let i = 0; i < plants.length; i += 1) {
    const spec = plants[i];
    for (let blade = 0; blade < 5; blade += 1) {
      const mesh = makePlant(spec.w * 0.42, spec.h * (0.78 + blade * 0.06), spec.c0, spec.c1, spec.bend);
      mesh.position.set(
        spec.p[0] + Math.sin(spec.rot + blade) * 0.025,
        TANK.sand - 0.01,
        spec.p[1] + Math.cos(spec.rot + blade) * 0.02,
      );
      mesh.rotation.y = spec.rot + blade * 0.55;
      scene.add(mesh);
    }
  }

  const anemone = makeAnemone();
  scene.add(anemone.group);

  const shellMat = new THREE.MeshStandardMaterial({ color: '#efe4cf', roughness: 0.55, metalness: 0.02 });
  for (let i = 0; i < 6; i += 1) {
    const shell = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.045, 7), shellMat);
    shell.position.set(rand(-0.9, 0.9), TANK.sand + 0.01, rand(-0.28, 0.32));
    shell.rotation.set(Math.PI / 2.2, rand(0, 6), rand(0, 0.4));
    shell.castShadow = true;
    scene.add(shell);
  }

  for (let i = 0; i < 10; i += 1) {
    const pebble = makeRock(40 + i, 0.022 + (i % 4) * 0.008, 1);
    pebble.position.set(rand(-0.95, 0.9), TANK.sand + 0.008, rand(-0.3, 0.3));
    pebble.rotation.y = rand(0, 6);
    scene.add(pebble);
  }

  const shrimp = makeShrimp(REEF.clone());
  scene.add(shrimp.group);

  const _euler = new THREE.Euler();
  const _ahead = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _forward = new THREE.Vector3(1, 0, 0);
  function update(time) {
    for (let i = 0; i < anemone.tentacles.length; i += 1) {
      const tent = anemone.tentacles[i];
      const ph = tent.userData.phase;
      _euler.set(
        Math.cos(time * 0.7 + ph) * 0.14,
        0,
        Math.sin(time * 0.9 + ph) * 0.18,
      );
      tent.quaternion.setFromEuler(_euler);
    }
    const orbit = time * 0.22;
    const home = shrimp.home;
    shrimp.group.position.set(
      home.x + Math.cos(orbit) * 0.16,
      home.y + 0.28 + Math.sin(time * 0.85) * 0.02,
      home.z + Math.sin(orbit) * 0.11,
    );
    _ahead.set(
      home.x + Math.cos(orbit + 0.18) * 0.16,
      shrimp.group.position.y,
      home.z + Math.sin(orbit + 0.18) * 0.11,
    );
    _dir.copy(_ahead).sub(shrimp.group.position).normalize();
    shrimp.group.quaternion.setFromUnitVectors(_forward, _dir);
    for (let i = 0; i < shrimp.antennae.length; i += 1) {
      shrimp.antennae[i].rotation.z = -1.1 + Math.sin(time * 1.6 + i) * 0.18;
    }
  }

  return { update };
}
