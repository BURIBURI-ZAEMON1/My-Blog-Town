import type { TownPostSummary } from '../scene/brick-town/types';

/**
 * Optional per-article custom citizen chatter overrides keyed by `townId`.
 * Any article not listed here automatically uses the zero-maintenance
 * template in `chatterForPost`.
 */
export const customPostChatter: Record<string, string> = {};

const FALLBACK_TEMPLATES = [
  (topic: string) => `刚读完「${topic}」，很有收获！`,
  (topic: string) => `关于「${topic}」，这里写得很清楚～`,
  (topic: string) => `路过「${topic}」这栋楼，进去看看？`,
  (topic: string) => `镇上都在聊「${topic}」呢！`,
];

const clampText = (value: string, maxChars: number) =>
  value.length > maxChars ? `${value.slice(0, maxChars - 1)}…` : value;

export function chatterForPost(post: Pick<TownPostSummary, 'id' | 'title' | 'category' | 'tags'>): string {
  const exact = customPostChatter[post.id];
  if (exact) return exact;
  const hash = [...post.id].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rawTitle = post.title.trim();
  const topic = rawTitle.length <= 12
    ? rawTitle
    : (post.tags?.[0]?.trim() || post.category?.trim() || rawTitle.slice(0, 10));
  const template = FALLBACK_TEMPLATES[hash % FALLBACK_TEMPLATES.length];
  return clampText(template(clampText(topic, 12)), 24);
}

export const CHAT_DUETS: readonly (readonly [string, string])[] = [
  ['今天小镇风好舒服～', '嗯，适合翻翻新笔记！'],
  ['你去过广场那座石碑了吗？', '去啦，字数和足迹都在上面！'],
  ['河边桥上风景真不错～', '傍晚亮灯的时候最好看！'],
  ['刚路过友邻村落！', '那边每栋小屋都各有特色呢～'],
  ['风车转得好悠闲呀', '听说是小镇最古老的地标呢'],
  ['你点开过哪栋高楼？', '系列文章会越盖越高哦！'],
];

export const POKE_LINES: readonly string[] = [
  '诶？你在戳我吗？',
  '欢迎来积木小镇逛逛～',
  '河边吹来的风真舒服呀！',
  '今天也是认真生活的一天～',
  '听说风车旁边立了镇志碑！',
  '你有没有见过夜里的萤火虫？',
];

export const HOP_LINES: readonly string[] = [
  '好痒好痒！别再戳啦哈哈！',
  '哇！被你戳得原地起跳了！',
  '饶了我吧，我还要去巡街呢！',
];

export const POSTMAN_LINES: readonly string[] = [
  '友邻村落的新信送达啦～',
  '今天也要把明信片准时送到！',
  '寄往友邻小屋的邮件，出发！',
];

export const GUARD_CHASE_LINE = '!';

export const THIEF_ESCAPE_LINES: readonly string[] = [
  '糟糕，被巡逻守卫发现了！',
  '溜了溜了，今晚先撤！',
];
