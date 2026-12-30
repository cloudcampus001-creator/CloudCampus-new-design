/* One form for school events (administrator) and personal ones (everyone). */
import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import Popup from '@/components/ui/sheet-dialog';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { PERSONAL_KINDS, REMINDERS, REPEATS, SCHOOL_KINDS, SWATCHES } from '@/lib/calendar/core';
import { weekday } from '@/lib/calendar/dates';

export const draftEvent = (scope, date, time) => ({
  scope, title: '', kind: scope === 'school' ? 'activity' : 'event', start_date: date, end_date: date,
  start_time: time || null, end_time: time ? `${String(Math.min(23, Number(time.slice(0, 2)) + 1)).padStart(2, '0')}:00` : null,
  location: '', notes: '', repeat: 'none', weekdays: [], repeat_until: null,
  audience: 'all', class_ids: [], suspends_classes: false, notify: scope === 'school',
  color: SWATCHES[0], remind_minutes: null,
});

const input = 'h-12 w-full min-w-0 rounded-2xl border-0 bg-muted px-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring';
const Label = ({ text, children }) => <label className="block min-w-0"><span className="mb-1 block text-xs font-bold text-muted-foreground">{text}</span>{children}</label>;
const Chip = ({ on, onClick, children, color }) => (
  <button type="button" aria-pressed={on} onClick={onClick}
    className={cn('flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
    {color && <span className="h-2 w-2 rounded-full ring-1 ring-white/70" style={{ background: color }} />}{children}
  </button>
);
const Switch = ({ on, onChange, label }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left text-sm font-semibold">
    {label}
    <span className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-primary' : 'bg-muted-foreground/30')}>
      <span className={cn('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-6' : 'left-1')} />
    </span>
  </button>
);

const EventEditor = ({ draft, classes, onClose, onSave }) => {
  const { t, locale } = useLanguage();
  const [form, setForm] = useState(draft);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (draft) setForm(draft); }, [draft]);
  if (!form) return null;
  const school = form.scope === 'school';
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const allDay = !form.start_time;
  const toggle = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const chooseKind = (kind) => set({ kind, ...(school && !form.id ? { suspends_classes: kind === 'public' || kind === 'holiday', repeat: kind === 'public' ? 'none' : form.repeat } : {}) });
  const chooseStart = (start_date) => start_date && set({ start_date, end_date: form.end_date < start_date ? start_date : form.end_date });

  const badTimes = !allDay && form.start_date === form.end_date && form.end_time && form.end_time <= form.start_time;
  const valid = form.title.trim() && !badTimes && !(school && form.audience === 'classes' && !form.class_ids.length);

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    if (!school && form.remind_minutes !== null && window.Notification?.permission === 'default') window.Notification.requestPermission();
    setBusy(true);
    const ok = await onSave({ ...form, title: form.title.trim() });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Popup open={Boolean(draft)} onClose={onClose} title={t(form.id ? 'cal_editEvent' : school ? 'cal_newSchool' : 'cal_newMine')}>
      <form onSubmit={submit} className="-mt-2 space-y-3">
        <input value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength={160} placeholder={t('cal_title')} aria-label={t('cal_title')} className={cn(input, 'h-14 text-base font-bold')} />

        <div className="flex flex-wrap gap-1.5">
          {(school ? Object.keys(SCHOOL_KINDS) : PERSONAL_KINDS).map((kind) => (
            <Chip key={kind} on={form.kind === kind} onClick={() => chooseKind(kind)} color={school ? SCHOOL_KINDS[kind] : undefined}>{t(`cal_k_${kind}`)}</Chip>
          ))}
        </div>

        <Switch label={t('cal_allDay')} on={allDay} onChange={(on) => set(on ? { start_time: null, end_time: null } : { start_time: '08:00', end_time: '09:00' })} />
        <div className="grid grid-cols-2 gap-2">
          <Label text={t('cal_starts')}><input type="date" required value={form.start_date} onChange={(e) => chooseStart(e.target.value)} className={input} /></Label>
          <Label text={t('cal_ends')}><input type="date" required min={form.start_date} value={form.end_date} onChange={(e) => e.target.value && set({ end_date: e.target.value < form.start_date ? form.start_date : e.target.value })} className={input} /></Label>
          {!allDay && (
            <>
              <Label text={t('cal_from')}><input type="time" required value={form.start_time} onChange={(e) => e.target.value && set({ start_time: e.target.value })} className={input} /></Label>
              <Label text={t('cal_to')}><input type="time" value={form.end_time || ''} onChange={(e) => set({ end_time: e.target.value || null })} className={cn(input, badTimes && 'ring-2 ring-red-500')} /></Label>
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Label text={t('cal_repeat')}>
            <select value={form.repeat} onChange={(e) => set({ repeat: e.target.value, weekdays: e.target.value === 'weekly' ? [weekday(form.start_date)] : [] })} className={input}>
              {REPEATS.map((r) => <option key={r} value={r}>{t(`cal_r_${r}`)}</option>)}
            </select>
          </Label>
          {form.repeat !== 'none' && <Label text={t('cal_until')}><input type="date" min={form.start_date} value={form.repeat_until || ''} onChange={(e) => set({ repeat_until: e.target.value || null })} className={input} /></Label>}
          {!school && (
            <Label text={t('cal_reminder')}>
              <select value={form.remind_minutes === null ? '' : form.remind_minutes} onChange={(e) => set({ remind_minutes: e.target.value === '' ? null : Number(e.target.value) })} className={input}>
                {REMINDERS.map((m) => <option key={String(m)} value={m === null ? '' : m}>{t(`cal_m_${m}`)}</option>)}
              </select>
            </Label>
          )}
        </div>
        {form.repeat === 'weekly' && (
          <div className="flex justify-between gap-1">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button key={d} type="button" aria-pressed={form.weekdays.includes(d)} onClick={() => set({ weekdays: toggle(form.weekdays, d) })}
                aria-label={new Date(2024, 0, 7 + d).toLocaleDateString(locale, { weekday: 'long' })}
                className={cn('h-9 w-9 rounded-full text-xs font-bold uppercase', form.weekdays.includes(d) ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
                {new Date(2024, 0, 7 + d).toLocaleDateString(locale, { weekday: 'narrow' })}
              </button>
            ))}
          </div>
        )}

        {school ? (
          <>
            <Label text={t('cal_audience')}>
              <select value={form.audience} onChange={(e) => set({ audience: e.target.value })} className={input}>
                {['all', 'staff', 'teachers', 'parents', 'classes'].map((a) => <option key={a} value={a}>{t(`cal_a_${a}`)}</option>)}
              </select>
            </Label>
            {form.audience === 'classes' && (
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                {classes.map((c) => <Chip key={c.id} on={form.class_ids.includes(String(c.id))} onClick={() => set({ class_ids: toggle(form.class_ids, String(c.id)) })}>{c.name}</Chip>)}
              </div>
            )}
            <Switch label={t('cal_noClasses')} on={form.suspends_classes} onChange={(v) => set({ suspends_classes: v })} />
            {!form.id && <Switch label={t('cal_notify')} on={form.notify} onChange={(v) => set({ notify: v })} />}
          </>
        ) : (
          <div role="group" aria-label={t('cal_colour')} className="flex justify-between gap-1">
            {SWATCHES.map((color) => (
              <button key={color} type="button" aria-pressed={form.color === color} aria-label={color} onClick={() => set({ color })}
                className={cn('h-7 w-7 rounded-full', form.color === color && 'ring-2 ring-foreground ring-offset-2 ring-offset-card')} style={{ background: color }} />
            ))}
          </div>
        )}

        <input value={form.location} onChange={(e) => set({ location: e.target.value })} maxLength={160} placeholder={t('cal_location')} aria-label={t('cal_location')} className={input} />
        <textarea value={form.notes} onChange={(e) => set({ notes: e.target.value })} rows={2} maxLength={2000} placeholder={t('cal_notes')} aria-label={t('cal_notes')} className={cn(input, 'h-auto resize-none py-3')} />

        <button type="submit" disabled={!valid || busy} className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{t('cal_save')}
        </button>
      </form>
    </Popup>
  );
};

export default EventEditor;
