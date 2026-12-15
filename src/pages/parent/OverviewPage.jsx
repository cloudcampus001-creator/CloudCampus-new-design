import React, { useEffect, useState, useCallback } from 'react';
import { Bell, BookOpen, Calendar, CheckCircle, Clock } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Helmet } from 'react-helmet';
import { useNavigate } from 'react-router-dom';
import PageTransition from '@/components/PageTransition';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  PageHeader, StatTile, ListCard, ListRow, EmptyState, ListSkeleton,
} from '@/components/ui/kit';

const OverviewPage = ({ unreadCount = 0 }) => {
  const navigate = useNavigate();
  const { t, formatDate } = useLanguage();
  const [loading, setLoading]           = useState(true);
  const [assignments, setAssignments]   = useState([]);
  const [absenceHours, setAbsenceHours] = useState(0);

  const studentMatricule = localStorage.getItem('studentMatricule');
  const classId          = localStorage.getItem('classId');
  const schoolId         = localStorage.getItem('schoolId');
  const studentName      = localStorage.getItem('studentName');

  const load = useCallback(async () => {
    if (!schoolId) return;
    setLoading(true);
    try {
      const [{ data: assignData }, { data: absData }] = await Promise.all([
        supabase.from('documents')
          .select('*')
          .eq('class_id', parseInt(classId))
          .eq('document_type', 'assignment'),
        supabase.from('absences')
          .select('hours')
          .eq('student_matricule', studentMatricule),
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
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [schoolId, classId, studentMatricule]);

  useEffect(() => { load(); }, [load]);

  const hour         = new Date().getHours();
  const greeting     = hour < 12 ? t('goodMorning') : hour < 17 ? t('goodAfternoon') : t('goodEvening');
  const dateLabel    = formatDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' });
  const subjectChip  = [...new Set(assignments.map(a => a.subject).filter(Boolean))].slice(0, 2).join(', ');
  const notificationsPath = '/dashboard/parent/notifications';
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
            title={t('notifications')}
            action={(
              <button
                type="button"
                onClick={() => navigate(notificationsPath)}
                className="text-xs font-semibold text-primary transition-colors hover:underline"
              >
                {t('view')}
              </button>
            )}
          >
            <ListRow
              icon={Bell}
              tone={unreadCount > 0 ? 'primary' : 'ink'}
              title={unreadCount > 0 ? `${unreadCount} ${t('unreadNotifications')}` : t('noNotifications')}
              subtitle={unreadCount > 0 ? t('viewAllNotifications') : t('noNotificationsDesc')}
              unread={unreadCount > 0}
              onClick={() => navigate(notificationsPath)}
            />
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
