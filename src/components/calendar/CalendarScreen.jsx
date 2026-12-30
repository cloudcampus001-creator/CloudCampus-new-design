import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet';
import { ChevronLeft, ChevronRight, Plus, Search, Settings2, School, User, Download, Upload, Flag, Pencil, Trash2, Copy, Calendar, MapPin, X } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/components/ui/use-toast';
import Popup, { PopupButtons } from '@/components/ui/sheet-dialog';
import { ListSkeleton } from '@/components/ui/kit';
import { useNow } from '@/hooks/useTeacherSchedule';
import { cn } from '@/lib/utils';
import useCalendar from '@/lib/calendar/useCalendar';
import { cameroonHolidays, expand, SCHOOL_KINDS } from '@/lib/calendar/core';
import { addDays, addMonths, daysBetween, iso, monthStart, parse, range } from '@/lib/calendar/dates';
import { downloadIcs, fromIcs } from '@/lib/calendar/ics';
import { ItemRow, MonthView, TimeGrid, YearView, weekOf, TINT } from './Views';
import EventEditor, { draftEvent } from './EventEditor';

const VIEWS = ['month', 'week', 'day', 'agenda', 'year'];
const LAYERS = [['public', SCHOOL_KINDS.public], ['holiday', SCHOOL_KINDS.holiday], ['activity', SCHOOL_KINDS.activity], ['exam', SCHOOL_KINDS.exam], ['meeting', SCHOOL_KINDS.meeting], ['deadline', SCHOOL_KINDS.deadline], ['classes', 'hsl(var(--primary))'], ['personal', '#475569']];
const ROLE_AUDIENCE = { all: 'school', staff: 'staff', teachers: 'staff', parents: 'school' };
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };

const iconButton = 'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const menuRow = 'flex min-h-[52px] w-full items-center gap-3 rounded-2xl bg-muted px-4 text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const CalendarScreen = ({ role }) => {
  const { t, locale } = useLanguage();
  const { toast } = useToast();
  const cal = useCalendar(role);
  const now = useNow();
  const today = iso(now);
  const admin = role === 'administrator';

  const [view, setView] = useState(() => read('cc_cal_view', 'month'));
  const [cursor, setCursor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [layers, setLayers] = useState(() => read('cc_cal_layers', {}));
  const [query, setQuery] = useState(null);
  const [agendaDays, setAgendaDays] = useState(60);
  const [draft, setDraft] = useState(null);
  const [open, setOpen] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [panel, setPanel] = useState(null); // 'add' | 'tools' | 'holidays'
  const [year, setYear] = useState(now.getFullYear());
  const [picked, setPicked] = useState({});
  const file = useRef(null);
  const swipe = useRef(null);

  useEffect(() => { localStorage.setItem('cc_cal_view', JSON.stringify(view)); }, [view]);
  useEffect(() => { localStorage.setItem('cc_cal_layers', JSON.stringify(layers)); }, [layers]);

  /* The period on screen. */
  const [from, to] = useMemo(() => {
    if (view === 'year') return [`${cursor.slice(0, 4)}-01-01`, `${cursor.slice(0, 4)}-12-31`];
    if (view === 'agenda') return [cursor, addDays(cursor, agendaDays)];
    if (view === 'week') { const w = weekOf(cursor); return [w[0], w[6]]; }
    if (view === 'day') return [cursor, cursor];
    return [addDays(monthStart(cursor), -7), addDays(addMonths(monthStart(cursor), 1), 7)];
  }, [view, cursor, agendaDays]);

  const day = useMemo(() => cal.build(from, to, layers), [cal, from, to, layers]);

  /* Month summary and the next break, whatever is on screen. */
  const summary = useMemo(() => {
    const first = monthStart(cursor);
    const last = addDays(addMonths(first, 1), -1);
    const month = cal.build(first, last);
    const statuses = range(first, last).map((d) => month(d).status.type);
    const ahead = cal.build(today, addDays(today, 400));
    const next = range(today, addDays(today, 400)).map((d) => ahead(d)).find((d) => d.status.type === 'public' || d.status.type === 'holiday');
    return { service: statuses.filter((s) => s === 'service').length, off: statuses.filter((s) => s === 'public' || s === 'holiday').length, next };
  }, [cal, cursor, today]);

  const step = (n) => {
    const next = view === 'year' ? addMonths(cursor, 12 * n) : view === 'month' ? addMonths(cursor, n) : addDays(cursor, n * (view === 'week' ? 7 : view === 'day' ? 1 : agendaDays));
    setCursor(next);
    setSelected(view === 'month' && next.slice(0, 7) === today.slice(0, 7) ? today : view === 'month' ? monthStart(next) : next);
  };
  const select = (date) => { setSelected(date); if (date.slice(0, 7) !== cursor.slice(0, 7)) setCursor(date); };
  const goToday = () => { setCursor(today); setSelected(today); };
  const openDay = (date) => { setCursor(date); setSelected(date); setView('day'); };

  const title = (() => {
    const d = parse(cursor);
    if (view === 'year') return cursor.slice(0, 4);
    if (view === 'day') return d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
    if (view === 'week') {
      const w = weekOf(cursor);
      return `${parse(w[0]).toLocaleDateString(locale, { day: 'numeric', month: 'short' })} – ${parse(w[6]).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}`;
    }
    return d.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  })();

  /* ---------- saving ---------- */
  const fail = (e) => { toast({ variant: 'destructive', title: t('error'), description: t(cal.setup ? 'cal_setup' : 'cal_error') }); console.error(e); return false; };
  const table = (scope) => (scope === 'school' ? 'school_events' : 'personal_events');

  const columns = (f) => {
    const base = {
      school_id: cal.schoolId, title: f.title, kind: f.kind, start_date: f.start_date, end_date: f.end_date, start_time: f.start_time, end_time: f.end_time,
      location: f.location, notes: f.notes, repeat: f.repeat, weekdays: f.weekdays, repeat_until: f.repeat === 'none' ? null : f.repeat_until,
    };
    return f.scope === 'school'
      ? { ...base, audience: f.audience, class_ids: f.audience === 'classes' ? f.class_ids : [], suspends_classes: f.suspends_classes }
      : { ...base, owner_key: cal.me, color: f.color, remind_minutes: f.remind_minutes };
  };

  const announce = async (f) => {
    const when = parse(f.start_date).toLocaleDateString(locale, { dateStyle: 'full' });
    const note = {
      school_id: cal.schoolId, sender_name: localStorage.getItem('userName') || t('role_admin'), sender_role: 'administrator',
      title: f.title, content: [`${t(`cal_k_${f.kind}`)} · ${when}${f.start_time ? ` · ${f.start_time}` : ''}`, f.location, f.notes].filter(Boolean).join('\n'),
    };
    const rows = f.audience === 'classes'
      ? f.class_ids.map((id) => ({ ...note, target_type: 'class', target_id: Number(id) }))
      : [{ ...note, target_type: ROLE_AUDIENCE[f.audience], ...(f.audience === 'parents' ? { audience_type: 'parent' } : {}) }];
    const { error } = await supabase.from('notifications').insert(rows);
    if (error) toast({ variant: 'destructive', title: t('error'), description: t('cal_notifyFailed') });
  };

  const save = async (form) => {
    const q = supabase.from(table(form.scope));
    const { error } = form.id ? await q.update(columns(form)).eq('id', form.id) : await q.insert(columns(form));
    if (error) return fail(error);
    if (form.scope === 'school' && form.notify && !form.id) await announce(form);
    await cal.reload();
    setSelected(form.start_date);
    setCursor(form.start_date);
    toast({ title: t('cal_saved') });
    return true;
  };

  const toggleDone = async (item) => {
    const done = item.event.done_dates || [];
    const next = item.done ? done.filter((d) => d !== item.occurrence) : [...done, item.occurrence];
    const { error } = await supabase.from('personal_events').update({ done_dates: next }).eq('id', item.event.id);
    if (error) fail(error); else cal.reload();
  };

  const remove = async (onlyThis) => {
    const item = removing;
    setRemoving(null);
    const q = supabase.from(table(item.source));
    const { error } = onlyThis
      ? await q.update({ skip_dates: [...(item.event.skip_dates || []), item.occurrence] }).eq('id', item.event.id)
      : await q.delete().eq('id', item.event.id);
    if (error) fail(error); else cal.reload();
  };

  const openItem = (item) => {
    if (item.source === 'class') { openDay(item.date); return; }
    if (item.source !== 'term') setOpen(item);
  };
  const edit = (item) => { setOpen(null); setDraft({ ...draftEvent(item.source, item.date), ...item.event, scope: item.source, start_time: item.start, end_time: item.end, notify: false }); };
  const duplicate = (item) => { const { id, created_at, done_dates, skip_dates, ...copy } = item.event; setOpen(null); setDraft({ ...draftEvent(item.source, item.date), ...copy, scope: item.source, start_time: item.start, end_time: item.end }); };

  const add = (date = selected, time) => (admin ? setPanel({ name: 'add', date, time }) : setDraft(draftEvent('personal', date, time)));

  const importFile = async (f) => {
    if (!f) return;
    const events = fromIcs(await f.text()).slice(0, 500);
    if (!events.length) { toast({ variant: 'destructive', title: t('error'), description: t('cal_importEmpty') }); return; }
    const { error } = await supabase.from('personal_events').insert(events.map((e) => ({ ...e, school_id: cal.schoolId, owner_key: cal.me })));
    if (error) { fail(error); return; }
    setPanel(null);
    cal.reload();
    toast({ title: t('cal_imported').replace('{n}', events.length) });
  };

  /* ---------- public holidays ---------- */
  const holidays = cameroonHolidays(year);
  const exists = (h) => cal.school.some((e) => e.kind === 'public' && expand(e, 'school', h.date, h.date).length);
  const isPicked = (h) => picked[h.date + h.key] ?? !h.confirm;
  const addHolidays = async () => {
    const rows = holidays.filter((h) => !exists(h) && isPicked(h)).map((h) => ({
      school_id: cal.schoolId, title: t(h.key), kind: 'public', start_date: h.date, end_date: h.date, audience: 'all', suspends_classes: true,
    }));
    if (!rows.length) return;
    const { error } = await supabase.from('school_events').insert(rows);
    if (error) { fail(error); return; }
    setPanel(null);
    await cal.reload();
    toast({ title: t('cal_added').replace('{n}', rows.length) });
  };
  const toggleSchoolDay = async (d) => {
    const next = cal.schoolDays.includes(d) ? cal.schoolDays.filter((x) => x !== d) : [...cal.schoolDays, d];
    const { error } = await supabase.from('calendar_settings').upsert({ school_id: cal.schoolId, school_days: next });
    if (error) fail(error); else cal.reload();
  };

  /* ---------- lists ---------- */
  const list = (items) => <ul className="space-y-2">{items.map((i) => <ItemRow key={i.key} item={i} onOpen={openItem} onToggle={toggleDone} />)}</ul>;
  const heading = (date) => parse(date).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const statusChip = (status) => (
    <span className={cn('shrink-0 rounded-full px-3 py-1 text-xs font-bold', TINT[status.type], (status.type === 'free' || status.type === 'vacation') && 'bg-muted')}>
      {status.off ? status.off.title : t(`cal_s_${status.type}`)}
    </span>
  );

  const found = query
    ? [...cal.school.map((e) => ({ e, source: 'school' })), ...cal.personal.map((e) => ({ e, source: 'personal' }))]
      .filter(({ e }) => `${e.title} ${e.location} ${e.notes}`.toLowerCase().includes(query.toLowerCase()))
      .map(({ e, source }) => expand(e, source, today, addDays(today, 730))[0] || expand(e, source, e.start_date, e.end_date)[0])
      .filter(Boolean).sort((a, b) => a.date.localeCompare(b.date))
    : [];

  const current = day(selected);
  const usable = LAYERS.filter(([k]) => k !== 'classes' || cal.slots.length);
  const agenda = view === 'agenda' ? range(from, to).map((d) => day(d)).filter((d) => d.items.some((i) => i.source !== 'class')) : [];

  return (
    <div className="pb-4">
      <Helmet><title>{`${t('cal_calendar')} · CloudCampus`}</title></Helmet>

      <div className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">{t('cal_calendar')}</h1>
        <button type="button" onClick={() => setQuery(query === null ? '' : null)} aria-label={t('cal_search')} className={iconButton}><Search className="h-4 w-4" /></button>
        <button type="button" onClick={() => setPanel({ name: 'tools' })} aria-label={t('cal_tools')} className={iconButton}><Settings2 className="h-4 w-4" /></button>
        <button type="button" onClick={() => add()} aria-label={t('cal_add')} className={cn(iconButton, 'bg-primary text-primary-foreground')}><Plus className="h-5 w-5" /></button>
      </div>

      {cal.setup && <p className="mt-3 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">{t('cal_setup')}</p>}

      {query !== null ? (
        <div className="mt-3 space-y-3">
          <div className="relative">
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('cal_search')} aria-label={t('cal_search')}
              className="h-12 w-full rounded-full border-0 bg-card pl-4 pr-12 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <button type="button" onClick={() => setQuery(null)} aria-label={t('cancel')} className="absolute right-1 top-1 grid h-10 w-10 place-items-center"><X className="h-4 w-4" /></button>
          </div>
          {found.map((i) => (
            <div key={i.key}>
              <p className="mb-1 px-1 text-xs font-bold text-muted-foreground">{parse(i.date).toLocaleDateString(locale, { dateStyle: 'medium' })}</p>
              {list([i])}
            </div>
          ))}
          {query && !found.length && <p className="rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground">{t('cal_noResult')}</p>}
        </div>
      ) : (
        <>
          <div role="tablist" className="mt-3 grid grid-cols-5 rounded-full bg-card p-1 shadow-sm">
            {VIEWS.map((v) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => { setView(v); setCursor(v === 'agenda' ? today : selected); }}
                className={cn('min-h-[36px] truncate rounded-full px-1 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', view === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                {t(`cal_v_${v}`)}
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={() => step(-1)} aria-label={t('cal_prev')} className={iconButton}><ChevronLeft className="h-4 w-4" /></button>
            <h2 className="min-w-0 flex-1 truncate text-center text-base font-bold first-letter:uppercase" aria-live="polite">{title}</h2>
            <button type="button" onClick={goToday} className="h-10 shrink-0 rounded-full bg-card px-3 text-xs font-bold text-primary shadow-sm">{t('cal_today')}</button>
            <button type="button" onClick={() => step(1)} aria-label={t('cal_next')} className={iconButton}><ChevronRight className="h-4 w-4" /></button>
          </div>

          <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label={t('cal_show')}>
            {usable.map(([key, color]) => {
              const on = layers[key] !== false;
              return (
                <button key={key} type="button" aria-pressed={on} onClick={() => setLayers({ ...layers, [key]: !on })}
                  className={cn('flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold', on ? 'bg-card shadow-sm' : 'text-muted-foreground opacity-60')}>
                  <span className="h-2 w-2 rounded-full" style={{ background: on ? color : 'transparent', boxShadow: `0 0 0 1.5px ${color}` }} />{t(`cal_l_${key}`)}
                </button>
              );
            })}
          </div>

          {cal.loading ? <div className="mt-3"><ListSkeleton rows={6} /></div> : (
            <div className="mt-3 space-y-3"
              onTouchStart={(e) => { swipe.current = [e.touches[0].clientX, e.touches[0].clientY]; }}
              onTouchEnd={(e) => {
                if (!swipe.current || view === 'agenda') return;
                const dx = e.changedTouches[0].clientX - swipe.current[0];
                const dy = e.changedTouches[0].clientY - swipe.current[1];
                if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) step(dx < 0 ? 1 : -1);
              }}>
              {view === 'month' && (
                <>
                  <MonthView cursor={cursor} selected={selected} today={today} day={day} onSelect={select} />
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      [summary.service, t(role === 'teacher' ? 'cal_teachingDays' : 'cal_schoolDays'), 'bg-primary'],
                      [summary.off, t('cal_holidayDays'), 'bg-[#d97706]'],
                      [summary.next ? daysBetween(today, summary.next.date) : '—', summary.next ? t('cal_daysTo').replace('{name}', summary.next.status.off.title) : t('cal_noBreak'), 'bg-[#e11d48]'],
                    ].map(([value, label, dot], i) => (
                      <div key={i} className="min-w-0 rounded-2xl bg-card p-3 shadow-[0_8px_24px_-18px_rgb(15_23_42/0.45)]">
                        <span className={cn('block h-1.5 w-6 rounded-full', dot)} />
                        <p className="mt-2 text-xl font-bold tabular-nums leading-none">{value}</p>
                        <p className="mt-1 line-clamp-2 text-[11px] font-semibold leading-tight text-muted-foreground">{label}</p>
                      </div>
                    ))}
                  </div>
                  <section aria-label={heading(selected)}>
                    <div className="mb-2 flex items-center justify-between gap-2 px-1">
                      <h3 className="min-w-0 truncate text-sm font-bold first-letter:uppercase">{heading(selected)}</h3>
                      {statusChip(current.status)}
                    </div>
                    {current.items.length ? list(current.items) : (
                      <button type="button" onClick={() => add()} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border py-5 text-sm font-semibold text-muted-foreground">
                        <Plus className="h-4 w-4" />{t('cal_nothing')}
                      </button>
                    )}
                  </section>
                </>
              )}
              {(view === 'week' || view === 'day') && (
                <>
                  {view === 'day' && <div className="flex justify-center">{statusChip(day(cursor).status)}</div>}
                  <TimeGrid dates={view === 'week' ? weekOf(cursor) : [cursor]} today={today} now={now} day={day} onOpen={openItem} onPick={add} onDay={openDay} />
                  {view === 'day' && day(cursor).items.some((i) => i.kind === 'task') && list(day(cursor).items.filter((i) => i.kind === 'task'))}
                </>
              )}
              {view === 'agenda' && (
                <>
                  {agenda.map((d) => (
                    <section key={d.date}>
                      <div className="mb-2 flex items-center justify-between gap-2 px-1">
                        <h3 className={cn('min-w-0 truncate text-sm font-bold first-letter:uppercase', d.date === today && 'text-primary')}>{heading(d.date)}</h3>
                        {statusChip(d.status)}
                      </div>
                      {list(d.items)}
                    </section>
                  ))}
                  {!agenda.length && <p className="rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground">{t('cal_emptyAgenda')}</p>}
                  <button type="button" onClick={() => setAgendaDays((n) => n + 60)} className="min-h-[44px] w-full rounded-full bg-card text-sm font-bold text-primary shadow-sm">{t('cal_more')}</button>
                </>
              )}
              {view === 'year' && <YearView cursor={cursor} today={today} day={day} onMonth={(d) => { setCursor(d); setSelected(d); setView('month'); }} />}
            </div>
          )}
        </>
      )}

      <EventEditor draft={draft} classes={cal.classes} onClose={() => setDraft(null)} onSave={save} />

      {/* details */}
      <Popup open={Boolean(open)} onClose={() => setOpen(null)} title={open?.title || ''}>
        {open && (
          <div className="-mt-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: open.color }} />
              {t(`cal_k_${open.kind}`)} · {t(open.source === 'school' ? 'cal_bySchool' : 'cal_onlyYou')}
            </p>
            <p className="mt-3 flex items-start gap-2 text-sm"><Calendar className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{parse(open.occurrence).toLocaleDateString(locale, { dateStyle: 'full' })}
                {open.span > 0 && ` → ${parse(addDays(open.occurrence, open.span)).toLocaleDateString(locale, { dateStyle: 'full' })}`}
                <br />{open.start ? `${open.start}${open.end ? ` – ${open.end}` : ''}` : t('cal_allDay')}
                {open.event.repeat !== 'none' && ` · ${t(`cal_r_${open.event.repeat}`)}`}
              </span>
            </p>
            {open.location && <p className="mt-2 flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />{open.location}</p>}
            {open.notes && <p className="mt-3 whitespace-pre-wrap break-words rounded-2xl bg-muted p-3 text-sm">{open.notes}</p>}
            {open.suspends && <p className="mt-3 text-xs font-bold text-muted-foreground">{t('cal_noClasses')}</p>}
            <div className="mt-4 space-y-2">
              <button type="button" onClick={() => downloadIcs([open.event], `${open.title.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 40) || 'event'}.ics`)} className={menuRow}><Download className="h-4 w-4" />{t('cal_toPhone')}</button>
              {(open.source === 'personal' || admin) && (
                <div className="grid grid-cols-3 gap-2">
                  {[[Pencil, 'cal_edit', () => edit(open)], [Copy, 'cal_duplicate', () => duplicate(open)], [Trash2, 'cal_delete', () => { setRemoving(open); setOpen(null); }]].map(([Icon, key, fn]) => (
                    <button key={key} type="button" onClick={fn} className={cn('flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-muted text-xs font-bold', key === 'cal_delete' && 'text-bad')}>
                      <Icon className="h-4 w-4" />{t(key)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Popup>

      <Popup open={Boolean(removing)} onClose={() => setRemoving(null)} icon={Trash2} tone="danger" title={t('cal_deleteTitle')} description={removing?.title}>
        {removing?.event.repeat && removing.event.repeat !== 'none' ? (
          <div className="space-y-2">
            <button type="button" onClick={() => remove(true)} className="min-h-[48px] w-full rounded-full bg-muted text-sm font-bold">{t('cal_deleteOne')}</button>
            <button type="button" onClick={() => remove(false)} className="min-h-[48px] w-full rounded-full bg-destructive text-sm font-bold text-destructive-foreground">{t('cal_deleteAll')}</button>
          </div>
        ) : (
          <PopupButtons tone="danger" cancelLabel={t('cancel')} onCancel={() => setRemoving(null)} confirmLabel={t('cal_delete')} onConfirm={() => remove(false)} />
        )}
      </Popup>

      <Popup open={panel?.name === 'add'} onClose={() => setPanel(null)} title={t('cal_add')}>
        <div className="space-y-2">
          <button type="button" className={menuRow} onClick={() => { setDraft(draftEvent('school', panel.date, panel.time)); setPanel(null); }}><School className="h-4 w-4 text-primary" />{t('cal_newSchool')}</button>
          <button type="button" className={menuRow} onClick={() => { setDraft(draftEvent('personal', panel.date, panel.time)); setPanel(null); }}><User className="h-4 w-4 text-primary" />{t('cal_newMine')}</button>
        </div>
      </Popup>

      <Popup open={panel?.name === 'tools'} onClose={() => setPanel(null)} title={t('cal_tools')}>
        <div className="space-y-2">
          {admin && (
            <>
              <button type="button" className={menuRow} onClick={() => { setPicked({}); setYear(Number(addMonths(cursor, 2).slice(0, 4))); setPanel({ name: 'holidays' }); }}><Flag className="h-4 w-4 text-primary" />{t('cal_addHolidays')}</button>
              <div className="rounded-2xl bg-muted p-3">
                <p className="text-sm font-semibold">{t('cal_workingDays')}</p>
                <div className="mt-2 flex justify-between">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <button key={d} type="button" aria-pressed={cal.schoolDays.includes(d)} onClick={() => toggleSchoolDay(d)}
                      aria-label={new Date(2024, 0, 7 + d).toLocaleDateString(locale, { weekday: 'long' })}
                      className={cn('h-9 w-9 rounded-full text-xs font-bold uppercase', cal.schoolDays.includes(d) ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground')}>
                      {new Date(2024, 0, 7 + d).toLocaleDateString(locale, { weekday: 'narrow' })}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          <button type="button" className={menuRow} onClick={() => downloadIcs([...cal.school, ...cal.personal])}><Download className="h-4 w-4 text-primary" />{t('cal_export')}</button>
          <button type="button" className={menuRow} onClick={() => file.current.click()}><Upload className="h-4 w-4 text-primary" />{t('cal_import')}</button>
          <input ref={file} type="file" accept=".ics,text/calendar" hidden onChange={(e) => { importFile(e.target.files[0]); e.target.value = ''; }} />
        </div>
      </Popup>

      <Popup open={panel?.name === 'holidays'} onClose={() => setPanel(null)} title={t('cal_addHolidays')}>
        <div className="-mt-2 flex items-center justify-between">
          <button type="button" onClick={() => setYear(year - 1)} aria-label={t('cal_prev')} className="grid h-10 w-10 place-items-center rounded-full bg-muted"><ChevronLeft className="h-4 w-4" /></button>
          <span className="font-bold tabular-nums">{year}</span>
          <button type="button" onClick={() => setYear(year + 1)} aria-label={t('cal_next')} className="grid h-10 w-10 place-items-center rounded-full bg-muted"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <ul className="mt-3 max-h-[45dvh] space-y-1 overflow-y-auto">
          {holidays.map((h) => {
            const done = exists(h);
            return (
              <li key={h.date + h.key}>
                <label className={cn('flex min-h-[48px] items-center gap-3 rounded-2xl bg-muted px-3', done && 'opacity-50')}>
                  <input type="checkbox" disabled={done} checked={done || isPicked(h)} onChange={(e) => setPicked({ ...picked, [h.date + h.key]: e.target.checked })} className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{t(h.key)}</span>
                    {h.confirm && <span className="block text-[11px] text-muted-foreground">{t('cal_confirmDate')}</span>}
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{parse(h.date).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</span>
                </label>
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={addHolidays} className="mt-3 min-h-[48px] w-full rounded-full bg-primary text-sm font-bold text-primary-foreground">{t('cal_addSelected')}</button>
      </Popup>
    </div>
  );
};

export default CalendarScreen;
