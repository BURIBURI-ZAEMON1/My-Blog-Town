import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Scene } from '@babylonjs/core/scene.js';

const materials = new WeakMap<Scene, PBRMaterial>();
const lanternGlowMaterials = new WeakMap<Scene, PBRMaterial>();
export const ink = {
  skin: 12, sole: 13, denim: 14, navy: 15, moss: 16, rust: 17, sand: 18,
  chocolate: 19, ivory: 20, brass: 21, teal: 22, rain: 23, coral: 24, lamp: 25,
  map: 26, wood: 27,
  umbrellaCoral: 28, umbrellaSun: 29, umbrellaSky: 30, umbrellaMint: 31,
  umbrellaLavender: 32, umbrellaTerracotta: 33, burgundy: 34, postalTeal: 35,
  mustard: 44, slate: 45, sky: 46, chestnut: 47,
} as const;
const colors = ['#f4be32', '#272d2d', '#3c5667', '#243647', '#59705a', '#ad4c35', '#cba570',
  '#55352a', '#f2e3c6', '#e5a04b', '#387f80', '#b33e36', '#d37853', '#ffc361', '#efe0ba', '#7f5742'];
const extraColors: Array<[number, string]> = [
  [ink.umbrellaCoral, '#e05a47'],
  [ink.umbrellaSun, '#f2bf3c'],
  [ink.umbrellaSky, '#4b9fd5'],
  [ink.umbrellaMint, '#38a391'],
  [ink.umbrellaLavender, '#8b74d6'],
  [ink.umbrellaTerracotta, '#c96d49'],
  [ink.burgundy, '#8c3244'],
  [ink.postalTeal, '#2c7a7b'],
  [ink.mustard, '#d4a238'],
  [ink.slate, '#34425a'],
  [ink.sky, '#52a8e8'],
  [ink.chestnut, '#7a4a33'],
];
const coats = ['#b84d38', '#398985', '#d3894d', '#697b55', '#334f6d', '#36333b'];
const tileSide = 64, columns = 8, rows = 6;
export const faceTileForLook = (look: number) => (look < 6 ? look : 36 + (look - 6));
export const coatTileForLook = (look: number) => (look < 6 ? 6 + look : 40 + (look - 6));
export const atlasUV = (tile: number, x: number, y: number) => [
  ((tile % columns) * tileSide + 2 + x * (tileSide - 4)) / (columns * tileSide),
  1 - (Math.floor(tile / columns) * tileSide + 2 + y * (tileSide - 4)) / (rows * tileSide),
];

export function guardLanternGlowMaterial(scene: Scene) {
  const cached = lanternGlowMaterials.get(scene);
  if (cached) return cached;
  const material = new PBRMaterial('guard-lantern-glow', scene);
  material.albedoColor = Color3.FromHexString('#ffd26b').toLinearSpace();
  material.emissiveColor = Color3.FromHexString('#ffb838');
  material.emissiveIntensity = 2.0;
  material.metallic = 0;
  material.roughness = 0.2;
  material.alpha = 0.94;
  lanternGlowMaterials.set(scene, material);
  return material;
}

export function minifigMaterial(scene: Scene, mobile: boolean) {
  const cached = materials.get(scene); if (cached) return cached;
  const scale = mobile ? 1 : 2;
  const texture = new DynamicTexture('minifig-print-atlas', { width: tileSide * columns * scale, height: tileSide * rows * scale }, scene, true);
  const ctx = texture.getContext();
  const tile = (index: number, base: string, paint?: () => void) => {
    ctx.save(); ctx.scale(scale, scale); ctx.translate(index % columns * tileSide, Math.floor(index / columns) * tileSide);
    ctx.fillStyle = base; ctx.fillRect(0, 0, tileSide, tileSide); paint?.(); ctx.restore();
  };
  const line = (color: string, width: number, ...points: [number, number][]) => {
    ctx.beginPath(); ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.stroke();
  };
  const dot = (x: number, y: number, size: number, color: string) => {
    ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  };
  for (let style = 0; style < 6; style++) {
    tile(style, colors[0], () => {
      const dark = '#30282a';
      if (style === 5) { ctx.fillStyle = '#2f2b33'; ctx.fillRect(19, 21, 26, 15); }
      for (const sign of [-1, 1]) {
        const eye = 32 + sign * 5.4;
        const brow = style === 4 ? 21 : 19;
        if (style !== 5) line(dark, 1.25, [eye - 2.5, brow + sign * .6], [eye, brow - 1.2], [eye + 2.2, brow - sign * .55]);
        dot(eye, 28, 2.45, style === 5 ? '#f4e8ca' : dark);
        if (style !== 5) dot(eye - .48, 27.2, .63, '#fff5da');
        if (style === 1 || style === 2) {
          dot(eye + sign * 1.8, 33.3, .68, '#ae6941'); dot(eye + sign * 3.1, 34.8, .6, '#ae6941');
        }
      }
      if (style === 3) {
        ctx.strokeStyle = '#483132'; ctx.lineWidth = 1.45;
        for (const x of [22.7, 33.4]) ctx.strokeRect(x, 23.5, 7.9, 8.9);
        line('#483132', 1.4, [30.6, 26.8], [33.4, 26.8]);
      }
      ctx.beginPath(); ctx.moveTo(27, 41);
      ctx.quadraticCurveTo(32, style === 4 ? 43 : style === 5 ? 47 : 50, 37, style === 5 ? 38 : 40);
      ctx.lineWidth = 1.8; ctx.strokeStyle = dark; ctx.stroke();
      if (style === 4) line('#684631', 2, [28, 36.7], [32, 36], [36, 36.7]);
    });
    tile(6 + style, coats[style], () => {
      if (style === 5) {
        for (let y = 15; y < 59; y += 9) line('#696471', 3.5, [3, y], [61, y]);
        line('#251f28', 4, [15, 3], [24, 27], [23, 61]);
      } else if (style === 4) {
        line('#22374a', 8, [20, 4], [30, 20], [44, 4]);
        line('#ebe0c1', 2, [20, 5], [31, 19], [43, 5]);
        line('#233444', 3, [31, 21], [31, 58]);
        dot(44, 26, 4.4, '#dda44f'); dot(44, 26, 1.7, '#f8db9b');
        line('#263749', 7, [4, 54], [60, 54]); ctx.fillStyle = '#bd965f'; ctx.fillRect(26, 51, 10, 7);
      } else {
        line(style === 0 ? '#f1c8a0' : '#ead9b7', 5, [20, 4], [31, 22], [45, 4]);
        if (style === 1 || style === 2) {
          line('#704d35', 6, [15, 5], [20, 53]); line('#704d35', 6, [48, 5], [43, 53]);
          line('#deb781', 1.5, [20, 43], [43, 43]);
          for (const x of [21, 42]) { ctx.fillStyle = '#e8b153'; ctx.fillRect(x - 3, 29, 6, 6); }
        } else {
          line(style === 0 ? '#7b3a37' : '#394941', 3, [31, 21], [33, 59]);
          line('#efc397', 1.25, [43, 31], [53, 31], [52, 42], [44, 42], [43, 31]);
          for (const y of [31, 40, 49]) dot(36, y, 1.35, '#f4d9a8');
        }
      }
    });
  }
  colors.forEach((color, index) => tile(index + 12, color));
  extraColors.forEach(([index, color]) => tile(index, color));

  // New citizen face prints (looks 6..9 -> tiles 36..39).
  for (let extra = 0; extra < 4; extra++) {
    const faceIndex = 36 + extra;
    tile(faceIndex, colors[0], () => {
      const dark = '#30282a';
      for (const sign of [-1, 1]) {
        const eye = 32 + sign * 5.4;
        const brow = extra === 0 ? 20.5 : 19;
        line(dark, 1.25, [eye - 2.4, brow + sign * .45], [eye, brow - 1.1], [eye + 2.2, brow - sign * .4]);
        dot(eye, 28, 2.4, dark);
        dot(eye - .45, 27.2, .65, '#fff5da');
        if (extra === 1 || extra === 3) {
          dot(eye + sign * 2.2, 33.4, 1.15, '#e28878');
        }
      }
      if (extra === 2) {
        // Cozy reader round spectacles.
        ctx.strokeStyle = '#5a3e30'; ctx.lineWidth = 1.4;
        for (const cx of [26.6, 37.4]) {
          ctx.beginPath(); ctx.arc(cx, 28, 4.3, 0, Math.PI * 2); ctx.stroke();
        }
        line('#5a3e30', 1.3, [30.9, 28], [33.1, 28]);
      }
      ctx.beginPath();
      ctx.moveTo(27.2, 40.5);
      ctx.quadraticCurveTo(32, extra === 0 ? 45.5 : 49, 36.8, 40.2);
      ctx.lineWidth = 1.8; ctx.strokeStyle = dark; ctx.stroke();
    });
  }

  // New citizen outfit prints (looks 6..9 -> tiles 40..43).
  // Look 6: Headphones Developer (slate-indigo hoodie with drawstrings & pixel badge).
  tile(40, '#38455c', () => {
    line('#232d3f', 6, [19, 4], [32, 16], [45, 4]);
    line('#e6eef8', 1.8, [26, 15], [26, 33]);
    line('#e6eef8', 1.8, [38, 15], [38, 33]);
    ctx.fillStyle = '#52a8e8'; ctx.fillRect(42, 22, 8, 8);
    ctx.fillStyle = '#f2bf3c'; ctx.fillRect(44, 24, 4, 4);
    line('#2a3548', 2.2, [15, 44], [49, 44], [52, 58], [12, 58], [15, 44]);
  });
  // Look 7: Beret Artist (Breton striped cream/navy sweater + coral neckerchief).
  tile(41, '#f2e8d5', () => {
    for (let y = 14; y < 58; y += 8) line('#273b52', 3.4, [3, y], [61, y]);
    line('#cc5940', 6, [22, 6], [32, 18], [42, 6]);
    dot(32, 19, 3.6, '#b84230');
    line('#cc5940', 3.2, [32, 20], [36, 28]);
  });
  // Look 8: Scarf Traveler / Cozy Reader (oatmeal cardigan + cream knit placket + mustard scarf tail).
  tile(42, '#b88c5c', () => {
    ctx.fillStyle = '#efe3cc'; ctx.fillRect(25, 6, 14, 54);
    line('#8f6840', 2.2, [25, 6], [25, 60]);
    line('#8f6840', 2.2, [39, 6], [39, 60]);
    for (const y of [24, 35, 46]) dot(32, y, 1.8, '#6e4d30');
    ctx.fillStyle = '#d4a238'; ctx.fillRect(18, 6, 9, 34);
    line('#f5deb0', 1.5, [19, 14], [26, 14]);
    line('#f5deb0', 1.5, [19, 26], [26, 26]);
    line('#f5deb0', 1.5, [19, 36], [26, 36]);
  });
  // Look 9: Town Postman (postal-teal jacket + brass buttons + diagonal brown satchel strap).
  tile(43, '#2c7a7b', () => {
    line('#1e5658', 7, [20, 4], [32, 19], [44, 4]);
    line('#f0e5cc', 2, [22, 5], [32, 18], [42, 5]);
    line('#1f4d4f', 2.4, [32, 19], [32, 58]);
    for (const y of [26, 36, 46]) dot(36, y, 1.9, '#e5b34b');
    ctx.fillStyle = '#e5b34b'; ctx.fillRect(42, 23, 8, 5);
    line('#6b442a', 5.2, [14, 4], [49, 58]);
    line('#c99a56', 1.6, [30, 29], [35, 36]);
  });

  tile(ink.map, '#efe0ba', () => {
    line('#b3ab81', 2, [22, 4], [22, 60]); line('#b3ab81', 2, [42, 4], [42, 60]);
    line('#719895', 6, [7, 43], [24, 37], [29, 29], [37, 27], [54, 9]);
    line('#a66641', 2, [9, 23], [26, 24], [39, 43], [54, 47]); dot(39, 44, 4, '#b14e3d');
  });
  texture.update(); texture.anisotropicFilteringLevel = 2;
  const material = new PBRMaterial('minifig-moulded-plastic', scene);
  material.albedoTexture = texture; material.metallic = 0; material.roughness = .31;
  material.clearCoat.isEnabled = true; material.clearCoat.intensity = .3; material.clearCoat.roughness = .2;
  materials.set(scene, material);
  return material;
}
