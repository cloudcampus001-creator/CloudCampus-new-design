import React from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/* Shared building blocks for the CloudCampus redesign.
   Tones use the theme tokens: sun, info, ok, bad, ink-soft (see tailwind.config.js). */
export const TONES = {
  primary: { tile: 'bg-primary/10 text-primary', chip: 'bg-primary/10 text-primary' },
  sun: { tile: 'bg-sun-soft text-sun-ink', chip: 'bg-sun-soft text-sun-ink' },
  bad: { tile: 'bg-bad-soft text-bad', chip: 'bg-bad-soft text-bad' },
  info: { tile: 'bg-info-soft text-info', chip: 'bg-info-soft text-info' },
  ok: { tile: 'bg-ok-soft text-ok', chip: 'bg-ok-soft text-ok' },
  ink: { tile: 'bg-ink-soft text-foreground', chip: 'bg-ink-soft text-foreground' },
};

export function PageHeader({ title, subtitle, action, className }) {
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold leading-tight tracking-tight lg:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Chip({ tone = 'primary', children, className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold',
        (TONES[tone] || TONES.primary).chip,
        className
      )}
    >
      {children}
    </span>
  );
}

export function Segmented({ options, value, onChange, className }) {
  return (
    <div className={cn('flex gap-1 overflow-x-auto rounded-2xl bg-muted p-1', className)} role="group">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'min-h-[40px] flex-1 whitespace-nowrap rounded-xl px-3 text-sm transition-colors duration-fast ease-page',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              on ? 'bg-card font-bold text-foreground shadow-sm' : 'font-medium text-muted-foreground hover:text-foreground'
            )}
          >
            {o.label}
            {o.count != null && <span className="ml-1.5 text-xs opacity-70">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function ListCard({ title, action, children, className }) {
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-border bg-card shadow-sm', className)}>
      {(title || action) && (
        <div className="flex items-center justify-between px-4 pb-1.5 pt-3.5">
          {title && <h2 className="font-display text-base font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export function ListRow({ icon: Icon, tone = 'primary', title, subtitle, meta, right, unread, onClick, className }) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left first:border-t-0',
        onClick &&
          'transition-colors duration-fast hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        className
      )}
    >
      {Icon && (
        <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', (TONES[tone] || TONES.primary).tile)}>
          <Icon className="h-5 w-5" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate', unread ? 'font-bold' : 'font-semibold')}>{title}</span>
        {subtitle && <span className="block truncate text-sm text-muted-foreground">{subtitle}</span>}
      </span>
      {meta && <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>}
      {unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
      {right}
      {onClick && !right && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
    </Comp>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
      {Icon && (
        <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Icon className="h-6 w-6" />
        </span>
      )}
      <h3 className="font-display text-base font-bold">{title}</h3>
      {text && <p className="mt-1 max-w-xs text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ListSkeleton({ rows = 4 }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0">
          <div className="h-10 w-10 animate-pulse rounded-xl bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StatTile({ icon: Icon, tone = 'primary', value, label, chip, chipTone, onClick }) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'grid gap-2 rounded-2xl border border-border bg-card p-3.5 text-left shadow-sm',
        onClick && 'transition-transform duration-fast active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
      )}
    >
      {Icon && (
        <span className={cn('grid h-9 w-9 place-items-center rounded-[11px]', (TONES[tone] || TONES.primary).tile)}>
          <Icon className="h-5 w-5" />
        </span>
      )}
      <span className="font-display text-3xl font-bold leading-none tabular-nums">{value}</span>
      <span className="text-sm text-muted-foreground">{label}</span>
      {chip && <Chip tone={chipTone || tone} className="w-fit">{chip}</Chip>}
    </Comp>
  );
}
