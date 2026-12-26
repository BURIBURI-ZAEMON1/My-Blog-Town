import type { APIRoute } from 'astro';
import sharp, { type OverlayOptions } from 'sharp';
import { siteConfig } from '../../../config/site';
import { createRoundedImage, renderTextLayer, resolvePublicAsset, truncateText } from '../../../lib/og-shared';
import { getSiteData } from '../../../lib/site-data';
import type { TownPostSummary } from '../../../scene/brick-town/types';

const WIDTH = 1200;
const HEIGHT = 630;

const formatDate = (isoDate: string) => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate.slice(0, 10);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

function buildPostBackdropSvg(hasCover: boolean, pillWidth: number) {
  const clampedPill = Math.min(Math.max(pillWidth, 120), 460);
  const dividerEnd = hasCover ? 652 : 1128;

  return Buffer.from(`<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1220"/>
      <stop offset="55%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#172542"/>
    </linearGradient>
    <radialGradient id="glowTopLeft" cx="14%" cy="16%" r="44%">
      <stop offset="0%" stop-color="#2563eb" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#2563eb" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowRight" cx="82%" cy="52%" r="42%">
      <stop offset="0%" stop-color="#60a5fa" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="#60a5fa" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="topBar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#2563eb"/>
      <stop offset="55%" stop-color="#60a5fa"/>
      <stop offset="100%" stop-color="#93c5fd" stop-opacity="0.35"/>
    </linearGradient>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#94a3b8" stroke-opacity="0.065" stroke-width="1"/>
    </pattern>
  </defs>

  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#grid)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glowTopLeft)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glowRight)"/>
  <rect x="0" y="0" width="${WIDTH}" height="6" fill="url(#topBar)"/>
  <rect x="20" y="20" width="${WIDTH - 40}" height="${HEIGHT - 40}" rx="22" fill="none" stroke="#94a3b8" stroke-opacity="0.18" stroke-width="1.5"/>

  <!-- Brand logo subtle ring -->
  <circle cx="88" cy="82" r="26" fill="#1e293b" stroke="#60a5fa" stroke-opacity="0.45" stroke-width="1.5"/>

  <!-- Category pill -->
  <rect x="64" y="138" width="${clampedPill}" height="36" rx="18" fill="#2563eb" fill-opacity="0.22" stroke="#60a5fa" stroke-opacity="0.52" stroke-width="1.2"/>
  <circle cx="84" cy="156" r="4.5" fill="#60a5fa"/>

  <!-- Bottom metadata divider -->
  <line x1="64" y1="506" x2="${dividerEnd}" y2="506" stroke="#94a3b8" stroke-opacity="0.22" stroke-width="1"/>

  ${hasCover ? `
  <!-- Cover frame halo -->
  <rect x="692" y="64" width="444" height="502" rx="28" fill="#0b1220" fill-opacity="0.55" stroke="#60a5fa" stroke-opacity="0.26" stroke-width="1.5"/>
  ` : `
  <!-- Fallback geometric town card when post has no cover -->
  <rect x="780" y="96" width="356" height="438" rx="26" fill="#1e293b" fill-opacity="0.48" stroke="#60a5fa" stroke-opacity="0.24" stroke-width="1.5"/>
  <circle cx="958" cy="315" r="112" fill="#2563eb" fill-opacity="0.14" stroke="#93c5fd" stroke-opacity="0.3" stroke-width="1.5"/>
  `}
</svg>`);
}

function buildCoverFrameOverlay(width: number, height: number, radius: number) {
  return Buffer.from(`<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="scrim" x1="0%" y1="58%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0b1220" stop-opacity="0"/>
      <stop offset="100%" stop-color="#0b1220" stop-opacity="0.48"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${width}" height="${height}" rx="${radius}" ry="${radius}" fill="url(#scrim)"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${radius}" ry="${radius}" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2"/>
</svg>`);
}

async function generatePostOgPng(post: TownPostSummary): Promise<Uint8Array> {
  const coverPath = resolvePublicAsset(post.cover);
  const logoPath = resolvePublicAsset(siteConfig.logo) ?? resolvePublicAsset('/icon-192.png');
  const hasCover = Boolean(coverPath);
  const contentWidth = hasCover ? 588 : 668;
  const host = new URL(siteConfig.siteUrl).host;

  const badgeText = post.series
    ? `${post.category}  ·  ${truncateText(post.series, 14)}`
    : post.category;

  const titleLen = [...post.title].length;
  const titleSizePt = titleLen <= 14 ? 38 : titleLen <= 24 ? 33 : 28;
  const displayTitle = truncateText(post.title, 48);
  const displayDesc = truncateText(post.description, 68);
  const statsText = `${formatDate(post.date)}  ·  ${post.wordCount.toLocaleString('en-US')} 字  ·  约 ${post.readingTime} 分钟阅读`;
  const plotText = `TOWN PLOT  ·  ${post.id}`;

  const [
    brandTitle,
    brandHost,
    categoryLayer,
    titleLayer,
    descLayer,
    statsLayer,
    plotLayer,
  ] = await Promise.all([
    renderTextLayer({
      text: siteConfig.title.toUpperCase(),
      weight: 'Bold',
      sizePt: 13.5,
      color: '#f8fafc',
      width: 360,
      letterSpacing: 1.0,
    }),
    renderTextLayer({
      text: host,
      weight: 'Regular',
      sizePt: 11.5,
      color: '#93c5fd',
      width: 360,
    }),
    renderTextLayer({
      text: badgeText,
      weight: 'Bold',
      sizePt: 12.5,
      color: '#dbeafe',
      width: 410,
      maxHeight: 28,
    }),
    renderTextLayer({
      text: displayTitle,
      weight: 'Bold',
      sizePt: titleSizePt,
      color: '#ffffff',
      width: contentWidth,
      maxHeight: 204,
    }),
    renderTextLayer({
      text: displayDesc,
      weight: 'Regular',
      sizePt: 15.5,
      color: '#cbd5e1',
      width: contentWidth,
      maxHeight: 74,
    }),
    renderTextLayer({
      text: statsText,
      weight: 'Bold',
      sizePt: 13.5,
      color: '#e2e8f0',
      width: contentWidth,
      maxHeight: 32,
    }),
    renderTextLayer({
      text: plotText,
      weight: 'Regular',
      sizePt: 11.5,
      color: '#64748b',
      width: contentWidth,
      maxHeight: 26,
      letterSpacing: 0.6,
    }),
  ]);

  const pillWidth = categoryLayer.width + 52;
  const titleTop = 196;
  const descTop = Math.min(titleTop + titleLayer.height + 20, 418);
  const availableDescHeight = Math.max(0, 492 - descTop);

  const composites: OverlayOptions[] = [];
  if (!brandTitle.empty) composites.push({ input: brandTitle.buffer, left: 128, top: 61 });
  if (!brandHost.empty) composites.push({ input: brandHost.buffer, left: 128, top: 84 });
  if (!categoryLayer.empty) composites.push({ input: categoryLayer.buffer, left: 98, top: 145 });
  if (!titleLayer.empty) composites.push({ input: titleLayer.buffer, left: 64, top: titleTop });
  if (!statsLayer.empty) composites.push({ input: statsLayer.buffer, left: 64, top: 523 });
  if (!plotLayer.empty) composites.push({ input: plotLayer.buffer, left: 64, top: 556 });

  if (!descLayer.empty && availableDescHeight >= 24) {
    const descInput = descLayer.height > availableDescHeight
      ? await sharp(descLayer.buffer)
          .extract({ left: 0, top: 0, width: descLayer.width, height: availableDescHeight })
          .png()
          .toBuffer()
      : descLayer.buffer;
    composites.push({ input: descInput, left: 64, top: descTop });
  }

  if (logoPath) {
    const smallLogo = await createRoundedImage(logoPath, 44, 44, 22);
    composites.push({ input: smallLogo, left: 66, top: 60 });
  }

  if (coverPath) {
    const coverCard = await createRoundedImage(coverPath, 428, 486, 22);
    const framedCover = await sharp(coverCard)
      .composite([{ input: buildCoverFrameOverlay(428, 486, 22) }])
      .png()
      .toBuffer();
    composites.push({ input: framedCover, left: 700, top: 72 });
  } else if (logoPath) {
    const fallbackLogo = await createRoundedImage(logoPath, 176, 176, 88);
    composites.push({ input: fallbackLogo, left: 870, top: 227 });
  }

  const output = await sharp(buildPostBackdropSvg(hasCover, pillWidth))
    .composite(composites)
    .png({ compressionLevel: 9, palette: true, quality: 86, effort: 8 })
    .toBuffer();

  return new Uint8Array(output);
}

export async function getStaticPaths() {
  const { posts } = await getSiteData();
  return posts.map((post) => ({
    params: { id: post.id },
    props: { post },
  }));
}

export const GET: APIRoute = async ({ props }) => {
  const post = (props as { post: TownPostSummary }).post;
  const png = await generatePostOgPng(post);
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
