/* What happens on which day: recurrence, visibility and service days. */
import { addDays, daysBetween, parse, weekday } from './dates';

export const SCHOOL_KINDS = {
  public: '#e11d48', holiday: '#d97706', activity: '#7c3aed', exam: '#2563eb', meeting: '#0891b2', deadline: '#ea580c',
};
export const PERSONAL_KINDS = ['event', 'task', 'reminder', 'note'];
export const SWATCHES = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0d9488', '#475569'];
export const TERM_COLOR = '#64748b';
export const REPEATS = ['none', 'daily', 'weekly', 'monthly', 'yearly'];
export const REMINDERS = [null, 0, 10, 30, 60, 1440];

/* Start dates of an event that could reach into [from, to]. */
function starts(ev, from, to) {
  const span = daysBetween(ev.start_date, ev.end_date || ev.start_date);
  const until = ev.repeat_until && ev.repeat_until < to ? ev.repeat_until : to;
  if (!ev.repeat || ev.repeat === 'none') return ev.start_date <= to ? [ev.start_date] : [];
  const out = [];
  const first = addDays(from, -span) > ev.start_date ? addDays(from, -span) : ev.start_date;
  for (let day = first; day <= until; day = addDays(day, 1)) {
    const d = parse(day);
    const s = parse(ev.start_date);
    const hit = ev.repeat === 'daily'
      || (ev.repeat === 'weekly' && (ev.weekdays?.length ? ev.weekdays : [s.getDay()]).includes(d.getDay()))
      || (ev.repeat === 'monthly' && d.getDate() === s.getDate())
      || (ev.repeat === 'yearly' && d.getDate() === s.getDate() && d.getMonth() === s.getMonth());
    if (hit) out.push(day);
  }
  return out;
}

/* One item per day the event covers. `occurrence` is the start date used to skip or tick it. */
export function expand(ev, source, from, to) {
  const span = daysBetween(ev.start_date, ev.end_date || ev.start_date);
  const out = [];
  starts(ev, from, to).forEach((occurrence) => {
    if (ev.skip_dates?.includes(occurrence)) return;
    for (let i = 0; i <= span; i += 1) {
      const date = addDays(occurrence, i);
      if (date < from || date > to) continue;
      out.push({
        key: `${source}:${ev.id}:${occurrence}:${i}`, source, event: ev, occurrence, date,
        kind: ev.kind, title: ev.title, location: ev.location, notes: ev.notes,
        start: ev.start_time?.slice(0, 5) || null, end: ev.end_time?.slice(0, 5) || null,
        color: source === 'school' ? SCHOOL_KINDS[ev.kind] : ev.color,
        done: ev.done_dates?.includes(occurrence) || false,
        suspends: source === 'school' && ev.suspends_classes,
        span,
      });
    }
  });
  return out;
}

export function visibleTo(ev, viewer) {
  const { role, classIds, classId } = viewer;
  if (role === 'administrator') return true;
  if (ev.audience === 'all') return true;
  if (ev.audience === 'staff') return role !== 'parent';
  if (ev.audience === 'teachers') return role === 'teacher';
  if (ev.audience === 'parents') return role === 'parent';
  const mine = role === 'parent' ? [classId] : classIds;
  if (role === 'discipline' || mine === null) return true;
  return (ev.class_ids || []).some((id) => mine.some((m) => String(m) === String(id)));
}

export const byTime = (a, b) => (a.start || '').localeCompare(b.start || '') || a.title.localeCompare(b.title);

/*
 * Is this a day of service? Teachers: only days on which they have a class.
 * Everyone else: the school's working days. Holidays and days outside the
 * academic year never count.
 */
export function dayStatus(date, items, { role, schoolDays, year, slots }) {
  const off = items.find((i) => i.suspends && i.kind === 'public') || items.find((i) => i.suspends);
  const outside = year?.start_date && year?.end_date && (date < year.start_date || date > year.end_date);
  if (off) return { type: off.kind === 'public' ? 'public' : off.kind === 'holiday' ? 'holiday' : 'noclass', off };
  if (outside) return { type: 'vacation' };
  const teaching = role === 'teacher' ? slots.some((s) => s.day === weekday(date)) : schoolDays.includes(weekday(date));
  return { type: teaching ? 'service' : 'free' };
}

/* ---------- Cameroon public holidays ---------- */
const easter = (y) => {
  const a = y % 19; const b = Math.floor(y / 100); const c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return `${y}-${String(month).padStart(2, '0')}-${String(((h + l - 7 * m + 114) % 31) + 1).padStart(2, '0')}`;
};
/* Islamic feasts follow the moon: these are expected dates to confirm. */
const EID = { 2026: ['03-20', '05-27'], 2027: ['03-10', '05-17'], 2028: ['02-27', '05-05'] };

export function cameroonHolidays(year) {
  const fixed = [['01-01', 'ph_newyear'], ['02-11', 'ph_youth'], ['05-01', 'ph_labour'], ['05-20', 'ph_national'], ['08-15', 'ph_assumption'], ['12-25', 'ph_christmas']]
    .map(([d, key]) => ({ date: `${year}-${d}`, key }));
  const e = easter(year);
  const moving = [{ date: addDays(e, -2), key: 'ph_goodfriday' }, { date: addDays(e, 39), key: 'ph_ascension' }];
  const eid = (EID[year] || []).map((d, i) => ({ date: `${year}-${d}`, key: i ? 'ph_eidadha' : 'ph_eidfitr', confirm: true }));
  return [...fixed, ...moving, ...eid].sort((a, b) => a.date.localeCompare(b.date));
}
