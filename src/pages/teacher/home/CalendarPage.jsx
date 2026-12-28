import React, { useState } from 'react';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import useTeacherSchedule, { useNow } from '@/hooks/useTeacherSchedule';
import { DAY_NAMES, hhmm, isRunning, slotsForDay } from '@/lib/teacherLessons';
import { ListSkeleton } from '@/components/ui/kit';
import { cn } from '@/lib/utils';
import { LoadError } from './shared';

const CalendarPage = () => {
  const { t } = useLanguage();
  const now = useNow();
  const today = DAY_NAMES[now.getDay()];
  const { timetable, loading, error, reload } = useTeacherSchedule(now);
  const [day, setDay] = useState(today);

  /* Monday to Friday, plus a weekend day only if it is today or has lessons. */
  const days = [...DAY_NAMES.slice(1), DAY_NAMES[0]].filter(
    (d, i) => i < 5 || d === today || timetable.some((s) => s.day_of_week === d),
  );
  const slots = slotsForDay(timetable, day);

  return (
    <>
      <Helmet><title>{t('th_calendar')} · CloudCampus</title></Helmet>
      <h1 className="mb-4 text-xl font-bold">{t('th_myTimetable')}</h1>
      <div role="group" className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {days.map((d) => (
          <button key={d} type="button" aria-pressed={d === day} onClick={() => setDay(d)}
            className={cn('min-h-[56px] min-w-[52px] flex-1 rounded-2xl text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              d === day ? 'bg-board text-white' : 'bg-card text-muted-foreground')}>
            {t(`day_${d.toLowerCase()}`).slice(0, 3)}
            <span className={cn('mx-auto mt-1 block h-1.5 w-1.5 rounded-full', d === today ? 'bg-leaf' : 'bg-transparent')} />
          </button>
        ))}
      </div>

      {loading ? <ListSkeleton rows={4} /> : error ? <LoadError onRetry={reload} /> : slots.length === 0 ? (
        <p className="rounded-2xl bg-card p-5 text-sm text-muted-foreground">{t('th_noClassThatDay')}</p>
      ) : (
        <ol className="space-y-3">
          {slots.map((slot) => {
            const running = day === today && isRunning(slot, now);
            return (
              <li key={slot.id} className={cn('flex gap-4 rounded-2xl p-4', running ? 'bg-board text-white' : 'bg-card')}>
                <div className="w-14 shrink-0 text-sm font-bold">
                  <p>{hhmm(slot.start_time)}</p>
                  <p className={running ? 'text-white/60' : 'text-muted-foreground'}>{hhmm(slot.end_time)}</p>
                </div>
                <div className={cn('min-w-0 flex-1 border-l-2 pl-4', running ? 'border-leaf' : 'border-primary')}>
                  <p className="truncate font-bold">{slot.subject}</p>
                  <p className={cn('truncate text-sm', running ? 'text-leaf' : 'text-muted-foreground')}>
                    {slot.classes?.name}{running ? ` · ${t('th_now')}` : ''}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
};

export default CalendarPage;
