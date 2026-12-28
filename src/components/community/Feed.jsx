import React, { useCallback, useEffect, useState } from 'react';
import { Heart, MessageSquareText, Share2, Pin, Paperclip, Send, Megaphone } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/components/ui/use-toast';
import Popup from '@/components/ui/sheet-dialog';
import { ListSkeleton } from '@/components/ui/kit';
import { cn } from '@/lib/utils';
import useViewer from '@/hooks/useViewer';
import { inFeed } from '@/lib/audience';

const isImage = (url = '') => /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(url);
const initial = (name = '?') => name.trim().charAt(0).toUpperCase() || '?';
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } };

const Action = ({ icon: Icon, count, label, active, onClick }) => (
  <button type="button" onClick={onClick} aria-label={label} aria-pressed={active}
    className={cn('flex min-h-[40px] min-w-[48px] items-center gap-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      active ? 'text-bad' : 'text-muted-foreground hover:text-foreground')}>
    <Icon className="h-4 w-4" /><span className="tabular-nums">{count}</span>
  </button>
);

const Feed = ({ role, displayName }) => {
  const { t, formatDate } = useLanguage();
  const { toast } = useToast();
  const viewer = useViewer(role);
  const userKey = `${role}:${viewer.id}`;
  const pinKey = `cc_feed_pins_${userKey}`;
  const seenKey = `cc_feed_seen_${userKey}`;

  const [posts, setPosts] = useState(null);
  const [reactions, setReactions] = useState([]);
  const [comments, setComments] = useState([]);
  const [social, setSocial] = useState(true); // false until migration 004 is run
  const [pins, setPins] = useState(() => read(pinKey, []));
  const [seenAt] = useState(() => read(seenKey, '1970-01-01'));
  const [open, setOpen] = useState({});
  const [commenting, setCommenting] = useState(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!viewer.ready || !viewer.schoolId) return;
    const { data } = await supabase.from('notifications').select('*')
      .eq('school_id', parseInt(viewer.schoolId, 10)).order('created_at', { ascending: false }).limit(100);
    const mine = (data || []).filter((n) => inFeed(n, viewer));
    setPosts(mine);
    write(seenKey, new Date().toISOString());
    const ids = mine.map((n) => String(n.id));
    if (!ids.length) return;
    const [r, c] = await Promise.all([
      supabase.from('feed_reactions').select('notification_id, user_key, kind').in('notification_id', ids),
      supabase.from('feed_comments').select('*').in('notification_id', ids).order('created_at'),
    ]);
    if (r.error || c.error) { setSocial(false); return; }
    setReactions(r.data || []);
    setComments(c.data || []);
  }, [viewer, seenKey]);

  useEffect(() => { load(); }, [load]);

  const fail = () => toast({ variant: 'destructive', title: t('error'), description: t(social ? 'cm_actionError' : 'cm_feedSetup') });
  const has = (post, kind) => reactions.some((r) => r.notification_id === String(post.id) && r.user_key === userKey && r.kind === kind);
  const count = (post, kind) => reactions.filter((r) => r.notification_id === String(post.id) && r.kind === kind).length;
  const row = (post, kind) => ({ notification_id: String(post.id), user_key: userKey, kind, school_id: parseInt(viewer.schoolId, 10) });

  const like = async (post) => {
    if (!social) return fail();
    const liked = has(post, 'like');
    const before = reactions;
    setReactions(liked
      ? before.filter((r) => !(r.notification_id === String(post.id) && r.user_key === userKey && r.kind === 'like'))
      : [...before, row(post, 'like')]);
    const { error } = liked
      ? await supabase.from('feed_reactions').delete().match({ notification_id: String(post.id), user_key: userKey, kind: 'like' })
      : await supabase.from('feed_reactions').insert(row(post, 'like'));
    if (error) { setReactions(before); fail(); }
  };

  const share = async (post) => {
    const text = `${post.title}\n\n${post.content || ''}${post.file_url ? `\n${post.file_url}` : ''}`;
    try {
      if (navigator.share) await navigator.share({ title: post.title, text });
      else { await navigator.clipboard.writeText(text); toast({ title: t('cm_copied') }); }
    } catch { return; /* share sheet closed */ }
    if (social && !has(post, 'share')) {
      const { error } = await supabase.from('feed_reactions').insert(row(post, 'share'));
      if (!error) setReactions((all) => [...all, row(post, 'share')]);
    }
  };

  const togglePin = (post) => {
    const next = pins.includes(post.id) ? pins.filter((id) => id !== post.id) : [...pins, post.id];
    setPins(next);
    write(pinKey, next);
  };

  const addComment = async (e) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !commenting) return;
    setSending(true);
    const { data, error } = await supabase.from('feed_comments').insert({
      notification_id: String(commenting.id), school_id: parseInt(viewer.schoolId, 10),
      user_key: userKey, user_name: displayName || viewer.name, body,
    }).select().single();
    setSending(false);
    if (error) return fail();
    setComments((all) => [...all, data]);
    setDraft('');
  };

  if (posts === null) return <div className="p-4"><ListSkeleton rows={4} /></div>;
  if (!posts.length) {
    return (
      <div className="flex flex-col items-center px-8 py-16 text-center">
        <span className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-primary-soft text-primary"><Megaphone className="h-7 w-7" /></span>
        <p className="font-bold">{t('cm_feedEmpty')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('cm_feedEmptyText')}</p>
      </div>
    );
  }

  const ordered = [...posts].sort((a, b) => pins.includes(b.id) - pins.includes(a.id));
  const thread = commenting ? comments.filter((c) => c.notification_id === String(commenting.id)) : [];

  return (
    <div className="space-y-3 p-3">
      {ordered.map((post) => {
        const pinned = pins.includes(post.id);
        const fresh = new Date(post.created_at) > new Date(seenAt);
        const long = (post.content || '').length > 180;
        const sender = post.sender_name || t('cm_school');
        return (
          <article key={post.id} className="rounded-2xl border border-border bg-card p-3.5 shadow-sm">
            <header className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary-soft text-base font-bold text-primary">{initial(sender)}</span>
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-[15px] leading-snug"><span className="font-bold">{sender}</span>-{post.title}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDate(post.created_at, { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              {fresh && !pinned && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-red-500 ring-4 ring-red-500/15" aria-label={t('cm_new')} />}
              <button type="button" onClick={() => togglePin(post)} aria-pressed={pinned} aria-label={t(pinned ? 'cm_unpin' : 'cm_pin')}
                className={cn('-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  pinned ? 'bg-primary-soft text-primary' : 'text-muted-foreground/60')}>
                <Pin className="h-3.5 w-3.5" />
              </button>
            </header>

            {post.content && (
              <p className={cn('mt-2.5 whitespace-pre-wrap break-words text-sm leading-relaxed', long && !open[post.id] && 'line-clamp-4')}>{post.content}</p>
            )}
            {long && (
              <button type="button" onClick={() => setOpen({ ...open, [post.id]: !open[post.id] })} className="mt-1 text-sm font-bold text-primary">
                {t(open[post.id] ? 'cm_less' : 'cm_more')}
              </button>
            )}
            {post.file_url && (isImage(post.file_url) ? (
              <a href={post.file_url} target="_blank" rel="noopener noreferrer" className="mt-3 block overflow-hidden rounded-xl">
                <img src={post.file_url} alt="" loading="lazy" className="max-h-72 w-full object-cover" />
              </a>
            ) : (
              <a href={post.file_url} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center gap-2 rounded-xl bg-muted px-3 py-3 text-sm font-semibold">
                <Paperclip className="h-4 w-4 text-primary" />{t('notifAttachment')}
              </a>
            ))}

            <footer className="mt-2 flex items-center justify-between">
              <Action icon={Heart} label={t('cm_like')} active={has(post, 'like')} count={count(post, 'like')} onClick={() => like(post)} />
              <Action icon={MessageSquareText} label={t('cm_comments')} count={comments.filter((c) => c.notification_id === String(post.id)).length}
                onClick={() => { if (!social) return fail(); setDraft(''); setCommenting(post); }} />
              <Action icon={Share2} label={t('cm_share')} count={count(post, 'share')} onClick={() => share(post)} />
            </footer>
          </article>
        );
      })}

      <Popup open={Boolean(commenting)} onClose={() => setCommenting(null)} title={t('cm_comments')} description={commenting?.title}>
        <ul className="max-h-[40dvh] space-y-3 overflow-y-auto">
          {thread.length === 0 && <li className="py-4 text-center text-sm text-muted-foreground">{t('cm_noComments')}</li>}
          {thread.map((c) => (
            <li key={c.id} className="flex gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">{initial(c.user_name)}</span>
              <div className="min-w-0 rounded-2xl rounded-tl-md bg-muted px-3 py-2">
                <p className="text-xs font-bold">{c.user_name}</p>
                <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
        <form onSubmit={addComment} className="mt-4 flex gap-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} placeholder={t('cm_addComment')} aria-label={t('cm_addComment')}
            className="h-12 min-w-0 flex-1 rounded-full border border-input bg-background px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <button type="submit" disabled={!draft.trim() || sending} aria-label={t('send')}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50">
            <Send className="h-4 w-4" />
          </button>
        </form>
      </Popup>
    </div>
  );
};

export default Feed;
