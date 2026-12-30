import React, { useState, useEffect, useCallback } from 'react';
import { clearDeviceData } from '@/lib/remember';
import { Routes, Route, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { House, CalendarDays, BookOpen, UsersRound } from 'lucide-react';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { supabase } from '@/lib/customSupabaseClient';
import { useDeviceNotifications } from '@/hooks/useDeviceNotifications';
import FloatingNav from '@/components/nav/FloatingNav';

import TeacherHome             from '@/pages/teacher/home/TeacherHome';
import CalendarScreen from '@/components/calendar/CalendarScreen';
import TimetablePage           from '@/pages/teacher/home/TimetablePage';
import LessonPage              from '@/pages/teacher/home/LessonPage';
import SyllabusPage            from '@/pages/teacher/home/SyllabusPage';
import AcademicPage            from '@/pages/teacher/home/AcademicPage';
import ProfilePage             from '@/pages/teacher/home/ProfilePage';
import { BackHeader }          from '@/pages/teacher/home/shared';
import MarksPage               from '@/pages/teacher/MarksPage';
import PublishPage             from '@/pages/teacher/PublishPage';
import TeacherChatPage         from '@/pages/teacher/TeacherChatPage';
import TeacherNotificationsPage from '@/pages/teacher/TeacherNotificationsPage';
import TeacherYearClosedPage    from '@/pages/teacher/TeacherYearClosedPage';
import { useYearStatus }         from '@/hooks/useYearStatus';

const ROOT = '/dashboard/teacher';

const TeacherDashboard = () => {
  const { yearStatus, loading: yearLoading } = useYearStatus();
  const yearIsClosed = yearStatus?.status === 'closed';
  const location    = useLocation();
  const navigate    = useNavigate();
  const { signOut } = useAuth();
  const { t }       = useLanguage();

  const [unreadCount, setUnreadCount]     = useState(0);

  useDeviceNotifications();

  const teacherId = localStorage.getItem('userId');
  const schoolId  = localStorage.getItem('schoolId');

  /* ── unread count (school-wide + teacher-targeted) ─── */
  const syncUnread = useCallback(async () => {
    if (!schoolId) return;
    const key    = `notif_read_at_teacher_${schoolId}_${teacherId}`;
    const readAt = localStorage.getItem(key) || '1970-01-01';
    const { data } = await supabase
      .from('notifications').select('id, target_type, target_id')
      .eq('school_id', parseInt(schoolId)).gt('created_at', readAt);
    if (!data) return;
    const count = data.filter(n =>
      n.target_type === 'school' ||
      (n.target_type === 'teacher' && String(n.target_id) === String(teacherId))
    ).length;
    setUnreadCount(count);
  }, [schoolId, teacherId]);

  useEffect(() => { syncUnread(); }, [syncUnread]);

  useEffect(() => {
    if (!schoolId) return;
    const ch = supabase.channel(`badge_teacher_${schoolId}_${teacherId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `school_id=eq.${parseInt(schoolId)}` },
        () => syncUnread()
      ).subscribe();
    return () => supabase.removeChannel(ch);
  }, [schoolId, teacherId, syncUnread]);

  useEffect(() => {
    if (location.pathname.includes('/notifications')) {
      const key = `notif_read_at_teacher_${schoolId}_${teacherId}`;
      localStorage.setItem(key, new Date().toISOString());
      setUnreadCount(0);
    }
  }, [location.pathname, schoolId, teacherId]);

  const handleSignOut = async () => { await signOut(); clearDeviceData(); navigate('/'); };
  /* The class goes on <html> so dialogs and toasts get the theme too. */
  useEffect(() => {
    document.documentElement.classList.add('teacher-theme');
    return () => document.documentElement.classList.remove('teacher-theme');
  }, []);

  const tabs = [
    { icon: House,         label: t('th_home'),      to: ROOT, end: true, also: [`${ROOT}/profile`, `${ROOT}/timetable`] },
    { icon: CalendarDays,  label: t('cal_calendar'),  to: `${ROOT}/calendar` },
    { icon: BookOpen, label: t('th_academic'),  to: `${ROOT}/academic`, also: [`${ROOT}/marks`, `${ROOT}/publish`] },
    { icon: UsersRound,    label: t('th_community'), to: `${ROOT}/community` },
  ];

  /* Old pages have no back button of their own. */
  const back = (page) => <><BackHeader title="" />{page}</>;

  return (
    <div className="min-h-dvh bg-background font-sans text-foreground">
      <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4">
        {!yearLoading && yearIsClosed ? (
          location.pathname === `${ROOT}/profile`
            ? <ProfilePage onSignOut={handleSignOut} />
            : (
              <>
                {/* The closed-year page still needs a way to reach sign out. */}
                <div className="mb-3 flex justify-end">
                  <button type="button" onClick={() => navigate(`${ROOT}/profile`)}
                    className="min-h-[44px] rounded-full bg-card px-5 text-sm font-bold">{t('profile')}</button>
                </div>
                <TeacherYearClosedPage closedYear={yearStatus.year} />
              </>
            )
        ) : (
          <Routes>
            <Route path="/"              element={<TeacherHome unreadCount={unreadCount} onProfileClick={() => navigate(`${ROOT}/profile`)} />} />
            <Route path="/profile"       element={<ProfilePage onSignOut={handleSignOut} />} />
            <Route path="/calendar"      element={<CalendarScreen role="teacher" />} />
            <Route path="/timetable"     element={<TimetablePage />} />
            <Route path="/academic"      element={<AcademicPage />} />
            <Route path="/community"     element={<TeacherChatPage />} />
            <Route path="/lesson"        element={<LessonPage />} />
            <Route path="/syllabus"      element={<SyllabusPage />} />
            <Route path="/marks"         element={<MarksPage />} />
            <Route path="/publish"       element={<PublishPage />} />
            <Route path="/notifications" element={back(<TeacherNotificationsPage />)} />
            <Route path="/activity"      element={<Navigate to={`${ROOT}/lesson`} replace />} />
            <Route path="/chat"          element={<Navigate to={`${ROOT}/community`} replace />} />
          </Routes>
        )}
      </main>

      <FloatingNav items={tabs} activeClassName="bg-leaf text-board" />
    </div>
  );
};

export default TeacherDashboard;
