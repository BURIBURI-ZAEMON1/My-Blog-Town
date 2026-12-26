import type { APIRoute } from 'astro';
import { getSiteData } from '../../lib/site-data';

export const GET: APIRoute = async () => {
  const { layout } = await getSiteData();
  return new Response(JSON.stringify(layout), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
