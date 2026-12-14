import React, { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Bell, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Helmet } from 'react-helmet';
import { useNavigate } from 'react-router-dom';
import PageTransition from '@/components/PageTransition';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

const OverviewPage = ({ unreadCount = 0 }) => {
  const navigate = useNavigate();
  const { t }    = useLanguage();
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

  const hour      = new Date().getHours();
  const greeting  = hour < 12 ? t('goodMorning') : hour < 17 ? t('goodAfternoon') : t('goodEvening');
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <>
      <Helmet>
        <title>{t('overview')} — {studentName || t('role_parent')} · CloudCampus</title>
        <meta name="description" content={t('hereIsWhat')} />
      </Helmet>
      <PageTransition>
        <div className="max-w-3xl mx-auto space-y-4">
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl font-display font-semibold tracking-tight truncate">
                  {greeting}!
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5 truncate">
                  {t('hereIsWhat')}{' '}
                  <span className="font-medium text-foreground">{studentName}</span>{' '}
                  {t('today')}.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground bg-surface border border-border px-3 py-1.5 rounded-full shrink-0">
                {dateLabel}
              </div>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
            <button
              onClick={() => navigate('/dashboard/parent/notifications')}
              className={cn(
                'w-full flex items-center gap-3 rounded-xl border bg-card p-3 transition-all hover:bg-muted active:scale-[0.99]',
                unreadCount > 0 ? 'border-primary' : 'border-border'
              )}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <Bell className="h-5 w-5" />
              </span>
              <span className="flex-1 text-left min-w-0">
                <span className="flex items-center gap-2">
                  <span className="text-sm font-medium leading-tight">{t('notifications')}</span>
                  {unreadCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                      {unreadCount}
                    </span>
                  )}
                </span>
                <span className="block text-xs text-muted-foreground truncate">
                  {unreadCount > 0 ? t('viewAllNotifications') : t('noNotificationsDesc')}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="grid grid-cols-2 gap-3"
          >
            <div className="border border-border bg-card rounded-xl p-3">
              <p className="font-display text-2xl tabular-nums">{assignments.length}</p>
              <p className="text-xs text-muted-foreground mt-1">{t('parentOverviewTodayAssignments')}</p>
              {assignments.length === 0 ? (
                <p className="text-xs text-muted-foreground mt-2">{t('parentOverviewNoAssignmentsToday')}</p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {assignments.slice(0, 3).map((assignment) => (
                    <li key={assignment.id} className="text-xs text-muted-foreground truncate">
                      {assignment.title || assignment.file_name || assignment.subject || t('assignment')}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border border-border bg-card rounded-xl p-3">
              <p className="font-display text-2xl tabular-nums">{loading ? '—' : `${absenceHours}h`}</p>
              <p className="text-xs text-muted-foreground mt-1">{t('parentOverviewTotalAbsenceHours')}</p>
            </div>
          </motion.div>
        </div>
      </PageTransition>
    </>
  );
};

export default OverviewPage;
