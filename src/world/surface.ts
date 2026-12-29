import * as THREE from 'three';

/**
 * Photographed surface detail for the code-built models. Textures are projected in world space, so
 * no model needs UVs, and they only vary each colour around its own value, so brand colours hold.
 * Textures: Poly Haven, CC0.
 */
export type Surface = 'asphalt' | 'concrete' | 'metal';

const flat = (r: number, g: number, b: number) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};

// Neutral stand-ins until the real images arrive, and for good if they never do
const slot = () => ({ map: { value: flat(128, 128, 128) as THREE.Texture }, normal: { value: flat(128, 128, 255) as THREE.Texture } });
const textures: Record<Surface, ReturnType<typeof slot>> = { asphalt: slot(), concrete: slot(), metal: slot() };

export async function loadSurfaces(anisotropy: number) {
  const loader = new THREE.TextureLoader();
  await Promise.all((Object.keys(textures) as Surface[]).flatMap(name => (['map', 'normal'] as const).map(async kind => {
    try {
      const t = await loader.loadAsync(`/textures/${name}${kind === 'normal' ? '-normal' : ''}.webp`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = anisotropy;
      textures[name][kind].value = t;
    } catch { /* keep the flat stand-in */ }
  })));
}

export type SurfaceOptions = {
  /** World units covered by one copy of the image. */
  size: number;
  /** How strongly the photograph lightens and darkens the colour. */
  grain: number;
  /** Depth of the bumps. 0 skips the normal map. */
  relief?: number;
  /** Darkens upright faces where they meet the ground. */
  ground?: number;
};

const done = new WeakSet<THREE.Material>();

export function surfaced<T extends THREE.Material>(material: T, name: Surface, o: SurfaceOptions): T {
  if (done.has(material)) return material;
  done.add(material);
  const before = material.onBeforeCompile;
  const relief = o.relief ?? 0;
  const f = (v: number) => v.toFixed(3);
  // Materials that compile differently must not share a program
  const key = `${before}|${name}|${o.size}|${o.grain}|${relief}|${o.ground ?? 0}`;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (s, renderer) => {
    before.call(material, s, renderer);
    s.uniforms.sMap = textures[name].map;
    s.uniforms.sNormal = textures[name].normal;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 sP, sN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 sw = vec4(transformed, 1.0); vec3 sn = objectNormal;
        #ifdef USE_INSTANCING
          sw = instanceMatrix * sw; sn = mat3(instanceMatrix) * sn;
        #endif
        sP = (modelMatrix * sw).xyz; sN = normalize(mat3(modelMatrix) * sn);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 sP, sN;\nuniform sampler2D sMap, sNormal;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sa = abs(normalize(sN));
        int sAxis = sa.y >= sa.x && sa.y >= sa.z ? 1 : sa.x > sa.z ? 0 : 2;
        vec2 sUv = (sAxis == 1 ? sP.xz : sAxis == 0 ? sP.zy : sP.xy) / ${f(o.size)};
        // The smallest mip is the image's average, so detail only ever varies around the base colour
        float sMean = max(dot(textureLod(sMap, vec2(0.5), 12.0).rgb, vec3(0.333)), 0.02);
        float sNear = dot(texture2D(sMap, sUv).rgb, vec3(0.333)) / sMean - 1.0;
        float sFar = dot(texture2D(sMap, sUv * 0.137 + 0.37).rgb, vec3(0.333)) / sMean - 1.0;
        float sTone = clamp(sNear * 0.7 + sFar, -0.8, 0.8);
        diffuseColor.rgb *= 1.0 + sTone * ${f(o.grain)};
        ${o.ground ? `if (sAxis != 1) diffuseColor.rgb *= 1.0 - ${f(o.ground)} * (1.0 - smoothstep(-0.05, 0.9, sP.y));` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor - sTone * 0.12, 0.28, 1.0);`);
    if (relief) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 sb = (texture2D(sNormal, sUv).xy * 2.0 - 1.0) * ${f(relief)};
        vec3 sBump = sAxis == 1 ? vec3(sb.x, 0.0, -sb.y) : sAxis == 0 ? vec3(0.0, sb.y, sb.x) : vec3(sb.x, sb.y, 0.0);
        normal = normalize(normal + mat3(viewMatrix) * sBump);`);
  };
  return material;
}
