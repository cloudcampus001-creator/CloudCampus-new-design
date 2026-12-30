import React, { useCallback, useEffect, useState } from 'react';
import { myKey } from '@/lib/avatars';
import UserAvatar from '@/components/UserAvatar';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ArrowRight, Bell, BookOpen, Check, ChevronDown, Clock, X } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import useTeacherSchedule, { useNow } from '@/hooks/useTeacherSchedule';
import useCampusCheck from '@/hooks/useCampusCheck';
import useCalendar from '@/lib/calendar/useCalendar';
import { hhmm, localDate, nextLesson, teachingList, todayLessons } from '@/lib/teacherLessons';
import { ListSkeleton } from '@/components/ui/kit';
import { cn } from '@/lib/utils';
import { LessonActions, LoadError } from './shared';


/* ── one circle per lesson today ───────────────────────── */
const Circle = ({ lesson, index }) => {
  const { t } = useLanguage();
  const { state } = lesson;
  return (
    <span aria-label={`${index + 1}: ${t(`th_state_${state}`)}`}
      className={cn('grid h-7 w-7 min-[360px]:h-8 min-[360px]:w-8 shrink-0 place-items-center rounded-full border-2 text-xs font-bold', {
        'border-leaf bg-leaf text-board': state === 'done',
        'border-red-500 bg-red-500 text-white': state === 'missed',
        'border-amber-400 bg-amber-400 text-board': state === 'partial',
        'border-white text-white ring-2 ring-white/30': state === 'current',
        'border-white/25 text-white/70': state === 'upcoming',
      })}>
      {state === 'done' ? <Check className="h-4 w-4" strokeWidth={3} />
        : state === 'missed' ? <X className="h-4 w-4" strokeWidth={3} />
        : index + 1}
    </span>
  );
};

const DayCard = ({ lessons, closed }) => {
  const { t } = useLanguage();
  const done = lessons.filter((l) => l.state === 'done').length;
  const count = lessons.length;
  const title = closed ? closed.title
    : count === 0 ? t('th_noClassToday')
    : (count === 1 ? t('th_oneClass') : t('th_manyClasses')).replace('{n}', count);
  return (
    <Link to="/dashboard/teacher/timetable"
      className="flex items-center gap-4 rounded-2xl bg-board p-4 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
      <BookOpen className="h-10 w-10 shrink-0 text-leaf" strokeWidth={1.75} />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold">{title}</span>
        <span className="block text-xs text-leaf">
          {closed ? t(`cal_l_${closed.kind}`) : count === 0 ? t('th_seeTimetable') : t('th_progress').replace('{done}', done).replace('{n}', count)}
        </span>
        {count > 0 && (
          <span className="mt-3 flex flex-wrap gap-1.5 min-[360px]:gap-2">
            {lessons.map((lesson, i) => <Circle key={lesson.id} lesson={lesson} index={i} />)}
          </span>
        )}
      </span>
    </Link>
  );
};

/* ── the lesson happening now ──────────────────────────── */
const CurrentClass = ({ lesson, campus }) => {
  const { t } = useLanguage();
  return (
    <section aria-label={t('th_currentClass')} className="rounded-3xl border-2 border-leaf bg-board p-5 text-white">
      <p className="flex items-center gap-2 text-xs font-bold text-leaf">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full rounded-full bg-leaf opacity-75 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-leaf" />
        </span>
        {t('th_currentClass')}
      </p>
      <h2 className="mt-2 text-2xl font-bold leading-tight">{lesson.subject}</h2>
      <p className="mb-4 mt-1 text-sm text-white/80">
        {lesson.classes?.name} · {t('th_till')} {hhmm(lesson.end_time)}
      </p>
      <LessonActions lesson={lesson} campus={campus} />
    </section>
  );
};

/* ── upcoming class tab ────────────────────────────────── */
const Upcoming = ({ lesson }) => {
  const { t, formatDate } = useLanguage();
  const teacherId = localStorage.getItem('userId');
  const [logs, setLogs] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(null);
  const classId = lesson?.class_id;
  const subject = lesson?.subject;

  const load = useCallback(async () => {
    if (!classId) return undefined;
    setFailed(false);
    const { data, error } = await supabase.from('e_logbook_entries')
      .select('id, topic, sub_topics, created_at')
      .eq('teacher_id', teacherId).eq('class_id', classId).eq('subject', subject)
      .order('created_at', { ascending: false }).limit(10);
    return { data, error };
  }, [teacherId, classId, subject]);

  const run = useCallback((stillCurrent = () => true) => {
    setLogs(null); setOpen(null);
    load().then((res) => {
      if (!res || !stillCurrent()) return;
      if (res.error) setFailed(true); else setLogs(res.data || []);
    });
  }, [load]);

  useEffect(() => {
    let alive = true;
    run(() => alive);
    return () => { alive = false; };
  }, [run]);

  if (!lesson) return <p className="rounded-2xl bg-card p-5 text-sm text-muted-foreground">{t('th_noUpcoming')}</p>;

  const when = lesson.offset === 0 ? t('th_today')
    : lesson.offset === 1 ? t('th_tomorrow')
    : formatDate(lesson.date, { weekday: 'long', day: 'numeric', month: 'short' });

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl bg-board p-4 text-white">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-leaf text-board"><Clock className="h-5 w-5" /></span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">{lesson.classes?.name}</span>
            <span className="block text-sm text-leaf">{when} · {hhmm(lesson.start_time)} - {hhmm(lesson.end_time)}</span>
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-leaf text-board"><BookOpen className="h-5 w-5" /></span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">{lesson.subject}</span>
            <span className="block truncate text-sm text-leaf">
              {logs === null ? '…' : logs[0] ? `${t('th_previous')}: ${logs[0].topic}` : t('th_noPrevious')}
            </span>
          </span>
        </div>
      </div>

      <section>
        <h2 className="mb-2 text-base font-bold">{t('th_recentLogs')}</h2>
        {failed && <LoadError onRetry={() => run()} />}
        {!failed && logs === null && <ListSkeleton rows={3} />}
        {!failed && logs?.length === 0 && <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">{t('th_noLogs')}</p>}
        <div className="space-y-2">
          {logs?.map((log) => (
            <div key={log.id} className="rounded-2xl bg-card">
              <button type="button" aria-expanded={open === log.id} onClick={() => setOpen(open === log.id ? null : log.id)}
                className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{log.topic}</span>
                  <span className="block text-xs text-muted-foreground">{formatDate(log.created_at)}</span>
                </span>
                <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open === log.id && 'rotate-180')} />
              </button>
              {open === log.id && (
                <p className="whitespace-pre-line border-t border-border px-4 py-3 text-sm">{log.sub_topics || t('th_noSubtopics')}</p>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

/* ── my syllabus tab ───────────────────────────────────── */
const SyllabusList = ({ items }) => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  if (!items.length) return <p className="rounded-2xl bg-card p-5 text-sm text-muted-foreground">{t('th_noSubjects')}</p>;
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <button key={`${item.classId}|${item.subject}`} type="button"
          onClick={() => navigate(`/dashboard/teacher/syllabus?${new URLSearchParams({ classId: item.classId, subject: item.subject })}`)}
          className="flex w-full items-center gap-3 rounded-2xl bg-card p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{t('th_syllabusOf').replace('{subject}', item.subject)}</span>
            <span className="block truncate text-sm text-muted-foreground">{t('th_class')}: {item.className}</span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0" />
        </button>
      ))}
    </div>
  );
};

const TeacherHome = ({ unreadCount = 0, onProfileClick }) => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const now = useNow();
  const { timetable, logs, registers, loading, error, reload } = useTeacherSchedule(now);
  const [tab, setTab] = useState(() => sessionStorage.getItem('th_homeTab') || 'upcoming');
  /* A holiday set by the principal cancels the day's lessons. */
  const { build } = useCalendar('teacher');
  const today = localDate(now);
  const ahead = new Date(now);
  ahead.setDate(now.getDate() + 70);
  const dayOf = build(today, localDate(ahead), { classes: false });
  const closedOn = (date) => dayOf(date).status.off || null;
  const closed = closedOn(today);
  const lessons = closed ? [] : todayLessons(timetable, logs, registers, now);
  const current = lessons.find((l) => l.running);
  const campus = useCampusCheck(Boolean(current));
  const name = localStorage.getItem('userName') || t('role_teacher');
  const hour = now.getHours();
  const greeting = hour < 12 ? t('goodMorning') : hour < 17 ? t('goodAfternoon') : t('goodEvening');

  const choose = (value) => { setTab(value); sessionStorage.setItem('th_homeTab', value); };

  return (
    <>
      <Helmet>
        <title>{t('teacherDashboard')} · CloudCampus</title>
        <meta name="description" content={t('portalTagTeacher')} />
      </Helmet>
      <div className="space-y-4">
        <header className="flex items-center gap-3">
          <button type="button" onClick={onProfileClick} aria-label={t('profile')}
            className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-board font-bold text-leaf focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <UserAvatar userKey={myKey()} name={name} fallbackClassName="" className="h-full w-full" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">{greeting}</p>
            <h1 className="truncate text-xl font-bold leading-tight">{name}</h1>
          </div>
          <button type="button" onClick={() => navigate('/dashboard/teacher/notifications')}
            aria-label={unreadCount ? `${t('notifications')} (${unreadCount})` : t('notifications')}
            className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Bell className="h-6 w-6" />
            {unreadCount > 0 && (
              <span className="absolute right-2 top-2 flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
              </span>
            )}
          </button>
        </header>

        {loading ? <ListSkeleton rows={4} /> : error ? <LoadError onRetry={reload} /> : (
          <>
            {current && <CurrentClass lesson={current} campus={campus} />}
            <DayCard lessons={lessons} closed={closed} />

            <div role="group" className="grid grid-cols-2 gap-2">
              {[['upcoming', t('th_upcoming')], ['syllabus', t('th_mySyllabus')]].map(([value, label]) => (
                <button key={value} type="button" aria-pressed={tab === value} onClick={() => choose(value)}
                  className={cn('min-h-[44px] rounded-full border px-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    tab === value ? 'border-primary bg-primary-soft text-primary' : 'border-transparent bg-card text-muted-foreground')}>
                  {label}
                </button>
              ))}
            </div>

            {tab === 'upcoming'
              ? <Upcoming lesson={nextLesson(timetable, now, (date) => Boolean(closedOn(date)))} />
              : <SyllabusList items={teachingList(timetable)} />}
          </>
        )}
      </div>
    </>
  );
};

export default TeacherHome;
