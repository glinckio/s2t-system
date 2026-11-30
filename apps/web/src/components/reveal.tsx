'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';

/**
 * Holds the entrance animations of its content (poster-rise, stagger...) until the block
 * scrolls into view, so sections below the fold still animate when the visitor gets there.
 */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return setVisible(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -15% 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} data-reveal={visible ? 'on' : 'off'} className={className}>
      {children}
    </div>
  );
}
