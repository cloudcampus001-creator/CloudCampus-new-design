import React, { useEffect, useState, useCallback } from 'react';
import { BookOpen, Calendar, CheckCircle, Clock } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Helmet } from 'react-helmet';
import { useNavigate } from 'react-router-dom';
import PageTransition from '@/components/PageTransition';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import {
  PageHeader, StatTile, ListCard, ListRow, EmptyState, ListSkeleton,
} from '@/components/ui/kit';

const relTime = (date, t) => {
  const mins = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (mins < 1) return t('notifJustNow');
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

const OverviewPage = () => {
  const navigate = useNavigate();
  const { t, formatDate } = useLanguage();
  const [loading, setLoading]                       = useState(true);
  const [assignments, setAssignments]               = useState([]);
  const [absenceHours, setAbsenceHours]             = useState(0);
  const [recentNotifications, setRecentNotifications] = useState([]);

  const studentMatricule = localStorage.getItem('studentMatricule');
  const classId          = localStorage.getItem('classId');
  const schoolId         = localStorage.getItem('schoolId');
  const studentName      = localStorage.getItem('studentName');

  const load = useCallback(async () => {
    if (!schoolId) return;
    setLoading(true);
    try {
      const notificationFilter = [
        'target_type.eq.school',
        classId ? `and(target_type.eq.class,target_id.eq.${classId})` : null,
        studentMatricule ? `and(target_type.eq.parent,target_id.eq.${studentMatricule})` : null,
      ].filter(Boolean).join(',');

      const [{ data: assignData }, { data: absData }, { data: notifData }] = await Promise.all([
        supabase.from('documents')
          .select('*')
          .eq('class_id', parseInt(classId))
          .eq('document_type', 'assignment'),
        supabase.from('absences')
          .select('hours')
          .eq('student_matricule', studentMatricule),
        supabase.from('notifications')
          .select('*')
          .eq('school_id', schoolId)
          .or(notificationFilter)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

      const today = new Date();
      const isToday = (value) => {
        if (!value) return false;
        const date = new Date(value);
        return !Number.isNaN(date.getTime()) &&
          date.getFullYear() === today.getFullYear() &&
          date.getMonth() === today.getMonth() &&
          date.getDate() === today.getDate();
      };

      setAssignments((assignData || []).filter(a =>
        isToday(a.created_at) || isToday(a.due_date) || isToday(a.dueDate)
      ));
      setAbsenceHours((absData || []).reduce((sum, a) => sum + (Number(a.hours) || 0), 0));
      const isRelevant = (n) =>
        (n.audience_type !== 'student' || String(n.student_matricule) === String(studentMatricule)) && (
        n.target_type === 'school' ||
        (n.target_type === 'class' && String(n.target_id) === String(classId)) ||
        (n.target_type === 'parent' && String(n.target_id) === String(studentMatricule)));
      setRecentNotifications((notifData || []).filter(isRelevant).slice(0, 3));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [schoolId, classId, studentMatricule]);

  useEffect(() => { load(); }, [load]);

  const hour         = new Date().getHours();
  const greeting     = hour < 12 ? t('goodMorning') : hour < 17 ? t('goodAfternoon') : t('goodEvening');
  const dateLabel    = formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' });
  const subjectChip  = [...new Set(assignments.map(a => a.subject).filter(Boolean))].slice(0, 2).join(', ');
  const notificationsPath = '/dashboard/parent/notifications';
  const readKey      = `notif_read_at_${schoolId}_${studentMatricule}`;
  const readAt       = localStorage.getItem(readKey) || '1970-01-01';
  const isUnread     = (n) => new Date(n.created_at).getTime() > new Date(readAt).getTime();
  const assignmentTitle = (a) => a.title || a.file_name || a.subject || t('assignment');

  return (
    <>
      <Helmet>
        <title>{t('overview')} — {studentName || t('role_parent')} · CloudCampus</title>
        <meta name="description" content={t('hereIsWhat')} />
      </Helmet>
      <PageTransition>
        <div className="mx-auto max-w-3xl space-y-4">
          <PageHeader
            title={`${greeting}!`}
            subtitle={(
              <>
                {t('hereIsWhat')}{' '}
                <span className="font-semibold text-foreground">{studentName || t('studentLabel')}</span>{' '}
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

          <ListCard
            title={<span className="font-display text-lg font-bold">{t('notifications')}</span>}
            action={(
              <button
                type="button"
                onClick={() => navigate(notificationsPath)}
                className="text-sm font-bold text-primary transition-colors hover:underline"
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

          <div className="grid grid-cols-2 gap-3">
            <StatTile
              icon={BookOpen}
              tone="sun"
              value={loading ? '—' : assignments.length}
              label={t('parentOverviewTodayAssignments')}
              chip={!loading && subjectChip ? subjectChip : undefined}
            />
            <StatTile
              icon={!loading && absenceHours === 0 ? CheckCircle : Clock}
              tone={!loading && absenceHours === 0 ? 'ok' : 'bad'}
              value={loading ? '—' : `${absenceHours}h`}
              label={t('parentOverviewTotalAbsenceHours')}
            />
          </div>

          {loading && <ListSkeleton rows={2} />}

          {!loading && assignments.length === 0 && (
            <EmptyState
              icon={BookOpen}
              title={t('parentOverviewNoAssignmentsToday')}
            />
          )}

          {!loading && assignments.length > 0 && (
            <ListCard title={t('parentOverviewTodayAssignments')}>
              {assignments.map((assignment) => {
                const title = assignmentTitle(assignment);
                return (
                  <ListRow
                    key={assignment.id}
                    icon={BookOpen}
                    tone="sun"
                    title={title}
                    subtitle={assignment.subject && assignment.subject !== title ? assignment.subject : undefined}
                  />
                );
              })}
            </ListCard>
          )}
        </div>
      </PageTransition>
    </>
  );
};

export default OverviewPage;
