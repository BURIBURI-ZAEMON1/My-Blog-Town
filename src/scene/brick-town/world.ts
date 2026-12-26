import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { townBoard, townTravelRoutes, roadCenterlines, roadWidths, riverCenterline, riverWidth, townCenterRoundaboutRadius, type TownLayout, type Point } from '../../data/town-layout';
import { samplePath, pointInPolygon, findPathIntersection } from '../../data/town-spatial';
import { makeThiefArrivalRoute } from '../../data/town-life';
import { SnowSurfaces } from './surfaces';
import { createPathProximity } from './path-proximity';
import { BrickKit, ThinBrickKit, STUD as S, COLORS as C, COURSE as H } from './kit';
import { townTerrainBounds, inTownOutline, extendTownPath } from '../../data/town-outline';

export const BOARD = townBoard;
export function randomFor(seed: string) {
  let state = [...seed].reduce((sum, c) => (sum * 33 + c.charCodeAt(0)) >>> 0, 5381);
  return () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
}

export function buildWorld(scene: Scene, layout: TownLayout, mobile = false) {
  const kit = new BrickKit(scene), terrain = new ThinBrickKit(scene, 'terrain-ground'), rand = randomFor(layout.seed);
  const ecologyRand = randomFor(`${layout.seed}:ecology`);
  const shore = new ThinBrickKit(scene, 'terrain-shore'), paving = new ThinBrickKit(scene, 'terrain-road');
  const water = new ThinBrickKit(scene, 'terrain-water'), foliage = new ThinBrickKit(scene, 'foliage', true);
  const treePicking = new BrickKit(scene, undefined, 'foliage');
  const snowSurfaces = new SnowSurfaces();
  const groundTiles: Point[] = [], waterTiles: Point[] = [], trees: { x: number; z: number; size: number }[] = [];
  const terrainStuds = mobile ? 3 : 2;
  const roads = Object.entries(roadCenterlines).map(([key, path]) => ({ near: createPathProximity(samplePath(extendTownPath(path, key === 'main'), 12)), width: roadWidths[key as keyof typeof roadWidths] }));
  const riverSamples = samplePath(extendTownPath(riverCenterline), 12);
  const nearRiver = createPathProximity(riverSamples);
  const forestRegions = layout.regions.filter(r => r.kind === 'forest');
  const reserved = [
    ...(layout.reservedPlots ?? layout.plots),
    ...(layout.features ?? []),
    ...(layout.hamlet?.huts.map(hut => ({ ...hut, width: 2.6, depth: 2.6 })) ?? []),
    ...(layout.hamlet ? [{ x: layout.hamlet.center.x, z: layout.hamlet.center.z, width: 3.6, depth: 3.6 }] : []),
  ];
  const nearHamlet = layout.hamlet ? createPathProximity(samplePath(layout.hamlet.path, 12)) : undefined;
  const access = layout.plots.map(plot=>createPathProximity(makeThiefArrivalRoute(plot,townTravelRoutes,samplePath,layout.plots)));
  const isRoad = (p: Point, clearance = 0) => access.some(near=>near(p,0.30+clearance))||roads.some(r => r.near(p,r.width / 2 + clearance)) || !!nearHamlet?.(p, .65 + clearance) || Math.hypot(p.x,p.z) < townCenterRoundaboutRadius + clearance;
  const inHouse = (p: Point, clearance = 0) => !!(layout.hamlet && Math.hypot(p.x-layout.hamlet.center.x,p.z-layout.hamlet.center.z)<layout.hamlet.radius+1.5+clearance) || reserved.some(b => Math.abs(p.x-b.x) < b.width/2+clearance && Math.abs(p.z-b.z) < b.depth/2+clearance);
  const inBuiltHouse = (p:Point,clearance=0)=>layout.plots.some(b=>Math.abs(p.x-b.x)<b.width/2+clearance&&Math.abs(p.z-b.z)<b.depth/2+clearance);
  const inEntity = (p:Point,clearance=0)=>layout.entities.some(e=>Math.abs(p.x-e.x)<e.width/2+clearance&&Math.abs(p.z-e.z)<e.depth/2+clearance);
  const isWater = (p: Point, clearance = 0) => nearRiver(p,riverWidth/2+clearance);
  const KNOLL_LIFT = H * 0.85;
  const isKnoll = (p: Point) => {
    if (!inTownOutline(p, 0.9)) return false;
    if (isRoad(p, 0.9) || isWater(p, 1.0) || inHouse(p, 1.0) || inEntity(p, 0.8)) return false;
    const inset = 0.72;
    return forestRegions.some(region =>
      pointInPolygon(p, region.polygon)
      && pointInPolygon({ x: p.x + inset, z: p.z }, region.polygon)
      && pointInPolygon({ x: p.x - inset, z: p.z }, region.polygon)
      && pointInPolygon({ x: p.x, z: p.z + inset }, region.polygon)
      && pointInPolygon({ x: p.x, z: p.z - inset }, region.polygon),
    );
  };
  const knollBaseY = (p: Point) => (isKnoll(p) ? KNOLL_LIFT : 0);
  const bounds = townTerrainBounds;
  const width = bounds.maxX - bounds.minX, depth = bounds.maxZ - bounds.minZ;
  const foundation = new ThinBrickKit(scene, 'terrain-foundation');
  const greens = [C.green, C.green, C.green, C.moss, C.leaf];
  // Keep the bridge as the only intentional road-over-water crossing. The
  // road network still reserves the full corridor for layout/citizens, but
  // terrain tiles render water first everywhere except the bridge deck.
  const bridge = findPathIntersection(riverCenterline,roadCenterlines.west);
  const isBridgeDeck = (p: Point, clearance = 0) => {
    if (!bridge) return false;
    const dx = p.x - bridge.x, dz = p.z - bridge.z;
    const c = Math.cos(bridge.rotationY), s = Math.sin(bridge.rotationY);
    const along = dx * c - dz * s, across = dx * s + dz * c;
    return Math.abs(along) <= 2.2 + clearance && Math.abs(across) <= roadWidths.west / 2 + 0.16 + clearance;
  };
  // Tile masks, picking, navigation and building occupation all use world X/Z.
  for (let x = bounds.minX+S; x < bounds.maxX; x+=S*terrainStuds) for (let z=bounds.minZ+S;z<bounds.maxZ;z+=S*terrainStuds) {
    if (!inTownOutline({ x,z })) continue;
    const tileSize = S * terrainStuds;
    // The same footprint supports land, roads and water, including the new fringe.
    const houseBase = layout.plots.find(plot => Math.abs(x-plot.x)<plot.width/2+.35&&Math.abs(z-plot.z)<plot.depth/2+.35);
    for (const batch of [terrain, shore, paving, water, foundation]) batch.anchor = houseBase ?? { x,z };
    const p = {x,z}, road = isRoad(p), wet = isWater(p), house = inHouse(p,0.2);
    foundation.box(x,wet&&!isBridgeDeck(p,.08)?-.42:-.32,z,tileSize,.60,tileSize,C.pine);
    if (wet && !isBridgeDeck(p,0.08)) {
      waterTiles.push(p);
      water.brick(x,-0.10,z,terrainStuds,terrainStuds,rand()<0.25?C.waterLight:rand()<0.5?C.water:C.waterDeep,H/3,false);
      if (!mobile && rand()<0.16) terrain.box(x,0.008,z,S*1.4,0.024,S*0.13,'#abdadd');
    } else if (road) {
      const cobbles = [C.roadLight,C.road,C.sand];
      if (mobile) paving.brick(x,0.01,z,terrainStuds,terrainStuds,cobbles[Math.floor(rand()*cobbles.length)],H/3,false);
      else for (const dx of [-S/2,S/2]) for (const dz of [-S/2,S/2]) paving.brick(x+dx,0.01,z+dz,1,1,cobbles[Math.floor(rand()*cobbles.length)],H/3,false);
    } else {
      const nearShore = isWater(p,0.55);
      if (!nearShore && isKnoll(p)) {
        // Gentle stepped forest micro-terrace; register its top for winter snow
        // instead of groundTiles so seasonal cover never buries inside the step.
        terrain.brick(x,0.0,z,terrainStuds,terrainStuds,C.moss,KNOLL_LIFT,false);
        terrain.brick(x,KNOLL_LIFT,z,terrainStuds,terrainStuds,greens[Math.floor(rand()*greens.length)],H/3,!house && !mobile);
        snowSurfaces.add({ x, y: KNOLL_LIFT + H / 3, z, width: tileSize - 0.015, depth: tileSize - 0.015, anchor: { x, z } });
      } else {
        // Keep extreme rim tiles whose east offset snaps outside edgeCell out of
        // flower scatter while still giving them identical winter snow coverage.
        if (inTownOutline({ x: x + 0.25, z })) {
          groundTiles.push(p);
        } else {
          snowSurfaces.add({ x, y: 0.09, z, width: tileSize - 0.015, depth: tileSize - 0.015, anchor: { x, z } });
        }
        (nearShore ? shore : terrain).brick(x,0.0,z,terrainStuds,terrainStuds,nearShore?C.sand:greens[Math.floor(rand()*greens.length)],H/3,!house && !mobile);
      }
    }
  }
  // Bridge built in a single local frame; its posts and deck share the same transform.
  if (bridge) {
    const angle=bridge.rotationY, c=Math.cos(angle),s=Math.sin(angle);
    for(let i=-5;i<=5;i++) {
      const x=bridge.x+c*i*S,z=bridge.z-s*i*S;
      kit.box(x,0.16,z,S-0.02,0.12,roadWidths.west+0.15,C.brown,angle);
      // Keep the deck clear for pedestrians; rail tops receive the snow.

      if(i%2===0) for(const edge of [-1,1]) {
        const px=x+s*edge*0.87,pz=z+c*edge*0.87;
        kit.box(px,0.43,pz,0.11,0.58,0.11,C.sand,angle);
        kit.cylinder(px,0.75,pz,0.17,0.06,C.ivory);
        snowSurfaces.add({ x:px, y:0.78, z:pz, width:0.18, depth:0.18 });
      }
    }
    for(const edge of [-1,1]) {
      const x=bridge.x+s*edge*0.87,z=bridge.z+c*edge*0.87;
      kit.box(x,0.59,z,4.1,0.12,0.10,C.sand,angle);
      snowSurfaces.add({ x,y:0.65,z,width:4.1,depth:0.12,yaw:angle });
    }
  }
  // Fountain made of concentric stepped brick courses and transparent-blue plates.
  const fountain = new BrickKit(scene);
  if (!layout.features?.some(feature => feature.kind === 'about')) {
    fountain.cylinder(0,0.10,0,1.76,0.16,C.roadLight);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      fountain.box(Math.cos(a)*0.65,0.27,Math.sin(a)*0.65,0.34,0.22,0.24,C.ivory,-a);
      snowSurfaces.add({ x:Math.cos(a)*0.65,y:0.38,z:Math.sin(a)*0.65,width:0.34,depth:0.24,yaw:-a });
    }
    fountain.cylinder(0,0.2,0,1.12,0.035,C.water);
    fountain.cylinder(0,0.48,0,0.30,0.52,C.sand);
    fountain.cylinder(0,0.78,0,0.66,0.10,C.ivory);
    fountain.cylinder(0,0.85,0,0.50,0.06,C.waterLight);
    fountain.cylinder(0,0.97,0,0.15,0.25,C.ivory);
    snowSurfaces.add({ x:0,y:1.095,z:0,width:0.18,depth:0.18 });
  }
  const fountainMeshes=fountain.flush('fountain');
  // Central Plaza subtle mosaic tile accents around the windmill / fountain ring.
  const mosaicPalette = [C.cream, C.sand, C.blue, C.ivory];
  kit.anchor = { x: 0, z: 0 };
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const mx = Math.cos(a) * 1.66;
    const mz = Math.sin(a) * 1.66;
    // Keep clear of the east/west benches.
    if (Math.abs(mx) > 0.98 && Math.abs(mz) < 0.62) continue;
    kit.box(mx, 0.095, mz, 0.28, 0.032, 0.22, mosaicPalette[i % mosaicPalette.length], -a);
  }
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const dx = Math.cos(a) * 1.92;
    const dz = Math.sin(a) * 1.92;
    kit.box(dx, 0.098, dz, 0.26, 0.032, 0.26, i % 2 === 0 ? C.blue : C.sand, a + Math.PI / 4);
    kit.box(dx, 0.106, dz, 0.12, 0.022, 0.12, C.ivory, a + Math.PI / 4);
  }
  kit.anchor = undefined;
  // Benches, flower beds and lamps live outside the walking ring.
  for(const side of [-1,1]) {
    kit.box(side*1.30,0.30,0,0.25,0.10,0.9,C.brown);
    snowSurfaces.add({ x:side*1.3,y:0.35,z:0,width:0.25,depth:0.9 });
    kit.box(side*1.43,0.45,0,0.08,0.36,0.9,C.brown);
    for(const z of [-0.32,0.32]) kit.box(side*1.3,0.19,z,0.12,0.25,0.12,C.black);
  }
  const lampPositions=[{x:-2.65,z:0.8},{x:2.6,z:-0.8},{x:-6.0,z:-1.1},{x:5.8,z:2.8}].filter(p=>!inHouse(p,0.45)&&!isRoad(p,0.12));
  const lamps: ReturnType<BrickKit['flush']>=[];
  for(const p of lampPositions) {
    kit.cylinder(p.x,0.18,p.z,0.26,0.2,C.black);
    kit.cylinder(p.x,0.72,p.z,0.07,1.0,C.black);
    kit.box(p.x,1.3,p.z,0.25,0.06,0.25,C.black);
    kit.cylinder(p.x,1.53,p.z,0.30,0.12,C.black,undefined,0.09);
    snowSurfaces.add({ x:p.x,y:1.59,z:p.z,width:0.15,depth:0.15 });
    const lightKit=new BrickKit(scene,undefined,'lamp-light'); lightKit.box(p.x,1.4,p.z,0.17,0.16,0.17,C.yellow);
    lamps.push(...lightKit.flush('lamp'));
  }
  // Trees and colourful low props share one occupancy list. Every entry is
  // checked against reserved article lots, roads, water and fixed entities,
  // so the extra colour never leaks into a future building footprint.
  const decor: {x:number;z:number;radius:number}[]=[];
  // Scenic river embankment & miniature timber dock near the west bridge.
  let dockAnchor: Point | undefined;
  if (bridge) {
    for (let i = 1; i < riverSamples.length - 1; i++) {
      const pt = riverSamples[i];
      const dist = Math.hypot(pt.x - bridge.x, pt.z - bridge.z);
      if (dist < 2.8 || dist > 5.6 || Math.abs(pt.z) > 10) continue;
      const prev = riverSamples[i - 1], next = riverSamples[i + 1];
      const tx = next.x - prev.x, tz = next.z - prev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      let nx = tz / tLen, nz = -tx / tLen;
      if (nx < 0) { nx = -nx; nz = -nz; } // orient toward the east town embankment
      const bank = { x: pt.x + nx * (riverWidth / 2 + 0.14), z: pt.z + nz * (riverWidth / 2 + 0.14) };
      const jetty = { x: pt.x + nx * (riverWidth / 2 - 0.34), z: pt.z + nz * (riverWidth / 2 - 0.34) };
      if (!inTownOutline(bank, 1.0)) continue;
      if (isRoad(bank, 0.72) || inHouse(bank, 0.72) || inEntity(bank, 0.65) || isBridgeDeck(jetty, 1.35)) continue;
      const dockYaw = Math.atan2(-nz, nx);
      const c = Math.cos(dockYaw), s = Math.sin(dockYaw);
      const toWorld = (lx: number, lz: number) => ({ x: jetty.x + c * lx + s * lz, z: jetty.z - s * lx + c * lz });
      kit.anchor = bank;
      // Timber support pilings standing in the river & embankment edge.
      for (const lx of [-0.52, 0.42]) for (const lz of [-0.34, 0.34]) {
        const post = toWorld(lx, lz);
        kit.cylinder(post.x, 0.0, post.z, 0.11, 0.38, C.brown);
      }
      // Planked jetty deck extending cleanly over the water.
      for (let plank = -2; plank <= 2; plank++) {
        const pCenter = toWorld(plank * 0.25, 0);
        kit.box(pCenter.x, 0.16, pCenter.z, 0.22, 0.075, 0.86, plank % 2 === 0 ? C.tan : C.brown, dockYaw);
      }
      snowSurfaces.add({ x: jetty.x, y: 0.20, z: jetty.z, width: 1.24, depth: 0.84, yaw: dockYaw, anchor: bank });
      // Two mooring bollards with ivory rope-cap tops at the water-side corners.
      for (const lz of [-0.36, 0.36]) {
        const bollard = toWorld(-0.56, lz);
        kit.cylinder(bollard.x, 0.28, bollard.z, 0.11, 0.34, C.brown);
        kit.cylinder(bollard.x, 0.46, bollard.z, 0.14, 0.055, C.ivory);
        snowSurfaces.add({ x: bollard.x, y: 0.49, z: bollard.z, width: 0.14, depth: 0.14, anchor: bank });
      }
      // Small timber crate accent on the shoreward corner.
      const crate = toWorld(0.46, 0.24);
      kit.box(crate.x, 0.29, crate.z, 0.24, 0.20, 0.24, C.sand, dockYaw + 0.14);
      kit.anchor = undefined;
      dockAnchor = bank;
      break;
    }
  }
  // Safe calm-water rowboat anchors for living atmosphere (clear of bridge & dock).
  const boatAnchors: { x: number; z: number; yaw: number }[] = [];
  for (let i = 2; i < riverSamples.length - 2 && boatAnchors.length < 2; i++) {
    const pt = riverSamples[i];
    if (Math.abs(pt.z) > 13.5 || !inTownOutline(pt, 2.2)) continue;
    if (!isWater(pt, -0.25) || isBridgeDeck(pt, 1.8)) continue;
    if (dockAnchor && Math.hypot(pt.x - dockAnchor.x, pt.z - dockAnchor.z) < 1.35) continue;
    if (bridge && boatAnchors.length === 0 && Math.hypot(pt.x - bridge.x, pt.z - bridge.z) > 6.5) continue;
    if (boatAnchors.some(other => Math.hypot(other.x - pt.x, other.z - pt.z) < 6.2)) continue;
    const prev = riverSamples[i - 1], next = riverSamples[i + 1];
    const yaw = Math.atan2(next.x - prev.x, next.z - prev.z);
    boatAnchors.push({ x: Number(pt.x.toFixed(3)), z: Number(pt.z.toFixed(3)), yaw: Number(yaw.toFixed(3)) });
  }
  const canPlaceDecor = (p: Point, radius: number, gap = 0.18) =>
    !isRoad(p, radius + 0.18) && !isWater(p, radius + 0.12) && !inHouse(p, radius + 0.10)
    && !inEntity(p, radius + 0.08) && Math.hypot(p.x,p.z)>3.2
    && !(layout.hamlet && Math.hypot(layout.hamlet.center.x - p.x, layout.hamlet.center.z - p.z) < 2.2 + radius)
    && !(dockAnchor && Math.hypot(dockAnchor.x - p.x, dockAnchor.z - p.z) < 1.02 + radius + gap)
    && !decor.some(t=>Math.hypot(t.x-p.x,t.z-p.z)<t.radius+radius+gap);

  // Helper for micro street props near road verges & plaza perimeter.
  const canPlaceProp = (p: Point, radius: number, minCenter = 2.6) =>
    inTownOutline(p, radius + 0.5)
    && Math.hypot(p.x, p.z) >= minCenter
    && !isRoad(p, radius + 0.14)
    && !isWater(p, radius + 0.22)
    && !inHouse(p, radius + 0.24)
    && !inEntity(p, radius + 0.18)
    && !lampPositions.some(l => Math.hypot(l.x - p.x, l.z - p.z) < 0.8 + radius)
    && !(dockAnchor && Math.hypot(dockAnchor.x - p.x, dockAnchor.z - p.z) < 1.1 + radius)
    && !decor.some(d => Math.hypot(d.x - p.x, d.z - p.z) < d.radius + radius + 0.22);

  // 1. Two cozy striped-umbrella café tables with miniature stools near the plaza perimeter.
  const cafeCandidates: Point[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24 + 0.26;
    for (const r of [2.95, 3.35, 3.75]) {
      cafeCandidates.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
    }
  }
  const placedCafes: Point[] = [];
  for (const spot of cafeCandidates) {
    if (placedCafes.length >= 2) break;
    if (!canPlaceProp(spot, 0.56, 2.75)) continue;
    if (placedCafes.some(other => Math.hypot(other.x - spot.x, other.z - spot.z) < 2.6)) continue;
    placedCafes.push(spot);
    decor.push({ x: spot.x, z: spot.z, radius: 0.62 });
    const stripe = placedCafes.length === 1 ? C.coral : C.blue;
    kit.anchor = spot;
    // Table base, stem, tabletop, miniature coffee cup, and 2 stools.
    kit.cylinder(spot.x, 0.10, spot.z, 0.30, 0.05, C.black);
    kit.cylinder(spot.x, 0.28, spot.z, 0.06, 0.34, C.black);
    kit.cylinder(spot.x, 0.45, spot.z, 0.50, 0.06, C.ivory);
    kit.cylinder(spot.x + 0.11, 0.51, spot.z - 0.06, 0.075, 0.07, C.cream);
    for (const side of [-1, 1]) {
      const sx = spot.x + side * 0.38;
      kit.cylinder(sx, 0.18, spot.z + side * 0.12, 0.06, 0.20, C.brown);
      kit.cylinder(sx, 0.29, spot.z + side * 0.12, 0.20, 0.05, C.sand);
    }
    // Parasol pole & striped brick umbrella canopy.
    kit.cylinder(spot.x, 0.80, spot.z, 0.045, 0.72, C.brown);
    kit.cylinder(spot.x, 1.16, spot.z, 0.96, 0.08, C.ivory, undefined, 0.64);
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const sa = (sIdx * Math.PI) / 4;
      kit.box(spot.x, 1.18, spot.z, 0.94, 0.065, 0.14, sIdx % 2 === 0 ? stripe : C.ivory, sa);
    }
    kit.cylinder(spot.x, 1.24, spot.z, 0.28, 0.06, stripe, undefined, 0.10);
    snowSurfaces.add({ x: spot.x, y: 1.27, z: spot.z, width: 0.66, depth: 0.66, anchor: spot });
    kit.anchor = undefined;
  }

  // 2. Wooden fingerpost road signs at key intersections.
  const signpostCandidates: Array<Point & { yaw: number }> = [
    { x: -1.55, z: 3.7, yaw: 0.35 },
    { x: 1.85, z: -3.45, yaw: -0.4 },
    { x: -5.3, z: -3.2, yaw: 0.6 },
    { x: 5.5, z: 2.3, yaw: -0.3 },
    { x: -2.4, z: 8.2, yaw: 0.25 },
  ];
  let signpostsPlaced = 0;
  for (const cand of signpostCandidates) {
    if (signpostsPlaced >= 3) break;
    if (!canPlaceProp(cand, 0.30, 2.7)) continue;
    signpostsPlaced++;
    decor.push({ x: cand.x, z: cand.z, radius: 0.34 });
    kit.anchor = cand;
    kit.brick(cand.x, 0.07, cand.z, 1, 1, C.road, H / 3, false);
    kit.box(cand.x, 0.60, cand.z, 0.09, 0.98, 0.09, C.brown, cand.yaw);
    kit.box(cand.x + Math.cos(cand.yaw) * 0.14, 0.94, cand.z - Math.sin(cand.yaw) * 0.14, 0.44, 0.12, 0.045, C.cream, cand.yaw);
    kit.box(cand.x + Math.cos(cand.yaw) * 0.34, 0.94, cand.z - Math.sin(cand.yaw) * 0.34, 0.07, 0.10, 0.05, C.blue, cand.yaw);
    const crossYaw = cand.yaw + Math.PI * 0.48;
    kit.box(cand.x + Math.cos(crossYaw) * 0.13, 0.77, cand.z - Math.sin(crossYaw) * 0.13, 0.40, 0.12, 0.045, C.ivory, crossYaw);
    kit.box(cand.x + Math.cos(crossYaw) * 0.31, 0.77, cand.z - Math.sin(crossYaw) * 0.31, 0.07, 0.10, 0.05, C.coral, crossYaw);
    kit.box(cand.x, 1.12, cand.z, 0.14, 0.06, 0.14, C.sand, cand.yaw);
    snowSurfaces.add({ x: cand.x, y: 1.15, z: cand.z, width: 0.15, depth: 0.15, anchor: cand });
    kit.anchor = undefined;
  }

  // 3. Classic bright red postboxes along road verges.
  const postboxCandidates: Point[] = [
    { x: 1.65, z: 3.1 },
    { x: -1.85, z: -2.95 },
    { x: 4.3, z: -0.45 },
    { x: -4.2, z: -0.4 },
    { x: 2.3, z: 6.1 },
  ];
  let postboxesPlaced = 0;
  for (const cand of postboxCandidates) {
    if (postboxesPlaced >= 3) break;
    if (!canPlaceProp(cand, 0.28, 2.7)) continue;
    postboxesPlaced++;
    decor.push({ x: cand.x, z: cand.z, radius: 0.32 });
    kit.anchor = cand;
    kit.cylinder(cand.x, 0.12, cand.z, 0.28, 0.09, C.black);
    kit.cylinder(cand.x, 0.42, cand.z, 0.23, 0.52, C.red);
    kit.box(cand.x, 0.52, cand.z + 0.115, 0.12, 0.035, 0.03, C.ivory);
    kit.cylinder(cand.x, 0.71, cand.z, 0.27, 0.08, C.navy, undefined, 0.16);
    snowSurfaces.add({ x: cand.x, y: 0.75, z: cand.z, width: 0.22, depth: 0.22, anchor: cand });
    kit.anchor = undefined;
  }

  // 4. Parked miniature brick flower cart & bicycle near plaza/house edges.
  const cartCandidates: Array<Point & { yaw: number }> = [
    { x: 3.35, z: 1.85, yaw: -0.25 },
    { x: -3.2, z: 2.85, yaw: 0.3 },
    { x: 2.4, z: -4.3, yaw: 0.5 },
    { x: -4.5, z: -3.6, yaw: -0.4 },
  ];
  let cartPlaced = false;
  let bikePlaced = false;
  for (const cand of cartCandidates) {
    if (cartPlaced && bikePlaced) break;
    if (!canPlaceProp(cand, 0.44, 2.8)) continue;
    const c = Math.cos(cand.yaw), s = Math.sin(cand.yaw);
    const local = (lx: number, lz: number) => ({ x: cand.x + c * lx + s * lz, z: cand.z - s * lx + c * lz });
    decor.push({ x: cand.x, z: cand.z, radius: 0.48 });
    kit.anchor = cand;
    if (!cartPlaced) {
      cartPlaced = true;
      // Miniature brick flower cart with two wheels, timber bed & blooming studs.
      for (const lz of [-0.24, 0.24]) {
        const w = local(-0.08, lz);
        kit.box(w.x, 0.20, w.z, 0.28, 0.28, 0.06, C.brown, cand.yaw);
        kit.box(w.x, 0.20, w.z, 0.10, 0.10, 0.08, C.sand, cand.yaw);
      }
      const leg = local(0.32, 0);
      kit.box(leg.x, 0.16, leg.z, 0.06, 0.22, 0.32, C.brown, cand.yaw);
      kit.box(cand.x, 0.33, cand.z, 0.66, 0.16, 0.42, C.tan, cand.yaw);
      kit.box(cand.x, 0.43, cand.z, 0.58, 0.08, 0.34, C.leaf, cand.yaw);
      const blooms: Array<[number, number, string]> = [
        [-0.18, -0.08, C.coral], [0.0, 0.08, C.yellow], [0.18, -0.06, C.ivory],
        [-0.08, 0.09, C.red], [0.14, 0.08, C.coral],
      ];
      for (const [bx, bz, col] of blooms) {
        const bp = local(bx, bz);
        kit.cylinder(bp.x, 0.50, bp.z, 0.13, 0.09, col);
      }
      for (const lz of [-0.15, 0.15]) {
        const h = local(0.45, lz);
        kit.box(h.x, 0.39, h.z, 0.26, 0.045, 0.045, C.brown, cand.yaw);
      }
      snowSurfaces.add({ x: cand.x, y: 0.54, z: cand.z, width: 0.56, depth: 0.36, yaw: cand.yaw, anchor: cand });
    } else if (!bikePlaced) {
      bikePlaced = true;
      // Parked miniature brick bicycle with front wicker basket.
      for (const lx of [-0.26, 0.26]) {
        const wp = local(lx, 0);
        kit.box(wp.x, 0.20, wp.z, 0.26, 0.26, 0.055, C.black, cand.yaw);
        kit.box(wp.x, 0.20, wp.z, 0.12, 0.12, 0.07, C.roadLight, cand.yaw);
      }
      kit.box(cand.x, 0.32, cand.z, 0.46, 0.06, 0.055, C.teal, cand.yaw);
      const seat = local(-0.12, 0);
      kit.box(seat.x, 0.42, seat.z, 0.13, 0.05, 0.09, C.brown, cand.yaw);
      const bar = local(0.22, 0);
      kit.box(bar.x, 0.43, bar.z, 0.055, 0.18, 0.055, C.ivory, cand.yaw);
      kit.box(bar.x, 0.51, bar.z, 0.055, 0.05, 0.28, C.ivory, cand.yaw);
      const basket = local(0.32, 0);
      kit.box(basket.x, 0.45, basket.z, 0.14, 0.13, 0.16, C.sand, cand.yaw);
    }
    kit.anchor = undefined;
  }

  // 5. Sunny sunflower patch beside the farms.
  for (const farm of layout.entities.filter(e => e.kind === 'farm')) {
    const patchCenter = { x: farm.x + farm.width * 0.5 + 0.65, z: farm.z + 0.1 };
    if (!canPlaceProp(patchCenter, 0.55, 3.2)) continue;
    decor.push({ x: patchCenter.x, z: patchCenter.z, radius: 0.65 });
    kit.anchor = patchCenter;
    const offsets: Array<[number, number, number]> = [
      [-0.28, -0.22, 0.52], [0.02, -0.18, 0.62], [0.28, -0.10, 0.56],
      [-0.18, 0.16, 0.58], [0.14, 0.20, 0.66], [0.34, 0.18, 0.50],
    ];
    for (const [ox, oz, h] of offsets) {
      const fx = patchCenter.x + ox, fz = patchCenter.z + oz;
      kit.cylinder(fx, 0.08 + h * 0.5, fz, 0.055, h, C.green);
      kit.box(fx + 0.07, 0.08 + h * 0.55, fz, 0.12, 0.04, 0.08, C.leaf);
      kit.cylinder(fx, 0.08 + h + 0.04, fz, 0.22, 0.07, C.yellow);
      kit.cylinder(fx, 0.08 + h + 0.085, fz, 0.11, 0.04, C.brown);
    }
    kit.anchor = undefined;
    break;
  }

  // 6. Mossy woodland stone lanterns & tiny forest mushrooms inside forest groves.
  let stoneLanternsPlaced = 0;
  for (const grove of forestRegions) {
    if (stoneLanternsPlaced >= 2) break;
    const cx = grove.polygon.reduce((sum, pt) => sum + pt.x, 0) / grove.polygon.length;
    const cz = grove.polygon.reduce((sum, pt) => sum + pt.z, 0) / grove.polygon.length;
    const spot = { x: cx, z: cz };
    if (!inTownOutline(spot, 1.0) || !canPlaceDecor(spot, 0.42, 0.2)) continue;
    stoneLanternsPlaced++;
    decor.push({ x: spot.x, z: spot.z, radius: 0.44 });
    const baseY = knollBaseY(spot);
    kit.anchor = spot;
    kit.brick(spot.x, baseY + 0.06, spot.z, 1, 1, C.road, H * 0.7, false);
    kit.cylinder(spot.x, baseY + 0.34, spot.z, 0.16, 0.38, C.roadLight);
    kit.box(spot.x, baseY + 0.56, spot.z, 0.30, 0.07, 0.30, C.road);
    kit.box(spot.x, baseY + 0.78, spot.z, 0.34, 0.08, 0.34, C.moss);
    kit.cylinder(spot.x, baseY + 0.87, spot.z, 0.18, 0.10, C.road, undefined, 0.06);
    snowSurfaces.add({ x: spot.x, y: baseY + 0.92, z: spot.z, width: 0.28, depth: 0.28, anchor: spot });
    kit.anchor = undefined;
    const lanternCore = new BrickKit(scene, undefined, 'lamp-light');
    lanternCore.anchor = spot;
    lanternCore.box(spot.x, baseY + 0.67, spot.z, 0.15, 0.15, 0.15, C.yellow);
    lamps.push(...lanternCore.flush('forest-lantern'));
  }
  let mushroomsPlaced = 0;
  let mushroomAttempts = 0;
  while (mushroomsPlaced < (mobile ? 6 : 10) && mushroomAttempts++ < 900 && forestRegions.length > 0) {
    const grove = forestRegions[mushroomsPlaced % forestRegions.length];
    const minX = Math.min(...grove.polygon.map(pt => pt.x));
    const maxX = Math.max(...grove.polygon.map(pt => pt.x));
    const minZ = Math.min(...grove.polygon.map(pt => pt.z));
    const maxZ = Math.max(...grove.polygon.map(pt => pt.z));
    const spot = { x: minX + ecologyRand() * (maxX - minX), z: minZ + ecologyRand() * (maxZ - minZ) };
    if (!pointInPolygon(spot, grove.polygon) || !inTownOutline(spot, 0.8) || !canPlaceDecor(spot, 0.26, 0.14)) continue;
    mushroomsPlaced++;
    decor.push({ x: spot.x, z: spot.z, radius: 0.26 });
    const baseY = knollBaseY(spot);
    const redCap = mushroomsPlaced % 2 === 0;
    kit.anchor = spot;
    for (const [ox, oz, scale] of [[0, 0, 1], [0.13, 0.08, 0.72]] as const) {
      kit.cylinder(spot.x + ox, baseY + 0.12 * scale, spot.z + oz, 0.055 * scale, 0.14 * scale, C.ivory);
      kit.cylinder(spot.x + ox, baseY + 0.21 * scale, spot.z + oz, 0.16 * scale, 0.085 * scale, redCap ? C.red : C.cream, undefined, 0.07 * scale);
      if (redCap) kit.cylinder(spot.x + ox, baseY + 0.255 * scale, spot.z + oz, 0.045 * scale, 0.02, C.ivory);
    }
    kit.anchor = undefined;
  }
  type TreeArchetype = 'oak' | 'pine' | 'broad';
  function tree(x:number,z:number,size:number,autumn:boolean,archetype:TreeArchetype) {
    const baseY = knollBaseY({ x, z });
    kit.anchor = foliage.anchor = { x,z };
    // One invisible crown hull keeps tree occlusion without ray-testing every leaf instance.
    treePicking.anchor = { x,z };
    const leaf=autumn?C.yellow:C.leaf, shade=autumn?C.coral:C.pine;
    trees.push({ x,z,size });
    const crown = new SnowSurfaces();
    if (archetype === 'pine') {
      // Tall slender tiered Nordic pine/spruce with stepped pyramidal brick layers.
      treePicking.box(x, baseY + 1.18, z, 1.18 * size, 2.05, 1.18 * size, C.leaf);
      kit.brick(x, baseY + 0.09, z, 1, 1, C.brown, H * 3.1, false);
      const tiers: Array<{ offsets: [number, number][]; y: number; primary: string; tip: string }> = [
        { y: baseY + 0.56, primary: shade, tip: leaf, offsets: [[-1,-1],[0,-1],[1,-1],[-1,0],[0,0],[1,0],[-1,1],[0,1],[1,1]] },
        { y: baseY + 0.56 + H * 0.94, primary: shade, tip: leaf, offsets: [[0,-1],[-1,0],[0,0],[1,0],[0,1]] },
        { y: baseY + 0.56 + H * 1.88, primary: shade, tip: leaf, offsets: [[-0.5,-0.5],[0.5,-0.5],[-0.5,0.5],[0.5,0.5]] },
        { y: baseY + 0.56 + H * 2.82, primary: leaf, tip: shade, offsets: [[0,0],[0,-0.55],[0,0.55],[-0.55,0],[0.55,0]] },
        { y: baseY + 0.56 + H * 3.76, primary: leaf, tip: leaf, offsets: [[0,0]] },
      ];
      tiers.forEach((tier, level) => {
        tier.offsets.forEach(([ox, oz], idx) => {
          const bx = x + ox * S * size, bz = z + oz * S * size;
          const tintColor = (idx + level) % 3 === 0 ? tier.tip : tier.primary;
          foliage.brick(bx, tier.y, bz, 1, 1, tintColor, H, true);
          crown.column({ x: bx, y: tier.y + H + 0.025, z: bz, width: S - 0.01, depth: S - 0.01 });
        });
      });
    } else if (archetype === 'broad') {
      // Graceful riverside / ornamental tree with wider, slightly lower umbrella canopy.
      treePicking.box(x, baseY + 0.88, z, 1.62 * size, 1.45, 1.62 * size, C.leaf);
      kit.brick(x, baseY + 0.09, z, 1, 1, C.brown, H * 3.2, false);
      const levels = [
        { count: 4, y: baseY + 0.58 },
        { count: 4, y: baseY + 0.58 + H * 0.88 },
        { count: 2, y: baseY + 0.58 + H * 1.76 },
      ];
      levels.forEach(({ count, y }, level) => {
        for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) {
          if ((i === 0 || i === count - 1) && (j === 0 || j === count - 1) && count > 2) continue;
          const bx = x + (i - (count - 1) / 2) * S * size, bz = z + (j - (count - 1) / 2) * S * size;
          foliage.brick(bx, y, bz, 1, 1, (i + j + level) % 4 === 0 ? shade : leaf, H, true);
          crown.column({ x: bx, y: y + H + 0.025, z: bz, width: S - 0.01, depth: S - 0.01 });
        }
      });
      for (const side of [-1, 1]) {
        const bx = x + side * S * 1.38 * size;
        foliage.brick(bx, baseY + 0.44, z, 1, 1, shade, H * 0.85, false);
        crown.column({ x: bx, y: baseY + 0.44 + H * 0.85 + 0.02, z, width: S - 0.01, depth: S - 0.01 });
      }
    } else {
      // Classic fluffy round-crown oak / maple.
      treePicking.box(x, baseY + 0.97, z, 1.44 * size, 1.6, 1.44 * size, C.leaf);
      kit.brick(x, baseY + 0.09, z, 1, 1, C.brown, H * 4, false);
      for(let level=0;level<4;level++) {
        const count=[3,4,3,2][level],y=baseY+0.70+level*H*0.9;
        for(let i=0;i<count;i++) for(let j=0;j<count;j++) {
          if((i===0||i===count-1)&&(j===0||j===count-1)&&count>2) continue;
          const bx=x+(i-(count-1)/2)*S*size,bz=z+(j-(count-1)/2)*S*size;
          foliage.brick(bx,y,bz,1,1,(i+j+level)%4===0?shade:leaf,H,true);
          crown.column({ x:bx,y:y+H+0.025,z:bz,width:S-0.01,depth:S-0.01 });
        }
      }
      foliage.brick(x, baseY + 1.5, z, 1, 1, leaf, H, true);
      crown.column({ x, y: baseY + 1.5 + H + 0.025, z, width: S - 0.01, depth: S - 0.01 });
    }
    snowSurfaces.items.push(...crown.items.map(surface => ({ ...surface, anchor: { x,z } })));
    kit.anchor = foliage.anchor = undefined;
  }
  let attempts=0;
  while(trees.length<(mobile ? 140 : 220)&&attempts++<14000) {
    const x=bounds.minX+1+rand()*(width-2),z=bounds.minZ+1+rand()*(depth-2),p={x,z};
    const radius=0.72;
    if(!inTownOutline(p,radius+.4)||!canPlaceDecor(p,radius,0.22))continue;
    const inForest=forestRegions.some(r=>pointInPolygon(p,r.polygon));
    if(!inForest&&rand()>0.38)continue;
    const nearBank = isWater(p, 2.8);
    const kindRoll = ecologyRand();
    const archetype: TreeArchetype = inForest
      ? (kindRoll < 0.72 ? 'pine' : kindRoll < 0.90 ? 'oak' : 'broad')
      : nearBank
        ? (kindRoll < 0.65 ? 'broad' : 'oak')
        : (kindRoll < 0.18 ? 'pine' : kindRoll < 0.38 ? 'broad' : 'oak');
    decor.push({x,z,radius});tree(x,z,0.95+rand()*0.12,rand()<0.16,archetype);
  }
  // Coloured LEGO flower clusters, planters and tiny crates break up the
  // expanded green field without introducing unrelated clickable buildings.
  const accentColors=[C.coral,C.red,C.blue,C.teal,C.yellow,C.cream,C.navy];
  const placeAccent=(x:number,z:number,index:number) => {
    const baseY = knollBaseY({ x, z });
    kit.anchor = { x,z };
    const accent=accentColors[index%accentColors.length];
    if(index%3===0) {
      kit.brick(x,baseY+0.06,z,1,1,C.green,H/3,false);
      kit.cylinder(x,baseY+0.27,z,0.055,0.25,C.leaf);
      kit.cylinder(x,baseY+0.43,z,0.18,0.07,accent);
      kit.cylinder(x+0.11,baseY+0.39,z+0.04,0.12,0.06,accent);
    } else if(index%3===1) {
      kit.brick(x,baseY+0.07,z,1,1,accent,H/3,true);
      kit.brick(x,baseY+0.29,z,1,1,index%2?C.ivory:C.yellow,H/3,false);
    } else {
      kit.brick(x,baseY+0.07,z,1,1,accent,H/3,false);
      kit.box(x,baseY+0.31,z,0.18,0.17,0.18,index%2?C.ivory:C.yellow);
    }
    kit.anchor = undefined;
  };
  let accentAttempts=0, accentsPlaced=0;
  while(accentsPlaced<(mobile ? 155 : 250)&&accentAttempts++<20000) {
    const x=bounds.minX+0.7+rand()*(width-1.4),z=bounds.minZ+0.7+rand()*(depth-1.4),p={x,z};
    const radius=0.27;
    if(!inTownOutline(p,radius+.4)||!canPlaceDecor(p,radius,0.10))continue;
    decor.push({x,z,radius});placeAccent(x,z,accentsPlaced++);
  }
  for(const e of layout.entities.filter(e=>e.kind==='fence')) {
    const angle=e.rotation??0,c=Math.cos(angle),s=Math.sin(angle);
    for(let i=-2;i<=2;i++){
      const x=e.x+c*i*e.width/5,z=e.z-s*i*e.width/5;
      kit.brick(x,0.08,z,1,1,C.ivory,H/3,false);
      kit.box(x,0.36,z,0.075,0.50,0.075,C.ivory,angle);
      kit.cylinder(x,0.64,z,0.12,0.06,C.ivory);
      snowSurfaces.add({ x,y:0.67,z,width:0.14,depth:0.14 });
    }
    for(const y of [0.24,0.49])kit.box(e.x,y,e.z,e.width,0.065,0.065,C.ivory,angle);
  }
  // A vegetable patch made of furrows, studs and carrot tops.
  for(const entity of layout.entities.filter(e=>e.kind==='farm')) {
    if(entity.x<BOARD.minX+1||entity.x>BOARD.maxX-1||Math.abs(entity.z)>10)continue;
    for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++){
      const x=entity.x+i*S,z=entity.z+j*S;
      if(inHouse({x,z},0.2)||isRoad({x,z},0.1)||isWater({x,z}))continue;
      kit.brick(x,0.08,z,1,1,C.brown,H/3,false);
      kit.cylinder(x,0.23,z,0.12,0.15,'#d97732');kit.brick(x,0.31,z,1,1,C.leaf,H/3,false);
      snowSurfaces.add({x,y:0.31+H/3,z,width:S-0.02,depth:S-0.02});
    }
  }
  // Empty article lots are collision-only reservations. They intentionally
  // use the same ground as the rest of the diorama and receive no special
  // overlay, so trees and small props can naturally sit between them.
  const groundMeshes=terrain.flush('terrain'), shoreMeshes=shore.flush('shore'), roadMeshes=paving.flush('road');
  const riverMeshes=water.flush('water'), foliageMeshes=foliage.flush('foliage');
  const terrainMeshes=[...foundation.flush('foundation'),...groundMeshes,...shoreMeshes,...roadMeshes,...riverMeshes];
  const propMeshes=kit.flush('world');
  const treePickMeshes=treePicking.flush('tree-picking');
  for(const mesh of treePickMeshes)mesh.visibility=0;
  const meshes=[...terrainMeshes,...propMeshes,...foliageMeshes,...treePickMeshes];
  const waterMeshes=[...meshes,...fountainMeshes].filter(m=>[C.water,C.waterLight,C.waterDeep].includes(m.metadata.baseColor));
  for(const m of waterMeshes){const mat=m.material as PBRMaterial;mat.roughness=0.13;mat.metallic=0.08;mat.clearCoat.intensity=0.7;}
  const glints=meshes.filter(m=>m.metadata.baseColor==='#abdadd');
  // Leave the space beyond the modeled board empty so the scene's clear color
  // matches the surrounding UI exactly, without tone mapping a ground material.
  return {meshes:[...meshes,...fountainMeshes],shadowCasters:[...propMeshes,...foliageMeshes,...fountainMeshes,...lamps],lamps,lampPositions,boatAnchors,decor,bridge,glints,waterMeshes,isRoad,isWater,inHouse,inBuiltHouse,inEntity,groundMeshes,shoreMeshes,roadMeshes,foliageMeshes,groundTiles,waterTiles,terrainStuds,trees,snowSurfaces:snowSurfaces.items,waterSurfaces:layout.features?.some(feature=>feature.kind==='about')?[]:[{x:0,y:0.218,z:0,diameter:1.12},{x:0,y:0.88,z:0,diameter:0.50}]};
}
