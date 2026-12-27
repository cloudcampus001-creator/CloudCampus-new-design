import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { Home, Activity, GraduationCap, Upload, MessageSquare } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/lib/customSupabaseClient';
import { useDeviceNotifications } from '@/hooks/useDeviceNotifications';
import AppShell from '@/components/AppShell';
import ProfileSheet from '@/components/ProfileSheet';

import TeacherHomePage         from '@/pages/teacher/TeacherHomePage';
import ActivityPage            from '@/pages/teacher/ActivityPage';
import MarksPage               from '@/pages/teacher/MarksPage';
import PublishPage             from '@/pages/teacher/PublishPage';
import TeacherChatPage         from '@/pages/teacher/TeacherChatPage';
import TeacherNotificationsPage from '@/pages/teacher/TeacherNotificationsPage';
import TeacherYearClosedPage    from '@/pages/teacher/TeacherYearClosedPage';
import { useYearStatus }         from '@/hooks/useYearStatus';

const TeacherDashboard = () => {
  const { yearStatus, loading: yearLoading } = useYearStatus();
  const yearIsClosed = yearStatus?.status === 'closed';
  const location    = useLocation();
  const navigate    = useNavigate();
  const { signOut } = useAuth();
  const { t }       = useLanguage();

  const [profileOpen, setProfileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [schoolName, setSchoolName]   = useState('');

  useDeviceNotifications();

  const userName  = localStorage.getItem('userName')  || 'Teacher';
  const teacherId = localStorage.getItem('userId');
  const schoolId  = localStorage.getItem('schoolId');

  /* ── Fetch school name ─────────────────────────────── */
  useEffect(() => {
    if (!schoolId) return;
    supabase.from('schools').select('name').eq('id', parseInt(schoolId)).maybeSingle()
      .then(({ data }) => { if (data?.name) setSchoolName(data.name); });
  }, [schoolId]);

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

  const handleSignOut = async () => { await signOut(); localStorage.clear(); navigate('/'); };

  const navItems = [
    { icon: Home,          label: t('overview'),         to: '/dashboard/teacher',        end: true },
    { icon: Activity,      label: t('teacherTabClass'),  to: '/dashboard/teacher/activity'       },
    { icon: GraduationCap, label: t('marks'),            to: '/dashboard/teacher/marks'          },
    { icon: Upload,        label: t('publish'),          to: '/dashboard/teacher/publish'        },
    { icon: MessageSquare, label: t('chat'),             to: '/dashboard/teacher/chat'           },
  ];

  return (
    <>
      <AppShell
        navItems={navItems}
        user={{ name: userName, roleLabel: t('role_teacher') }}
        unreadCount={unreadCount}
        onNotificationsClick={() => navigate('/dashboard/teacher/notifications')}
        onProfileClick={() => setProfileOpen(true)}
        onSignOut={handleSignOut}
        schoolName={schoolName}
      >
        {!yearLoading && yearIsClosed ? (
          <TeacherYearClosedPage closedYear={yearStatus.year} />
        ) : (
          <AnimatePresence mode="wait">
            <Routes location={location} key={location.pathname}>
              <Route path="/"              element={<TeacherHomePage unreadCount={unreadCount} />} />
              <Route path="/activity"      element={<ActivityPage />} />
              <Route path="/marks"         element={<MarksPage />} />
              <Route path="/publish"       element={<PublishPage />} />
              <Route path="/chat"          element={<TeacherChatPage />} />
              <Route path="/notifications" element={<TeacherNotificationsPage />} />
            </Routes>
          </AnimatePresence>
        )}
      </AppShell>

      <ProfileSheet
        open={profileOpen} onClose={() => setProfileOpen(false)}
        userName={userName} roleLabel={t('role_teacher')}
        onSignOut={handleSignOut}
      />
    </>
  );
};

export default TeacherDashboard;
