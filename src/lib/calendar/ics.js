/* Exchange with phone calendars (.ics files). */
import { addDays, iso } from './dates';

const esc = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const unesc = (s = '') => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
const DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const stamp = (date, time) => `${date.replace(/-/g, '')}${time ? `T${time.slice(0, 5).replace(':', '')}00` : ''}`;

export function toIcs(events) {
  const body = events.map((e) => {
    const timed = Boolean(e.start_time);
    const lines = [
      'BEGIN:VEVENT', `UID:${e.owner_key ? 'p' : 's'}${e.id}@cloudcampus`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      timed ? `DTSTART:${stamp(e.start_date, e.start_time)}` : `DTSTART;VALUE=DATE:${stamp(e.start_date)}`,
      timed ? `DTEND:${stamp(e.end_date, e.end_time || e.start_time)}` : `DTEND;VALUE=DATE:${stamp(addDays(e.end_date, 1))}`,
      `SUMMARY:${esc(e.title)}`,
    ];
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    if (e.repeat && e.repeat !== 'none') {
      let rule = `FREQ=${e.repeat.toUpperCase()}`;
      if (e.repeat === 'weekly' && e.weekdays?.length) rule += `;BYDAY=${e.weekdays.map((d) => DAY[d]).join(',')}`;
      if (e.repeat_until) rule += `;UNTIL=${stamp(e.repeat_until)}${timed ? 'T235959' : ''}`;
      lines.push(`RRULE:${rule}`);
    }
    (e.skip_dates || []).forEach((d) => lines.push(timed ? `EXDATE:${stamp(d, e.start_time)}` : `EXDATE;VALUE=DATE:${stamp(d)}`));
    lines.push('END:VEVENT');
    return lines.join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CloudCampus//Calendar//EN', ...body, 'END:VCALENDAR'].join('\r\n');
}

export function downloadIcs(events, name = 'cloudcampus.ics') {
  const url = URL.createObjectURL(new Blob([toIcs(events)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const read = (value) => {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?/);
  if (!m) return null;
  const [, y, mo, d, h, min, z] = m;
  if (h === undefined) return { date: `${y}-${mo}-${d}`, time: null };
  if (!z) return { date: `${y}-${mo}-${d}`, time: `${h}:${min}` };
  const local = new Date(Date.UTC(+y, mo - 1, +d, +h, +min));
  return { date: iso(local), time: `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}` };
};

export function fromIcs(text) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const out = [];
  let e = null;
  lines.forEach((line) => {
    if (line === 'BEGIN:VEVENT') { e = {}; return; }
    if (line === 'END:VEVENT') {
      if (e?.start && e.title) {
        const allDay = !e.start.time;
        let end = e.end?.date || e.start.date;
        if (allDay && e.end && end > e.start.date) end = addDays(end, -1); // end date is exclusive
        const freq = e.rule?.match(/FREQ=(\w+)/)?.[1]?.toLowerCase();
        const byDay = e.rule?.match(/BYDAY=([A-Z,]+)/)?.[1];
        const until = e.rule?.match(/UNTIL=(\d{8})/)?.[1];
        out.push({
          title: e.title.slice(0, 160), start_date: e.start.date, end_date: end < e.start.date ? e.start.date : end,
          start_time: e.start.time, end_time: e.end?.time || null, location: e.location || '', notes: e.notes || '',
          repeat: ['daily', 'weekly', 'monthly', 'yearly'].includes(freq) ? freq : 'none',
          weekdays: byDay ? byDay.split(',').map((d) => DAY.indexOf(d)).filter((d) => d >= 0) : [],
          repeat_until: until ? `${until.slice(0, 4)}-${until.slice(4, 6)}-${until.slice(6)}` : null,
        });
      }
      e = null;
      return;
    }
    if (!e) return;
    const at = line.indexOf(':');
    const name = line.slice(0, at).split(';')[0];
    const value = line.slice(at + 1);
    if (name === 'SUMMARY') e.title = unesc(value);
    else if (name === 'LOCATION') e.location = unesc(value);
    else if (name === 'DESCRIPTION') e.notes = unesc(value);
    else if (name === 'DTSTART') e.start = read(value);
    else if (name === 'DTEND') e.end = read(value);
    else if (name === 'RRULE') e.rule = value;
  });
  return out;
}
