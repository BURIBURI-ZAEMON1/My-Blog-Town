import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { TownBuildingStyle, TownPlot } from '../../data/town-layout';
import { SnowSurfaces } from './surfaces';
import { BrickKit, COLORS as C, COURSE as H, STUD as S } from './kit';

export const FLOOR_HEIGHT = H * 7;
export const GROUND_Y = 0.10;

type BuildingPalette = { wall: string; trim: string; roof: string; accent: string };

const palettes: Record<TownBuildingStyle, BuildingPalette> = {
  cottage: { wall: C.cream, trim: C.ivory, roof: C.red, accent: C.darkRed },
  townhouse: { wall: '#d4a75d', trim: C.ivory, roof: C.navy, accent: C.blue },
  stonehouse: { wall: '#a6b8a4', trim: C.ivory, roof: C.coral, accent: C.darkRed },
  villa: { wall: '#e0c08e', trim: C.ivory, roof: C.teal, accent: C.navy },
  rowhouse: { wall: '#d8a37d', trim: C.cream, roof: C.blue, accent: C.red },
  workshop: { wall: '#9d9a8a', trim: C.cream, roof: C.dark, accent: C.yellow },
  shop: { wall: '#e2b36f', trim: C.ivory, roof: C.red, accent: C.blue },
  forge: { wall: '#888c86', trim: C.sand, roof: C.dark, accent: C.coral },
  inn: { wall: '#d99d66', trim: C.ivory, roof: C.navy, accent: C.yellow },
  watchtower: { wall: '#9ba99b', trim: C.ivory, roof: C.navy, accent: C.coral },
  chapel: { wall: '#e8d9b8', trim: C.ivory, roof: C.coral, accent: C.yellow },
  windmill: { wall: '#c79865', trim: C.cream, roof: C.red, accent: C.ivory },
  clocktower: { wall: '#858f8d', trim: C.ivory, roof: C.navy, accent: C.yellow },
};

/** Subtle category-based architectural palette modulation keeping town harmony intact. */
const resolvePalette = (plot: TownPlot): BuildingPalette => {
  const base = palettes[plot.style ?? 'cottage'];
  const raw = plot.category?.trim().toLowerCase();
  if (!raw) return base;
  const variant = plot.accent % 2;
  // Go / Backend: cool slate-teal and brick-blue accents.
  if (raw.includes('go') || raw.includes('backend') || raw.includes('后端') || raw.includes('微服务')) {
    return {
      ...base,
      roof: variant === 0 ? '#326b7c' : '#295062',
      accent: variant === 0 ? '#36807b' : C.blue,
    };
  }
  // Agent / AI: twilight indigo and warm gold accents.
  if (raw.includes('agent') || raw.includes('ai') || raw.includes('rag') || raw.includes('llm') || raw.includes('模型')) {
    return {
      ...base,
      roof: variant === 0 ? '#364473' : '#455187',
      accent: '#d4a345',
    };
  }
  // Essays / 随笔: warm terracotta and sage accents.
  if (raw.includes('随笔') || raw.includes('essay') || raw.includes('diary') || raw.includes('生活') || raw.includes('杂谈')) {
    return {
      ...base,
      roof: variant === 0 ? '#b7563d' : '#587f56',
      accent: variant === 0 ? '#688c5d' : '#b7563d',
    };
  }
  // CS / Systems / Tools / Other languages: slate and warm amber accents.
  if (raw.includes('底层') || raw.includes('system') || raw.includes('cs') || raw.includes('工具') || raw.includes('其他语言') || raw.includes('java') || raw.includes('linux')) {
    return {
      ...base,
      roof: variant === 0 ? '#42535c' : '#55656b',
      accent: '#c7893b',
    };
  }
  return base;
};

const addFrontSign = (kit: BrickKit, id: string, z: number, y: number, color: string, width = S * 1.3) => {
  kit.box(0, y, z, width, H * 1.15, 0.05, color, 0, id);
  kit.box(0, y + H * 0.1, z + 0.035, width * 0.62, 0.035, 0.02, C.ivory, 0, id);
};

const addClimbingIvy = (kit: BrickKit, id: string, side: -1 | 1, w: number, d: number, floorCount: number, seedIndex: number) => {
  const cornerX = side * (w / 2 - S * 0.44);
  const frontZ = d / 2 - 0.015;
  const maxY = H / 3 + floorCount * FLOOR_HEIGHT - H * 0.6;
  const stepH = H * 0.82;
  const steps = Math.max(4, Math.floor((maxY - H * 0.8) / stepH));
  for (let i = 0; i < steps; i++) {
    const y = H * 0.85 + i * stepH;
    const sway = Math.sin(i * 1.15 + seedIndex) * S * 0.16;
    const leafColor = (i + seedIndex) % 3 === 0 ? C.pine : C.leaf;
    kit.box(cornerX - side * Math.abs(sway), y, frontZ, 0.13, 0.13, 0.055, leafColor, 0, id);
    if (i % 2 === 1) {
      kit.box(cornerX - side * (0.14 + Math.abs(sway) * 0.6), y + H * 0.25, frontZ, 0.10, 0.10, 0.045, C.leaf, 0, id);
    }
    if (i > 1 && i % 4 === 2) {
      kit.cylinder(cornerX - side * 0.08, y + 0.04, frontZ + 0.02, 0.07, 0.045, (seedIndex + i) % 2 === 0 ? C.coral : C.yellow, id);
    }
  }
};

const addSpecialDetails = (kit: BrickKit, style: TownBuildingStyle, id: string, w: number, d: number, roofBase: number, palette: BuildingPalette) => {
  const front = d / 2 - 0.055;
  const back = -d / 2 + 0.08;
  const featureY = roofBase + H * 1.45;

  switch (style) {
    case 'shop':
      addFrontSign(kit, id, front, roofBase - H * 0.15, palette.accent, S * 1.55);
      kit.box(0, roofBase - H * 0.6, front - 0.01, w * 0.78, 0.10, 0.18, palette.roof, 0, id);
      for (const x of [-w * 0.30, 0, w * 0.30]) kit.brick(x, H / 3, front - 0.04, 1, 1, x === 0 ? C.yellow : C.coral, H / 3, true, id);
      break;
    case 'forge':
      // A dark chimney, furnace mouth and orange coal bed make this read as a
      // workshop rather than another generic gabled house.
      for (let level = 0; level < 4; level++) kit.brick(-w * 0.28, roofBase + level * H * 0.82, back + 0.16, 1, 1, C.dark, H, false, id);
      kit.box(w * 0.23, H * 0.78, front, S * 1.05, H * 1.05, 0.08, C.dark, 0, id);
      kit.box(w * 0.23, H * 0.82, front - 0.01, S * 0.52, H * 0.50, 0.035, C.coral, 0, id);
      kit.cylinder(w * 0.23, H * 1.20, front - 0.01, 0.12, 0.07, C.yellow, id);
      kit.box(-w * 0.18, H * 0.28, front - 0.04, S * 1.2, 0.12, S * 0.58, C.brown, 0, id);
      break;
    case 'inn':
      addFrontSign(kit, id, front, featureY, palette.accent, S * 1.65);
      kit.box(0, roofBase - H * 0.15, front - 0.01, w * 0.72, 0.08, 0.42, C.brown, 0, id);
      for (const x of [-w * 0.34, w * 0.34]) kit.box(x, roofBase - H * 0.05, front - 0.02, 0.07, H * 1.15, 0.08, C.ivory, 0, id);
      for (const x of [-w * 0.42, -w * 0.14, w * 0.14, w * 0.42]) kit.cylinder(x, roofBase - H * 0.35, front + 0.09, 0.10, 0.12, C.leaf, id);
      break;
    case 'watchtower':
      for (const x of [-w * 0.34, w * 0.34]) for (const z of [front - 0.05, back]) kit.brick(x, roofBase, z, 1, 1, palette.accent, H, true, id);
      for (const x of [-w * 0.38, w * 0.38]) kit.box(x, featureY, front, 0.18, H * 0.9, 0.18, palette.trim, 0, id);
      kit.box(0, roofBase + H * 0.76, back, 0.06, H * 2.8, 0.06, C.brown, 0, id);
      kit.brick(0, roofBase + H * 2.25, back, 1, 1, C.red, H, true, id);
      break;
    case 'chapel':
      kit.box(0, featureY, front, 0.10, H * 2.4, 0.06, palette.accent, 0, id);
      kit.box(0, featureY + H * 0.42, front, S * 0.95, 0.10, 0.06, palette.accent, 0, id);
      kit.cylinder(0, roofBase + H * 0.7, front + 0.06, S * 0.78, 0.05, C.blue, id);
      for (const x of [-w * 0.37, w * 0.37]) kit.brick(x, roofBase + H * 0.12, back, 1, 1, palette.trim, H, true, id);
      break;
    case 'windmill':
      kit.box(0, featureY, back, 0.10, H * 2.5, 0.10, C.brown, 0, id);
      kit.cylinder(0, featureY + H * 0.18, back - 0.08, 0.22, 0.10, C.ivory, id);
      // The four contrasting vanes are kept inside the plot envelope.
      kit.box(0, featureY + H * 0.18, back + 0.08, 0.07, 0.08, d * 0.18, palette.accent, 0, id);
      kit.box(0, featureY + H * 0.18, back + 0.04, w * 0.34, 0.08, 0.07, palette.accent, 0, id);
      kit.box(0, featureY + H * 0.18, back + 0.08, 0.04, 0.06, d * 0.16, C.ivory, 0, id);
      kit.box(0, featureY + H * 0.18, back + 0.05, w * 0.25, 0.06, 0.04, C.ivory, 0, id);
      break;
    case 'clocktower':
      kit.box(0, featureY, front, S * 1.25, H * 1.1, 0.06, C.navy, 0, id);
      kit.box(0, featureY, front + 0.04, S * 0.86, H * 0.76, 0.025, C.yellow, 0, id);
      kit.box(0, featureY, front + 0.065, 0.035, H * 0.52, 0.025, C.dark, 0, id);
      kit.box(0, featureY, front + 0.065, H * 1.1, 0.035, 0.025, C.dark, 0, id);
      for (const x of [-w * 0.38, w * 0.38]) kit.brick(x, roofBase + H * 0.3, back, 1, 1, palette.trim, H, true, id);
      kit.brick(0, roofBase + H * 1.8, back + 0.16, 1, 1, palette.roof, H, true, id);
      break;
    case 'townhouse':
      break;
    case 'stonehouse':
      for (const x of [-w * 0.40, w * 0.40]) for (const z of [front, back]) kit.box(x, roofBase / 2, z, 0.08, roofBase * 0.72, 0.08, palette.trim, 0, id);
      break;
    case 'villa':
      kit.box(0, roofBase - H * 0.15, front + 0.02, w * 0.70, 0.08, 0.16, C.brown, 0, id);
      for (const x of [-w * 0.30, 0, w * 0.30]) kit.box(x, roofBase - H * 0.05, front - 0.02, 0.07, H * 1.0, 0.07, palette.trim, 0, id);
      break;
    case 'rowhouse':
      for (const x of [-w * 0.34, w * 0.34]) kit.brick(x, roofBase, front - 0.10, 1, 1, palette.accent, H, true, id);
      break;
    case 'workshop':
      for (let level = 0; level < 3; level++) kit.brick(w * 0.28, roofBase + level * H * 0.7, back + 0.16, 1, 1, C.dark, H, false, id);
      kit.box(-w * 0.24, H * 0.85, front + 0.06, S * 1.25, H * 1.2, 0.05, palette.accent, 0, id);
      break;
    case 'cottage':
    default:
      break;
  }
};

export function buildHouse(scene: Scene, plot: TownPlot, mobile = false) {
  const root = new TransformNode(`house:${plot.id}`, scene);
  root.position.set(plot.x, GROUND_Y, plot.z);
  const kit = new BrickKit(scene, root, 'plastic', !mobile);
  const snowSurfaces = new SnowSurfaces();
  const ids = plot.seriesPostIds ?? [plot.postId!];
  const style = resolvePalette(plot);
  const isGrand = plot.landmarkTier === 'grand';
  // Six by five studs. Footprint is exactly the layout footprint, no root scaling.
  const nx = Math.round(plot.width / S), nz = Math.round(plot.depth / S);
  const w = nx * S, d = nz * S;
  kit.brick(0, 0, 0, nx, nz, C.roadLight, H / 3, false, ids[0]);

  const balconyStyles = new Set<TownBuildingStyle>(['villa', 'inn', 'townhouse', 'chapel']);

  ids.forEach((id, floor) => {
    const base = H / 3 + floor * FLOOR_HEIGHT;
    const useBalcony = floor >= 1 && (isGrand || balconyStyles.has(plot.style ?? 'cottage') || (plot.seedIndex + floor) % 2 === 0);

    for (let course = 0; course < 7; course++) {
      const y = base + course * H;
      // Each wall is individually moulded bricks with alternating mortar joints.
      for (const side of [-1, 1]) {
        for (let col = 0; col < nx; col++) {
          const x = (col - (nx - 1) / 2) * S;
          const isSideWindow = (col === 1 || col === nx - 2) && course >= 3 && course <= 5;
          const isCenterFront = side === 1 && (col === 2 || col === 3);
          const isGroundDoor = floor === 0 && isCenterFront && course <= 3;
          const isUpperBalcony = floor >= 1 && useBalcony && isCenterFront && course >= 1 && course <= 5;
          const isUpperCenterWindow = floor >= 1 && !useBalcony && isCenterFront && course >= 3 && course <= 5;
          if (!isSideWindow && !isGroundDoor && !isUpperBalcony && !isUpperCenterWindow) {
            const isCornerQuoin = isGrand && (col === 0 || col === nx - 1) && course % 2 === 1;
            const brickColor = course === 0 ? C.sand : isCornerQuoin ? style.trim : style.wall;
            kit.brick(x, y, side * (d - S) / 2, 1, 1, brickColor, H, course === 6, id);
          }
        }
        for (let row = 1; row < nz - 1; row++) {
          const isWindow = row === 2 && course >= 3 && course <= 5;
          if (!isWindow) kit.brick(side * (w - S) / 2, y, (row - (nz - 1) / 2) * S, 1, 1, course === 0 ? C.sand : style.wall, H, course === 6, id);
        }
      }
      if (course === 0 || course === 6) {
        kit.box(0, y + H * 0.78, d / 2 - 0.02, w, H * 0.18, 0.06, style.trim, 0, id);
      }
    }

    // Inset panes + raised sills + separate mullions on all visible facades.
    for (const facade of [-1, 1]) for (const side of [-1, 1]) {
      const x = side * (nx - 3) * S / 2, z = facade * (d / 2 - 0.06), wy = base + H * 4.5;
      kit.box(x, wy, z, S * 0.9, H * 2.9, 0.045, '#5e97a4', 0, id, true);
      for (const edge of [-1, 1]) kit.box(x + edge * S * 0.48, wy, z + facade * 0.055, 0.045, H * 3.2, 0.07, C.ivory, 0, id);
      for (const edge of [-1, 0, 1]) kit.box(x, wy + edge * H * 1.5, z + facade * 0.055, S * 1.08, 0.042, 0.07, C.ivory, 0, id);
      kit.box(x, wy, z + facade * 0.06, 0.025, H * 3, 0.07, C.ivory, 0, id);
      kit.box(x, base + H * 2.82, z + facade * 0.08, S * 1.3, 0.07, 0.16, C.sand, 0, id);
      if (facade === 1) {
        kit.box(x, base + H * 2.4, d / 2 - 0.04, S * 1.2, 0.12, 0.14, C.brown, 0, id);
        for (const off of [-0.1, 0, 0.1]) {
          kit.cylinder(x + off, base + H * 2.7, d / 2 - 0.04, 0.11, 0.1, C.leaf, id);
          kit.cylinder(x + off, base + H * 2.96, d / 2 - 0.04, 0.085, 0.06, side === 1 ? C.yellow : C.coral, id);
        }
      }
    }
    for (const side of [-1, 1]) {
      const wy = base + H * 4.5, x = side * (w / 2 - 0.07);
      kit.box(x, wy, 0, 0.06, H * 2.9, S * 0.88, '#5e97a4', 0, id, true);
      for (const t of [-1, 1]) kit.box(x + side * 0.045, wy, t * S * 0.48, 0.07, H * 3.2, 0.035, C.ivory, 0, id);
      for (const t of [-1, 0, 1]) kit.box(x + side * 0.045, wy + t * H * 1.5, 0, 0.07, 0.035, S, C.ivory, 0, id);
    }

    if (floor === 0) {
      // Ground-floor entrance: front door, glass transom, brass handle, striped awning & step.
      const dy = base + H * 2;
      kit.box(0, dy, d / 2 - 0.07, S * 1.82, H * 3.8, 0.08, style.accent, 0, id);
      kit.box(0, dy + H * 0.7, d / 2 - 0.018, S * 1.25, H * 1.5, 0.035, '#74a8ac', 0, id, true);
      kit.cylinder(S * 0.55, dy - H * 0.4, d / 2 - 0.005, 0.055, 0.05, C.yellow, id);
      kit.box(0, base + H * 0.14, d / 2 - 0.01, S * 1.95, H * 0.24, 0.14, C.sand, 0, id);
      for (let col = 0; col < 4; col++) {
        kit.box((col - 1.5) * S * 0.5, base + H * 4.1, d / 2 - 0.04, S * 0.5 - 0.012, 0.10, 0.28, col % 2 ? C.ivory : style.roof, 0, id);
      }
      // Grand landmark posts gain double glowing entrance lanterns flanking the door.
      if (isGrand) {
        for (const side of [-1, 1]) {
          const lx = side * S * 1.05;
          kit.box(lx, base + H * 3.15, d / 2 - 0.01, 0.06, 0.06, 0.12, C.black, 0, id);
          kit.box(lx, base + H * 2.92, d / 2 + 0.02, 0.11, 0.15, 0.11, C.yellow, 0, id, true);
          kit.box(lx, base + H * 3.24, d / 2 + 0.02, 0.14, 0.04, 0.14, C.black, 0, id);
        }
      }
    } else if (useBalcony) {
      // Upper-story French balcony: double glass doors + dark wrought-iron railing.
      const by = base + H * 3.45;
      const bz = d / 2 - 0.06;
      kit.box(0, by, bz, S * 1.72, H * 4.6, 0.045, '#5e97a4', 0, id, true);
      for (const edge of [-1, 0, 1]) kit.box(edge * S * 0.86, by, bz + 0.05, 0.045, H * 4.75, 0.065, C.ivory, 0, id);
      for (const level of [-1, 0.1, 1]) kit.box(0, by + level * H * 2.3, bz + 0.05, S * 1.82, 0.045, 0.065, C.ivory, 0, id);
      // Stone balcony deck & dark wrought-iron balustrade kept tight inside footprint.
      kit.box(0, base + H * 1.08, d / 2 - 0.01, S * 2.02, H * 0.24, 0.16, C.sand, 0, id);
      kit.box(0, base + H * 2.45, d / 2 + 0.03, S * 1.96, 0.045, 0.05, C.black, 0, id);
      kit.box(0, base + H * 1.38, d / 2 + 0.03, S * 1.96, 0.04, 0.045, C.black, 0, id);
      for (const post of [-0.92, -0.46, 0, 0.46, 0.92]) {
        kit.box(post * S, base + H * 1.88, d / 2 + 0.03, 0.038, H * 1.25, 0.04, C.black, 0, id);
      }
    } else {
      // Upper-story twin shuttered windows with stone lintel & blooming flower box.
      const wy = base + H * 4.5;
      const wz = d / 2 - 0.06;
      kit.box(0, wy, wz, S * 1.66, H * 2.9, 0.045, '#5e97a4', 0, id, true);
      for (const edge of [-1, 0, 1]) kit.box(edge * S * 0.84, wy, wz + 0.055, 0.045, H * 3.1, 0.065, C.ivory, 0, id);
      for (const edge of [-1, 0, 1]) kit.box(0, wy + edge * H * 1.48, wz + 0.055, S * 1.76, 0.042, 0.065, C.ivory, 0, id);
      // Stone lintel & sill
      kit.box(0, base + H * 6.08, wz + 0.075, S * 1.96, 0.08, 0.13, C.sand, 0, id);
      kit.box(0, base + H * 2.84, wz + 0.075, S * 1.96, 0.07, 0.14, C.sand, 0, id);
      // Colored timber shutters flanking the twin window
      for (const side of [-1, 1]) {
        kit.box(side * S * 1.02, wy, wz + 0.06, S * 0.24, H * 2.85, 0.05, style.accent, 0, id);
      }
      // Center flower box
      kit.box(0, base + H * 2.42, d / 2 - 0.03, S * 1.52, 0.12, 0.13, C.brown, 0, id);
      for (const off of [-0.22, -0.07, 0.07, 0.22]) {
        kit.cylinder(off, base + H * 2.7, d / 2 - 0.03, 0.10, 0.09, C.leaf, id);
        kit.cylinder(off, base + H * 2.94, d / 2 - 0.03, 0.08, 0.055, off > 0 ? C.coral : C.yellow, id);
      }
    }
  });

  // Organic climbing green ivy up a front corner on plaster/stone buildings.
  if ((plot.walls === 'plaster' || plot.walls === 'stone') && plot.seedIndex % 3 !== 1) {
    addClimbingIvy(kit, ids[0], plot.seedIndex % 2 === 0 ? -1 : 1, w, d, ids.length, plot.seedIndex);
  }

  const roofBase = H / 3 + ids.length * FLOOR_HEIGHT;
  const topId = ids.at(-1)!;

  // Grand buildings get a richer stepped cornice band wrapping front and sides.
  if (isGrand) {
    kit.box(0, roofBase - H * 0.06, d / 2 - 0.01, w + 0.02, H * 0.24, 0.08, style.trim, 0, topId);
    kit.box(0, roofBase - H * 0.26, d / 2 - 0.01, w, H * 0.14, 0.06, style.accent, 0, topId);
    for (const side of [-1, 1]) {
      kit.box(side * (w / 2 - 0.01), roofBase - H * 0.06, 0, 0.08, H * 0.24, d, style.trim, 0, topId);
    }
  }

  let peakY = roofBase + H * 4;
  if (plot.roof === 'flat') {
    kit.brick(0, roofBase, 0, nx, nz, style.roof, H * 1.1, true, topId);
    for (let col = 0; col < nx; col++) for (let row = 0; row < nz; row++) {
      snowSurfaces.column({ x: (col - (nx - 1) / 2) * S, y: roofBase + H * 1.1 + 0.025, z: (row - (nz - 1) / 2) * S, width: S - 0.01, depth: S - 0.01 });
    }
    // Perimeter parapet battlements along front and back corners/edges.
    for (const col of [0, 2, nx - 1]) {
      const px = (col - (nx - 1) / 2) * S;
      for (const pz of [-d / 2 + S / 2, d / 2 - S / 2]) {
        kit.brick(px, roofBase + H * 1.1, pz, 1, 1, style.trim, H, true, topId);
        snowSurfaces.column({ x: px, y: roofBase + H * 2.1 + 0.025, z: pz, width: S - 0.01, depth: S - 0.01 });
      }
    }
    if (isGrand || plot.style === 'workshop' || plot.style === 'rowhouse' || plot.seedIndex % 2 === 0) {
      // Rooftop glass skylight framed in trim.
      const skyY = roofBase + H * 1.1;
      kit.brick(0, skyY, 0, 2, 2, style.trim, H * 0.55, false, topId);
      kit.box(0, skyY + H * 0.7, 0, S * 1.68, H * 0.36, S * 1.68, '#5e97a4', 0, topId, true);
      kit.box(0, skyY + H * 0.92, 0, S * 1.8, H * 0.14, 0.05, style.trim, 0, topId);
      kit.box(0, skyY + H * 0.92, 0, 0.05, H * 0.14, S * 1.8, style.trim, 0, topId);
      for (const sx of [-S * 0.5, S * 0.5]) for (const sz of [-S * 0.5, S * 0.5]) {
        snowSurfaces.column({ x: sx, y: skyY + H * 0.96, z: sz, width: S - 0.02, depth: S - 0.02 });
      }
    } else {
      // Rooftop terrace planter boxes with greenery and flowers.
      const deckY = roofBase + H * 1.1;
      for (const side of [-1, 1]) {
        const px = side * S * 1.05;
        kit.box(px, deckY + H * 0.35, 0, S * 0.85, H * 0.65, S * 1.9, C.brown, 0, topId);
        for (const pz of [-S * 0.55, 0, S * 0.55]) {
          kit.cylinder(px, deckY + H * 0.82, pz, 0.24, 0.16, C.leaf, topId);
          kit.cylinder(px, deckY + H * 1.05, pz, 0.12, 0.08, pz === 0 ? C.yellow : C.coral, topId);
        }
        snowSurfaces.column({ x: px, y: deckY + H * 0.72, z: 0, width: S * 0.8, depth: S * 1.8 });
      }
    }
  } else {
    // Gable and hip roofs use distinct silhouettes while keeping all bricks inside plot bounds.
    const levels = Math.max(1, Math.ceil(Math.max(nx, nz) / 2));
    const dutchGable = plot.roof === 'gable' && (isGrand || plot.seedIndex % 2 === 1);
    for (let level = 0; level < levels; level++) {
      const rw = Math.max(1, nx - level * 2);
      const rd = plot.roof === 'hip' ? Math.max(1, nz - level * 2) : nz;
      for (let col = 0; col < rw; col++) for (let row = 0; row < rd; row++) {
        const x = (col - (rw - 1) / 2) * S, z = (row - (rd - 1) / 2) * S;
        const isDutchEdge = dutchGable && (row === 0 || row === rd - 1) && (col === 0 || col === rw - 1);
        const tileColor = isDutchEdge ? style.trim : (row + col) % 5 === 0 ? style.accent : style.roof;
        const tileHeight = isDutchEdge ? H * 1.38 : H * 1.1;
        kit.brick(x, roofBase + level * H * 1.1, z, 1, 1, tileColor, tileHeight, true, topId);
        snowSurfaces.column({ x, y: roofBase + level * H * 1.1 + tileHeight + 0.025, z, width: S - 0.01, depth: S - 0.01 });
      }
    }
    const ridgeTopY = roofBase + levels * H * 1.1;

    // Multi-floor or grand gable buildings get a proud side-slope dormer on the
    // camera-visible -X roof slope (strictly inside [-w/2, +w/2]) plus an
    // exposed front gable attic window on the +Z gable face.
    if (plot.roof === 'gable' && (ids.length >= 2 || isGrand)) {
      const dormerBase = roofBase + H * 1.1;
      const dormerX = -w / 2 + S; // spans columns -2.5S and -1.5S inside [-w/2, +w/2]
      const dormerFaceX = -w / 2 + 0.03;
      kit.brick(dormerX, dormerBase, 0, 2, 1, style.wall, H * 1.55, false, topId);
      kit.box(dormerFaceX, dormerBase + H * 0.80, 0, 0.045, H * 1.12, S * 0.72, '#5e97a4', 0, topId, true);
      kit.box(dormerFaceX - 0.015, dormerBase + H * 0.80, 0, 0.05, H * 1.18, 0.03, C.ivory, 0, topId);
      kit.box(dormerFaceX - 0.015, dormerBase + H * 0.22, 0, 0.09, 0.055, S * 0.86, C.ivory, 0, topId);
      kit.brick(dormerX, dormerBase + H * 1.55, 0, 2, 1, style.accent, H * 0.55, true, topId);
      for (const sx of [-w / 2 + S * 0.5, -w / 2 + S * 1.5]) {
        snowSurfaces.column({ x: sx, y: dormerBase + H * 2.1 + 0.025, z: 0, width: S - 0.01, depth: S - 0.01 });
      }
      // Exposed attic window on the front (+Z) gable face.
      const atticY = roofBase + H * 1.55;
      const atticZ = d / 2 - 0.02;
      kit.box(0, atticY, atticZ, S * 0.92, H * 1.15, 0.045, '#5e97a4', 0, topId, true);
      for (const edge of [-1, 1]) kit.box(edge * S * 0.48, atticY, atticZ + 0.025, 0.04, H * 1.24, 0.05, C.ivory, 0, topId);
      for (const edge of [-1, 1]) kit.box(0, atticY + edge * H * 0.60, atticZ + 0.025, S * 1.04, 0.04, 0.05, C.ivory, 0, topId);
      kit.box(0, atticY, atticZ + 0.03, 0.028, H * 1.18, 0.05, C.ivory, 0, topId);
    }

    // Grand or tall hip-roof buildings get a rooftop lantern cupola crowning the peak.
    if (plot.roof === 'hip' && (isGrand || (ids.length >= 2 && (plot.style === 'villa' || plot.style === 'stonehouse')))) {
      const cupY = ridgeTopY;
      kit.brick(0, cupY, 0, 2, 1, style.trim, H * 0.45, false, topId);
      kit.box(0, cupY + H * 1.05, 0, S * 1.4, H * 1.1, S * 0.72, '#5e97a4', 0, topId, true);
      for (const cx of [-S * 0.74, S * 0.74]) for (const cz of [-S * 0.38, S * 0.38]) {
        kit.box(cx, cupY + H * 1.05, cz, 0.065, H * 1.25, 0.065, C.ivory, 0, topId);
      }
      kit.brick(0, cupY + H * 1.62, 0, 2, 1, style.accent, H * 0.7, true, topId);
      kit.brick(0, cupY + H * 2.32, 0, 1, 1, style.roof, H * 0.55, false, topId);
      snowSurfaces.column({ x: 0, y: cupY + H * 2.87 + 0.025, z: 0, width: S - 0.02, depth: S - 0.02 });
      peakY = Math.max(peakY, cupY + H * 3.1);
    }
  }

  for (let i = 0; i < 4; i++) kit.brick(w * 0.25, roofBase + i * H, -d * 0.25, 1, 1, C.sand, H, i === 3, topId);
  kit.brick(w * 0.25, roofBase + H * 4, -d * 0.25, 1, 1, C.ivory, H / 3, false, topId);
  snowSurfaces.add({ x: w * 0.25, y: roofBase + H * 4 + H / 3, z: -d * 0.25, width: S - 0.02, depth: S - 0.02 });
  addSpecialDetails(kit, plot.style ?? 'cottage', topId, w, d, roofBase, style);
  const meshes = kit.flush(`house:${plot.id}`);
  return { root, meshes, plot, ids, roofY: peakY, snowSurfaces: snowSurfaces.items.map(surface => ({ ...surface, parent: root, postId: topId })) };
}
