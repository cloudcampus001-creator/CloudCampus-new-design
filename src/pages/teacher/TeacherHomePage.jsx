import React, { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Calendar, BookOpen, Clock, Bell, ChevronRight, Activity, GraduationCap, Upload } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Helmet } from 'react-helmet';
import { useNavigate } from 'react-router-dom';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import PageTransition from '@/components/PageTransition';
import { ChartSkeleton } from '@/components/Skeletons';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

const GlassTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-xl px-3 py-2 text-sm">
      <p className="font-medium mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="font-medium text-muted-foreground">{p.name}: {p.value}</p>
      ))}
    </div>
  );
};

const TeacherHomePage = ({ unreadCount = 0 }) => {
  const navigate  = useNavigate();
  const { t }     = useLanguage();
  const [loading, setLoading]       = useState(true);
  const [timetable, setTimetable]   = useState([]);
  const [logTrend, setLogTrend]     = useState([]);

  const teacherId = localStorage.getItem('userId');
  const userName  = localStorage.getItem('userName') || 'Teacher';

  const load = useCallback(async () => {
    if (!teacherId) return;
    setLoading(true);
    try {
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const currentDay = days[new Date().getDay()];

      const [{ data: ttData }, { data: logs }] = await Promise.all([
        supabase.from('timetables').select('*, classes(name)')
          .eq('teacher_id', teacherId).eq('day_of_week', currentDay).order('start_time'),
        supabase.from('e_logbook_entries').select('created_at')
          .eq('teacher_id', teacherId).order('created_at', { ascending: true }),
      ]);

      setTimetable(ttData || []);

      /* log trend by month */
      const monthMap = {};
      (logs || []).forEach(l => {
        const m = new Date(l.created_at).toLocaleString('default', { month: 'short' });
        monthMap[m] = (monthMap[m] || 0) + 1;
      });
      const trend = Object.entries(monthMap).slice(-6).map(([month, count]) => ({ month, count }));
      setLogTrend(trend.length ? trend : [{ month: '—', count: 0 }]);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [teacherId]);

  useEffect(() => { load(); }, [load]);

  const hour     = new Date().getHours();
  const greeting = hour < 12 ? t('goodMorning') : hour < 17 ? t('goodAfternoon') : t('goodEvening');

  /* current active period */
  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;

  return (
    <>
      <Helmet>
        <title>{t('teacherDashboard')} · CloudCampus</title>
        <meta name="description" content={t('portalTagTeacher')} />
      </Helmet>
      <PageTransition>
        <div className="max-w-3xl mx-auto space-y-4">

          {/* ── Greeting ──────────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl font-display font-bold tracking-tight truncate">
                  {greeting}!
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5 truncate">
                  <span className="font-medium text-foreground">{userName}</span> · {t('role_teacher')}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground bg-surface border border-border px-3 py-1.5 rounded-full shrink-0">
                <Calendar className="h-3.5 w-3.5" />
                {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
              </div>
            </div>
          </motion.div>

          {/* ── Notification CTA ─────────────────────── */}
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}>
            <button
              onClick={() => navigate('/dashboard/teacher/notifications')}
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
                  <span className="text-sm font-medium leading-tight">{t('adminNotifications')}</span>
                  {unreadCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                      {unreadCount}
                    </span>
                  )}
                </span>
                <span className="block text-xs text-muted-foreground truncate">{t('adminNotificationsDesc')}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </button>
          </motion.div>

          {/* ── Timetable ─────────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <div className="border border-border bg-card rounded-xl p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-sm">{t('todaysTimetable')}</h3>
                  <p className="text-xs text-muted-foreground">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                </div>
                <div className="p-2 rounded-lg bg-primary/10 text-primary">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              {loading ? (
                <div className="space-y-2">
                  {[0,1,2].map(i => <div key={i} className="h-14 rounded-xl bg-surface animate-pulse" />)}
                </div>
              ) : timetable.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-surface"><Clock className="h-6 w-6 text-muted-foreground opacity-30" /></div>
                  <p className="text-sm text-muted-foreground">{t('noClassesScheduled')}</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {timetable.map((slot) => {
                    const isNow = slot.start_time?.slice(0,5) <= currentTime && slot.end_time?.slice(0,5) >= currentTime;
                    return (
                      <div key={slot.id} className={cn(
                        'flex items-center gap-3 p-3 rounded-xl border transition-all',
                        isNow
                          ? 'bg-primary/10 border-primary'
                          : 'bg-surface border-border'
                      )}>
                        <div className={cn('p-2 rounded-lg shrink-0', isNow ? 'bg-primary/10 text-primary' : 'bg-card text-muted-foreground')}>
                          <Clock className="h-4 w-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{slot.classes?.name}</p>
                          <p className="text-xs text-muted-foreground">{slot.subject}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={cn('text-xs font-medium', isNow ? 'text-primary' : 'text-muted-foreground')}>
                            {slot.start_time?.slice(0,5)} – {slot.end_time?.slice(0,5)}
                          </p>
                          {isNow && <p className="text-[10px] text-primary font-semibold">● {t('teacherHomeNow')}</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>

          {/* ── Quick actions ─────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <div className="border border-border bg-card rounded-xl p-3 space-y-3">
              <div>
                <h3 className="font-semibold text-sm">{t('quickActions')}</h3>
                <p className="text-xs text-muted-foreground">{t('jumpToSection')}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { icon: Activity,      label: t('liveActivity'), sub: t('teacherHomeELogRegister'),      path: '/dashboard/teacher/activity' },
                  { icon: GraduationCap, label: t('marks'),        sub: t('teacherHomeEnterMarks'),        path: '/dashboard/teacher/marks'    },
                  { icon: Upload,        label: t('publish'),      sub: t('teacherHomeDocsNotifications'), path: '/dashboard/teacher/publish'  },
                ].map((item) => (
                  <button key={item.path} onClick={() => navigate(item.path)}
                    className="flex items-center gap-3 p-3 rounded-xl border border-border bg-surface hover:bg-muted transition-all active:scale-[0.99] text-left">
                    <span className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                      <item.icon className="h-4 w-4" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium leading-tight truncate">{item.label}</span>
                      <span className="block text-xs text-muted-foreground truncate">{item.sub}</span>
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </motion.div>

          {/* ── e-Log activity curve ──────────────────── */}
          {loading ? <ChartSkeleton /> : (
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
              <div className="border border-border bg-card rounded-xl p-3 space-y-3 text-primary">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-sm text-foreground">{t('teacherHomeELogActivity')}</h3>
                    <p className="text-xs text-muted-foreground">{t('teacherHomeEntriesPerMonth')}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-primary/10">
                    <BookOpen className="h-4 w-4" />
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={140}>
                  <AreaChart data={logTrend} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                    <defs>
                      <linearGradient id="logGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="currentColor" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="currentColor" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.1} />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'currentColor' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: 'currentColor' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<GlassTooltip />} />
                    <Area type="monotone" dataKey="count" name={t('teacherHomeLogs')} stroke="currentColor" strokeWidth={2.5}
                      fill="url(#logGrad)" dot={{ fill: 'currentColor', r: 3, strokeWidth: 0 }} activeDot={{ r: 5, strokeWidth: 0 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
          )}

        </div>
      </PageTransition>
    </>
  );
};

export default TeacherHomePage;
