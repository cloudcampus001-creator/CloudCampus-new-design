import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Gives a container the exact height that is really visible on screen:
 * visible viewport height - the container's distance from the top of the page
 * - the fixed bottom nav (phones), so nothing (like a chat composer) is cut off.
 *
 * Usage:
 *   const [boxRef, boxHeight] = useFillHeight();
 *   <div ref={boxRef} style={{ height: boxHeight ?? undefined }} className="min-h-[420px] overflow-hidden">...</div>
 */
export default function useFillHeight(extraBottom = 0) {
  const ref = useRef(null);
  const [height, setHeight] = useState(null);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);

    const measure = () => {
      const el = ref.current;
      if (!el) return;
      const viewport = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const bar = document.querySelector('[data-bottom-nav], nav.fixed.bottom-0');
      const barHeight = bar && getComputedStyle(bar).display !== 'none' ? bar.offsetHeight : 0;
      setHeight(Math.max(320, Math.floor(viewport - top - barHeight - extraBottom)));
    };

    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', measure);
    };
  }, [extraBottom]);

  // The chat scrolls inside itself, so lock the page behind it while it is open.
  useEffect(() => {
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, []);

  return [ref, height];
}
