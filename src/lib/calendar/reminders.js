/* Personal reminders while the app is open: a message on screen, and a system notification if allowed. */
import { useEffect } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { myKey } from '@/lib/avatars';
import { expand } from './core';
import { addDays, iso, parse } from './dates';

export default function useReminders(onRemind) {
  useEffect(() => {
    let events = [];
    let live = true;
    let loadedAt = 0;
    const tick = async () => {
      const school = parseInt(localStorage.getItem('schoolId'), 10);
      if (!school || !localStorage.getItem('userRole')) return;
      if (Date.now() - loadedAt > 5 * 60000) {
        loadedAt = Date.now();
        const { data } = await supabase.from('personal_events').select('*').eq('school_id', school).eq('owner_key', myKey()).not('remind_minutes', 'is', null);
        if (!live) return;
        events = data || [];
      }
      const now = new Date();
      const today = iso(now);
      events.flatMap((e) => expand(e, 'personal', today, addDays(today, 1))).forEach((item) => {
        if (item.date !== item.occurrence || item.done) return;
        const at = parse(item.date);
        const [h, m] = (item.start || '08:00').split(':').map(Number);
        at.setHours(h, m);
        const due = at.getTime() - item.event.remind_minutes * 60000;
        const key = `cc_reminded_${item.key}_${item.event.remind_minutes}`;
        if (now.getTime() < due || now.getTime() > at.getTime() + 15 * 60000 || localStorage.getItem(key)) return;
        localStorage.setItem(key, '1');
        onRemind(item);
        try {
          if (window.Notification?.permission === 'granted') new window.Notification(item.title, { body: item.start || item.date, icon: '/logo.png' });
        } catch { /* some phones only allow notifications from a service worker */ }
      });
    };
    tick();
    const timer = setInterval(tick, 30000);
    return () => { live = false; clearInterval(timer); };
  }, [onRemind]);
}
