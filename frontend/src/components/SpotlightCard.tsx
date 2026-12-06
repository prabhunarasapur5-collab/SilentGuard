import React, { useCallback, useRef } from 'react';

interface SpotlightCardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'article' | 'section' | 'button';
  interactive?: boolean;
  pressable?: boolean;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  children: React.ReactNode;
}

/**
 * Obsidian elevated card with top-lit 1px hairline border and GPU-composited
 * cursor-tracking radial spotlight glow (respecting prefers-reduced-motion).
 */
export function SpotlightCard({
  as = 'div',
  interactive = true,
  pressable = false,
  className = '',
  onPointerMove,
  children,
  ...rest
}: SpotlightCardProps) {
  const containerRef = useRef<HTMLElement | null>(null);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      const el = containerRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--spotlight-x', `${event.clientX - rect.left}px`);
        el.style.setProperty('--spotlight-y', `${event.clientY - rect.top}px`);
      }
      onPointerMove?.(event);
    },
    [onPointerMove]
  );

  const baseClasses = [
    'group relative overflow-hidden rounded-xl sg-obsidian-card',
    interactive
      ? 'sg-card-interactive hover:-translate-y-0.5'
      : '',
    pressable ? 'active:scale-[0.98]' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const Tag = as as React.ElementType;

  return (
    <Tag
      ref={containerRef}
      onPointerMove={handlePointerMove}
      className={baseClasses}
      {...rest}
    >
      <div
        aria-hidden="true"
        className="sg-spotlight-glow pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100"
      />
      <div className="relative z-10 h-full w-full">{children}</div>
    </Tag>
  );
}
