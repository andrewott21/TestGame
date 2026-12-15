import * as THREE from 'three';
import { ANEMONE, TANK, clamp, rand, reef, smoothstep, swimBounds } from './state.js';
import { applyFish, applyFishDepth } from './shaders.js';

const TAU = Math.PI * 2;

export const SPECIES = [
  {
    id: 0, key: 'clown', common: 'Ocellaris clownfish', latin: 'Amphiprion ocellaris', swatch: '#ff6a1a', count: 2,
    length: 0.16, height: 0.08, width: 0.05, shape: 'fish', snout: 0,
    tailFork: 0.04, tailLength: 0.052, tailHeight: 0.072,
    dorsal: 0.032, dorsal0: 0.32, dorsal1: 0.84, anal: 0.024, pectoral: 0.04, eye: 0.0115,
    speed: 0.11, agility: 1.4, amp: 0.012, flap: 6.2, separate: 0.1, home: true,
  },
  {
    id: 1, key: 'tang', common: 'Blue tang', latin: 'Paracanthurus hepatus', swatch: '#2f6bff', count: 1,
    length: 0.23, height: 0.155, width: 0.046, shape: 'disc', snout: 0,
    tailFork: 0.12, tailLength: 0.042, tailHeight: 0.06,
    dorsal: 0.026, dorsal0: 0.18, dorsal1: 0.8, anal: 0.022, pectoral: 0.042, eye: 0.0105,
    speed: 0.2, agility: 1.55, amp: 0.011, flap: 5.1, separate: 0.18,
  },
  {
    id: 2, key: 'yellow', common: 'Yellow tang', latin: 'Zebrasoma flavescens', swatch: '#ffc400', count: 1,
    length: 0.2, height: 0.155, width: 0.044, shape: 'disc', snout: 0,
    tailFork: 0, tailLength: 0.03, tailHeight: 0.052,
    dorsal: 0.02, dorsal0: 0.16, dorsal1: 0.78, anal: 0.018, pectoral: 0.04, eye: 0.01,
    speed: 0.18, agility: 1.5, amp: 0.01, flap: 5, separate: 0.16,
  },
  {
    id: 3, key: 'emperor', common: 'Emperor angelfish', latin: 'Pomacanthus imperator', swatch: '#2a4fd0', count: 1,
    length: 0.27, height: 0.175, width: 0.05, shape: 'disc', snout: 0,
    tailFork: 0.18, tailLength: 0.052, tailHeight: 0.075,
    dorsal: 0.024, dorsal0: 0.16, dorsal1: 0.8, anal: 0.02, pectoral: 0.044, eye: 0.011,
    speed: 0.15, agility: 1.2, amp: 0.013, flap: 4.5, separate: 0.22,
  },
  {
    id: 4, key: 'copper', common: 'Copperband butterflyfish', latin: 'Chelmon rostratus', swatch: '#f3efe6', count: 1,
    length: 0.18, height: 0.125, width: 0.038, shape: 'disc', snout: 0.22,
    tailFork: 0, tailLength: 0.032, tailHeight: 0.058,
    dorsal: 0.018, dorsal0: 0.34, dorsal1: 0.78, anal: 0.016, pectoral: 0.034, eye: 0.009,
    speed: 0.1, agility: 1.15, amp: 0.008, flap: 5.4, separate: 0.15,
  },
  {
    id: 5, key: 'flame', common: 'Flame angelfish', latin: 'Centropyge loricula', swatch: '#ff4d1c', count: 1,
    length: 0.135, height: 0.095, width: 0.036, shape: 'disc', snout: 0,
    tailFork: 0.08, tailLength: 0.03, tailHeight: 0.042,
    dorsal: 0.018, dorsal0: 0.2, dorsal1: 0.8, anal: 0.016, pectoral: 0.03, eye: 0.008,
    speed: 0.12, agility: 1.45, amp: 0.008, flap: 6, separate: 0.12,
  },
  {
    id: 6, key: 'mandarin', common: 'Mandarin dragonet', latin: 'Synchiropus splendidus', swatch: '#1ec98a', count: 1,
    length: 0.11, height: 0.04, width: 0.028, shape: 'fish', snout: 0,
    tailFork: 0, tailLength: 0.022, tailHeight: 0.03,
    dorsal: 0.02, dorsal0: 0.38, dorsal1: 0.92, anal: 0.014, pectoral: 0.046, eye: 0.006,
    speed: 0.045, agility: 0.85, amp: 0.004, flap: 7.4, separate: 0.1, benthic: true,
  },
  {
    id: 7, key: 'chromis', common: 'Green chromis', latin: 'Chromis viridis', swatch: '#3ec8b0', count: 12,
    length: 0.074, height: 0.034, width: 0.02, shape: 'fish', snout: 0,
    tailFork: 0.8, tailLength: 0.024, tailHeight: 0.028,
    dorsal: 0.011, dorsal0: 0.3, dorsal1: 0.78, anal: 0.009, pectoral: 0.018, eye: 0.0046,
    speed: 0.15, agility: 1.75, amp: 0.0055, flap: 8.2, separate: 0.05, school: true,
  },
];

function profile(t, spec) {
  let h;
  if (spec.shape === 'disc') {
    const x = (t - 0.5) / 0.5;
    h = Math.sqrt(Math.max(0, 1 - x * x * 0.9));
    h = Math.pow(h, 0.66);
    if (t > 0.84) {
      const p = (t - 0.84) / 0.16;
      h = h * (1 - p) + 0.17 * p;
    }
  } else {
    h = Math.sin(Math.PI * Math.pow(Math.min(Math.max(t, 0), 1), 0.88));
    h = Math.pow(Math.max(h, 0), 0.78);
    h *= 1 - 0.7 * smoothstep(0.78, 1, t);
  }
  h *= spec.snout > 0 ? smoothstep(0, 0.28, t) : smoothstep(0, 0.045, t);
  return Math.max(h, 0.04);
}

function zOf(t, spec) {
  const z0 = -spec.length * (0.5 + (spec.snout || 0));
  const z1 = spec.length * 0.42;
  const tt = spec.snout > 0 ? Math.pow(Math.max(t, 0), 0.7) : t;
  return z0 + (z1 - z0) * tt;
}

class Builder {
  constructor() {
    this.p = [];
    this.spine = [];
    this.up = [];
    this.side = [];
    this.fin = [];
    this.edge = [];
    this.pivot = [];
    this.idx = [];
  }

  get count() {
    return this.p.length / 3;
  }

  vert(x, y, z, spine, up, side, fin, edge, pivot) {
    const i = this.count;
    this.p.push(x, y, z);
    this.spine.push(spine);
    this.up.push(up);
    this.side.push(side);
    this.fin.push(fin);
    this.edge.push(edge);
    const pv = pivot || [0, 0, 0];
    this.pivot.push(pv[0], pv[1], pv[2]);
    return i;
  }

  tri(a, b, c) {
    this.idx.push(a, b, c);
  }

  flipRange(start) {
    const pos = this.p;
    const idx = this.idx;
    let score = 0;
    for (let i = start; i < idx.length; i += 3) {
      const ia = idx[i] * 3;
      const ib = idx[i + 1] * 3;
      const ic = idx[i + 2] * 3;
      const abx = pos[ib] - pos[ia];
      const aby = pos[ib + 1] - pos[ia + 1];
      const abz = pos[ib + 2] - pos[ia + 2];
      const acx = pos[ic] - pos[ia];
      const acy = pos[ic + 1] - pos[ia + 1];
      const acz = pos[ic + 2] - pos[ia + 2];
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      const mx = (pos[ia] + pos[ib] + pos[ic]) / 3;
      const my = (pos[ia + 1] + pos[ib + 1] + pos[ic + 1]) / 3;
      const mz = (pos[ia + 2] + pos[ib + 2] + pos[ic + 2]) / 3;
      score += nx * mx + ny * my + nz * mz;
    }
    if (score < 0) {
      for (let i = start; i < idx.length; i += 3) {
        const tmp = idx[i + 1];
        idx[i + 1] = idx[i + 2];
        idx[i + 2] = tmp;
      }
    }
  }

  grid(base, cols, rows) {
    const stride = cols + 1;
    for (let i = 0; i < rows; i += 1) {
      for (let j = 0; j < cols; j += 1) {
        const a = base + i * stride + j;
        const b = a + stride;
        this.tri(a, b, a + 1);
        this.tri(a + 1, b, b + 1);
      }
    }
  }

  geometry(speciesId, length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    geo.setIndex(this.idx);
    geo.computeVertexNormals();
    const n = this.count;
    const body = new Float32Array(n * 4);
    const shape = new Float32Array(n * 4);
    const meta = new Float32Array(n * 2);
    for (let i = 0; i < n; i += 1) {
      body[i * 4] = this.spine[i];
      body[i * 4 + 1] = this.up[i];
      body[i * 4 + 2] = this.side[i];
      body[i * 4 + 3] = this.fin[i];
      shape[i * 4] = this.pivot[i * 3];
      shape[i * 4 + 1] = this.pivot[i * 3 + 1];
      shape[i * 4 + 2] = this.pivot[i * 3 + 2];
      shape[i * 4 + 3] = this.edge[i];
      meta[i * 2] = speciesId;
      meta[i * 2 + 1] = length;
    }
    geo.setAttribute('aBody', new THREE.Float32BufferAttribute(body, 4));
    geo.setAttribute('aShape', new THREE.Float32BufferAttribute(shape, 4));
    geo.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 2));
    return geo;
  }
}

function addBody(g, spec) {
  const rings = 42;
  const segs = 28;
  const start = g.idx.length;
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const z = zOf(t, spec);
    const pr = profile(t, spec);
    const hy = pr * spec.height * 0.5;
    const hx = pr * spec.width * 0.5;
    for (let j = 0; j < segs; j += 1) {
      const a = (j / segs) * TAU;
      const up = Math.cos(a);
      const side = Math.sin(a);
      const belly = up < 0 ? 1.18 : 0.9;
      g.vert(side * hx * belly, up * hy, z, t, up, side, 0, 0);
    }
  }
  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j < segs; j += 1) {
      const a = i * segs + j;
      const a1 = i * segs + (j + 1) % segs;
      const b = (i + 1) * segs + j;
      const b1 = (i + 1) * segs + (j + 1) % segs;
      g.tri(a, b, a1);
      g.tri(a1, b, b1);
    }
  }
  g.flipRange(start);
}

function addRibbon(g, spec, finId, ySign, height, t0, t1) {
  const cols = 12;
  const rows = 3;
  const base = g.count;
  for (let i = 0; i <= rows; i += 1) {
    const v = i / rows;
    for (let j = 0; j <= cols; j += 1) {
      const u = j / cols;
      const t = t0 + (t1 - t0) * u;
      const pr = profile(t, spec);
      const bodyY = ySign * pr * spec.height * 0.5;
      const z = zOf(t, spec);
      const lift = Math.sin(Math.PI * u) ** 0.72 * height * v;
      const y = bodyY + ySign * lift;
      const up = ySign > 0 ? 0.85 + v * 0.45 : -0.85 - v * 0.45;
      g.vert(0, y, z + v * height * 0.25, t, up, 0, finId, v);
    }
  }
  g.grid(base, cols, rows);
}

function addTail(g, spec) {
  const cols = 10;
  const rows = 5;
  const base = g.count;
  const z0 = zOf(0.97, spec);
  for (let i = 0; i <= rows; i += 1) {
    const u = i / rows;
    for (let j = 0; j <= cols; j += 1) {
      const v = j / cols;
      const fork = spec.tailFork * Math.abs(v - 0.5) * 2;
      const round = (1 - spec.tailFork) * Math.sin(v * Math.PI);
      const len = spec.tailLength * (0.38 + 0.62 * Math.max(fork ** 1.15, round * 0.9));
      const y = (v - 0.5) * spec.tailHeight * (1 - u * 0.05);
      g.vert(0, y, z0 + u * len, 0.88 + u * 0.12, (v - 0.5) * 2, 0, 1, u);
    }
  }
  g.grid(base, cols, rows);
}

function addPectoral(g, spec, sideSign) {
  const rays = 6;
  const steps = 3;
  const base = g.count;
  const t = spec.shape === 'disc' ? 0.28 : 0.32;
  const pr = profile(t, spec);
  const z = zOf(t, spec);
  const y0 = pr * spec.height * 0.08 * (spec.benthic ? 0.2 : 1);
  const x0 = sideSign * pr * spec.width * 0.5;
  const pivot = [x0, y0, z];
  const finId = sideSign > 0 ? 4 : 5;
  for (let i = 0; i <= steps; i += 1) {
    const u = 0.08 + (i / steps) * 0.92;
    for (let j = 0; j <= rays; j += 1) {
      const v = j / rays;
      const spread = (v - 0.32) * (spec.benthic ? 1.5 : 1.05);
      const len = spec.pectoral * (0.5 + 0.5 * Math.sin(v * Math.PI)) * u;
      const y = y0 + Math.sin(spread) * len;
      const z2 = z + len * (0.35 + Math.cos(spread) * 0.45);
      const x = x0 + sideSign * len * (spec.shape === 'disc' ? 0.85 : 0.55);
      g.vert(x, y, z2, t, 0.05, sideSign, finId, u, pivot);
    }
  }
  g.grid(base, rays, steps);
}

function addSphere(g, cx, cy, cz, r, fin, spine, up, side) {
  const stacks = 6;
  const slices = 8;
  const base = g.count;
  for (let i = 0; i <= stacks; i += 1) {
    const phi = (i / stacks) * Math.PI;
    for (let j = 0; j <= slices; j += 1) {
      const theta = (j / slices) * TAU;
      const x = Math.sin(phi) * Math.cos(theta);
      const y = Math.cos(phi);
      const z = Math.sin(phi) * Math.sin(theta);
      g.vert(cx + x * r, cy + y * r, cz + z * r, spine, up, side, fin, 0);
    }
  }
  const stride = slices + 1;
  for (let i = 0; i < stacks; i += 1) {
    for (let j = 0; j < slices; j += 1) {
      const a = base + i * stride + j;
      const b = a + stride;
      g.tri(a, b, a + 1);
      g.tri(a + 1, b, b + 1);
    }
  }
}

function addEyes(g, spec) {
  const t = spec.snout > 0 ? 0.24 : spec.shape === 'disc' ? 0.2 : 0.17;
  const pr = profile(t, spec);
  const z = zOf(t, spec);
  const hy = pr * spec.height * 0.5;
  const hx = pr * spec.width * 0.5;
  const r = spec.eye;
  for (const s of [1, -1]) {
    const cx = s * (hx + r * 0.35);
    const cy = hy * 0.22;
    const cz = z - r * 0.15;
    addSphere(g, cx, cy, cz, r, 6, t, 0.3, s);
    addSphere(
      g,
      cx + s * r * 0.46,
      cy + r * 0.1,
      cz - r * 0.22,
      r * 0.5,
      7,
      t,
      0.3,
      s,
    );
  }
}

export function buildFishGeometry(spec) {
  const g = new Builder();
  addBody(g, spec);
  addRibbon(g, spec, 2, 1, spec.dorsal, spec.dorsal0, spec.dorsal1);
  addRibbon(g, spec, 3, -1, spec.anal, spec.dorsal0 + 0.06, spec.dorsal1 - 0.04);
  addTail(g, spec);
  addPectoral(g, spec, 1);
  addPectoral(g, spec, -1);
  addEyes(g, spec);
  return g.geometry(spec.id, spec.length);
}

function pose(spec, i) {
  if (spec.key === 'clown') {
    return i === 0
      ? { p: [0.4, 0.38, 0.12], v: [-0.04, 0.01, 0.015], scale: 1 }
      : { p: [0.58, 0.3, 0.16], v: [0.035, 0, -0.02], scale: 0.82 };
  }
  if (spec.key === 'tang') return { p: [-0.42, 0.58, 0.06], v: [0.12, 0, -0.02], scale: 1 };
  if (spec.key === 'yellow') return { p: [0.08, 0.68, -0.1], v: [-0.07, -0.01, 0.02], scale: 1 };
  if (spec.key === 'emperor') return { p: [-0.05, 0.46, 0.18], v: [-0.08, 0, -0.015], scale: 1 };
  if (spec.key === 'copper') return { p: [-0.66, 0.4, 0.0], v: [0.045, 0, 0.02], scale: 1 };
  if (spec.key === 'flame') return { p: [-0.2, 0.32, -0.16], v: [0.03, 0.015, 0.03], scale: 1 };
  if (spec.key === 'mandarin') return { p: [0.16, TANK.sand + 0.07, 0.22], v: [0.02, 0, -0.008], scale: 1 };
  const ang = (i / spec.count) * TAU;
  const rad = 0.08 + (i % 4) * 0.028;
  return {
    p: [-0.6 + Math.cos(ang) * rad, 0.7 + Math.sin(ang * 2) * 0.045, -0.16 + Math.sin(ang) * rad * 0.55],
    v: [-Math.sin(ang) * 0.06, Math.cos(ang) * 0.01, -Math.cos(ang) * 0.035],
    scale: 0.9 + (i % 5) * 0.035,
  };
}

const _dummy = new THREE.Object3D();
const _look = new THREE.Matrix4();
const _origin = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _rollAxis = new THREE.Vector3(0, 0, 1);
const _roll = new THREE.Quaternion();
const _accel = new THREE.Vector3();
const _to = new THREE.Vector3();

let sharedMaterial = null;
let sharedDepth = null;

function getMaterials() {
  if (sharedMaterial) return;
  sharedMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    roughness: 0.26,
    metalness: 0,
    clearcoat: 0.78,
    clearcoatRoughness: 0.16,
    iridescence: 0.32,
    iridescenceIOR: 1.28,
    iridescenceThicknessRange: [160, 560],
    envMapIntensity: 0.4,
    side: THREE.DoubleSide,
  });
  applyFish(sharedMaterial);
  sharedDepth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  applyFishDepth(sharedDepth);
}

function pickGoal(fish) {
  const b = swimBounds(fish.spec.length * 0.4);
  fish.goalT = 2.4 + Math.random() * 4.2;
  if (fish.spec.benthic) {
    fish.goal.set(rand(b.minX, b.maxX), TANK.sand + rand(0.055, 0.11), rand(b.minZ, b.maxZ));
    return;
  }
  if (fish.spec.home && Math.random() < 0.62) {
    fish.goal.set(
      ANEMONE.x + rand(-0.16, 0.14),
      ANEMONE.y + rand(0.08, 0.26),
      ANEMONE.z + rand(-0.1, 0.1),
    );
    return;
  }
  fish.goal.set(rand(b.minX, b.maxX), rand(b.minY, b.maxY), rand(b.minZ, b.maxZ));
}

function stepFish(fish, dt, all, ctx) {
  const spec = fish.spec;
  const bounds = swimBounds(spec.length * 0.42);
  fish.hunger = Math.min(1, fish.hunger + dt * 0.02);
  fish.fear = Math.max(0, fish.fear - dt * 0.5);
  fish.boost = Math.max(0, fish.boost - dt);
  fish.goalT -= dt;
  if (fish.goalT <= 0) pickGoal(fish);

  _accel.set(0, 0, 0);
  _accel.x += axisPush(fish.pos.x, bounds.minX, bounds.maxX, 0.2);
  _accel.y += axisPush(fish.pos.y, bounds.minY, bounds.maxY, 0.12);
  _accel.z += axisPush(fish.pos.z, bounds.minZ, bounds.maxZ, 0.12);
  _accel.x += reef.flow * 0.16;

  let chasing = false;
  let nearest = null;
  let nearestD = fish.hunger > 0.4 ? 0.72 : 0.26;
  for (let i = 0; i < ctx.foods.length; i += 1) {
    const flake = ctx.foods[i];
    if (!flake.alive) continue;
    const d = fish.pos.distanceTo(flake.pos);
    if (d < nearestD) {
      nearestD = d;
      nearest = flake;
    }
  }
  if (nearest) {
    chasing = true;
    _to.copy(nearest.pos).sub(fish.pos);
    const d = _to.length();
    if (d > 1e-4) _accel.addScaledVector(_to, 2.4 / d);
    if (d < 0.05 + spec.length * 0.15) {
      nearest.alive = false;
      fish.hunger = 0.04;
      fish.boost = 0.45;
    }
  }

  if (!chasing) {
    _to.copy(fish.goal).sub(fish.pos);
    const d = _to.length();
    if (d > 0.04) _accel.addScaledVector(_to, 1.05 / d);
  }

  for (let i = 0; i < all.length; i += 1) {
    const other = all[i];
    if (other === fish) continue;
    const dx = fish.pos.x - other.pos.x;
    const dy = fish.pos.y - other.pos.y;
    const dz = fish.pos.z - other.pos.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    const min = spec.separate + other.spec.separate;
    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      const push = (min - d) / d;
      _accel.x += dx * push * 2.1;
      _accel.y += dy * push * 2.1;
      _accel.z += dz * push * 2.1;
    }
  }

  if (spec.school) {
    let n = 0;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    for (let i = 0; i < all.length; i += 1) {
      const other = all[i];
      if (other.spec !== spec || other === fish) continue;
      const dx = other.pos.x - fish.pos.x;
      const dy = other.pos.y - fish.pos.y;
      const dz = other.pos.z - fish.pos.z;
      if (dx * dx + dy * dy + dz * dz < 0.16) {
        cx += other.pos.x;
        cy += other.pos.y;
        cz += other.pos.z;
        vx += other.vel.x;
        vy += other.vel.y;
        vz += other.vel.z;
        n += 1;
      }
    }
    if (n > 0) {
      _accel.x += (cx / n - fish.pos.x) * 0.85;
      _accel.y += (cy / n - fish.pos.y) * 0.85;
      _accel.z += (cz / n - fish.pos.z) * 0.85;
      _accel.x += (vx / n - fish.vel.x) * 0.7;
      _accel.y += (vy / n - fish.vel.y) * 0.7;
      _accel.z += (vz / n - fish.vel.z) * 0.7;
    }
    _accel.x += (-0.58 - fish.pos.x) * 0.22;
    _accel.y += (0.7 - fish.pos.y) * 0.28;
    _accel.z += (-0.15 - fish.pos.z) * 0.22;
  }

  if (spec.home) {
    const hx = ANEMONE.x;
    const hy = ANEMONE.y + 0.16;
    const hz = ANEMONE.z;
    const dx = hx - fish.pos.x;
    const dy = hy - fish.pos.y;
    const dz = hz - fish.pos.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    if (d > 0.34) {
      _accel.x += (dx / d) * 0.95;
      _accel.y += (dy / d) * 0.95;
      _accel.z += (dz / d) * 0.95;
    } else if (d < 0.09) {
      _accel.x -= (dx / d) * 0.45;
      _accel.y -= (dy / d) * 0.45;
      _accel.z -= (dz / d) * 0.45;
    }
  }

  if (spec.benthic) {
    _accel.y += (TANK.sand + 0.07 - fish.pos.y) * 4.2;
  }

  if (ctx.scare.t > 0) {
    const dx = fish.pos.x - ctx.scare.point.x;
    const dy = fish.pos.y - ctx.scare.point.y;
    const dz = fish.pos.z - ctx.scare.point.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.95 && d > 1e-4) {
      const s = (0.95 - d) * 6.5 / d;
      _accel.x += dx * s;
      _accel.y += dy * s;
      _accel.z += dz * s;
      fish.fear = 1;
    }
  }

  if (_accel.lengthSq() > 16) _accel.setLength(4);
  fish.vel.addScaledVector(_accel, dt * spec.agility);

  const maxS = spec.speed * (fish.fear > 0.15 ? 2.1 : 1) * (fish.boost > 0 ? 1.4 : 1);
  const minS = spec.speed * (spec.benthic ? 0.35 : 0.42);
  let sp = fish.vel.length();
  if (sp > maxS) fish.vel.multiplyScalar(maxS / sp);
  sp = fish.vel.length();
  if (sp < minS) {
    if (sp < 1e-5) fish.vel.copy(fish.heading).multiplyScalar(minS);
    else fish.vel.multiplyScalar(minS / sp);
  }
  if (spec.benthic) fish.vel.y *= 0.8;

  fish.pos.addScaledVector(fish.vel, dt);
  fish.pos.x = clamp(fish.pos.x, bounds.minX, bounds.maxX);
  fish.pos.y = clamp(fish.pos.y, bounds.minY, bounds.maxY);
  fish.pos.z = clamp(fish.pos.z, bounds.minZ, bounds.maxZ);

  const prev = _to.copy(fish.prevHeading);
  sp = fish.vel.length();
  if (sp > 0.004) {
    _accel.copy(fish.vel).multiplyScalar(1 / sp);
    const k = 1 - Math.exp(-dt * 5.2);
    fish.heading.lerp(_accel, k);
    if (fish.heading.lengthSq() < 1e-6) fish.heading.copy(_accel);
    fish.heading.normalize();
  }
  if (Math.abs(fish.heading.y) > 0.4) {
    fish.heading.y = Math.sign(fish.heading.y) * 0.4;
    fish.heading.normalize();
  }
  const yawRate = prev.cross(fish.heading).y / Math.max(dt, 0.001);
  const targetBank = clamp(-yawRate * 0.11, -0.6, 0.6);
  fish.bank += (targetBank - fish.bank) * (1 - Math.exp(-dt * 5));
  fish.turn = clamp(-yawRate * 0.03, -0.2, 0.2);
  fish.prevHeading.copy(fish.heading);

  _look.lookAt(_origin, fish.heading, _up);
  fish.quat.setFromRotationMatrix(_look);
  _roll.setFromAxisAngle(_rollAxis, fish.bank);
  fish.quat.multiply(_roll);

  const cruise = Math.max(spec.speed, 0.02);
  fish.amp = spec.amp * (0.5 + sp / cruise) * (1 + fish.fear * 0.85);
  fish.freq = (3.1 + sp * 15.5) * (1 + fish.fear * 0.45);
  fish.flap = spec.flap * (0.7 + Math.min(sp / cruise, 1.6));
}

function axisPush(v, min, max, pad) {
  if (v < min + pad) return (1 - (v - min) / pad) * 2.6;
  if (v > max - pad) return -(1 - (max - v) / pad) * 2.6;
  return 0;
}

export function createFish(scene) {
  getMaterials();
  const all = [];
  const meshes = [];

  for (let s = 0; s < SPECIES.length; s += 1) {
    const spec = SPECIES[s];
    const geo = buildFishGeometry(spec);
    const count = spec.count;
    const phase = new Float32Array(count);
    const swim = new Float32Array(count * 4);
    const individuals = [];

    for (let i = 0; i < count; i += 1) {
      const p0 = pose(spec, i);
      phase[i] = Math.random() * TAU;
      swim[i * 4] = 4.2;
      swim[i * 4 + 1] = spec.amp;
      swim[i * 4 + 2] = 0;
      swim[i * 4 + 3] = spec.flap;
      const heading = new THREE.Vector3(p0.v[0], p0.v[1], p0.v[2]);
      if (heading.lengthSq() < 1e-6) heading.set(0, 0, -1);
      heading.normalize();
      const fish = {
        spec,
        index: i,
        pos: new THREE.Vector3(p0.p[0], p0.p[1], p0.p[2]),
        vel: new THREE.Vector3(p0.v[0], p0.v[1], p0.v[2]),
        heading,
        prevHeading: heading.clone(),
        quat: new THREE.Quaternion(),
        goal: new THREE.Vector3(),
        goalT: Math.random() * 2,
        bank: 0,
        turn: 0,
        amp: spec.amp,
        freq: 4.2,
        flap: spec.flap,
        scale: p0.scale,
        hunger: 0.45 + Math.random() * 0.55,
        fear: 0,
        boost: 0,
      };
      pickGoal(fish);
      stepFish(fish, 0.016, individuals, { foods: [], scare: { t: 0, point: new THREE.Vector3() } });
      individuals.push(fish);
      all.push(fish);
    }

    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    geo.setAttribute('aSwim', new THREE.InstancedBufferAttribute(swim, 4));

    const mesh = new THREE.InstancedMesh(geo, sharedMaterial, count);
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.customDepthMaterial = sharedDepth;
    mesh.frustumCulled = false;
    mesh.userData.kind = 'fish';
    mesh.userData.fish = individuals;
    mesh.userData.attrs = { swim };
    scene.add(mesh);
    meshes.push(mesh);
  }

  function update(dt, ctx) {
    for (let i = 0; i < all.length; i += 1) stepFish(all[i], dt, all, ctx);
    for (let m = 0; m < meshes.length; m += 1) {
      const mesh = meshes[m];
      const list = mesh.userData.fish;
      const attrs = mesh.userData.attrs;
      for (let i = 0; i < list.length; i += 1) {
        const fish = list[i];
        _dummy.position.copy(fish.pos);
        _dummy.quaternion.copy(fish.quat);
        _dummy.scale.setScalar(fish.scale);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
        attrs.swim[i * 4] = fish.freq;
        attrs.swim[i * 4 + 1] = fish.amp;
        attrs.swim[i * 4 + 2] = fish.turn;
        attrs.swim[i * 4 + 3] = fish.flap;
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.attributes.aSwim.needsUpdate = true;
    }
  }

  return { all, meshes, update };
}
