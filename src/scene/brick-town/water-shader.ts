import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import type { Scene } from '@babylonjs/core/scene.js';

export type TownWaterState = {
  time: number;
  frozen: number;
  night: number;
};

const waterStates = new WeakMap<Scene, TownWaterState>();
const attachedMaterials = new WeakSet<PBRMaterial>();

export function townWaterState(scene: Scene): TownWaterState {
  let state = waterStates.get(scene);
  if (!state) {
    state = { time: 0, frozen: 0, night: 0 };
    waterStates.set(scene, state);
  }
  return state;
}

/**
 * Stylized animated water ripple & caustic shimmer plugin for river and
 * fountain surfaces. Safe under NullEngine and freezes cleanly to 0 when
 * winter ice or reducedMotion is active.
 */
export class TownWaterMaterialPlugin extends MaterialPluginBase {
  constructor(material: PBRMaterial) {
    super(material, 'TownWater', 200, {}, true, false);
    this._enable(true);
  }

  getUniforms() {
    return {
      ubo: [
        { name: 'uWaterTime', size: 1, type: 'float' },
        { name: 'uWaterFrozen', size: 1, type: 'float' },
        { name: 'uWaterNight', size: 1, type: 'float' },
      ],
      fragment: 'uniform float uWaterTime; uniform float uWaterFrozen; uniform float uWaterNight;',
    };
  }

  bindForSubMesh(buffer: UniformBuffer, scene: Scene) {
    const state = townWaterState(scene);
    buffer.updateFloat('uWaterTime', state.time);
    buffer.updateFloat('uWaterFrozen', state.frozen);
    buffer.updateFloat('uWaterNight', state.night);
  }

  getCustomCode(type: string): Record<string, string> | null {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        vec2 townWaterWave(vec3 worldPoint, float t) {
          vec2 flowDir = normalize(vec2(0.16, 1.0));
          vec2 acrossDir = vec2(-flowDir.y, flowDir.x);
          float along = dot(worldPoint.xz, flowDir);
          float across = dot(worldPoint.xz, acrossDir);
          float w1 = sin(along * 2.4 - t * 1.65 + sin(across * 2.1 + t * 0.55) * 0.65);
          float w2 = sin(along * 4.3 - t * 2.35 - across * 2.9 + cos(along * 1.4 - t * 0.7) * 0.45);
          float ripple = (w1 * 0.6 + w2 * 0.4) * 0.5 + 0.5;
          float c1 = sin(along * 5.2 - t * 1.9 + across * 3.8);
          float c2 = sin(along * 4.1 - t * 2.4 - across * 4.7 + 1.3);
          float caustic = smoothstep(0.62, 0.96, (c1 * c2) * 0.5 + 0.5);
          return vec2(ripple, caustic);
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        float townWaterActive = 1.0 - clamp(uWaterFrozen, 0.0, 1.0);
        vec2 townWaterSample = townWaterActive > 0.001
          ? townWaterWave(vPositionW, uWaterTime)
          : vec2(0.5, 0.0);
        if (townWaterActive > 0.001) {
          vec3 troughTint = mix(vec3(0.86, 0.95, 0.99), vec3(0.76, 0.86, 0.96), uWaterNight);
          vec3 crestTint = mix(vec3(1.16, 1.20, 1.18), vec3(0.98, 1.10, 1.24), uWaterNight);
          surfaceAlbedo *= mix(vec3(1.0), mix(troughTint, crestTint, townWaterSample.x), townWaterActive * 0.65);
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        if (townWaterActive > 0.001) {
          vec3 daySparkle = vec3(0.46, 0.78, 0.88);
          vec3 nightSparkle = vec3(0.26, 0.48, 0.78);
          vec3 sparkleColor = mix(daySparkle, nightSparkle, uWaterNight);
          float sparkleAmount = townWaterSample.y * mix(0.24, 0.19, uWaterNight) * townWaterActive;
          finalEmissive += sparkleColor * sparkleAmount;
          #ifdef SPECULARTERM
          finalSpecularScaled *= 1.0 + (townWaterSample.x - 0.5) * 0.28 * townWaterActive;
          #endif
        }
      `,
    };
  }
}

export function attachTownWaterShader(scene: Scene, waterMeshes: Mesh[]) {
  const state = townWaterState(scene);
  const engineName = scene.getEngine().getClassName?.() ?? '';
  if (engineName === 'NullEngine') return state;
  for (const mesh of waterMeshes) {
    const material = mesh.material as PBRMaterial | null;
    if (!material || attachedMaterials.has(material)) continue;
    attachedMaterials.add(material);
    new TownWaterMaterialPlugin(material);
  }
  return state;
}
