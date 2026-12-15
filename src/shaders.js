import { reef } from './state.js';

export const WAVE_FN = /* glsl */ `
float waveN(vec2 p, float t) {
  float h = 0.0;
  h += sin(dot(p, vec2(1.65, 0.42)) + t * 1.15);
  h += sin(dot(p, vec2(-0.55, 1.35)) * 1.55 - t * 1.42) * 0.58;
  h += sin(dot(p, vec2(0.92, -0.88)) * 2.65 + t * 1.85) * 0.28;
  return h;
}
float reefHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
`;

export const CAUSTIC_FN = /* glsl */ `
float caustics(vec2 p, float t) {
  vec2 uv = p * 3.05;
  float e = 0.11;
  float h = waveN(uv, t);
  float hx = waveN(uv + vec2(e, 0.0), t) - h;
  float hy = waveN(uv + vec2(0.0, e), t) - h;
  vec2 g = vec2(hx, hy) / e;
  vec2 q = uv - g * 0.52;
  float h2 = waveN(q, t);
  float qx = waveN(q + vec2(e, 0.0), t) - h2;
  float qy = waveN(q + vec2(0.0, e), t) - h2;
  float f = 1.0 - clamp(length(vec2(qx, qy)) * 26.0, 0.0, 1.0);
  float fine = pow(0.5 + 0.5 * sin(waveN(p * 6.2 + 1.7, t * 1.25) * 3.1), 5.0);
  return pow(f, 2.15) * 0.9 + fine * 0.18;
}
`;

const REEF_UNIFORMS_DECL = /* glsl */ `
uniform float uTime;
uniform float uFlow;
uniform float uCausticStrength;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uLightDir;
uniform vec3 uTankMin;
uniform vec3 uTankMax;
`;

const FOG_FN = /* glsl */ `
float tankPath(vec3 ro, vec3 rd, vec3 hit) {
  vec3 inv = 1.0 / rd;
  vec3 t0s = (uTankMin - ro) * inv;
  vec3 t1s = (uTankMax - ro) * inv;
  vec3 tsm = min(t0s, t1s);
  float tN = max(max(tsm.x, tsm.y), tsm.z);
  float travel = distance(ro, hit);
  return max(travel - max(tN, 0.0), 0.0);
}
`;

function bindReef(shader) {
  shader.uniforms.uTime = reef.uTime;
  shader.uniforms.uFlow = reef.uFlow;
  shader.uniforms.uCausticStrength = reef.uCausticStrength;
  shader.uniforms.uFogColor = reef.uFogColor;
  shader.uniforms.uFogDensity = reef.uFogDensity;
  shader.uniforms.uLightDir = reef.uLightDir;
  shader.uniforms.uTankMin = reef.uTankMin;
  shader.uniforms.uTankMax = reef.uTankMax;
}

const WORLD_SNIPPET = /* glsl */ `
vec4 reefWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  reefWp = instanceMatrix * reefWp;
#endif
reefWp = modelMatrix * reefWp;
vWorldPos = reefWp.xyz;
#ifdef USE_INSTANCING
  vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#else
  vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
#endif
#include <project_vertex>
`;

function injectFragmentTail(shader, { sand = false, rock = false, plant = false } = {}) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <common>',
    `#include <common>
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
${REEF_UNIFORMS_DECL}
${WAVE_FN}
${CAUSTIC_FN}
${FOG_FN}
`,
  );

  shader.fragmentShader = shader.fragmentShader.replace(
    'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
    `float reefC = caustics(vWorldPos.xz, uTime) * uCausticStrength;
     reefC *= mix(0.4, 1.0, saturate(vWorldNormal.y * 0.65 + 0.35));
     vec3 totalDiffuse = reflectedLight.directDiffuse * (1.0 + reefC * 2.4) + reflectedLight.indirectDiffuse;`,
  );

  const sandGrain = sand
    ? `float reefGrain = reefHash(vWorldPos.xz * 220.0);
       float reefRip = waveN(vWorldPos.xz * 2.4, uTime * 0.22);
       diffuseColor.rgb *= 0.9 + 0.14 * reefGrain;
       diffuseColor.rgb *= 0.84 + 0.16 * smoothstep(-0.8, 1.0, reefRip);
       float reefEdge = min(uTankMax.x - abs(vWorldPos.x), uTankMax.z - abs(vWorldPos.z));
       diffuseColor.rgb *= 1.0 - smoothstep(0.1, 0.0, reefEdge) * 0.45;`
    : '';

  const rockDetail = rock
    ? `float grit = reefHash(vWorldPos.xy * 140.0);
       float pit = reefHash(floor(vWorldPos.xz * 28.0));
       diffuseColor.rgb *= 0.78 + 0.22 * grit;
       diffuseColor.rgb *= mix(0.58, 1.0, smoothstep(-0.15, 0.85, vWorldNormal.y));
       diffuseColor.rgb *= 0.88 + 0.12 * pit;`
    : '';

  if (sandGrain || rockDetail) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       ${sandGrain}
       ${rockDetail}`,
    );
  }

  if (rock) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
       {
         float rn = reefHash(vWorldPos.xz * 46.0) - 0.5;
         float rn2 = reefHash(vWorldPos.zy * 68.0) - 0.5;
         normal = normalize(normal + vec3(rn, rn2 * 0.35, rn2) * 0.28);
       }`,
    );
  }

  const plantGlow = plant
    ? `float wrap = pow(1.0 - saturate(abs(dot(normalize(normal), normalize(vViewPosition)))), 1.5);
       outgoingLight += diffuseColor.rgb * vec3(0.42, 0.75, 0.28) * wrap * 0.55;`
    : '';

  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `float reefWater = tankPath(cameraPosition, normalize(vWorldPos - cameraPosition), vWorldPos);
     float reefFog = 1.0 - exp(-reefWater * uFogDensity);
     outgoingLight = mix(outgoingLight, uFogColor, reefFog);
     ${plantGlow}
     #include <opaque_fragment>`,
  );
}

export function applySurface(material, mode) {
  material.onBeforeCompile = (shader) => {
    bindReef(shader);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
uniform float uTime;
uniform float uFlow;
${WAVE_FN}
`,
    );

    if (mode === 'sand') {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `vec3 objectNormal;
         {
           float e = 0.045;
           vec2 p = position.xz;
           float tt = uTime * (0.28 + uFlow * 0.35);
           vec2 scroll = vec2(tt * 0.12, 0.0);
           float h0 = waveN(p * 2.5 + scroll, tt * 0.18);
           float hx = waveN((p + vec2(e, 0.0)) * 2.5 + scroll, tt * 0.18);
           float hz = waveN((p + vec2(0.0, e)) * 2.5 + scroll, tt * 0.18);
           objectNormal = normalize(vec3((h0 - hx) * 0.22, 1.0, (h0 - hz) * 0.22));
         }
`,
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
         float tt = uTime * (0.28 + uFlow * 0.35);
         transformed.y += waveN(position.xz * 2.5 + vec2(tt * 0.12, 0.0), tt * 0.18) * 0.014;
         transformed.y += waveN(position.xz * 8.0 - vec2(tt * 0.08, tt * 0.05), tt * 0.4) * 0.004;
`,
      );
    }

    if (mode === 'plant') {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
         float h = max(position.y, 0.0);
         float s = sin(uTime * (0.75 + uFlow * 0.9) + position.x * 2.2 + position.z * 1.6);
         transformed.x += s * h * h * (0.07 + uFlow * 0.1);
         transformed.z += cos(uTime * 0.62 + position.y * 2.4) * h * h * (0.04 + uFlow * 0.05);
`,
      );
    }

    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', WORLD_SNIPPET);
    injectFragmentTail(shader, { sand: mode === 'sand', rock: mode === 'rock', plant: mode === 'plant' });
  };
  material.customProgramCacheKey = () => `reef-surface-${mode}-v4`;
  material.dithering = true;
  return material;
}

const FISH_ATTR = /* glsl */ `
attribute vec4 aBody;
attribute vec4 aShape;
attribute vec2 aMeta;
attribute float aPhase;
attribute vec4 aSwim;
uniform float uTime;
`;

const FISH_VARY = /* glsl */ `
varying float vSpine;
varying float vUp;
varying float vSide;
varying float vFin;
varying float vEdge;
varying float vSpecies;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
`;

export const FISH_DEFORM = /* glsl */ `
vec3 transformed = vec3(position);
{
  float spine = aBody.x;
  float fin = aBody.w;
  float edge = aShape.w;
  float species = aMeta.x;
  float freq = aSwim.x;
  float amp = aSwim.y;
  float turn = aSwim.z;
  float flapHz = aSwim.w;
  float ph = spine * 8.0 - uTime * freq + aPhase;
  float env = pow(clamp(spine, 0.0, 1.0), 1.45);
  float w = sin(ph) * amp * env + turn * spine * spine;
  transformed.x += w;
  if (fin > 3.5 && fin < 5.5) {
    vec3 piv = aShape.xyz;
    piv.x += w;
    vec3 q = transformed - piv;
    float flapAmp = (species > 5.5 && species < 6.5) ? 0.8 : 0.4;
    float flap = sin(uTime * flapHz + aPhase) * flapAmp;
    float cf = cos(flap);
    float sf = sin(flap);
    q.yz = mat2(cf, sf, -sf, cf) * q.yz;
    transformed = q + piv;
  }
  if (fin > 0.5 && fin < 3.5) {
    transformed.x += sin(uTime * 9.0 + spine * 16.0 + aPhase) * edge * (0.003 + amp * 0.45);
  }
}
`;

const FISH_NORMAL = /* glsl */ `
vec3 objectNormal = vec3(normal);
{
  float spine = aBody.x;
  float phN = spine * 8.0 - uTime * aSwim.x + aPhase;
  float envN = pow(clamp(spine, 0.0, 1.0), 1.45);
  float slopeN = (cos(phN) * 8.0 * aSwim.y * envN + aSwim.z * 2.0 * spine) / max(aMeta.y, 0.04);
  float angN = atan(slopeN);
  float csN = cos(angN);
  float snN = sin(angN);
  float nxN = objectNormal.x * csN + objectNormal.z * snN;
  float nzN = -objectNormal.x * snN + objectNormal.z * csN;
  objectNormal.x = nxN;
  objectNormal.z = nzN;
}
`;

const FISH_PATTERN = /* glsl */ `
vec3 srgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

vec3 fishIris(float s) {
  if (s < 0.5) return srgb(vec3(0.55, 0.22, 0.06));
  if (s < 2.5) return srgb(vec3(0.05, 0.05, 0.06));
  if (s < 3.5) return srgb(vec3(0.15, 0.12, 0.05));
  if (s < 4.5) return srgb(vec3(0.08, 0.07, 0.06));
  if (s < 5.5) return srgb(vec3(0.25, 0.08, 0.03));
  if (s < 6.5) return srgb(vec3(0.05, 0.12, 0.28));
  return srgb(vec3(0.04, 0.1, 0.16));
}

float stripe(float x, float c, float w) {
  return 1.0 - smoothstep(w, w + 0.012, abs(x - c));
}
float stripeEdge(float x, float c, float w) {
  float d = abs(x - c);
  float outer = 1.0 - smoothstep(w + 0.01, w + 0.034, d);
  float inner = 1.0 - smoothstep(w, w + 0.01, d);
  return saturate(outer - inner);
}

vec3 fishAlbedo(float s, float spine, float up, float side, float fin, float edge) {
  vec3 col;
  float belly = smoothstep(-0.15, 0.85, up);

  if (s < 0.5) {
    vec3 dorsal = srgb(vec3(0.93, 0.32, 0.06));
    vec3 bell = srgb(vec3(1.0, 0.62, 0.28));
    col = mix(bell, dorsal, belly);
    float white = stripe(spine, 0.2, 0.02) + stripe(spine, 0.5, 0.022) + stripe(spine, 0.78, 0.018);
    float black = stripeEdge(spine, 0.2, 0.02) + stripeEdge(spine, 0.5, 0.022) + stripeEdge(spine, 0.78, 0.018);
    col = mix(col, srgb(vec3(0.03, 0.015, 0.01)), saturate(black));
    col = mix(col, srgb(vec3(0.96, 0.95, 0.9)), saturate(white));
    if (fin > 0.5 && fin < 5.5 && edge > 0.62) col = mix(col, srgb(vec3(0.02, 0.01, 0.008)), smoothstep(0.62, 0.92, edge));
  } else if (s < 1.5) {
    vec3 blue = srgb(vec3(0.07, 0.28, 0.95));
    vec3 deep = srgb(vec3(0.02, 0.1, 0.55));
    col = mix(blue, deep, smoothstep(0.2, 1.0, up) * 0.45);
    float px = (spine - 0.6) / 0.2;
    float py = up / 0.72;
    float ell = px * px * 0.72 + py * py;
    float hole = length(vec2(px + 0.62, py + 0.2));
    float mark = smoothstep(1.08, 0.72, ell) * smoothstep(0.22, 0.48, hole);
    mark *= smoothstep(0.15, 0.55, abs(side));
    col = mix(col, srgb(vec3(0.01, 0.012, 0.02)), mark);
    if (fin > 0.5 && fin < 1.5 || spine > 0.86) col = srgb(vec3(1.0, 0.78, 0.05));
    if (fin > 1.5 && fin < 3.5 && edge > 0.78) col = mix(col, srgb(vec3(0.01, 0.01, 0.02)), 0.85);
  } else if (s < 2.5) {
    vec3 gold = srgb(vec3(1.0, 0.78, 0.05));
    vec3 deep = srgb(vec3(0.85, 0.48, 0.02));
    col = mix(gold, deep, smoothstep(0.35, 1.0, up) * 0.35);
    float scalpel = exp(-pow((spine - 0.9) * 28.0, 2.0)) * exp(-pow(up * 3.2, 2.0));
    col = mix(col, srgb(vec3(0.95, 0.95, 0.9)), scalpel);
  } else if (s < 3.5) {
    float bands = 0.5 + 0.5 * sin(up * 58.0 + spine * 10.0);
    float sBand = smoothstep(0.46, 0.62, bands);
    vec3 blue = srgb(vec3(0.03, 0.12, 0.62));
    vec3 gold = srgb(vec3(1.0, 0.74, 0.08));
    col = mix(blue, gold, sBand);
    if (spine < 0.14) col = srgb(vec3(0.02, 0.06, 0.28));
    else if (spine < 0.24 && up > -0.2) col = mix(col, gold, 0.92);
    if (fin < 1.5 && fin > 0.5 || spine > 0.88) col = gold;
  } else if (s < 4.5) {
    col = srgb(vec3(0.94, 0.93, 0.88));
    float bars = stripe(spine, 0.2, 0.012) + stripe(spine, 0.38, 0.012) + stripe(spine, 0.56, 0.013) + stripe(spine, 0.74, 0.012);
    col = mix(col, srgb(vec3(0.86, 0.32, 0.08)), saturate(bars));
    float eyeBar = stripe(spine, 0.16, 0.016) * smoothstep(-0.35, 0.2, up);
    col = mix(col, srgb(vec3(0.02, 0.015, 0.012)), eyeBar);
    vec2 oc = vec2((spine - 0.9) / 0.045, up / 0.42);
    float ocd = length(oc);
    col = mix(col, srgb(vec3(0.96, 0.96, 0.92)), smoothstep(1.35, 1.05, ocd));
    col = mix(col, srgb(vec3(0.02, 0.015, 0.01)), smoothstep(0.72, 0.4, ocd));
  } else if (s < 5.5) {
    vec3 fire = srgb(vec3(0.95, 0.22, 0.05));
    vec3 deep = srgb(vec3(0.55, 0.06, 0.02));
    col = mix(fire, deep, smoothstep(0.2, 1.0, up) * 0.55);
    float bars = stripe(spine, 0.28, 0.014) + stripe(spine, 0.46, 0.016) + stripe(spine, 0.64, 0.016) + stripe(spine, 0.8, 0.014);
    col = mix(col, srgb(vec3(0.015, 0.008, 0.01)), saturate(bars) * 0.92);
    if (fin > 0.5 && fin < 5.5 && edge > 0.55) {
      col = mix(col, srgb(vec3(0.1, 0.45, 1.0)), smoothstep(0.55, 0.95, edge));
    }
  } else if (s < 6.5) {
    vec2 uv = vec2(spine * 3.4, up * 1.7 + side * 0.25);
    float f = sin(uv.x * 5.2 + sin(uv.y * 3.4) * 1.8);
    float g = sin(uv.y * 4.4 + sin(uv.x * 2.8) * 1.7);
    float m = f * g;
    vec3 blue = srgb(vec3(0.02, 0.22, 0.85));
    vec3 orange = srgb(vec3(0.95, 0.42, 0.06));
    vec3 green = srgb(vec3(0.12, 0.62, 0.28));
    vec3 lime = srgb(vec3(0.55, 0.8, 0.18));
    col = mix(blue, orange, smoothstep(-0.15, 0.35, m));
    col = mix(col, green, smoothstep(0.25, 0.6, m));
    col = mix(col, lime, smoothstep(0.55, 0.9, g * 0.5 + 0.5) * 0.65);
    if (fin > 0.5) col = mix(blue, orange, smoothstep(0.35, 0.9, edge));
  } else {
    vec3 back = srgb(vec3(0.02, 0.45, 0.72));
    vec3 bell = srgb(vec3(0.55, 0.9, 0.78));
    col = mix(bell, back, smoothstep(-0.55, 0.8, up));
    col *= 0.9 + 0.1 * sin(spine * 70.0);
    if (fin > 0.5 && fin < 1.5) col = mix(col, srgb(vec3(0.01, 0.18, 0.32)), 0.35);
  }

  if (fin < 0.5) {
    float micro = 0.93 + 0.07 * sin(spine * 180.0) * sin(up * 90.0);
    col *= micro;
    float gill = exp(-pow((spine - 0.3) * 20.0, 2.0)) * smoothstep(-0.15, 0.65, up);
    col *= 1.0 - gill * 0.28;
    if (spine < 0.055 && up < -0.05) col *= 0.62;
  }
  if (fin > 1.5 && fin < 3.5) {
    col *= 0.82 + 0.18 * smoothstep(0.18, 0.0, abs(fract(spine * 16.0) - 0.5));
  }
  return col;
}
`;

export function applyFish(material) {
  material.onBeforeCompile = (shader) => {
    bindReef(shader);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
${FISH_ATTR}
${FISH_VARY}
`,
    );
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', FISH_NORMAL);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `${FISH_DEFORM}
       vSpine = aBody.x;
       vUp = aBody.y;
       vSide = aBody.z;
       vFin = aBody.w;
       vEdge = aShape.w;
       vSpecies = aMeta.x;
`,
    );
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', WORLD_SNIPPET);

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
${FISH_VARY}
${REEF_UNIFORMS_DECL}
${WAVE_FN}
${CAUSTIC_FN}
${FOG_FN}
${FISH_PATTERN}
`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       if (vFin > 6.5) diffuseColor.rgb = vec3(0.012, 0.01, 0.008);
       else if (vFin > 5.5) diffuseColor.rgb = fishIris(vSpecies);
       else diffuseColor.rgb *= fishAlbedo(vSpecies, vSpine, vUp, vSide, vFin, vEdge);
`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
       float sc = sin(vSpine * 150.0) * sin(vUp * 80.0);
       roughnessFactor = clamp(roughnessFactor + sc * 0.05, 0.04, 0.85);
       if (vFin > 5.5) roughnessFactor = 0.07;
       if (vSpecies > 6.5) roughnessFactor = min(roughnessFactor, 0.22);
       if (vSpecies > 5.5 && vSpecies < 6.5) roughnessFactor = min(roughnessFactor, 0.16);
`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
      `float reefC = caustics(vWorldPos.xz, uTime) * uCausticStrength;
       reefC *= mix(0.45, 1.0, saturate(vWorldNormal.y * 0.6 + 0.4));
       vec3 totalDiffuse = reflectedLight.directDiffuse * (1.0 + reefC * 1.55) + reflectedLight.indirectDiffuse;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float reefSSS = saturate(dot(-normalize(vWorldNormal), normalize(uLightDir)));
       float reefFin = step(0.5, vFin) * (1.0 - step(5.5, vFin));
       outgoingLight += diffuseColor.rgb * vec3(1.0, 0.5, 0.32) * reefSSS * reefSSS * (0.04 + 0.28 * reefFin);
       float reefRim = pow(1.0 - saturate(abs(dot(normalize(vNormal), normalize(vViewPosition)))), 3.2);
       outgoingLight += diffuseColor.rgb * reefRim * 0.1;
       float reefWater = tankPath(cameraPosition, normalize(vWorldPos - cameraPosition), vWorldPos);
       outgoingLight = mix(outgoingLight, uFogColor, 1.0 - exp(-reefWater * uFogDensity));
       #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => 'reef-fish-v4';
  material.dithering = true;
  return material;
}

export function applyFishDepth(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = reef.uTime;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
${FISH_ATTR}
`,
    );
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', FISH_DEFORM);
  };
  material.customProgramCacheKey = () => 'reef-fish-depth-v4';
  return material;
}
