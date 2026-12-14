import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  Bell, AlertTriangle, FileText,
  Calendar, ChevronRight,
} from 'lucide-react';
import { Helmet } from 'react-helmet';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

const Skel = ({ className }) => (
  <div className={cn('animate-pulse rounded-xl bg-surface', className)} />
);

const DisciplineHome = ({ unreadCount = 0 }) => {
  const navigate    = useNavigate();
  const { t } = useLanguage();

  const userName = localStorage.getItem('userName') || t('role_discipline');
  const userId   = localStorage.getItem('userId');

  const [stats,   setStats]   = useState({ pendingJustifications: 0, punishmentsIssued: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      setLoading(true);

      /* ── Stats ── */
      const [{ count: justCount }, { count: punishCount }] = await Promise.all([
        supabase.from('justifications')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending').eq('dm_id', userId),
        supabase.from('punishments')
          .select('id', { count: 'exact', head: true })
          .eq('signaled_by_id', userId).eq('signaled_by_role', 'discipline'),
      ]);

      setStats({ pendingJustifications: justCount || 0, punishmentsIssued: punishCount || 0 });
    } catch (err) {
      console.error('DisciplineHome fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('goodMorning') : hour < 17 ? t('goodAfternoon') : t('goodEvening');
  const firstName = userName.split(' ')[0];

  const quickActions = [
    {
      label: t('dmRecordPunishment'),
      icon:  AlertTriangle,
      path:  '/dashboard/discipline/punishments',
    },
    {
      label: t('dmReviewJustifications'),
      icon:  FileText,
      path:  '/dashboard/discipline/justifications',
    },
  ];

  const dateStr = new Date().toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  /* ── navigate to notifications page ───────────────────── */
  const goToNotifications = () => {
    navigate('/dashboard/discipline/notifications');
  };

  return (
    <>
      <Helmet>
        <title>{t('dmDashboard')} · CloudCampus</title>
        <meta name="description" content={t('dmDashboardDesc')} />
      </Helmet>

      <div className="max-w-3xl mx-auto space-y-4">
        {/* ── Header ──────────────────────────────────────── */}
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{greeting},</p>
            <h1 className="text-xl font-display font-semibold tracking-tight truncate">
              {firstName} 👋
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5 truncate">{t('dmDashboardDesc')}</p>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-border text-muted-foreground text-xs font-medium shrink-0">
            <Calendar className="h-3.5 w-3.5" />
            <span className="capitalize">{dateStr}</span>
          </div>
        </motion.div>

        {/* ── Notification CTA — navigates to notifications page ── */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <button
            onClick={goToNotifications}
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
              <span className="block text-xs text-muted-foreground truncate">{t('dmReceivedNotifsDesc')}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
          </button>
        </motion.div>

        {/* ── 2 Stat cards ────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3">
          {/* Pending Justifications */}
          {loading ? <Skel className="h-24" /> : (
            <button
              onClick={() => navigate('/dashboard/discipline/justifications')}
              className="w-full text-left border border-border bg-card rounded-xl p-3 transition-all hover:bg-muted active:scale-[0.99]"
            >
              <p className="font-display text-2xl tabular-nums">{stats.pendingJustifications}</p>
              <p className="text-xs text-muted-foreground mt-1">{t('dmHomePendingJustifications')}</p>
            </button>
          )}

          {/* Punishments Issued */}
          {loading ? <Skel className="h-24" /> : (
            <button
              onClick={() => navigate('/dashboard/discipline/punishments')}
              className="w-full text-left border border-border bg-card rounded-xl p-3 transition-all hover:bg-muted active:scale-[0.99]"
            >
              <p className="font-display text-2xl tabular-nums">{stats.punishmentsIssued}</p>
              <p className="text-xs text-muted-foreground mt-1">{t('dmHomePunishmentsIssued')}</p>
            </button>
          )}
        </div>

        {/* ── Quick Actions ────────────────────────────────── */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <h2 className="text-xs font-medium text-muted-foreground mb-2 px-0.5">
            {t('dmQuickActions')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.path}
                  onClick={() => navigate(action.path)}
                  className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:bg-muted transition-all active:scale-[0.99] text-left"
                >
                  <span className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-medium flex-1 truncate">{action.label}</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                </button>
              );
            })}
          </div>
        </motion.div>
      </div>
    </>
  );
};

export default DisciplineHome;
