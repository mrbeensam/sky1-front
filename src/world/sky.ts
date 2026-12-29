import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

/** Photographed skies (Poly Haven, CC0) that light the world and show in its reflections. */
export type Sky = {
  /** The equirectangular photograph, for the water to mirror. */
  equirect: THREE.Texture;
  /** The same sky prefiltered for lighting solid materials. */
  env: THREE.Texture;
  /** Direction of the brightest spot, as an angle about the vertical. */
  sun: number;
  /** Average brightness, sun aside. */
  level: number;
};

export async function loadSky(renderer: THREE.WebGLRenderer, url: string): Promise<Sky> {
  const equirect = await new HDRLoader().loadAsync(url);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.wrapS = THREE.RepeatWrapping;
  equirect.needsUpdate = true;
  const { data, width } = equirect.image as { data: Uint16Array; width: number };
  let best = 0, at = 0, sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const l = THREE.DataUtils.fromHalfFloat(data[i]) + THREE.DataUtils.fromHalfFloat(data[i + 1]) + THREE.DataUtils.fromHalfFloat(data[i + 2]);
    if (l > best) { best = l; at = i / 4; }
    sum += Math.min(l / 3, 4);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(equirect).texture;
  pm.dispose();
  return { equirect, env, sun: (((at % width) + 0.5) / width - 0.5) * Math.PI * 2, level: Math.max(0.05, sum / (data.length / 4)) };
}
