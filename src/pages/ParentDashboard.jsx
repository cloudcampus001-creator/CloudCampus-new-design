import React, { useState, useEffect, useCallback } from 'react';
import { clearDeviceData } from '@/lib/remember';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { Home, FileText, Shield, BookOpen, UsersRound, CalendarDays } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/lib/customSupabaseClient';
import { useDeviceNotifications } from '@/hooks/useDeviceNotifications';
import AppShell from '@/components/AppShell';
import ProfileSheet from '@/components/ProfileSheet';
import CalendarScreen from '@/components/calendar/CalendarScreen';

import OverviewPage            from '@/pages/parent/OverviewPage';
import DocsPage                from '@/pages/parent/DocsPage';
import DisciplinePage          from '@/pages/parent/DisciplinePage';
import LibraryPage             from '@/pages/parent/LibraryPage';
import ChatPage                from '@/pages/parent/ChatPage';
import ParentNotificationsPage from '@/pages/parent/ParentNotificationsPage';
import ParentYearEndPage       from '@/pages/parent/ParentYearEndPage';
import ParentReportCardPage     from '@/pages/parent/ParentReportCardPage';
import { useYearStatus }        from '@/hooks/useYearStatus';

const ParentDashboard = () => {
  const { yearStatus, loading: yearLoading } = useYearStatus();
  const yearIsClosed = yearStatus?.status === 'closed' || yearStatus?.status === 'suspended';
  const location    = useLocation();
  const navigate    = useNavigate();
  const { signOut } = useAuth();
  const { t }       = useLanguage();

  const [profileOpen, setProfileOpen]     = useState(false);
  const [unreadCount, setUnreadCount]     = useState(0);
  const [studentClassName, setStudentClassName] = useState('');
  const [schoolName, setSchoolName]       = useState('');

  useDeviceNotifications();

  const userName         = localStorage.getItem('userName')         || '';
  const studentName      = localStorage.getItem('studentName')      || 'Student';
  const classId          = localStorage.getItem('classId');
  const schoolId         = localStorage.getItem('schoolId');
  const studentMatricule = localStorage.getItem('studentMatricule');

  /* ── Fetch class name ──────────────────────────────── */
  useEffect(() => {
    if (!classId) return;
    supabase.from('classes').select('name').eq('id', parseInt(classId)).single()
      .then(({ data }) => { if (data?.name) setStudentClassName(data.name); });
  }, [classId]);

  /* ── Fetch school name ─────────────────────────────── */
  useEffect(() => {
    if (!schoolId) return;
    supabase.from('schools').select('name').eq('id', parseInt(schoolId)).maybeSingle()
      .then(({ data }) => { if (data?.name) setSchoolName(data.name); });
  }, [schoolId]);

  /* ── Unread count ──────────────────────────────────── */
  const syncUnread = useCallback(async () => {
    if (!schoolId) return;
    const key    = `notif_read_at_${schoolId}_${studentMatricule}`;
    const readAt = localStorage.getItem(key) || '1970-01-01';
    const { data } = await supabase
      .from('notifications').select('id, target_type, target_id, audience_type, student_matricule')
      .eq('school_id', parseInt(schoolId)).gt('created_at', readAt);
    if (!data) return;
    const count = data.filter(n =>
      (n.audience_type !== 'student' || String(n.student_matricule) === String(studentMatricule)) && (
      n.target_type === 'school' ||
      (n.target_type === 'class'  && String(n.target_id) === String(classId)) ||
      (n.target_type === 'parent' && String(n.target_id) === String(studentMatricule)))
    ).length;
    setUnreadCount(count);
  }, [schoolId, classId, studentMatricule]);

  useEffect(() => { syncUnread(); }, [syncUnread]);

  /* ── Realtime badge ────────────────────────────────── */
  useEffect(() => {
    if (!schoolId) return;
    const ch = supabase.channel(`badge_${schoolId}_${studentMatricule}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications',
          filter: `school_id=eq.${parseInt(schoolId)}` },
        () => syncUnread()
      ).subscribe();
    return () => supabase.removeChannel(ch);
  }, [schoolId, studentMatricule, syncUnread]);

  /* ── Clear badge when on notifications page ───────── */
  useEffect(() => {
    if (location.pathname.includes('/notifications')) {
      const key = `notif_read_at_${schoolId}_${studentMatricule}`;
      localStorage.setItem(key, new Date().toISOString());
      setUnreadCount(0);
    }
  }, [location.pathname, schoolId, studentMatricule]);

  const handleSignOut = async () => { await signOut(); clearDeviceData(); navigate('/'); };

  const navItems = [
    { icon: Home,          label: t('overview'),   to: '/dashboard/parent',            end: true },
    { icon: CalendarDays,  label: t('cal_calendar'), to: '/dashboard/parent/calendar' },
    { icon: FileText,      label: t('documents'),  to: '/dashboard/parent/docs'       },
    { icon: Shield,        label: t('discipline'), to: '/dashboard/parent/discipline' },
    { icon: BookOpen,      label: t('library'),    to: '/dashboard/parent/library'    },
    { icon: UsersRound, label: t('cm_community'), to: '/dashboard/parent/chat'       },
  ];

  return (
    <>
      <AppShell
        navItems={navItems}
        user={{ name: studentName, roleLabel: studentClassName || t('role_parent') }}
        unreadCount={unreadCount}
        onNotificationsClick={() => navigate('/dashboard/parent/notifications')}
        onProfileClick={() => setProfileOpen(true)}
        onSignOut={handleSignOut}
        schoolName={schoolName}
      >
        {!yearLoading && yearIsClosed ? (
          <ParentYearEndPage closedYear={yearStatus.year} />
        ) : (
          <AnimatePresence mode="wait">
            <Routes location={location} key={location.pathname}>
              <Route path="/"              element={<OverviewPage unreadCount={unreadCount} />} />
              <Route path="/calendar"      element={<CalendarScreen role="parent" />} />
              <Route path="/docs"          element={<DocsPage />} />
              <Route path="/discipline"    element={<DisciplinePage />} />
              <Route path="/library"       element={<LibraryPage />} />
              <Route path="/chat"          element={<ChatPage />} />
              <Route path="/notifications" element={<ParentNotificationsPage />} />
              <Route path="/report-card"   element={<ParentReportCardPage />} />
            </Routes>
          </AnimatePresence>
        )}
      </AppShell>

      <ProfileSheet
        open={profileOpen} onClose={() => setProfileOpen(false)}
        userName={userName} roleLabel={t('role_parent')}
        onSignOut={handleSignOut}
        isParent studentName={studentName} studentClass={studentClassName}
      />
    </>
  );
};

export default ParentDashboard;
