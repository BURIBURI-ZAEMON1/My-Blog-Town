import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatterBubbleItem } from '../scene/brick-town/types';

export type TownChatterBubblesProps = {
  items: readonly ChatterBubbleItem[];
  onOpenPost?: (postId: string) => void;
};

type HostSize = { width: number; height: number };

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const EDGE_MARGIN_X = 24;
const TOP_SAFE_MARGIN = 64;
const BOTTOM_SAFE_MARGIN = 48;

export default function TownChatterBubbles({ items, onOpenPost }: TownChatterBubblesProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<HostSize>({ width: 0, height: 0 });

  useIsomorphicLayoutEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    const sync = () => {
      const rect = node.getBoundingClientRect();
      const nextWidth = Math.round(rect.width);
      const nextHeight = Math.round(rect.height);
      setSize((current) =>
        current.width === nextWidth && current.height === nextHeight
          ? current
          : { width: nextWidth, height: nextHeight },
      );
    };
    sync();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : undefined;
    observer?.observe(node);
    window.addEventListener('resize', sync);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, []);

  const width = size.width || (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const height = size.height || (typeof window !== 'undefined' ? window.innerHeight - 64 : 720);

  return (
    <div ref={hostRef} className="town-chatter-layer" aria-hidden={items.length === 0 || undefined}>
      {items.map((item) => {
        if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) return null;
        const isCompactAlert = item.kind === 'alert' && item.text === '!';
        const isEscapeAlert = item.kind === 'alert' && !isCompactAlert;
        const minTop = isCompactAlert ? 36 : TOP_SAFE_MARGIN;
        const maxBottom = height - (isCompactAlert ? 32 : BOTTOM_SAFE_MARGIN);

        if (item.x < EDGE_MARGIN_X || item.x > width - EDGE_MARGIN_X || item.y < minTop || item.y > maxBottom) {
          return null;
        }

        const halfMaxWidth = isCompactAlert ? 20 : 112;
        const clampedX = Math.max(halfMaxWidth + 10, Math.min(width - halfMaxWidth - 10, item.x));
        const bubbleTop = Math.max(minTop, item.y - 10);
        const caretShift = Math.max(-44, Math.min(44, item.x - clampedX));
        const style = {
          left: `${Math.round(clampedX)}px`,
          top: `${Math.round(bubbleTop)}px`,
          '--chatter-caret-shift': `${Math.round(caretShift)}px`,
        } as React.CSSProperties;

        if (isCompactAlert) {
          return (
            <div key={item.id} className="town-chatter-bubble is-kind-alert-badge" style={style} aria-hidden="true">
              <span>!</span>
            </div>
          );
        }

        const kindClass = isEscapeAlert ? 'is-kind-escape' : `is-kind-${item.kind}`;
        const clickable = Boolean(item.postId && onOpenPost);
        if (clickable) {
          return (
            <button
              key={item.id}
              type="button"
              className={`town-chatter-bubble is-interactive ${kindClass}`}
              style={style}
              title={item.postTitle ? `前往阅读：${item.postTitle}` : '点击前往相关文章'}
              aria-label={item.postTitle ? `${item.text}，点击阅读「${item.postTitle}」` : item.text}
              onClick={(event) => {
                event.stopPropagation();
                onOpenPost?.(item.postId!);
              }}
            >
              <span className="town-chatter-text">{item.text}</span>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="town-chatter-arrow">
                <path d="M6 12h12M13 7l5 5-5 5" />
              </svg>
            </button>
          );
        }

        return (
          <div key={item.id} className={`town-chatter-bubble ${kindClass}`} style={style} aria-hidden="true">
            <span className="town-chatter-text">{item.text}</span>
          </div>
        );
      })}
    </div>
  );
}
