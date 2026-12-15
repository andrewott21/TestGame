import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import '@fontsource/fraunces/latin-500-italic.css';
import '@fontsource/outfit/latin-300.css';
import '@fontsource/outfit/latin-400.css';
import '@fontsource/outfit/latin-500.css';
import './style.css';
import { createAudio } from './audio.js';
import { createEffects } from './effects.js';
import { SPECIES, createFish } from './fish.js';
import { createScape } from './scape.js';
import { reef } from './state.js';
import { createTank } from './tank.js';

const LIGHTS = [
  { t: 0, color: '#ffb184', key: 78, fill: 1.2, rect: 2.4, hemi: 0.24, sky: '#ffc2a2', ground: '#2a1610', fog: '#1c1410', fogD: 0.26, caustic: 0.34, exposure: 0.96, fixture: '#ffc7a4', god: 0.36, emit: 1.5 },
  { t: 0.18, color: '#ffe1c4', key: 130, fill: 2.4, rect: 5.5, hemi: 0.42, sky: '#ffe6cf', ground: '#3a2a1c', fog: '#123840', fogD: 0.36, caustic: 0.74, exposure: 1.02, fixture: '#fff1e4', god: 0.78, emit: 2.7 },
  { t: 0.42, color: '#eaf3ff', key: 58, fill: 7.5, rect: 18, hemi: 1.05, sky: '#d5e8ff', ground: '#5a4634', fog: '#0c3e48', fogD: 0.28, caustic: 1.35, exposure: 1.02, fixture: '#f7fbff', god: 0.7, emit: 2.8 },
  { t: 0.68, color: '#ffd0a4', key: 110, fill: 1.9, rect: 4.2, hemi: 0.34, sky: '#ffd2ae', ground: '#3a2214', fog: '#163038', fogD: 0.33, caustic: 0.52, exposure: 1, fixture: '#ffe0c4', god: 0.52, emit: 2.3 },
  { t: 0.84, color: '#ff8a4c', key: 52, fill: 0.75, rect: 1.7, hemi: 0.16, sky: '#ff9966', ground: '#2a100c', fog: '#1a1214', fogD: 0.24, caustic: 0.2, exposure: 0.88, fixture: '#ff9960', god: 0.22, emit: 1.35 },
  { t: 1, color: '#8aa4ff', key: 24, fill: 0.4, rect: 1.2, hemi: 0.09, sky: '#1c2a55', ground: '#070814', fog: '#07101e', fogD: 0.18, caustic: 0.08, exposure: 0.74, fixture: '#9ab6ff', god: 0.16, emit: 0.75 },
];

const HERO_POS = new THREE.Vector3(1.02, 0.66, 2.28);
const HERO_TARGET = new THREE.Vector3(0.02, 0.4, 0);
const INTRO_POS = new THREE.Vector3(1.9, 1.02, 3.35);
const INTRO_TARGET = new THREE.Vector3(0, 0.42, 0);

const _c1 = new THREE.Color();
const _c2 = new THREE.Color();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const status = { fps: 0, ready: false, error: '', frames: 0 };
window.__reef = status;

function dayName(t) {
  if (t < 0.12) return 'Dawn';
  if (t < 0.3) return 'Morning';
  if (t < 0.58) return 'Midday';
  if (t < 0.74) return 'Afternoon';
  if (t < 0.9) return 'Dusk';
  return 'Moonlight';
}

function sampleLight(t) {
  let i = 0;
  while (i < LIGHTS.length - 2 && LIGHTS[i + 1].t < t) i += 1;
  const a = LIGHTS[i];
  const b = LIGHTS[i + 1];
  const k = THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1);
  const e = k * k * (3 - 2 * k);
  return { a, b, e };
}

function mixNum(a, b, e, key) {
  return a[key] + (b[key] - a[key]) * e;
}

function mixColor(out, a, b, e, key) {
  _c1.set(a[key]);
  _c2.set(b[key]);
  return out.copy(_c1).lerp(_c2, e);
}

function boot() {
  const view = document.getElementById('view');
  const veil = document.getElementById('veil');
  const veilCopy = document.getElementById('veil-copy');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    veilCopy.textContent = 'This browser cannot open the reef.';
    status.error = String(err);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x04060a, 1);
  view.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'Lumen Reef aquarium');
  renderer.setSize(window.innerWidth, Math.max(window.innerHeight, 1), false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.06, 40);
  camera.position.copy(INTRO_POS);

  const tank = createTank(scene, renderer);
  const scape = createScape(scene);
  const fish = createFish(scene);
  const effects = createEffects(scene);
  const audio = createAudio();

  const rt = new THREE.WebGLRenderTarget(2, 2);
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  rt.texture.minFilter = THREE.LinearFilter;
  rt.texture.magFilter = THREE.LinearFilter;
  rt.texture.generateMipmaps = false;
  tank.water.material.uniforms.tScene.value = rt.texture;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.minDistance = 1.02;
  controls.maxDistance = 6.2;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minPolarAngle = 0.07;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.65;
  controls.target.copy(INTRO_TARGET);
  controls.enabled = false;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let intro = reduceMotion ? 0 : 2.6;
  let userMoved = false;
  let follow = null;
  let frames = 0;
  let last = performance.now();
  let fpsAccum = 0;
  let fpsFrames = 0;

  const tempEl = document.getElementById('temp');
  const phEl = document.getElementById('ph');
  const salEl = document.getElementById('sal');
  const dayInput = document.getElementById('day');
  const flowInput = document.getElementById('flow');
  const dayNameEl = document.getElementById('day-name');
  const feedBtn = document.getElementById('feed');
  const soundBtn = document.getElementById('sound');
  const cycleBtn = document.getElementById('cycle');
  const hint = document.getElementById('hint');
  const followEl = document.getElementById('follow');
  const followName = document.getElementById('follow-name');
  const releaseBtn = document.getElementById('release');
  const toastEl = document.getElementById('toast');
  const roster = document.getElementById('roster');

  const rosterButtons = new Map();
  for (let i = 0; i < SPECIES.length; i += 1) {
    const spec = SPECIES[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = spec.swatch;
    const label = document.createElement('span');
    const name = document.createElement('strong');
    name.textContent = spec.common;
    const latin = document.createElement('em');
    latin.textContent = spec.latin;
    label.append(name, latin);
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = String(spec.count);
    btn.append(swatch, label, count);
    btn.addEventListener('click', () => {
      const found = fish.all.find((item) => item.spec === spec);
      if (found) setFollow(found);
    });
    roster.appendChild(btn);
    rosterButtons.set(spec.key, btn);
  }

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function setFollow(fishObj) {
    follow = fishObj;
    followName.textContent = `Following ${fishObj.spec.common}`;
    followEl.hidden = false;
    hint.classList.add('hide');
    controls.autoRotate = false;
    userMoved = true;
    for (const [key, btn] of rosterButtons) {
      btn.classList.toggle('active', key === fishObj.spec.key);
    }
  }

  function clearFollow() {
    follow = null;
    followEl.hidden = true;
    for (const btn of rosterButtons.values()) btn.classList.remove('active');
  }

  function resize() {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    const db = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rw = Math.max(2, Math.floor(db.x * 0.8));
    const rh = Math.max(2, Math.floor(db.y * 0.8));
    rt.setSize(rw, rh);
    tank.water.material.uniforms.uResolution.value.set(db.x, db.y);
  }

  function applyDay() {
    const { a, b, e } = sampleLight(reef.day);
    tank.key.color.copy(mixColor(tank.key.color, a, b, e, 'color'));
    tank.key.intensity = mixNum(a, b, e, 'key');
    tank.fill.color.copy(tank.key.color);
    tank.fill.intensity = mixNum(a, b, e, 'fill');
    tank.rect.color.copy(mixColor(tank.rect.color, a, b, e, 'fixture'));
    tank.rect.intensity = mixNum(a, b, e, 'rect');
    tank.hemi.color.copy(mixColor(tank.hemi.color, a, b, e, 'sky'));
    tank.hemi.groundColor.copy(mixColor(tank.hemi.groundColor, a, b, e, 'ground'));
    tank.hemi.intensity = mixNum(a, b, e, 'hemi');
    tank.emitterMat.emissive.copy(tank.rect.color);
    tank.emitterMat.emissiveIntensity = mixNum(a, b, e, 'emit');
    reef.uLightColor.value.copy(tank.key.color);
    reef.uCausticStrength.value = mixNum(a, b, e, 'caustic');
    reef.uGodray.value = mixNum(a, b, e, 'god');
    reef.uFogColor.value.copy(mixColor(reef.uFogColor.value, a, b, e, 'fog'));
    reef.uFogDensity.value = mixNum(a, b, e, 'fogD');
    renderer.toneMappingExposure = mixNum(a, b, e, 'exposure');
    dayNameEl.textContent = dayName(reef.day);
  }

  function dropFood(x, z) {
    effects.feed(
      THREE.MathUtils.clamp(x, -0.85, 0.85),
      THREE.MathUtils.clamp(z, -0.28, 0.3),
    );
    toast('A pinch of pellets drifts down');
    hint.classList.add('hide');
  }

  dayInput.addEventListener('input', () => {
    reef.day = Number(dayInput.value) / 1000;
    reef.cycling = false;
    cycleBtn.setAttribute('aria-pressed', 'false');
    applyDay();
  });
  flowInput.addEventListener('input', () => {
    reef.flow = Number(flowInput.value) / 1000;
    reef.uFlow.value = reef.flow;
  });
  feedBtn.addEventListener('click', () => dropFood((Math.random() - 0.5) * 0.7, 0.12));
  soundBtn.addEventListener('click', () => {
    audio.setEnabled(!audio.enabled);
    soundBtn.setAttribute('aria-pressed', audio.enabled ? 'true' : 'false');
    soundBtn.textContent = audio.enabled ? 'Sound on' : 'Sound';
  });
  cycleBtn.addEventListener('click', () => {
    reef.cycling = !reef.cycling;
    cycleBtn.setAttribute('aria-pressed', reef.cycling ? 'true' : 'false');
  });
  releaseBtn.addEventListener('click', clearFollow);

  window.addEventListener('keydown', (event) => {
    if (event.key === 'f' || event.key === 'F') dropFood((Math.random() - 0.5) * 0.7, 0.1);
    if (event.key === 'm' || event.key === 'M') soundBtn.click();
    if (event.key === 'Escape') clearFollow();
  });

  let down = null;
  renderer.domElement.addEventListener('pointerdown', (event) => {
    down = { x: event.clientX, y: event.clientY, t: performance.now() };
    controls.autoRotate = false;
    userMoved = true;
    hint.classList.add('hide');
  });
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (!down) return;
    const dx = event.clientX - down.x;
    const dy = event.clientY - down.y;
    const click = dx * dx + dy * dy < 20 && performance.now() - down.t < 500;
    down = null;
    if (click) onClick(event);
  });
  renderer.domElement.addEventListener('dblclick', () => {
    clearFollow();
    intro = 0.9;
    userMoved = false;
  });

  function onClick(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([...fish.meshes, tank.water, ...tank.glasses], false);
    const fishHit = hits.find((hit) => hit.object.userData.kind === 'fish');
    const waterHit = hits.find((hit) => hit.object.userData.kind === 'water');
    const glassHit = hits.find((hit) => hit.object.userData.kind === 'glass');
    if (fishHit && (!waterHit || fishHit.distance <= waterHit.distance + 0.02)) {
      const picked = fishHit.object.userData.fish[fishHit.instanceId];
      if (picked) setFollow(picked);
      return;
    }
    if (waterHit) {
      dropFood(waterHit.point.x, waterHit.point.z);
      return;
    }
    if (glassHit) {
      tank.tap(glassHit.point);
      effects.frighten(glassHit.point);
      toast('The school startles');
      return;
    }
    if (follow) clearFollow();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (document.hidden) return;

    reef.time += dt;
    reef.uTime.value = reef.time;
    if (reef.cycling) {
      reef.day = (reef.day + dt * 0.018) % 1;
      dayInput.value = String(Math.round(reef.day * 1000));
    }
    applyDay();

    if (intro > 0) {
      intro -= dt;
      const k = 1 - THREE.MathUtils.clamp(intro / 2.6, 0, 1);
      const e = k * k * (3 - 2 * k);
      camera.position.lerpVectors(INTRO_POS, HERO_POS, e);
      controls.target.lerpVectors(INTRO_TARGET, HERO_TARGET, e);
      if (intro <= 0) {
        controls.enabled = true;
        camera.position.copy(HERO_POS);
        controls.target.copy(HERO_TARGET);
        if (!reduceMotion && !userMoved) controls.autoRotate = true;
      }
    } else {
      if (follow) controls.target.lerp(follow.pos, 1 - Math.exp(-dt * 3.2));
      else {
        controls.target.x = THREE.MathUtils.clamp(controls.target.x, -0.7, 0.7);
        controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.18, 0.86);
        controls.target.z = THREE.MathUtils.clamp(controls.target.z, -0.28, 0.28);
      }
      controls.update();
    }

    try {
      fish.update(dt, { foods: effects.foods, scare: effects.scare });
      effects.update(dt, reef.time, () => audio.bubble());
      scape.update(reef.time);
    } catch (err) {
      if (!status.error) status.error = err.stack || err.message;
    }

    tempEl.textContent = `${(78.35 + Math.sin(reef.time * 0.07) * 0.12).toFixed(1)}°`;
    phEl.textContent = (8.12 + Math.sin(reef.time * 0.05) * 0.03).toFixed(2);
    salEl.textContent = (35 + Math.sin(reef.time * 0.04) * 0.06).toFixed(1);

    tank.water.visible = false;
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    tank.water.visible = true;
    renderer.render(scene, camera);

    frames += 1;
    status.frames = frames;
    if (frames === 2) {
      veil.classList.add('gone');
      status.ready = true;
    }
    fpsAccum += dt;
    fpsFrames += 1;
    if (fpsAccum >= 0.5) {
      status.fps = fpsFrames / fpsAccum;
      fpsAccum = 0;
      fpsFrames = 0;
    }
  }

  resize();
  window.addEventListener('resize', resize);
  applyDay();
  if (intro <= 0) {
    camera.position.copy(HERO_POS);
    controls.target.copy(HERO_TARGET);
    controls.enabled = true;
  }
  setTimeout(() => hint.classList.add('hide'), 9000);
  requestAnimationFrame(frame);
}

boot();
