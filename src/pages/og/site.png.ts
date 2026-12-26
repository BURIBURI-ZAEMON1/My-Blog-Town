import type { APIRoute } from 'astro';
import sharp, { type OverlayOptions } from 'sharp';
import { siteConfig } from '../../config/site';
import { createRoundedImage, renderTextLayer, resolvePublicAsset } from '../../lib/og-shared';
import { getSiteData } from '../../lib/site-data';

const WIDTH = 1200;
const HEIGHT = 630;

function buildSiteBackdropSvg() {
  return Buffer.from(`<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1220"/>
      <stop offset="52%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#172542"/>
    </linearGradient>
    <radialGradient id="glowLeft" cx="18%" cy="18%" r="48%">
      <stop offset="0%" stop-color="#2563eb" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#2563eb" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowRight" cx="82%" cy="54%" r="40%">
      <stop offset="0%" stop-color="#60a5fa" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="#60a5fa" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="topBar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#2563eb"/>
      <stop offset="55%" stop-color="#60a5fa"/>
      <stop offset="100%" stop-color="#93c5fd" stop-opacity="0.35"/>
    </linearGradient>
    <linearGradient id="panelBg" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#1e293b" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#0f172a" stop-opacity="0.9"/>
    </linearGradient>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#94a3b8" stroke-opacity="0.07" stroke-width="1"/>
    </pattern>
  </defs>

  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#grid)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glowLeft)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glowRight)"/>
  <rect x="0" y="0" width="${WIDTH}" height="6" fill="url(#topBar)"/>
  <rect x="20" y="20" width="${WIDTH - 40}" height="${HEIGHT - 40}" rx="22" fill="none" stroke="#94a3b8" stroke-opacity="0.18" stroke-width="1.5"/>

  <!-- Eyebrow pill container -->
  <rect x="72" y="84" width="388" height="38" rx="19" fill="#2563eb" fill-opacity="0.20" stroke="#60a5fa" stroke-opacity="0.48" stroke-width="1.2"/>
  <circle cx="94" cy="103" r="5" fill="#60a5fa"/>

  <!-- Left editorial accent bar & bottom divider -->
  <rect x="72" y="156" width="6" height="84" rx="3" fill="#3b82f6"/>
  <line x1="72" y1="504" x2="704" y2="504" stroke="#94a3b8" stroke-opacity="0.22" stroke-width="1"/>

  <!-- Right showcase medallion panel -->
  <rect x="760" y="86" width="368" height="458" rx="28" fill="url(#panelBg)" stroke="#60a5fa" stroke-opacity="0.28" stroke-width="1.5"/>
  <circle cx="944" cy="272" r="144" fill="none" stroke="#60a5fa" stroke-opacity="0.16" stroke-width="1.5" stroke-dasharray="6 8"/>
  <circle cx="944" cy="272" r="118" fill="#2563eb" fill-opacity="0.14" stroke="#93c5fd" stroke-opacity="0.34" stroke-width="1.5"/>
</svg>`);
}

let cachedSiteCard: Promise<Uint8Array> | undefined;

async function generateSiteOgPng(): Promise<Uint8Array> {
  const { posts } = await getSiteData();
  const totalWords = posts.reduce((sum, post) => sum + post.wordCount, 0);
  const host = new URL(siteConfig.siteUrl).host;

  const [
    eyebrow,
    titleLayer,
    taglineLayer,
    descLayer,
    statsLayer,
    hostLayer,
    cardBadgeLayer,
  ] = await Promise.all([
    renderTextLayer({
      text: 'INTERACTIVE 3D BRICK TOWN · BLOG',
      weight: 'Bold',
      sizePt: 11.5,
      color: '#bfdbfe',
      width: 350,
      letterSpacing: 1.2,
    }),
    renderTextLayer({
      text: siteConfig.title,
      weight: 'Bold',
      sizePt: 46,
      color: '#f8fafc',
      width: 610,
      maxHeight: 110,
    }),
    renderTextLayer({
      text: siteConfig.tagline,
      weight: 'Bold',
      sizePt: 20,
      color: '#60a5fa',
      width: 600,
      maxHeight: 46,
    }),
    renderTextLayer({
      text: siteConfig.description,
      weight: 'Regular',
      sizePt: 18,
      color: '#cbd5e1',
      width: 610,
      maxHeight: 110,
    }),
    renderTextLayer({
      text: `${posts.length} 篇文章  ·  ${totalWords.toLocaleString('en-US')} 字`,
      weight: 'Bold',
      sizePt: 14,
      color: '#e2e8f0',
      width: 400,
    }),
    renderTextLayer({
      text: host.toUpperCase(),
      weight: 'Bold',
      sizePt: 12,
      color: '#93c5fd',
      width: 300,
      align: 'right',
      letterSpacing: 0.8,
    }),
    renderTextLayer({
      text: `${siteConfig.profile.name.toUpperCase()}  ·  TOWN ARCHIVE`,
      weight: 'Bold',
      sizePt: 12,
      color: '#94a3b8',
      width: 310,
      align: 'centre',
      letterSpacing: 1.4,
    }),
  ]);

  const logoPath = resolvePublicAsset(siteConfig.logo) ?? resolvePublicAsset('/icon-192.png');
  const composites: OverlayOptions[] = [];
  if (!eyebrow.empty) composites.push({ input: eyebrow.buffer, left: 109, top: 94 });
  if (!titleLayer.empty) composites.push({ input: titleLayer.buffer, left: 96, top: 156 });
  if (!taglineLayer.empty) composites.push({ input: taglineLayer.buffer, left: 96, top: 244 });
  if (!descLayer.empty) composites.push({ input: descLayer.buffer, left: 72, top: 320 });
  if (!statsLayer.empty) composites.push({ input: statsLayer.buffer, left: 72, top: 530 });
  if (!hostLayer.empty) composites.push({ input: hostLayer.buffer, left: Math.round(704 - hostLayer.width), top: 533 });
  if (!cardBadgeLayer.empty) {
    composites.push({ input: cardBadgeLayer.buffer, left: Math.round(944 - cardBadgeLayer.width / 2), top: 472 });
  }

  if (logoPath) {
    const emblem = await createRoundedImage(logoPath, 204, 204, 102);
    composites.push({ input: emblem, left: 842, top: 170 });
  }

  const output = await sharp(buildSiteBackdropSvg())
    .composite(composites)
    .png({ compressionLevel: 9, palette: true, quality: 86, effort: 8 })
    .toBuffer();

  return new Uint8Array(output);
}

export const GET: APIRoute = async () => {
  cachedSiteCard ??= generateSiteOgPng().catch((err) => {
    cachedSiteCard = undefined;
    throw err;
  });
  const png = await cachedSiteCard;
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
