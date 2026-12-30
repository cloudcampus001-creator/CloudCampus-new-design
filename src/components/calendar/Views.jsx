/* The five ways of looking at the calendar. */
import React from 'react';
import { Check, MapPin } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { addDays, monthGrid, parse, range, startOfWeek, iso } from '@/lib/calendar/dates';

/* Tint of a day in the month and year views. */
export const TINT = {
  public: 'bg-[#e11d48]/10 text-[#be123c] dark:text-[#fb7185]',
  holiday: 'bg-[#d97706]/15 text-[#a16207] dark:text-[#fbbf24]',
  noclass: 'bg-[#7c3aed]/10 text-[#6d28d9] dark:text-[#a78bfa]',
  service: 'bg-primary-soft text-foreground',
  free: 'text-muted-foreground',
  vacation: 'text-muted-foreground opacity-60',
};

const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export const Weekdays = ({ short }) => {
  const { locale } = useLanguage();
  return range('2024-01-01', '2024-01-07').map((d) => ( // a Monday to Sunday week
    <span key={d} className="text-center text-[11px] font-bold uppercase text-muted-foreground">
      {parse(d).toLocaleDateString(locale, { weekday: short ? 'narrow' : 'short' }).replace('.', '')}
    </span>
  ));
};

export const MonthView = ({ cursor, selected, today, day, onSelect }) => {
  const { locale } = useLanguage();
  return (
    <div className="rounded-3xl bg-card p-2 shadow-[0_10px_30px_-18px_rgb(15_23_42/0.35)]">
      <div className="grid grid-cols-7 pb-1 pt-1.5"><Weekdays /></div>
      <div className="grid grid-cols-7 gap-1">
        {monthGrid(cursor).map((date) => {
          const { status, items } = day(date);
          const outside = date.slice(0, 7) !== cursor.slice(0, 7);
          const marks = items.filter((i) => i.source !== 'class');
          const on = date === selected;
          return (
            <button key={date} type="button" onClick={() => onSelect(date)} aria-pressed={on}
              aria-label={`${parse(date).toLocaleDateString(locale, { dateStyle: 'full' })}${marks.length ? `: ${marks.map((m) => m.title).join(', ')}` : ''}`}
              className={cn('flex min-h-[54px] min-w-0 flex-col items-center rounded-2xl px-0.5 pb-1 pt-1.5 transition-transform active:scale-95 md:min-h-[92px] md:items-stretch', ring,
                outside ? 'opacity-30' : TINT[status.type], on && 'ring-2 ring-inset ring-primary')}>
              <span className={cn('mx-auto grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold tabular-nums md:mx-0', date === today && 'bg-primary text-primary-foreground')}>
                {Number(date.slice(8))}
              </span>
              <span className="mt-1 flex h-1.5 items-center gap-[3px] md:hidden">
                {marks.slice(0, 3).map((m) => <span key={m.key} className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />)}
                {marks.length > 3 && <span className="h-1.5 w-1 rounded-full bg-muted-foreground" />}
              </span>
              <span className="mt-1 hidden min-w-0 space-y-0.5 md:block">
                {marks.slice(0, 2).map((m) => (
                  <span key={m.key} className="block truncate rounded-md border-l-[3px] bg-card px-1.5 text-left text-[11px] font-semibold text-foreground" style={{ borderColor: m.color }}>{m.title}</span>
                ))}
                {marks.length > 2 && <span className="block text-[11px] font-bold text-muted-foreground">+{marks.length - 2}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* One row of a day list. */
export const ItemRow = ({ item, onOpen, onToggle }) => {
  const { t } = useLanguage();
  const label = item.source === 'term' ? t(`cal_term_${item.edge}`).replace('{name}', item.title) : item.title;
  const task = item.source === 'personal' && item.kind === 'task';
  const meta = [
    item.start ? `${item.start}${item.end ? ` – ${item.end}` : ''}` : t('cal_allDay'),
    t(item.source === 'class' ? 'cal_k_class' : `cal_k_${item.kind}`),
  ].join(' · ');
  return (
    <li className="flex items-stretch gap-3 rounded-2xl bg-card p-3 shadow-[0_8px_24px_-18px_rgb(15_23_42/0.4)]">
      <span className="w-1 shrink-0 rounded-full" style={{ background: item.color }} />
      <button type="button" onClick={() => onOpen(item)} disabled={item.source === 'term'} className={cn('min-w-0 flex-1 rounded-lg text-left', ring)}>
        <span className={cn('block break-words text-[15px] font-bold leading-snug', item.done && 'text-muted-foreground line-through')}>{label}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{meta}</span>
        {item.location && <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3 shrink-0" /><span className="truncate">{item.location}</span></span>}
      </button>
      {task && (
        <button type="button" onClick={() => onToggle(item)} aria-pressed={item.done} aria-label={t('cal_markDone')}
          className={cn('grid h-9 w-9 shrink-0 place-items-center self-center rounded-full border-2', ring, item.done ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-transparent')}>
          <Check className="h-4 w-4" />
        </button>
      )}
    </li>
  );
};

const minutes = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };

/* Items that overlap share the column width. */
function place(items) {
  const lanes = [];
  const placed = items.map((item) => {
    const from = minutes(item.start);
    const to = Math.max(from + 30, item.end ? minutes(item.end) : from + 60);
    let lane = lanes.findIndex((end) => end <= from);
    if (lane === -1) lane = lanes.length;
    lanes[lane] = to;
    return { item, from, to, lane };
  });
  return { placed, width: Math.max(1, lanes.length) };
}

export const TimeGrid = ({ dates, today, now, day, onOpen, onPick, onDay }) => {
  const { t, locale } = useLanguage();
  const days = dates.map((date) => ({ date, ...day(date) }));
  const timed = days.flatMap((d) => d.items.filter((i) => i.start));
  const first = Math.min(7, ...timed.map((i) => Math.floor(minutes(i.start) / 60)));
  const last = Math.max(18, ...timed.map((i) => Math.ceil(minutes(i.end || i.start) / 60) + (i.end ? 0 : 1)));
  const HOUR = 52;
  const columns = { gridTemplateColumns: `2.6rem repeat(${dates.length}, minmax(0, 1fr))` };
  const nowTop = ((now.getHours() * 60 + now.getMinutes()) / 60 - first) * HOUR;
  const single = dates.length === 1;

  return (
    <div className="overflow-hidden rounded-3xl bg-card shadow-[0_10px_30px_-18px_rgb(15_23_42/0.35)]">
      <div className="grid border-b border-border" style={columns}>
        <span />
        {days.map(({ date, status, items }) => (
          <div key={date} className="min-w-0 px-0.5 py-2 text-center">
            <button type="button" onClick={() => onDay(date)} className={cn('mx-auto flex flex-col items-center rounded-xl px-1.5 py-1', ring, TINT[status.type])}>
              <span className="text-[10px] font-bold uppercase">{parse(date).toLocaleDateString(locale, { weekday: 'short' }).replace('.', '')}</span>
              <span className={cn('grid h-7 w-7 place-items-center rounded-full text-sm font-bold', date === today && 'bg-primary text-primary-foreground')}>{Number(date.slice(8))}</span>
            </button>
            {items.filter((i) => !i.start).map((i) => (
              <button key={i.key} type="button" onClick={() => onOpen(i)} disabled={i.source === 'term'}
                className="mt-1 block w-full truncate rounded-md px-1 py-0.5 text-[10px] font-bold text-white" style={{ background: i.color }}>
                {i.source === 'term' ? t(`cal_term_${i.edge}`).replace('{name}', i.title) : i.title}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="grid" style={columns}>
        <div>
          {Array.from({ length: last - first }, (_, i) => (
            <div key={i} className="pr-1 pt-0.5 text-right text-[10px] tabular-nums text-muted-foreground" style={{ height: HOUR }}>{String(first + i).padStart(2, '0')}:00</div>
          ))}
        </div>
        {days.map(({ date, items }) => {
          const { placed, width } = place(items.filter((i) => i.start));
          return (
            <div key={date} className="relative border-l border-border" style={{ height: (last - first) * HOUR }}>
              {Array.from({ length: last - first }, (_, i) => (
                <button key={i} type="button" tabIndex={-1} aria-label={`${t('cal_add')} ${date} ${first + i}:00`}
                  onClick={() => onPick(date, `${String(first + i).padStart(2, '0')}:00`)}
                  className="block w-full border-b border-border/60 hover:bg-muted/60" style={{ height: HOUR }} />
              ))}
              {placed.map(({ item, from, to, lane }) => (
                <button key={item.key} type="button" onClick={() => onOpen(item)}
                  className={cn('absolute overflow-hidden rounded-lg border-l-[3px] bg-muted px-1 py-0.5 text-left shadow-sm', single ? 'text-xs' : 'text-[10px] leading-tight', item.done && 'line-through opacity-60')}
                  style={{ top: (from / 60 - first) * HOUR, height: ((to - from) / 60) * HOUR - 2, left: `calc(${(lane / width) * 100}% + 1px)`, width: `calc(${100 / width}% - 2px)`, borderColor: item.color }}>
                  <span className={cn('block font-bold', single ? 'break-words' : 'truncate')}>{item.title}</span>
                  <span className={cn('block text-muted-foreground', !single && 'truncate')}>{single ? `${item.start}${item.end ? ` – ${item.end}` : ''}${item.location ? ` · ${item.location}` : ''}` : item.location}</span>
                </button>
              ))}
              {date === today && nowTop >= 0 && nowTop <= (last - first) * HOUR && (
                <span className="pointer-events-none absolute inset-x-0 h-0.5 bg-red-500" style={{ top: nowTop }}><span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-red-500" /></span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const weekOf = (date) => range(startOfWeek(date), addDays(startOfWeek(date), 6));

export const YearView = ({ cursor, today, day, onMonth }) => {
  const { locale } = useLanguage();
  const year = cursor.slice(0, 4);
  return (
    <div className="grid grid-cols-2 gap-2.5 min-[400px]:grid-cols-3 md:grid-cols-4">
      {Array.from({ length: 12 }, (_, m) => {
        const first = iso(new Date(Number(year), m, 1));
        return (
          <button key={first} type="button" onClick={() => onMonth(first)}
            className={cn('min-w-0 rounded-2xl bg-card p-2 text-left shadow-[0_8px_24px_-18px_rgb(15_23_42/0.45)]', ring)}>
            <span className={cn('block pb-1 text-xs font-bold capitalize', first.slice(0, 7) === today.slice(0, 7) && 'text-primary')}>
              {parse(first).toLocaleDateString(locale, { month: 'long' })}
            </span>
            <span className="grid grid-cols-7 gap-px text-center text-[8px] tabular-nums">
              {monthGrid(first).map((date) => {
                if (date.slice(0, 7) !== first.slice(0, 7)) return <span key={date} />;
                const { status } = day(date);
                const mark = status.type === 'public' || status.type === 'holiday' || status.type === 'noclass';
                return (
                  <span key={date} className={cn('rounded-sm leading-[14px]', mark ? `${TINT[status.type]} font-bold` : status.type === 'service' ? '' : 'text-muted-foreground/60', date === today && 'bg-primary font-bold text-primary-foreground')}>
                    {Number(date.slice(8))}
                  </span>
                );
              })}
            </span>
          </button>
        );
      })}
    </div>
  );
};
