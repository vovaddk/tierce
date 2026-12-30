/** Bronze, its patina, and the light it stands in. */
import {
  BackSide,
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';

const NOISE = /* glsl */ `
  varying vec3 vBell;
  float hash31(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float smoothNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float layered(vec3 p) {
    return smoothNoise(p) * 0.5 + smoothNoise(p * 2.1 + 3.1) * 0.3 + smoothNoise(p * 4.3 + 7.7) * 0.2;
  }
`;

/** Green gathers on the crown, under the wires and in runs down the waist; raised letters wear bright. */
const PATINA = /* glsl */ `
  #include <metalnessmap_fragment>
  float cloud = layered(vBell * 7.0);
  float runs = layered(vec3(atan(vBell.x, vBell.z) * 9.0, vBell.y * 2.2, 4.0));
  float under = 0.0;
  under += smoothstep(0.045, 0.0, 0.492 - vBell.y) * step(vBell.y, 0.494);
  under += smoothstep(0.035, 0.0, 0.126 - vBell.y) * step(vBell.y, 0.129);
  under += smoothstep(0.64, 0.72, vBell.y) * 0.8;
  float green = smoothstep(0.42, 0.78, cloud * 0.62 + runs * 0.38 + under * 0.2);
  #ifdef USE_BUMPMAP
    float raised = texture2D(bumpMap, vBumpMapUv).x;
    float band = step(0.0, vBumpMapUv.y) * step(vBumpMapUv.y, 1.0);
    green = max(green, 0.45 * band) * (1.0 - raised);
    diffuseColor.rgb *= mix(1.0 - 0.3 * band, 1.5, raised);
    roughnessFactor = mix(roughnessFactor, 0.24, raised);
  #endif
  diffuseColor.rgb *= mix(0.78, 1.08, layered(vBell * 19.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.12, 0.095), green * 0.78);
  roughnessFactor = mix(roughnessFactor + (cloud - 0.5) * 0.22, 0.82, green);
  metalnessFactor = mix(metalnessFactor, 0.25, green * 0.85);
`;

/** Fine rings left by the cutter on the inside. */
const TURNED = /* glsl */ `
  #include <metalnessmap_fragment>
  float groove = sin(vBell.y * 760.0) * 0.5 + 0.5;
  roughnessFactor = mix(0.3, 0.52, groove);
  diffuseColor.rgb *= mix(0.82, 1.1, groove);
`;

function patch(material: MeshStandardMaterial, name: string, fragment: string): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBell;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBell = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <metalnessmap_fragment>', fragment);
  };
  material.customProgramCacheKey = () => name;
  return material;
}

export function outsideBronze(words: Texture): MeshStandardMaterial {
  return patch(
    new MeshStandardMaterial({
      color: 0xa87445,
      metalness: 1,
      roughness: 0.34,
      bumpMap: words,
      bumpScale: 3.2,
    }),
    'patina',
    PATINA,
  );
}

export function insideBronze(): MeshStandardMaterial {
  return patch(new MeshStandardMaterial({ color: 0xc9924a, metalness: 1, roughness: 0.4 }), 'turned', TURNED);
}

/** A green room with tall lamps and dark gaps, so that the round metal has something to show. */
export function roomLight(renderer: WebGLRenderer): Texture {
  const room = new Scene();
  const box = new BoxGeometry();
  const put = (
    brightness: number,
    tint: number,
    [x, y, z]: readonly [number, number, number],
    [w, h, d]: readonly [number, number, number],
  ): void => {
    const lamp = new Mesh(box, new MeshBasicMaterial({ color: tint }));
    lamp.material.color.multiplyScalar(brightness);
    lamp.position.set(x, y, z);
    lamp.scale.set(w, h, d);
    room.add(lamp);
  };
  const walls = new Mesh(box, new MeshBasicMaterial({ color: 0x3f7d6c, side: BackSide }));
  walls.material.color.multiplyScalar(0.4);
  walls.scale.setScalar(20);
  room.add(walls);
  put(18, 0xffffff, [-7, 2.5, 4], [0.5, 11, 2.2]);
  put(10, 0xfff1de, [8, 3, 1.5], [0.5, 10, 1.6]);
  put(7, 0xffffff, [-2.4, 8, 3], [5, 0.4, 3]);
  put(3, 0xffffff, [2.2, 3, 9], [1.1, 8, 0.3]);
  put(2.2, 0xffb27a, [2, -8.5, 2], [7, 0.4, 5]);
  put(0.01, 0x000000, [-5, 0, 7.5], [2.4, 14, 0.3]);
  put(0.01, 0x000000, [5.6, 0, 6.5], [2.6, 14, 0.3]);

  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.025);
  generator.dispose();
  room.traverse((object) => {
    if (object instanceof Mesh) (object.material as MeshBasicMaterial).dispose();
  });
  box.dispose();
  return target.texture;
}
