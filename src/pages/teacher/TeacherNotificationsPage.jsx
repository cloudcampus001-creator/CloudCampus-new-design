import React, { useEffect, useState } from 'react';
import {
  Bell, Calendar, Info, School, User, Paperclip, ExternalLink,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import PageTransition from '@/components/PageTransition';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  PageHeader, Segmented, ListCard, ListRow, Chip, EmptyState, ListSkeleton,
} from '@/components/ui/kit';

/* ── notification type metadata ─────────────────────── */
const TYPE = {
  school:  { key: 'notifSchoolWide', icon: School, tone: 'ink' },
  teacher: { key: 'notifPersonal',   icon: User,   tone: 'sun' },
  default: { key: 'notifGeneral',    icon: Info,   tone: 'primary' },
};
const getMeta = (type) => TYPE[type] || TYPE.default;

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

const groupByDay = (items) => {
  const groups = {};
  items.forEach(n => {
    const key = new Date(n.created_at).toDateString();
    if (!groups[key]) groups[key] = [];
    groups[key].push(n);
  });
  return Object.entries(groups);
};

const TeacherNotificationsPage = () => {
  const { t, formatDate } = useLanguage();
  const [notifs,    setNotifs]    = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [filter,    setFilter]    = useState('all');
  const [selected,  setSelected]  = useState(null);

  const teacherId = localStorage.getItem('userId');
  const schoolId  = localStorage.getItem('schoolId');

  /* ── fetch ──────────────────────────────────────────── */
  useEffect(() => {
    if (!schoolId) return;
    (async () => {
      setLoading(true);
      const { data } = await supabase.from('notifications').select('*')
        .eq('school_id', parseInt(schoolId)).order('created_at', { ascending: false });
      const filtered = (data || []).filter(n =>
        n.target_type === 'school' ||
        (n.target_type === 'teacher' && String(n.target_id) === String(teacherId))
      );
      setNotifs(filtered);
      setLoading(false);
    })();
  }, [schoolId, teacherId]);

  /* ── realtime ───────────────────────────────────────── */
  useEffect(() => {
    if (!schoolId) return;
    const ch = supabase.channel(`teacher_notifs_page_${schoolId}_${teacherId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `school_id=eq.${parseInt(schoolId)}` },
        ({ new: n }) => {
          const isRelevant = n.target_type === 'school' || (n.target_type === 'teacher' && String(n.target_id) === String(teacherId));
          if (isRelevant) setNotifs(prev => [n, ...prev]);
        }
      ).subscribe();
    return () => supabase.removeChannel(ch);
  }, [schoolId, teacherId]);

  const schoolCount   = notifs.filter(n => n.target_type === 'school').length;
  const personalCount = notifs.filter(n => n.target_type === 'teacher').length;

  const FILTERS = [
    { value: 'all', label: t('all'), count: notifs.length },
    ...(schoolCount > 0 ? [{ value: 'school', label: t('notifSchoolWide'), count: schoolCount }] : []),
    ...(personalCount > 0 ? [{ value: 'teacher', label: t('notifPersonal'), count: personalCount }] : []),
  ];

  const visible  = filter === 'all' ? notifs : notifs.filter(n => n.target_type === filter);
  const grouped  = groupByDay(visible);
  const meta     = selected ? getMeta(selected.target_type) : null;

  return (
    <>
      <Helmet>
        <title>{t('adminNotifications')} — CloudCampus</title>
        <meta name="description" content={t('adminNotificationsDesc')} />
      </Helmet>
      <PageTransition>
        <div className="mx-auto max-w-2xl space-y-4">
          <PageHeader
            title={t('adminNotifications')}
            subtitle={loading ? t('loading') : `${notifs.length} ${t('notifications').toLowerCase()}`}
          />

          {!loading && notifs.length > 0 && FILTERS.length > 1 && (
            <Segmented
              value={filter}
              onChange={setFilter}
              options={FILTERS}
            />
          )}

          {loading && <ListSkeleton rows={5} />}

          {!loading && visible.length === 0 && (
            <EmptyState
              icon={Bell}
              title={t('allCaughtUp')}
              text={t('noNotificationsDesc')}
            />
          )}

          {!loading && visible.length > 0 && (
            <div className="space-y-4">
              {grouped.map(([dayKey, dayNotifs]) => (
                <div key={dayKey} className="space-y-1">
                  <div className="px-1 text-sm font-bold text-muted-foreground">
                    {dayLabel(dayNotifs[0].created_at, t, formatDate)}
                  </div>
                  <ListCard>
                    {dayNotifs.map((n) => {
                      const m = getMeta(n.target_type);
                      return (
                        <ListRow
                          key={n.id}
                          icon={m.icon}
                          tone={m.tone}
                          title={<span className="font-semibold">{n.title}</span>}
                          subtitle={n.content}
                          meta={relTime(n.created_at, t)}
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
                {selected.sender_name && (
                  <span className="text-xs text-muted-foreground">
                    {t('notifFrom')}: {selected.sender_name}
                  </span>
                )}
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

export default TeacherNotificationsPage;
