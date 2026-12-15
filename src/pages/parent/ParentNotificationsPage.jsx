import React, { useEffect, useState, useCallback } from 'react';
import {
  Bell, Calendar, User, Paperclip, ExternalLink,
  Megaphone, BookOpen, BookMarked,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import PageTransition from '@/components/PageTransition';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  PageHeader, Segmented, ListCard, ListRow, Chip, EmptyState, ListSkeleton, StatTile,
} from '@/components/ui/kit';

/* ── notification type metadata ─────────────────────── */
const TYPE = {
  school: { key: 'notifSchoolWide', icon: Megaphone, tone: 'ink' },
  class:  { key: 'notifYourClass',  icon: BookOpen,  tone: 'primary' },
  parent: { key: 'notifPersonal',   icon: User,       tone: 'sun' },
};
const getMeta = (type) => TYPE[type] || TYPE.school;

const FILTERS = [
  { value: 'all',    key: 'all' },
  { value: 'school', key: 'parentNotifSchool' },
  { value: 'class',  key: 'parentNotifMyClass' },
  { value: 'parent', key: 'parentNotifForChild' },
];

/* ── helpers ─────────────────────────────────────────── */
const relTime = (date, t) => {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)   return t('notifJustNow');
  if (mins < 60)  return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)   return `${hrs}h`;
  return new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

const dayLabel = (date, t, formatDate) => {
  const d    = new Date(date);
  const now  = new Date();
  const diff = Math.floor((now - d) / 86400000);
  if (diff === 0) return t('notifToday');
  if (diff === 1) return t('notifYesterday');
  return formatDate(date);
};

const isBulletin = (n) => n?.title?.includes('Bulletin') || n?.title?.includes('bulletin') || n?.title?.includes('📊');

const groupByDay = (notifs) => {
  const groups = {};
  notifs.forEach(n => {
    const key = new Date(n.created_at).toDateString();
    if (!groups[key]) groups[key] = [];
    groups[key].push(n);
  });
  return Object.entries(groups);
};

const ParentNotificationsPage = () => {
  const { t, formatDate } = useLanguage();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading]             = useState(true);
  const [filter, setFilter]               = useState('all');
  const [selected, setSelected]           = useState(null);

  const studentMatricule = localStorage.getItem('studentMatricule');
  const classId          = localStorage.getItem('classId');
  const schoolId         = localStorage.getItem('schoolId');
  const readKey          = `notif_read_at_${schoolId}_${studentMatricule}`;
  const [readAt, setReadAt] = useState(() => localStorage.getItem(readKey) || '1970-01-01');

  const isRelevant = useCallback((n) =>
    n.target_type === 'school' ||
    (n.target_type === 'class'  && String(n.target_id) === String(classId)) ||
    (n.target_type === 'parent' && String(n.target_id) === String(studentMatricule)),
  [classId, studentMatricule]);

  useEffect(() => {
    if (!schoolId) return;
    (async () => {
      setLoading(true);
      try {
        const { data } = await supabase
          .from('notifications').select('*')
          .eq('school_id', schoolId)
          .order('created_at', { ascending: false });
        setNotifications((data || []).filter(isRelevant));
      } finally { setLoading(false); }
    })();
  }, [schoolId, isRelevant]);

  useEffect(() => {
    if (!schoolId) return;
    const ch = supabase.channel(`notif_page_${schoolId}_${studentMatricule}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `school_id=eq.${parseInt(schoolId)}` },
        ({ new: n }) => { if (isRelevant(n)) setNotifications(prev => [n, ...prev]); }
      ).subscribe();
    return () => supabase.removeChannel(ch);
  }, [schoolId, isRelevant, studentMatricule]);

  useEffect(() => {
    const key = `notif_read_at_${schoolId}_${studentMatricule}`;
    localStorage.setItem(key, new Date().toISOString());
  }, []);

  const isUnread = (n) => new Date(n.created_at).getTime() > new Date(readAt).getTime();
  const unreadCount = notifications.filter(isUnread).length;

  const markAllRead = () => {
    const now = new Date().toISOString();
    localStorage.setItem(readKey, now);
    setReadAt(now);
  };

  const filtered = filter === 'all'
    ? notifications
    : notifications.filter(n => n.target_type === filter);

  const grouped = groupByDay(filtered);
  const meta    = selected ? getMeta(selected.target_type) : null;

  return (
    <>
      <Helmet>
        <title>{t('notifications')} — CloudCampus</title>
        <meta name="description" content={t('viewAllNotifications')} />
      </Helmet>
      <PageTransition>
        <div className="mx-auto max-w-2xl space-y-4">
          <PageHeader
            title={t('notifications')}
            subtitle={loading ? t('loading') : `${notifications.length} ${t('notifications').toLowerCase()}`}
            action={unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="whitespace-nowrap text-sm font-semibold text-primary transition-colors hover:underline"
              >
                {t('parentNotifMarkAllRead')}
              </button>
            )}
          />

          <Segmented
            value={filter}
            onChange={setFilter}
            options={FILTERS.map(f => ({ value: f.value, label: t(f.key) }))}
          />

          {loading && <ListSkeleton rows={5} />}

          {!loading && notifications.length === 0 && (
            <EmptyState
              icon={Bell}
              title={t('noNotifications')}
              text={t('noNotificationsDesc')}
            />
          )}

          {!loading && notifications.length > 0 && filtered.length === 0 && (
            <EmptyState
              icon={Bell}
              title={t('noNotifications')}
              text={t('parentNotifNoFilterResults')}
              action={(
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  {t('all')} →
                </button>
              )}
            />
          )}

          {!loading && filtered.length > 0 && (
            <div className="space-y-4">
              {grouped.map(([dayKey, dayNotifs]) => (
                <div key={dayKey} className="space-y-1">
                  <div className="px-1 text-sm font-bold text-muted-foreground">
                    {dayLabel(dayNotifs[0].created_at, t, formatDate)}
                  </div>
                  <ListCard>
                    {dayNotifs.map((n) => {
                      const m = getMeta(n.target_type);
                      const unread = isUnread(n);
                      return (
                        <ListRow
                          key={n.id}
                          icon={m.icon}
                          tone={m.tone}
                          title={<span className={unread ? 'font-bold' : 'font-medium'}>{n.title}</span>}
                          subtitle={n.content}
                          meta={relTime(n.created_at, t)}
                          unread={unread}
                          onClick={() => setSelected(n)}
                        />
                      );
                    })}
                  </ListCard>
                </div>
              ))}
            </div>
          )}
        </div>
      </PageTransition>

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="max-w-lg">
          {selected && meta && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.title}</DialogTitle>
              </DialogHeader>

              <div className="flex flex-wrap items-center gap-2">
                <Chip tone={meta.tone}>{t(meta.key)}</Chip>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDate(selected.created_at, {
                    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
                  })}
                </span>
              </div>

              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {selected.content}
              </p>

              {selected.file_url && (
                <a
                  href={selected.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-muted"
                >
                  <Paperclip className="h-4 w-4 shrink-0" />
                  <span className="flex-1">{t('notifAttachment')}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              )}

              {isBulletin(selected) && (
                <button
                  type="button"
                  onClick={() => { setSelected(null); navigate('/dashboard/parent/report-card'); }}
                  className="flex w-full items-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  <BookMarked className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left">{t('parentNotifViewBulletins')}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelected(null)}
                className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
              >
                {t('close')}
              </button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ParentNotificationsPage;
