import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';

/*
 * Floating pill navigation: the active tab stretches into a capsule with its label.
 * items: [{ to, end, icon, label, badge, also: [paths that also count as active] }]
 */
const FloatingNav = ({ items, className, activeClassName = 'bg-primary text-primary-foreground' }) => {
  const { pathname } = useLocation();
  const scroller = useRef(null);
  const tight = items.length > 4; // five or more tabs must still fit a phone

  /* Fade whichever edge has more tabs hidden behind it, so it reads as scrollable. */
  const [more, setMore] = useState({ left: false, right: false });
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  }, []);
  useEffect(() => {
    measure();
    const later = setTimeout(measure, 350); // after the capsule has stretched
    window.addEventListener('resize', measure);
    return () => { clearTimeout(later); window.removeEventListener('resize', measure); };
  }, [pathname, items.length, measure]);
  const mask = `linear-gradient(to right, ${more.left ? 'transparent, #000 2rem' : '#000, #000'}, ${more.right ? '#000 calc(100% - 2rem), transparent' : '#000, #000'})`;

  /* With many tabs the bar scrolls: keep the active one in view. */
  useEffect(() => {
    scroller.current?.querySelector('[aria-current="page"], [data-active="true"]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [pathname]);

  return (
    <nav data-bottom-nav
      className={cn('pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 max-[359px]:px-2', className)}
      style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
      <div className="pointer-events-auto w-full max-w-md rounded-full border border-white/10 bg-board p-2 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.45)]">
      <div ref={scroller} onScroll={measure} style={{ maskImage: mask, WebkitMaskImage: mask }}
        className="flex items-center justify-between gap-1 overflow-x-auto rounded-full [scrollbar-width:none]">
        {items.map(({ to, end, icon: Icon, label, badge, also }) => {
          const extra = also?.includes(pathname);
          return (
            <NavLink key={to} to={to} end={end} aria-label={label} data-active={extra || undefined}
              className={({ isActive }) => cn(
                'relative flex h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-full px-3 text-sm font-bold max-[359px]:min-w-11 max-[359px]:px-2.5',
                tight && 'max-sm:min-w-11 max-sm:px-2.5',
                'transition-all duration-300 ease-out motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white',
                isActive || extra ? cn('px-5 max-[359px]:px-3', tight && 'max-sm:px-3.5', activeClassName) : 'text-white/60 hover:text-white',
              )}>
              {({ isActive }) => (
                <>
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className={cn('overflow-hidden whitespace-nowrap transition-all duration-300 motion-reduce:transition-none',
                    isActive || extra ? 'max-w-[8rem] opacity-100' : '-ml-2 max-w-0 opacity-0')}>
                    {label}
                  </span>
                  {badge > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-board" />}
                </>
              )}
            </NavLink>
          );
        })}
      </div>
      </div>
    </nav>
  );
};

export default FloatingNav;
