import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';

/** Clock that ticks every 30 seconds, and again when the app comes back to the front. */
export function useNow(interval = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, interval);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [interval]);
  return now;
}

const isMissingTable = (error) => error?.code === '42P01' || error?.code === 'PGRST205';

/** Timetable for the week plus what has been submitted today. */
export default function useTeacherSchedule(now) {
  const teacherId = localStorage.getItem('userId');
  const day = now.toDateString();
  const [data, setData] = useState({ timetable: [], logs: [], registers: [], loading: true, error: false });

  const reload = useCallback(async () => {
    if (!teacherId) { setData((d) => ({ ...d, loading: false, error: true })); return; }
    const start = new Date(day);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    const date = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;

    const [tt, logs, regs] = await Promise.all([
      supabase.from('timetables').select('*, classes(name)').eq('teacher_id', teacherId).order('start_time'),
      supabase.from('e_logbook_entries').select('id, class_id, subject, created_at')
        .eq('teacher_id', teacherId)
        .gte('created_at', start.toISOString()).lt('created_at', end.toISOString())
        .order('created_at'),
      supabase.from('register_submissions').select('*')
        .eq('teacher_id', teacherId).eq('lesson_date', date),
    ]);

    const failed = tt.error || logs.error || (regs.error && !isMissingTable(regs.error));
    if (failed) { setData((d) => ({ ...d, loading: false, error: true })); return; }
    setData({
      timetable: tt.data || [],
      logs: logs.data || [],
      registers: regs.error ? null : (regs.data || []),
      loading: false,
      error: false,
    });
  }, [teacherId, day]);

  useEffect(() => { reload(); }, [reload]);

  return { ...data, reload };
}
