import React, { useEffect, useState, useCallback } from 'react';
import { Calendar, Clock, BookOpen, ClipboardList, GraduationCap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/customSupabaseClient';
import { Helmet } from 'react-helmet';
import { useNavigate } from 'react-router-dom';
import PageTransition from '@/components/PageTransition';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import {
  PageHeader, ListCard, ListRow, Chip, ListSkeleton,
} from '@/components/ui/kit';

const relTime = (date, t) => {
  const mins = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (mins < 1) return t('notifJustNow');
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

const TeacherHomePage = () => {
  const navigate = useNavigate();
  const { t, formatDate } = useLanguage();
  const [loading, setLoading]             = useState(true);
  const [timetable, setTimetable]         = useState([]);
  const [currentLesson, setCurrentLesson] = useState(null);
  const [nextLesson, setNextLesson]       = useState(null);
  const [logbookDone, setLogbookDone]     = useState(false);
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [openSequence, setOpenSequence]   = useState(null);

  const teacherId = localStorage.getItem('userId');
  const schoolId  = localStorage.getItem('schoolId');
  const userName  = localStorage.getItem('userName') || 'Teacher';

  const load = useCallback(async () => {
    if (!teacherId || !schoolId) return;
    setLoading(true);
    try {
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const currentDay = days[new Date().getDay()];
      const now = new Date();
      const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);

      const notificationFilter = [
        'target_type.eq.school',
        teacherId ? `and(target_type.eq.teacher,target_id.eq.${teacherId})` : null,
      ].filter(Boolean).join(',');

      const [{ data: ttData }, { data: notifData }] = await Promise.all([
        supabase.from('timetables').select('*, classes(name)')
          .eq('teacher_id', teacherId).eq('day_of_week', currentDay).order('start_time'),
        supabase.from('notifications')
          .select('*')
          .eq('school_id', schoolId)
          .or(notificationFilter)
          .order('created_at', { ascending: false })
          .limit(3),
      ]);

      const slots = ttData || [];
      const nowSlot = slots.find(slot => (
        (slot.start_time?.slice(0, 5) ?? '') <= currentTime &&
        (slot.end_time?.slice(0, 5) ?? '') >= currentTime
      )) || null;
      const nextSlot = nowSlot ? null : slots.find(slot => (slot.start_time?.slice(0, 5) ?? '') > currentTime) || null;
      const featured = nowSlot || nextSlot;

      setTimetable(slots);
      setCurrentLesson(nowSlot);
      setNextLesson(nextSlot);

      const isRelevant = (n) =>
        n.target_type === 'school' ||
        (n.target_type === 'teacher' && String(n.target_id) === String(teacherId));
      setRecentNotifications((notifData || []).filter(isRelevant).slice(0, 3));

      const openSequencePromise = (async () => {
        const { data: year } = await supabase
          .from('academic_years')
          .select('*')
          .eq('school_id', parseInt(schoolId))
          .eq('is_current', true)
          .eq('status', 'open')
          .maybeSingle();
        if (!year) return null;
        const { data: seqs } = await supabase
          .from('sequences')
          .select('*, terms(name, term_index)')
          .eq('school_id', parseInt(schoolId))
          .eq('academic_year_id', year.id)
          .order('sequence_index');
        return (seqs || []).find(s => s.status === 'open') || null;
      })();

      const logbookPromise = featured
        ? supabase
          .from('e_logbook_entries')
          .select('id')
          .eq('teacher_id', parseInt(teacherId))
          .eq('class_id', featured.class_id)
          .eq('subject', featured.subject)
          .gte('created_at', todayStart.toISOString())
          .lte('created_at', todayEnd.toISOString())
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        : Promise.resolve({ data: null });

      const [openSeq, { data: entry }] = await Promise.all([openSequencePromise, logbookPromise]);
      setOpenSequence(openSeq);
      setLogbookDone(!!entry);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [teacherId, schoolId]);

  useEffect(() => { load(); }, [load]);

  const hour      = new Date().getHours();
  const greeting  = hour < 12 ? t('goodMorning') : hour < 17 ? t('goodAfternoon') : t('goodEvening');
  const dateLabel = formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' });
  const featured  = currentLesson || nextLesson;
  const notificationsPath = '/dashboard/teacher/notifications';
  const readKey   = `notif_read_at_teacher_${schoolId}_${teacherId}`;
  const readAt    = localStorage.getItem(readKey) || '1970-01-01';
  const isUnread  = (n) => new Date(n.created_at).getTime() > new Date(readAt).getTime();

  return (
    <>
      <Helmet>
        <title>{t('teacherDashboard')} · CloudCampus</title>
        <meta name="description" content={t('portalTagTeacher')} />
      </Helmet>
      <PageTransition>
        <div className="mx-auto max-w-3xl space-y-4">
          <PageHeader
            title={`${greeting}!`}
            subtitle={(
              <>
                {t('hereIsWhat')}{' '}
                <span className="font-semibold text-foreground">{userName || t('role_teacher')}</span>{' '}
                {t('today')}.
              </>
            )}
            action={(
              <span className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-muted-foreground sm:inline-flex">
                <Calendar className="h-3.5 w-3.5" />
                {dateLabel}
              </span>
            )}
          />

          {loading ? <ListSkeleton rows={2} /> : (
            <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
              {featured ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                        {currentLesson ? t('teacherHomeNowCard') : t('teacherHomeNextLesson')}
                      </p>
                      <p className="mt-1 truncate font-display text-xl font-bold">
                        {featured.classes?.name || ''}
                      </p>
                      <p className="truncate text-sm text-muted-foreground">{featured.subject}</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                        {featured.start_time?.slice(0, 5)} – {featured.end_time?.slice(0, 5)}
                      </p>
                    </div>
                    {logbookDone && (
                      <Chip tone="ok" className="shrink-0">{t('teacherHomeLogbookDone')}</Chip>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Link
                      to="/dashboard/teacher/activity?tab=register"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ClipboardList className="h-4 w-4 shrink-0" />
                      {t('teacherHomeTakeRegister')}
                    </Link>
                    <Link
                      to="/dashboard/teacher/activity?tab=elog"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-bold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <BookOpen className="h-4 w-4 shrink-0" />
                      {t('teacherHomeFillELogbook')}
                    </Link>
                  </div>
                </>
              ) : (
                <p className="py-2 text-sm text-muted-foreground">{t('teacherHomeNoLesson')}</p>
              )}
            </div>
          )}

          {loading ? <ListSkeleton rows={3} /> : (
            <ListCard title={t('todaysTimetable')}>
              {timetable.length === 0 ? (
                <div className="border-t border-border px-4 py-4 text-sm text-muted-foreground">
                  {t('noClassesScheduled')}
                </div>
              ) : timetable.map((slot) => {
                const isNow = currentLesson?.id === slot.id;
                return (
                  <ListRow
                    key={slot.id}
                    icon={Clock}
                    tone={isNow ? 'primary' : 'ink'}
                    title={slot.classes?.name || ''}
                    subtitle={slot.subject}
                    meta={`${slot.start_time?.slice(0, 5)} – ${slot.end_time?.slice(0, 5)}`}
                    right={isNow ? <Chip tone="primary">{t('teacherHomeNowCard')}</Chip> : undefined}
                    className={isNow ? 'bg-primary/10' : undefined}
                  />
                );
              })}
            </ListCard>
          )}

          <ListCard
            title={<span className="font-display text-lg font-bold">{t('notifications')}</span>}
            action={(
              <button
                type="button"
                onClick={() => navigate(notificationsPath)}
                className="text-sm font-bold text-primary transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('viewAll')}
              </button>
            )}
          >
            {loading && (
              <div className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
                {t('loading')}
              </div>
            )}

            {!loading && recentNotifications.length === 0 && (
              <div className="border-t border-border px-4 py-3">
                <div className="text-sm font-semibold">{t('noNotifications')}</div>
                <div className="text-[13px] text-muted-foreground">{t('noNotificationsDesc')}</div>
              </div>
            )}

            {!loading && recentNotifications.map((notification) => {
              const unread = isUnread(notification);
              return (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => navigate(notificationsPath)}
                  className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left transition-colors duration-fast hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="min-w-0 flex-1">
                    <span className={cn('block truncate text-[15px]', unread ? 'font-bold' : 'font-semibold')}>
                      {notification.title}
                    </span>
                    {notification.content && (
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {notification.content}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                    {relTime(notification.created_at, t)}
                  </span>
                </button>
              );
            })}
          </ListCard>

          {!loading && openSequence && (
            <ListCard>
              <ListRow
                icon={GraduationCap}
                tone="primary"
                title={t('marksSequenceIsOpen').replace('{seq}', openSequence.name)}
                onClick={() => navigate('/dashboard/teacher/marks')}
              />
            </ListCard>
          )}
        </div>
      </PageTransition>
    </>
  );
};

export default TeacherHomePage;
