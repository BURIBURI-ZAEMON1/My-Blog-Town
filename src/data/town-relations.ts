import type { TownPostSummary } from '../scene/brick-town/types';

export type TownTourRoute = {
  id: string;
  label: string;
  description: string;
  postIds: readonly string[];
};

const buildingKeyOf = (post: TownPostSummary) => (post.series ? `series:${post.series}` : `post:${post.id}`);

/**
 * Dynamically builds up to 3 thematic tour routes from the site's largest
 * categories that span at least 2 distinct buildings in the town.
 */
export function buildAutoTourRoutes(posts: readonly TownPostSummary[], maxRoutes = 3): TownTourRoute[] {
  if (posts.length < 2) return [];
  const byCategory = new Map<string, TownPostSummary[]>();
  for (const post of posts) {
    const cat = post.category?.trim();
    if (!cat) continue;
    const list = byCategory.get(cat) ?? [];
    list.push(post);
    byCategory.set(cat, list);
  }

  return [...byCategory.entries()]
    .map(([category, items]) => {
      const sorted = [...items].sort((a, b) => +new Date(a.date) - +new Date(b.date));
      const distinctBuildings = new Set(sorted.map(buildingKeyOf)).size;
      return { category, sorted, distinctBuildings };
    })
    .filter((entry) => entry.distinctBuildings >= 2)
    .sort((a, b) => b.distinctBuildings - a.distinctBuildings || b.sorted.length - a.sorted.length)
    .slice(0, maxRoutes)
    .map(({ category, sorted }) => {
      // Pick up to 8 stops prioritizing distinct buildings so the golden tour arc
      // travels cleanly across the town.
      const picked: string[] = [];
      const seenBuildings = new Set<string>();
      for (const post of sorted) {
        if (picked.length >= 8) break;
        const key = buildingKeyOf(post);
        if (seenBuildings.has(key)) continue;
        seenBuildings.add(key);
        picked.push(post.id);
      }
      return {
        id: `tour:${category}`,
        label: `${category}线`,
        description: `按时间串联「${category}」分类的 ${picked.length} 处建筑`,
        postIds: picked,
      };
    });
}

/**
 * Computes related posts for 3D knowledge light-trail arcs using shared tags
 * and category, preferring posts in distinct buildings so arcs span across roofs.
 */
export function getRelatedPostIds(
  postId: string,
  posts: readonly TownPostSummary[],
  limit = 4,
): string[] {
  if (limit <= 0 || !posts.length) return [];
  const source = posts.find((post) => post.id === postId);
  if (!source) return [];

  const sourceBuilding = buildingKeyOf(source);
  const sourceTags = new Set((source.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean));

  const scored = posts
    .filter((candidate) => candidate.id !== postId)
    .map((candidate) => {
      const sameBuilding = buildingKeyOf(candidate) === sourceBuilding;
      let score = 0;

      for (const tag of candidate.tags ?? []) {
        if (sourceTags.has(tag.trim().toLowerCase())) score += 2.6;
      }
      if (candidate.category && candidate.category === source.category) {
        score += 1.4;
      }

      if (!sameBuilding && score > 0) score += 3.0;
      else if (sameBuilding) score -= 2.2;

      return {
        candidate,
        sameBuilding,
        buildingKey: buildingKeyOf(candidate),
        score,
      };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) =>
      b.score - a.score
      || Number(a.sameBuilding) - Number(b.sameBuilding)
      || (b.candidate.wordCount ?? 0) - (a.candidate.wordCount ?? 0)
      || b.candidate.date.localeCompare(a.candidate.date),
    );

  const picked: string[] = [];
  const usedBuildings = new Set<string>([sourceBuilding]);
  for (const entry of scored) {
    if (picked.length >= limit) break;
    if (usedBuildings.has(entry.buildingKey)) continue;
    usedBuildings.add(entry.buildingKey);
    picked.push(entry.candidate.id);
  }
  if (picked.length < limit) {
    const pickedSet = new Set(picked);
    for (const entry of scored) {
      if (picked.length >= limit) break;
      if (pickedSet.has(entry.candidate.id)) continue;
      pickedSet.add(entry.candidate.id);
      picked.push(entry.candidate.id);
    }
  }
  return picked;
}
