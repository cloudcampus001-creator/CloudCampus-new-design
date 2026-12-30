import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import useViewer from '@/hooks/useViewer';
import { myKey } from '@/lib/avatars';
import { byTime, dayStatus, expand, visibleTo, TERM_COLOR } from './core';
import { weekday } from './dates';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* Everything the calendar needs, for whoever is signed in. */
export default function useCalendar(role) {
  const viewer = useViewer(role);
  const school = parseInt(viewer.schoolId, 10);
  const me = myKey();
  const [data, setData] = useState({ school: [], personal: [], schoolDays: [1, 2, 3, 4, 5], year: null, terms: [], slots: [], classes: [], loading: true, setup: false });

  const reload = useCallback(async () => {
    if (!viewer.ready || !school) return;
    const slotQuery = () => {
      const q = supabase.from('timetables').select('id, day_of_week, start_time, end_time, subject, class_id, classes(name)').order('start_time');
      if (role === 'teacher') return q.eq('teacher_id', viewer.id);
      if (role === 'parent' && viewer.classId) return q.eq('class_id', viewer.classId);
      return Promise.resolve({ data: [] });
    };
    const [sch, own, settings, years, slots, classes] = await Promise.all([
      supabase.from('school_events').select('*').eq('school_id', school).limit(2000),
      supabase.from('personal_events').select('*').eq('school_id', school).eq('owner_key', me).limit(2000),
      supabase.from('calendar_settings').select('school_days').eq('school_id', school).maybeSingle(),
      supabase.from('academic_years').select('id, name, start_date, end_date').eq('school_id', school).eq('is_current', true).limit(1),
      slotQuery(),
      role === 'administrator' ? supabase.from('classes').select('id, name').eq('school_id', school).order('name') : Promise.resolve({ data: [] }),
    ]);
    const year = years.data?.[0] || null;
    const terms = year ? (await supabase.from('terms').select('id, name, start_date, end_date').eq('academic_year_id', year.id)).data : [];
    setData({
      school: (sch.data || []).filter((e) => visibleTo(e, viewer)),
      personal: own.data || [],
      schoolDays: settings.data?.school_days || [1, 2, 3, 4, 5],
      year,
      terms: terms || [],
      slots: (slots.data || []).map((s) => ({ ...s, day: DAY_NAMES.indexOf(s.day_of_week) })),
      classes: classes.data || [],
      loading: false,
      setup: Boolean(sch.error || own.error),
    });
  }, [viewer, school, me, role]);

  useEffect(() => { reload(); }, [reload]);

  /*
   * Items for a period, grouped by date, plus each day's status.
   * `layers` hides kinds in the lists only: a hidden holiday is still a holiday.
   */
  const build = useCallback((from, to, layers = {}) => {
    const all = [
      ...data.school.flatMap((e) => expand(e, 'school', from, to)),
      ...data.personal.flatMap((e) => expand(e, 'personal', from, to)),
    ];
    data.terms.forEach((term) => {
      [['start_date', 'begins'], ['end_date', 'ends']].forEach(([field, edge]) => {
        const date = term[field];
        if (date && date >= from && date <= to) all.push({ key: `term:${term.id}:${edge}`, source: 'term', kind: 'term', edge, date, title: term.name, color: TERM_COLOR });
      });
    });
    const map = new Map();
    all.forEach((i) => { if (!map.has(i.date)) map.set(i.date, []); map.get(i.date).push(i); });
    const context = { role, schoolDays: data.schoolDays, year: data.year, slots: data.slots };
    const day = (date) => {
      const items = map.get(date) || [];
      const status = dayStatus(date, items, context);
      /* Classes only take place on days of service. */
      const lessons = status.type === 'service' && layers.classes !== false
        ? data.slots.filter((s) => s.day === weekday(date)).map((s) => ({
          key: `class:${s.id}:${date}`, source: 'class', kind: 'class', date, title: s.subject,
          location: s.classes?.name || '', start: s.start_time?.slice(0, 5), end: s.end_time?.slice(0, 5), color: 'hsl(var(--primary))',
        }))
        : [];
      const shown = items.filter((i) => layers[i.source === 'personal' ? 'personal' : i.kind] !== false);
      return { date, status, items: [...shown, ...lessons].sort(byTime) };
    };
    return day;
  }, [data, role]);

  return useMemo(() => ({ ...data, viewer, me, school: data.school, schoolId: school, build, reload }), [data, viewer, me, school, build, reload]);
}
