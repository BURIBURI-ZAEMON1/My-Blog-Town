import { Engine } from '@babylonjs/core/Engines/engine.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { GROUND_Y, type buildHouse } from './buildings';
import { worldEdgeVisibility } from './edge-reveal';

export type TownArcSpec = {
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  color: string;
};

type TrailsContext = {
  scene: Scene;
  houses: ReturnType<typeof buildHouse>[];
  mobile: boolean;
};

/**
 * Lightweight 3D overlay controller for interactive knowledge light-silk arcs
 * (related posts, thematic tour routes) and local read
 * footprint pins above visited article buildings.
 */
export function createTownTrails({ scene, houses, mobile }: TrailsContext) {
  const houseByPlotId = new Map(houses.map((house) => [house.plot.id, house]));
  const arcTubeMaterials = new Map<string, StandardMaterial>();
  const arcBeadMaterials = new Map<string, StandardMaterial>();

  const getArcMaterials = (hex: string) => {
    let tubeMat = arcTubeMaterials.get(hex);
    if (!tubeMat) {
      tubeMat = new StandardMaterial(`trails:arc-tube:${hex}`, scene);
      tubeMat.disableLighting = true;
      tubeMat.emissiveColor = Color3.FromHexString(hex);
      tubeMat.alpha = 0.72;
      tubeMat.alphaMode = Engine.ALPHA_ADD;
      tubeMat.disableDepthWrite = true;
      tubeMat.backFaceCulling = false;
      arcTubeMaterials.set(hex, tubeMat);
    }
    let beadMat = arcBeadMaterials.get(hex);
    if (!beadMat) {
      beadMat = new StandardMaterial(`trails:arc-bead:${hex}`, scene);
      beadMat.disableLighting = true;
      beadMat.emissiveColor = Color3.Lerp(Color3.FromHexString(hex), Color3.White(), 0.35);
      beadMat.alpha = 0.96;
      beadMat.alphaMode = Engine.ALPHA_ADD;
      beadMat.disableDepthWrite = true;
      arcBeadMaterials.set(hex, beadMat);
    }
    return { tubeMat, beadMat };
  };

  type LiveArc = {
    tube: Mesh;
    midX: number;
    midZ: number;
    from: { x: number; y: number; z: number };
    to: { x: number; y: number; z: number };
    apexLift: number;
    beads: Array<{ mesh: Mesh; offset: number; speed: number }>;
  };
  let liveArcs: LiveArc[] = [];
  let lastArcSignature = '';

  function clearArcs() {
    for (const arc of liveArcs) {
      arc.tube.dispose();
      for (const bead of arc.beads) bead.mesh.dispose();
    }
    liveArcs = [];
  }

  function setArcs(arcs: readonly TownArcSpec[]) {
    const signature = arcs.map((a) =>
      `${a.from.x.toFixed(2)},${a.from.y.toFixed(2)},${a.from.z.toFixed(2)}>${a.to.x.toFixed(2)},${a.to.y.toFixed(2)},${a.to.z.toFixed(2)}:${a.color}`,
    ).join('|');
    if (signature === lastArcSignature) return;
    lastArcSignature = signature;
    clearArcs();

    const segments = 18;
    const beadsPerArc = mobile ? 1 : 2;
    arcs.forEach((spec, idx) => {
      const dist = Math.hypot(spec.to.x - spec.from.x, spec.to.z - spec.from.z);
      if (dist < 0.35) return;
      const apexLift = Math.min(5.2, Math.max(1.5, dist * 0.27));
      const path: Vector3[] = [];
      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        path.push(new Vector3(
          spec.from.x + (spec.to.x - spec.from.x) * t,
          spec.from.y + (spec.to.y - spec.from.y) * t + Math.sin(t * Math.PI) * apexLift,
          spec.from.z + (spec.to.z - spec.from.z) * t,
        ));
      }
      const { tubeMat, beadMat } = getArcMaterials(spec.color);
      const tube = CreateTube(`trails:arc:${idx}`, {
        path,
        radius: 0.042,
        tessellation: mobile ? 6 : 8,
        updatable: false,
      }, scene);
      tube.material = tubeMat;
      tube.isPickable = false;
      tube.receiveShadows = false;
      tube.computeWorldMatrix(true);
      tube.freezeWorldMatrix();

      const beads: LiveArc['beads'] = [];
      for (let b = 0; b < beadsPerArc; b++) {
        const bead = CreateSphere(`trails:arc-bead:${idx}:${b}`, { segments: 5, diameter: 0.16 }, scene);
        bead.material = beadMat;
        bead.isPickable = false;
        bead.receiveShadows = false;
        beads.push({
          mesh: bead,
          offset: b / beadsPerArc + idx * 0.17,
          speed: 0.34 + (idx % 3) * 0.04,
        });
      }
      liveArcs.push({
        tube,
        midX: (spec.from.x + spec.to.x) / 2,
        midZ: (spec.from.z + spec.to.z) / 2,
        from: spec.from,
        to: spec.to,
        apexLift,
        beads,
      });
    });
  }

  // Local Read Footprints: subtle floating mint-gold diamond pin above visited roofs.
  const readPinMaterial = new StandardMaterial('trails:read-pin', scene);
  readPinMaterial.disableLighting = true;
  readPinMaterial.emissiveColor = Color3.FromHexString('#7ef2c8');
  readPinMaterial.diffuseColor = Color3.FromHexString('#c6f7e2');
  readPinMaterial.alpha = 0.80;

  let readPins: Array<{ mesh: Mesh; x: number; baseY: number; z: number; phase: number }> = [];
  let lastReadSignature = '';

  function clearReadPlots() {
    for (const pin of readPins) pin.mesh.dispose();
    readPins = [];
  }

  function setReadPlots(plotIds: ReadonlySet<string>) {
    const picked = Array.from(plotIds).filter((id) => houseByPlotId.has(id)).sort();
    const signature = picked.join(',');
    if (signature === lastReadSignature) return;
    lastReadSignature = signature;
    clearReadPlots();

    picked.forEach((plotId, idx) => {
      const house = houseByPlotId.get(plotId)!;
      const baseY = GROUND_Y + house.roofY + 0.56;
      const pin = CreatePolyhedron(`trails:read-pin:${idx}`, { type: 1, size: 0.13 }, scene);
      pin.scaling.set(0.84, 1.32, 0.84);
      pin.position.set(house.plot.x, baseY, house.plot.z);
      pin.material = readPinMaterial;
      pin.isPickable = false;
      pin.receiveShadows = false;
      readPins.push({ mesh: pin, x: house.plot.x, baseY, z: house.plot.z, phase: idx * 1.15 });
    });
  }

  function tick(elapsed: number, state: { night: number; reducedMotion: boolean }) {
    const { night, reducedMotion } = state;

    for (const arc of liveArcs) {
      const reveal = Math.max(
        worldEdgeVisibility(scene, arc.from.x, 0, arc.from.z),
        worldEdgeVisibility(scene, arc.to.x, 0, arc.to.z),
        worldEdgeVisibility(scene, arc.midX, 0, arc.midZ),
      );
      const show = reveal > 0.05;
      arc.tube.setEnabled(show);
      if (show) {
        arc.tube.visibility = (0.72 + night * 0.24) * reveal;
      }
      arc.beads.forEach((bead, bIdx) => {
        bead.mesh.setEnabled(show);
        if (!show) return;
        const t = reducedMotion
          ? (bIdx === 0 ? 0.35 : 0.72)
          : (elapsed * bead.speed + bead.offset) % 1;
        bead.mesh.position.set(
          arc.from.x + (arc.to.x - arc.from.x) * t,
          arc.from.y + (arc.to.y - arc.from.y) * t + Math.sin(t * Math.PI) * arc.apexLift,
          arc.from.z + (arc.to.z - arc.from.z) * t,
        );
        const edgeFade = Math.sin(t * Math.PI);
        bead.mesh.visibility = Math.max(0.2, edgeFade) * reveal;
      });
    }

    for (const pin of readPins) {
      const reveal = worldEdgeVisibility(scene, pin.x, 0, pin.z);
      const show = reveal > 0.05;
      pin.mesh.setEnabled(show);
      if (!show) continue;
      pin.mesh.position.y = reducedMotion
        ? pin.baseY
        : pin.baseY + Math.sin(elapsed * 1.9 + pin.phase) * 0.09;
      pin.mesh.rotation.y = reducedMotion ? pin.phase : elapsed * 0.85 + pin.phase;
      pin.mesh.visibility = (0.72 + night * 0.24) * reveal;
    }
  }

  function dispose() {
    clearArcs();
    clearReadPlots();
    readPinMaterial.dispose();
    for (const mat of arcTubeMaterials.values()) mat.dispose();
    for (const mat of arcBeadMaterials.values()) mat.dispose();
    arcTubeMaterials.clear();
    arcBeadMaterials.clear();
  }

  return { setArcs, setReadPlots, tick, dispose };
}
