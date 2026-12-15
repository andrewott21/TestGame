import * as THREE from 'three';
import { TANK, reef } from './state.js';
import { WAVE_FN, applySurface } from './shaders.js';

const BUBBLE_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const BUBBLE_FRAG = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vWorld;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormalW);
  float fres = pow(1.0 - abs(clamp(dot(N, V), -1.0, 1.0)), 1.7);
  vec3 L = normalize(uLightDir);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 64.0);
  vec3 col = vec3(0.78, 0.9, 0.98) * fres + uLightColor * spec;
  float alpha = clamp(fres * 0.72 + spec * 0.9, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

const RAY_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const RAY_FRAG = /* glsl */ `
varying vec3 vWorld;
uniform float uTime;
uniform float uGodray;
uniform vec3 uLightColor;
uniform float uFlow;
${WAVE_FN}
void main() {
  float h = waveN(vWorld.xz * 3.2, uTime * (0.8 + uFlow));
  float shafts = 0.0;
  shafts += exp(-pow((vWorld.x + 0.36) * 2.4, 2.0));
  shafts += exp(-pow(vWorld.x * 2.1, 2.0));
  shafts += exp(-pow((vWorld.x - 0.38) * 2.4, 2.0));
  float band = 0.55 + 0.45 * sin(h * 3.4 + uTime * 1.4 + vWorld.y * 6.0);
  float top = smoothstep(0.98, 0.72, vWorld.y);
  float bot = smoothstep(0.16, 0.34, vWorld.y);
  float alpha = shafts * band * top * bot * uGodray * 0.11;
  vec3 col = uLightColor * alpha;
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

function circleTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.28)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEffects(scene) {
  const foods = [];
  const scare = { t: 0, point: new THREE.Vector3() };

  const bubbleGeo = new THREE.SphereGeometry(1, 10, 8);
  const bubbleMat = new THREE.ShaderMaterial({
    uniforms: {
      uLightDir: reef.uLightDir,
      uLightColor: reef.uLightColor,
    },
    vertexShader: BUBBLE_VERT,
    fragmentShader: BUBBLE_FRAG,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const BCOUNT = 42;
  const bubbles = new THREE.InstancedMesh(bubbleGeo, bubbleMat, BCOUNT);
  bubbles.frustumCulled = false;
  bubbles.renderOrder = 4;
  scene.add(bubbles);
  const bubbleData = [];
  const stone = new THREE.Vector3(-0.78, TANK.sand + 0.02, -0.22);
  for (let i = 0; i < BCOUNT; i += 1) {
    bubbleData.push({
      x: stone.x + (Math.random() - 0.5) * 0.08,
      y: TANK.sand + Math.random() * (TANK.water - TANK.sand),
      z: stone.z + (Math.random() - 0.5) * 0.08,
      r: 0.004 + Math.random() * 0.008,
      s: 0.04 + Math.random() * 0.07,
      w: Math.random() * Math.PI * 2,
      column: Math.random() > 0.35,
    });
  }
  const airStone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.03, 0.02, 10),
    new THREE.MeshStandardMaterial({ color: '#6d645c', roughness: 0.85 }),
  );
  airStone.position.copy(stone);
  airStone.castShadow = true;
  scene.add(airStone);

  const flakeGeo = new THREE.CircleGeometry(0.011, 6);
  flakeGeo.rotateX(-Math.PI / 2);
  const flakeMat = applySurface(new THREE.MeshStandardMaterial({
    color: '#c6a15a',
    roughness: 0.62,
    metalness: 0,
    side: THREE.DoubleSide,
  }), 'rock');
  const FCOUNT = 18;
  const flakeMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, FCOUNT);
  flakeMesh.frustumCulled = false;
  flakeMesh.castShadow = false;
  scene.add(flakeMesh);
  const flakes = [];
  for (let i = 0; i < FCOUNT; i += 1) {
    const flake = {
      alive: false,
      pos: new THREE.Vector3(0, -4, 0),
      vel: new THREE.Vector3(),
      spin: Math.random() * 6,
      rot: new THREE.Euler(Math.random(), Math.random(), Math.random()),
      color: new THREE.Color().setHSL(0.1 + Math.random() * 0.08, 0.45, 0.45 + Math.random() * 0.15),
    };
    flakes.push(flake);
    foods.push(flake);
  }
  flakeMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FCOUNT * 3), 3);

  const snowCount = 160;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i += 1) {
    snowPos[i * 3] = (Math.random() - 0.5) * TANK.hx * 1.7;
    snowPos[i * 3 + 1] = TANK.sand + Math.random() * (TANK.water - TANK.sand);
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * TANK.hz * 1.6;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    color: '#d5e6ea',
    size: 0.011,
    map: circleTexture(),
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    sizeAttenuation: true,
  }));
  snow.renderOrder = 3;
  scene.add(snow);

  const rayMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: reef.uTime,
      uGodray: reef.uGodray,
      uLightColor: reef.uLightColor,
      uFlow: reef.uFlow,
    },
    vertexShader: RAY_VERT,
    fragmentShader: RAY_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  for (let i = 0; i < 5; i += 1) {
    const geo = new THREE.PlaneGeometry(TANK.hx * 1.85, TANK.hz * 1.75);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, rayMat);
    mesh.position.y = 0.28 + i * 0.13;
    mesh.renderOrder = 2;
    scene.add(mesh);
  }

  const _dummy = new THREE.Object3D();

  function feed(x, z) {
    const n = 8 + Math.floor(Math.random() * 4);
    let spawned = 0;
    for (let i = 0; i < flakes.length && spawned < n; i += 1) {
      const flake = flakes[i];
      if (flake.alive) continue;
      flake.alive = true;
      flake.pos.set(
        x + (Math.random() - 0.5) * 0.16,
        TANK.water - 0.01 - Math.random() * 0.03,
        z + (Math.random() - 0.5) * 0.1,
      );
      flake.vel.set((Math.random() - 0.5) * 0.04, -0.05 - Math.random() * 0.05, (Math.random() - 0.5) * 0.03);
      flake.spin = 0.6 + Math.random() * 2.4;
      spawned += 1;
    }
  }

  function frighten(point) {
    scare.point.copy(point);
    scare.t = 1.7;
  }

  function update(dt, time, onPop) {
    scare.t = Math.max(0, scare.t - dt);
    for (let i = 0; i < bubbleData.length; i += 1) {
      const b = bubbleData[i];
      b.y += b.s * dt;
      b.x += Math.sin(time * 1.6 + b.w) * dt * 0.02 + reef.flow * dt * 0.03;
      b.z += Math.cos(time * 1.3 + b.w) * dt * 0.012;
      let popped = false;
      if (b.y > TANK.water - 0.01) {
        popped = true;
        b.y = TANK.sand + 0.03 + Math.random() * 0.05;
        if (b.column) {
          b.x = stone.x + (Math.random() - 0.5) * 0.05;
          b.z = stone.z + (Math.random() - 0.5) * 0.05;
        } else {
          b.x = (Math.random() - 0.5) * TANK.hx * 1.4;
          b.z = (Math.random() - 0.5) * TANK.hz * 1.3;
        }
      }
      _dummy.position.set(b.x, b.y, b.z);
      _dummy.scale.setScalar(b.r);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      bubbles.setMatrixAt(i, _dummy.matrix);
      if (popped && onPop && Math.random() < 0.35) onPop();
    }
    bubbles.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < flakes.length; i += 1) {
      const flake = flakes[i];
      if (flake.alive) {
        flake.vel.y -= dt * 0.18;
        flake.vel.multiplyScalar(1 - dt * 0.7);
        flake.pos.addScaledVector(flake.vel, dt);
        flake.pos.x += Math.sin(time * 3 + i) * dt * 0.02;
        flake.rot.x += flake.spin * dt;
        flake.rot.z += flake.spin * 0.6 * dt;
        if (flake.pos.y < TANK.sand + 0.012) {
          flake.pos.y = TANK.sand + 0.012;
          flake.vel.y = 0;
          flake.age = (flake.age || 0) + dt;
          if (flake.age > 14) flake.alive = false;
        } else {
          flake.age = 0;
        }
      }
      if (!flake.alive) {
        _dummy.position.set(0, -5, 0);
        _dummy.scale.setScalar(0.0001);
      } else {
        _dummy.position.copy(flake.pos);
        _dummy.rotation.copy(flake.rot);
        _dummy.scale.setScalar(1);
      }
      _dummy.updateMatrix();
      flakeMesh.setMatrixAt(i, _dummy.matrix);
      flakeMesh.setColorAt(i, flake.color);
    }
    flakeMesh.instanceMatrix.needsUpdate = true;
    if (flakeMesh.instanceColor) flakeMesh.instanceColor.needsUpdate = true;

    const arr = snow.geometry.attributes.position.array;
    for (let i = 0; i < snowCount; i += 1) {
      arr[i * 3] += (0.012 + reef.flow * 0.03) * dt;
      arr[i * 3 + 1] += Math.sin(time * 0.4 + i) * dt * 0.01;
      arr[i * 3 + 2] += Math.cos(time * 0.3 + i * 0.2) * dt * 0.008;
      if (arr[i * 3] > TANK.hx - 0.05) arr[i * 3] = -TANK.hx + 0.05;
      if (arr[i * 3 + 1] > TANK.water) arr[i * 3 + 1] = TANK.sand + 0.05;
      if (arr[i * 3 + 1] < TANK.sand) arr[i * 3 + 1] = TANK.water - 0.05;
    }
    snow.geometry.attributes.position.needsUpdate = true;
  }

  return { foods, scare, feed, frighten, update };
}
