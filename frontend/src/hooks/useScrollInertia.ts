import { useEffect, useRef, useState } from 'react';

interface UseScrollInertiaOptions {
  threshold?: number;
  initialVisible?: boolean;
}

/**
 * Tracks viewport visibility bidirectionally (scrolling down and up) so
 * elements glide back into view when re-entering with zero oscillation.
 */
export function useScrollInertia<T extends HTMLElement = HTMLDivElement>({
  threshold = 0.12,
  initialVisible = false,
}: UseScrollInertiaOptions = {}) {
  const ref = useRef<T | null>(null);
  const [isVisible, setIsVisible] = useState<boolean>(() => {
    if (initialVisible) return true;
    if (typeof window === 'undefined') return true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    if (typeof IntersectionObserver === 'undefined') return true;
    return false;
  });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      setIsVisible(true);
      return;
    }

    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.9 && rect.bottom > window.innerHeight * 0.1) {
      setIsVisible(true);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            entry.isIntersecting &&
            (entry.intersectionRatio >= threshold || entry.intersectionRect.height >= 96)
          ) {
            setIsVisible(true);
          } else if (!entry.isIntersecting) {
            setIsVisible(false);
          }
        }
      },
      {
        threshold: [0, threshold],
        rootMargin: '0px 0px -3% 0px',
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, isVisible };
}
