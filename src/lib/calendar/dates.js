/* Calendar dates are plain 'YYYY-MM-DD' strings in local time, so no time zone can shift a day. */
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const weekday = (s) => parse(s).getDay();
export const startOfWeek = (s) => addDays(s, -((weekday(s) + 6) % 7)); // Monday
export const monthStart = (s) => `${s.slice(0, 7)}-01`;
export const addMonths = (s, n) => {
  const d = parse(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
};
/* The weeks needed to show a month, Monday first. */
export const monthGrid = (s) => {
  const first = startOfWeek(monthStart(s));
  const last = addDays(addMonths(monthStart(s), 1), -1);
  const count = Math.ceil((daysBetween(first, last) + 1) / 7) * 7;
  return Array.from({ length: count }, (_, i) => addDays(first, i));
};
export const range = (from, to) => Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i));
