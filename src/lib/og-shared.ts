import { existsSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { inflateSync } from 'node:zlib';
import sharp from 'sharp';

export type OgFontWeight = 'Bold' | 'Regular';

export interface RenderedTextLayer {
  buffer: Buffer;
  width: number;
  height: number;
  empty: boolean;
}

export const escapePango = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export const truncateText = (value: string, maxChars: number) => {
  const clean = value.replace(/\s+/g, ' ').trim();
  const chars = [...clean];
  return chars.length > maxChars ? `${chars.slice(0, maxChars - 1).join('')}…` : clean;
};

const fontPathCache = new Map<OgFontWeight, string>();
const fontBuildLock = new Set<OgFontWeight>();

export function ensureBundledFont(weight: OgFontWeight): string {
  const cached = fontPathCache.get(weight);
  if (cached && existsSync(cached)) return cached;

  const woffPath = resolve(
    `node_modules/@ibm/plex-sans-sc/fonts/complete/woff/hinted/IBMPlexSansSC-${weight}.woff`,
  );
  const woffBuf = readFileSync(woffPath);
  if (woffBuf.toString('ascii', 0, 4) !== 'wOFF') {
    throw new Error(`Invalid WOFF1 header in ${woffPath}`);
  }

  const flavor = woffBuf.readUInt32BE(4);
  const numTables = woffBuf.readUInt16BE(12);
  const totalSfntSize = woffBuf.readUInt32BE(16);
  const ext = flavor === 0x4f54544f ? '.otf' : '.ttf';
  const targetPath = join(tmpdir(), `blog-town-og-IBMPlexSansSC-${weight}${ext}`);

  const isValidTarget = () => {
    try {
      const size = statSync(targetPath).size;
      return size === totalSfntSize && size > 0;
    } catch {
      return false;
    }
  };

  if (isValidTarget()) {
    fontPathCache.set(weight, targetPath);
    return targetPath;
  }

  if (fontBuildLock.has(weight) && isValidTarget()) {
    fontPathCache.set(weight, targetPath);
    return targetPath;
  }

  fontBuildLock.add(weight);
  const tempPath = `${targetPath}.${process.pid}.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 8)}.tmp`;

  try {
    const entries: { tag: Buffer; offset: number; compLength: number; origLength: number; origChecksum: number }[] = [];
    let pos = 44;
    for (let i = 0; i < numTables; i += 1) {
      entries.push({
        tag: woffBuf.subarray(pos, pos + 4),
        offset: woffBuf.readUInt32BE(pos + 4),
        compLength: woffBuf.readUInt32BE(pos + 8),
        origLength: woffBuf.readUInt32BE(pos + 12),
        origChecksum: woffBuf.readUInt32BE(pos + 16),
      });
      pos += 20;
    }

    let searchRange = 1;
    let entrySelector = 0;
    while (searchRange * 2 <= numTables) {
      searchRange *= 2;
      entrySelector += 1;
    }
    searchRange *= 16;
    const rangeShift = numTables * 16 - searchRange;

    const sfnt = Buffer.alloc(totalSfntSize);
    sfnt.writeUInt32BE(flavor, 0);
    sfnt.writeUInt16BE(numTables, 4);
    sfnt.writeUInt16BE(searchRange, 6);
    sfnt.writeUInt16BE(entrySelector, 8);
    sfnt.writeUInt16BE(rangeShift, 10);

    let dataOffset = 12 + numTables * 16;
    let dirOffset = 12;
    for (const entry of entries) {
      const raw = entry.compLength < entry.origLength
        ? inflateSync(woffBuf.subarray(entry.offset, entry.offset + entry.compLength))
        : woffBuf.subarray(entry.offset, entry.offset + entry.origLength);
      entry.tag.copy(sfnt, dirOffset);
      sfnt.writeUInt32BE(entry.origChecksum, dirOffset + 4);
      sfnt.writeUInt32BE(dataOffset, dirOffset + 8);
      sfnt.writeUInt32BE(entry.origLength, dirOffset + 12);
      dirOffset += 16;

      raw.copy(sfnt, dataOffset);
      dataOffset += (entry.origLength + 3) & ~3;
    }

    writeFileSync(tempPath, sfnt);
    try {
      renameSync(tempPath, targetPath);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | undefined)?.code;
      if ((code === 'EEXIST' || code === 'EPERM' || code === 'EACCES') && isValidTarget()) {
        // Another worker atomically placed the identical font file.
      } else if (isValidTarget()) {
        // Target already exists and matches expected byte length.
      } else {
        throw error;
      }
    }

    fontPathCache.set(weight, targetPath);
    return targetPath;
  } finally {
    fontBuildLock.delete(weight);
    if (existsSync(tempPath)) {
      try {
        unlinkSync(tempPath);
      } catch {
        // Ignore cleanup failures if already moved or removed.
      }
    }
  }
}

export function resolvePublicAsset(assetUrl?: string): string | undefined {
  if (!assetUrl) return undefined;
  const cleanPath = assetUrl.split(/[?#]/, 1)[0];
  let decoded: string;
  try {
    decoded = decodeURIComponent(cleanPath);
  } catch {
    return undefined;
  }
  const publicDir = resolve('public');
  const candidate = resolve(publicDir, decoded.replace(/^\/+/, ''));
  const insidePublic = candidate === publicDir || candidate.startsWith(`${publicDir}${sep}`);
  if (!insidePublic || !existsSync(candidate)) return undefined;
  try {
    if (!statSync(candidate).isFile()) return undefined;
  } catch {
    return undefined;
  }
  return candidate;
}

let emptyPixelPng: Promise<Buffer> | undefined;

function getEmptyPixelPng(): Promise<Buffer> {
  emptyPixelPng ??= sharp({
    create: { width: 1, height: 1, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer()
    .catch((err) => {
      emptyPixelPng = undefined;
      throw err;
    });
  return emptyPixelPng;
}

export async function renderTextLayer(options: {
  text: string;
  weight: OgFontWeight;
  sizePt: number;
  color: string;
  width: number;
  maxHeight?: number;
  align?: 'left' | 'centre' | 'right';
  letterSpacing?: number;
}): Promise<RenderedTextLayer> {
  const trimmed = options.text.trim();
  if (!trimmed) {
    return { buffer: await getEmptyPixelPng(), width: 1, height: 1, empty: true };
  }

  const fontfile = ensureBundledFont(options.weight);
  const fontName = options.weight === 'Bold' ? 'IBM Plex Sans SC Bold' : 'IBM Plex Sans SC';
  const spacingAttr = options.letterSpacing ? ` letter_spacing="${Math.round(options.letterSpacing * 1024)}"` : '';
  const markup = `<span foreground="${options.color}"${spacingAttr}>${escapePango(trimmed)}</span>`;
  const rawBuf = await sharp({
    text: {
      text: markup,
      font: `${fontName} ${options.sizePt}`,
      fontfile,
      rgba: true,
      width: options.width,
      dpi: 96,
      align: options.align ?? 'left',
      wrap: 'word-char',
    },
  })
    .png()
    .toBuffer();

  const meta = await sharp(rawBuf).metadata();
  const w = meta.width ?? 1;
  const h = meta.height ?? 1;

  if (options.maxHeight && h > options.maxHeight) {
    const cropped = await sharp(rawBuf)
      .extract({ left: 0, top: 0, width: w, height: options.maxHeight })
      .png()
      .toBuffer();
    return { buffer: cropped, width: w, height: options.maxHeight, empty: false };
  }
  return { buffer: rawBuf, width: w, height: h, empty: false };
}

export async function createRoundedImage(filePath: string, width: number, height: number, radius: number) {
  const mask = Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${width}" height="${height}" rx="${radius}" ry="${radius}" fill="#ffffff"/></svg>`,
  );
  return sharp(filePath)
    .resize(width, height, { fit: 'cover', position: 'centre' })
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}
