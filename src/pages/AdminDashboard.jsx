
import React, { useState, useEffect } from 'react';
import { Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, Users, LogOut, Menu, Cloud, CalendarClock, MessageSquare, School, BookMarked, MapPin, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LogoDropdown } from '@/components/LogoDropdown';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { useDeviceNotifications } from '@/hooks/useDeviceNotifications';
import ProfileSheet from '@/components/ProfileSheet';
import AdminHome from '@/pages/admin/AdminHome';
import AdminUsersPage from '@/pages/admin/AdminUsersPage';
import AdminTimetablePage from '@/pages/admin/AdminTimetablePage';
import AdminChatPage from '@/pages/admin/AdminChatPage';
import AdminClassesPage from '@/pages/admin/AdminClassesPage';
import AdminSubjectsLibraryPage from '@/pages/admin/AdminSubjectsLibraryPage';
import AdminSchoolSettingsPage  from '@/pages/admin/AdminSchoolSettingsPage';
import AdminReportTemplatePage from '@/pages/admin/AdminReportTemplatePage';
import AdminAcademicYearPage from '@/pages/admin/AdminAcademicYearPage';
import AdminYearClosedPage   from '@/pages/admin/AdminYearClosedPage';
import { useYearStatus }      from '@/hooks/useYearStatus';

const getInitials = (name = '') => name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) || 'A';

const AdminDashboard = () => {
  const location = useLocation(); const navigate = useNavigate(); const { signOut } = useAuth(); const { t } = useLanguage();
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(true);
  const { yearStatus, loading: yearLoading } = useYearStatus();
  const yearIsClosed = yearStatus?.status === 'closed';
  const [profileOpen, setProfileOpen] = React.useState(false);
  useDeviceNotifications();
  const userName = localStorage.getItem('userName') || t('administratorLabel');
  const navItems = [
    { icon: Home,         label: t('overview'),       path: '/dashboard/administrator',              shortLabel: t('adminShortHome') },
    { icon: Users,        label: t('users'),           path: '/dashboard/administrator/users',        shortLabel: t('adminShortUsers') },
    { icon: School,       label: t('adminClasses'),    path: '/dashboard/administrator/classes',      shortLabel: t('adminShortClasses') },
    { icon: BookMarked,   label: t('adminSubjects'),   path: '/dashboard/administrator/subjects',     shortLabel: t('adminShortSubjects') },
    { icon: CalendarClock,label: t('academicYear'),    path: '/dashboard/administrator/academic-year',  shortLabel: t('academicYearShort') },
    { icon: CalendarClock,label: t('timetables'),      path: '/dashboard/administrator/timetables',   shortLabel: t('adminShortTime') },
    { icon: MapPin,       label: t('schoolSettings') || 'School Settings', path: '/dashboard/administrator/school', shortLabel: t('locationShort') },
    { icon: FileText,     label: t('reportTemplateNav') || 'Report Template',  path: '/dashboard/administrator/report-template', shortLabel: t('reportTemplateNav') ? t('reportTemplateNav').slice(0,8) : 'Template' },
    { icon: MessageSquare,label: t('systemChat'),      path: '/dashboard/administrator/chat',         shortLabel: t('adminShortChat') },
  ];
  const handleSignOut = async () => { await signOut(); localStorage.clear(); navigate('/'); };
  const isActive = (p) => p === '/dashboard/administrator' ? location.pathname === p : location.pathname.startsWith(p);

  return (
    <div className="flex h-screen h-dvh flex-col overflow-hidden md:flex-row bg-background font-sans">
      <motion.aside initial={false} animate={{ width: isSidebarOpen ? 272 : 72 }} transition={{ type: 'spring', stiffness: 300, damping: 30 }}
 className="hidden md:flex flex-col border-r border-border bg-card h-screen h-dvh sticky top-0 z-40 overflow-visible">
        <div className="p-5 flex items-center justify-between h-[72px] shrink-0">
          <AnimatePresence>{isSidebarOpen && (<motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.2 }}>
            <LogoDropdown><div className="flex items-center gap-2 font-display text-xl text-foreground"><Cloud className="h-6 w-6 text-primary" /><span>CloudCampus</span></div></LogoDropdown>
          </motion.div>)}</AnimatePresence>
          <Button variant="ghost" size="icon" onClick={() => setIsSidebarOpen(o => !o)} className="text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg shrink-0"><Menu className="h-5 w-5" /></Button>
        </div>
        <div className="px-3 py-2 flex-1 overflow-y-auto overflow-x-visible">
          {isSidebarOpen && <p className="text-xs text-muted-foreground mb-3 px-2">{t('menu')}</p>}
          <nav className="space-y-1">{navItems.map((item) => { const active = isActive(item.path); return (
            <Link key={item.path} to={item.path} className="relative group block">
              <div className={cn('flex items-center rounded-lg transition-colors text-sm font-medium relative overflow-visible', isSidebarOpen ? 'px-3 py-2.5' : 'px-0 py-2.5 justify-center', active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
 <item.icon className={cn('h-[18px] w-[18px] shrink-0', isSidebarOpen ? 'mr-3' : 'mx-auto')} />
                {isSidebarOpen && <span className="leading-none">{item.label}</span>}
 {!isSidebarOpen && <span className="pointer-events-none absolute left-full ml-3 px-2.5 py-1.5 text-xs font-semibold bg-card border border-border rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-150 whitespace-nowrap z-[9999] translate-x-1 group-hover:translate-x-0">{item.label}</span>}
              </div>
            </Link>
          ); })}</nav>
        </div>
 <div className="p-4 border-t border-border space-y-3 shrink-0">
          <div className={cn('flex items-center gap-2', !isSidebarOpen && 'flex-col')}>
            <ThemeToggle /><LanguageSwitcher />
            {isSidebarOpen ? (
 <button onClick={() => setProfileOpen(true)} className="ml-auto flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 hover:bg-muted transition-colors active:scale-95">
                <div className="h-7 w-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0">{getInitials(userName)}</div>
                <div className="text-sm overflow-hidden text-left"><p className="font-semibold leading-none truncate max-w-[90px]">{userName}</p><p className="text-[10px] text-muted-foreground mt-0.5">{t('administratorLabel')}</p></div>
              </button>
            ) : (
              <button onClick={() => setProfileOpen(true)} className="h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold hover:opacity-80 transition-opacity active:scale-95">{getInitials(userName)}</button>
            )}
          </div>
          <Button variant="destructive" onClick={handleSignOut} className={cn('w-full', isSidebarOpen ? 'justify-start' : 'justify-center px-2')}><LogOut className={cn('h-4 w-4', isSidebarOpen && 'mr-2')} />{isSidebarOpen && <span className="text-sm">{t('logout')}</span>}</Button>
        </div>
      </motion.aside>

 <div className="md:hidden flex items-center justify-between px-4 h-14 border-b border-border bg-card sticky top-0 z-50">
        <LogoDropdown><div className="flex items-center gap-2 font-display text-base text-foreground"><Cloud className="h-5 w-5 text-primary" /><span>CloudCampus</span></div></LogoDropdown>
        <div className="flex items-center gap-1.5"><LanguageSwitcher /><ThemeToggle />
          <button onClick={() => setProfileOpen(true)} className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold">{getInitials(userName)}</button>
        </div>
      </div>

      <main className="flex-1 min-h-0 overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-8">
        <Routes>
          <Route index element={!yearLoading && yearIsClosed ? <AdminYearClosedPage closedYear={yearStatus.year} /> : <AdminHome />} />
          <Route path="/users"      element={<AdminUsersPage />} />
          <Route path="/classes"    element={<AdminClassesPage />} />
          <Route path="/timetables" element={<AdminTimetablePage />} />
          <Route path="/subjects"   element={<AdminSubjectsLibraryPage />} />
          <Route path="/school"           element={<AdminSchoolSettingsPage />} />
          <Route path="/report-template"  element={<AdminReportTemplatePage />} />
          <Route path="academic-year" element={<AdminAcademicYearPage />} />
          <Route path="chat"          element={<AdminChatPage />} />
          <Route path="*" element={!yearLoading && yearIsClosed ? <AdminYearClosedPage closedYear={yearStatus.year} /> : <AdminHome />} />
        </Routes>
        </div>
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] overflow-x-auto">
        <div className="flex items-stretch">{navItems.map((item) => { const active = isActive(item.path); return (
          <Link key={item.path} to={item.path} className="flex-1 min-w-[72px] min-h-[56px]">
            <div className={cn('flex flex-col items-center justify-center h-full gap-1 px-2 transition-colors', active ? 'text-primary border-t-2 border-primary' : 'text-muted-foreground hover:bg-muted')}>
              <item.icon className="h-[18px] w-[18px]" />
              <span className="text-[11px] leading-none truncate w-full text-center">{item.shortLabel}</span>
            </div>
          </Link>
        ); })}</div>
      </nav>

      <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} userName={userName} roleLabel={t('administratorLabel')} onSignOut={handleSignOut} />
    </div>
  );
};
export default AdminDashboard;
