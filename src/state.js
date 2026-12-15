import * as THREE from 'three';

export const TANK = {
  hx: 1.16,
  hz: 0.48,
  floor: 0.02,
  top: 1.05,
  water: 0.96,
  sand: 0.15,
  glass: 0.018,
};

export const ANEMONE = new THREE.Vector3(0.5, TANK.sand, 0.1);
export const REEF = new THREE.Vector3(-0.36, TANK.sand, 0.0);

export const reef = {
  time: 0,
  day: 0.4,
  flow: 0.42,
  cycling: false,
  uTime: { value: 0 },
  uFlow: { value: 0.42 },
  uCausticStrength: { value: 1 },
  uFogColor: { value: new THREE.Color('#0c3e48') },
  uFogDensity: { value: 0.38 },
  uLightDir: { value: new THREE.Vector3(0.04, 0.96, 0.12).normalize() },
  uLightColor: { value: new THREE.Color('#eaf3ff') },
  uGodray: { value: 1 },
  uTankMin: { value: new THREE.Vector3(-TANK.hx, TANK.floor, -TANK.hz) },
  uTankMax: { value: new THREE.Vector3(TANK.hx, TANK.water, TANK.hz) },
};

export function swimBounds(pad = 0) {
  return {
    minX: -TANK.hx + 0.07 + pad,
    maxX: TANK.hx - 0.07 - pad,
    minY: TANK.sand + 0.045 + pad * 0.25,
    maxY: TANK.water - 0.055 - pad * 0.2,
    minZ: -TANK.hz + 0.06 + pad,
    maxZ: TANK.hz - 0.06 - pad,
  };
}

export function rand(a, b) {
  return a + Math.random() * (b - a);
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
