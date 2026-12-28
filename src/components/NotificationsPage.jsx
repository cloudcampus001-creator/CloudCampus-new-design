import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { BellRing, Megaphone, UsersRound, User, ShieldCheck, BookMarked, Paperclip, ExternalLink, CheckCheck } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import Popup from '@/components/ui/sheet-dialog';
import { ListSkeleton } from '@/components/ui/kit';
import { cn } from '@/lib/utils';
import useViewer from '@/hooks/useViewer';
import { inInbox, isPersonal, readKey } from '@/lib/audience';

const isBulletin = (n) => /bulletin|report card|📊/i.test(n.title || '');

const look = (n, viewer) => {
  if (isBulletin(n)) return { icon: BookMarked, label: 'cm_kindReport', tint: 'bg-info-soft text-info' };
  if (isPersonal(n, viewer)) return { icon: User, label: 'cm_kindPersonal', tint: 'bg-sun-soft text-sun-ink' };
  if (n.target_type === 'class') return { icon: UsersRound, label: 'cm_kindClass', tint: 'bg-ok-soft text-ok' };
  if (n.target_type === 'staff') return { icon: ShieldCheck, label: 'cm_kindStaff', tint: 'bg-bad-soft text-bad' };
  return { icon: Megaphone, label: 'cm_kindSchool', tint: 'bg-primary-soft text-primary' };
};

const daysAgo = (date) => {
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(new Date()) - start(new Date(date))) / 86400000);
};

const NotificationsPage = ({ role }) => {
  const { t, formatDate, language } = useLanguage();
  const navigate = useNavigate();
  const viewer = useViewer(role);
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const key = readKey(viewer);
  // Read before the dashboard stamps "now", so new items still stand out on this visit.
  const [readAt] = useState(() => localStorage.getItem(key) || '1970-01-01');
  const [openedIds, setOpenedIds] = useState([]);
  const [allRead, setAllRead] = useState(false);

  useEffect(() => { localStorage.setItem(key, new Date().toISOString()); }, [key]);

  const load = useCallback(async () => {
    if (!viewer.schoolId) return;
    setFailed(false);
    const { data, error } = await supabase.from('notifications').select('*')
      .eq('school_id', parseInt(viewer.schoolId, 10)).order('created_at', { ascending: false }).limit(200);
    if (error) setFailed(true);
    setItems((data || []).filter((n) => inInbox(n, viewer)));
  }, [viewer]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!viewer.schoolId) return undefined;
    const channel = supabase.channel(`inbox_${role}_${viewer.schoolId}_${viewer.id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `school_id=eq.${parseInt(viewer.schoolId, 10)}` },
        ({ new: n }) => { if (inInbox(n, viewer)) setItems((all) => [n, ...(all || []).filter((x) => x.id !== n.id)]); })
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [role, viewer]);

  const isUnread = (n) => !allRead && !openedIds.includes(n.id) && new Date(n.created_at) > new Date(readAt);
  const list = items || [];
  const unreadCount = list.filter(isUnread).length;

  const filters = [
    ['all', t('all'), list.length],
    ['unread', t('cm_unread'), unreadCount],
    ['personal', t('cm_kindPersonal'), list.filter((n) => isPersonal(n, viewer)).length],
    ['general', t('cm_general'), list.filter((n) => !isPersonal(n, viewer)).length],
  ];
  const visible = list.filter((n) => (
    filter === 'all' ? true
      : filter === 'unread' ? isUnread(n)
        : filter === 'personal' ? isPersonal(n, viewer) : !isPersonal(n, viewer)
  ));
  const groups = [
    [t('notifToday'), visible.filter((n) => daysAgo(n.created_at) <= 0)],
    [t('notifYesterday'), visible.filter((n) => daysAgo(n.created_at) === 1)],
    [t('cm_earlier'), visible.filter((n) => daysAgo(n.created_at) > 1)],
  ].filter(([, rows]) => rows.length);

  const when = (date) => (daysAgo(date) <= 1
    ? new Date(date).toLocaleTimeString(language === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
    : formatDate(date, { day: 'numeric', month: 'short' }));

  const openItem = (n) => { setSelected(n); setOpenedIds((ids) => [...ids, n.id]); };
  const meta = selected ? look(selected, viewer) : null;

  return (
    <div className="mx-auto max-w-2xl pb-4">
      <Helmet><title>{`${t('notifications')} · CloudCampus`}</title></Helmet>

      <section className="rounded-[28px] bg-primary p-5 text-primary-foreground shadow-lg">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary-foreground/15">
            <BellRing className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold leading-tight">{t('notifications')}</h1>
            <p className="text-sm opacity-90">
              {items === null ? t('loading') : unreadCount ? t('cm_nUnread').replace('{n}', unreadCount) : t('allCaughtUp')}
            </p>
          </div>
        </div>
        {unreadCount > 0 && (
          <button type="button" onClick={() => setAllRead(true)}
            className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary-foreground text-sm font-bold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-primary">
            <CheckCheck className="h-4 w-4" />{t('parentNotifMarkAllRead')}
          </button>
        )}
      </section>

      <div role="tablist" className="-mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {filters.map(([value, label, n]) => (
          <button key={value} type="button" role="tab" aria-selected={filter === value} onClick={() => setFilter(value)}
            className={cn('flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              filter === value ? 'border-transparent bg-foreground text-background' : 'border-border bg-card text-muted-foreground')}>
            {label}<span className="text-xs tabular-nums opacity-70">{n}</span>
          </button>
        ))}
      </div>

      {items === null && <div className="mt-4"><ListSkeleton rows={5} /></div>}

      {failed && (
        <div className="mt-6 text-center">
          <p className="text-sm text-muted-foreground">{t('cm_loadError')}</p>
          <button type="button" onClick={load} className="mt-3 min-h-[44px] rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground">{t('cm_retry')}</button>
        </div>
      )}

      {items !== null && !failed && visible.length === 0 && (
        <div className="flex flex-col items-center py-14 text-center">
          <span className="mb-4 grid h-20 w-20 place-items-center rounded-full bg-primary-soft text-primary"><CheckCheck className="h-8 w-8" /></span>
          <p className="font-bold">{t('allCaughtUp')}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t('noNotificationsDesc')}</p>
        </div>
      )}

      {groups.map(([label, rows]) => (
        <section key={label} className="mt-5">
          <h2 className="mb-2 px-1 text-sm font-bold text-muted-foreground">{label}</h2>
          <ul className="space-y-2.5">
            {rows.map((n) => {
              const m = look(n, viewer);
              const unread = isUnread(n);
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => openItem(n)}
                    className={cn('relative flex w-full gap-3 overflow-hidden rounded-3xl border bg-card p-3.5 text-left shadow-sm transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      unread ? 'border-primary/40' : 'border-border')}>
                    {unread && <span className="absolute inset-y-4 left-0 w-1 rounded-r-full bg-primary" />}
                    <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', m.tint)}><m.icon className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start gap-2">
                        <span className={cn('line-clamp-2 min-w-0 flex-1 break-words text-[15px] leading-snug', unread ? 'font-bold' : 'font-semibold')}>{n.title}</span>
                        <span className={cn('shrink-0 pt-0.5 text-xs', unread ? 'font-bold text-primary' : 'text-muted-foreground')}>{when(n.created_at)}</span>
                      </span>
                      {n.content && <span className="mt-0.5 line-clamp-2 break-words text-sm text-muted-foreground">{n.content}</span>}
                      <span className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="rounded-full bg-muted px-2 py-0.5 font-semibold">{t(m.label)}</span>
                        {n.sender_name && <span className="truncate">{n.sender_name}</span>}
                        {n.file_url && <Paperclip className="h-3 w-3 shrink-0" aria-label={t('notifAttachment')} />}
                        {unread && <span className="sr-only">{t('cm_unread')}</span>}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <Popup open={Boolean(selected)} onClose={() => setSelected(null)} icon={meta?.icon} title={selected?.title}
        description={selected ? [selected.sender_name, formatDate(selected.created_at, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })].filter(Boolean).join(' · ') : undefined}>
        {selected && (
          <div className="space-y-3">
            {selected.content && <p className="max-h-[35dvh] overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-muted p-4 text-sm leading-relaxed">{selected.content}</p>}
            {selected.file_url && (
              <a href={selected.file_url} target="_blank" rel="noopener noreferrer"
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-border text-sm font-bold">
                <ExternalLink className="h-4 w-4" />{t('notifAttachment')}
              </a>
            )}
            {role === 'parent' && isBulletin(selected) && (
              <button type="button" onClick={() => navigate('/dashboard/parent/report-card')}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground">
                <BookMarked className="h-4 w-4" />{t('parentNotifViewBulletins')}
              </button>
            )}
          </div>
        )}
      </Popup>
    </div>
  );
};

export default NotificationsPage;
