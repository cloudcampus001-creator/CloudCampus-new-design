import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ImagePlus, Plus, Megaphone, ArrowUp, ArrowLeft, Share2, Loader2, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/components/ui/use-toast';
import Popup, { PopupButtons } from '@/components/ui/sheet-dialog';
import UserAvatar from '@/components/UserAvatar';
import { ListSkeleton } from '@/components/ui/kit';
import { cn } from '@/lib/utils';
import useViewer from '@/hooks/useViewer';
import { myKey } from '@/lib/avatars';
import { loadFeed, loadShared, uploadMedia, canSee, roleKey, STAFF_MODERATORS } from '@/lib/social';
import PostCard from './PostCard';
import Comments from './Comments';
import Composer from './Composer';
import { PhotoViewer, StoryViewer } from './Viewers';

const PAGE = 20;
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } };
const NOTIFY_AS = { teacher: 'teacher', vice_principal: 'vice_principal', discipline: 'discipline_master', parent: 'parent' };

const Feed = ({ role, displayName }) => {
  const { t } = useLanguage();
  const { toast } = useToast();
  const viewer = useViewer(role);
  const me = myKey();
  const myName = (displayName || viewer.name || t(roleKey(role))).replace(/\s*\(.*?\)\s*$/, '');
  const school = parseInt(viewer.schoolId, 10);
  const savedKey = `cc_saved_${school}_${me}`;
  const seenKey = `cc_stories_${school}_${me}`;
  const moderator = STAFF_MODERATORS.includes(role);

  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [extra, setExtra] = useState({});
  const [reactions, setReactions] = useState([]);
  const [comments, setComments] = useState([]);
  const [likes, setLikes] = useState([]);
  const [classes, setClasses] = useState([]);
  const [filter, setFilter] = useState('all');
  const [author, setAuthor] = useState(null);
  const [saved, setSaved] = useState(() => read(savedKey));
  const [seen, setSeen] = useState(() => read(seenKey));
  const [composer, setComposer] = useState(null); // { mode, editing, files }
  const [commentsFor, setCommentsFor] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [caption, setCaption] = useState('');
  const [removing, setRemoving] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [storyAt, setStoryAt] = useState(null);
  const [fresh, setFresh] = useState(false);

  const fail = useCallback((key = 'cm_actionError') => { toast({ variant: 'destructive', title: t('error'), description: t(key) }); return false; }, [toast, t]);

  const load = useCallback(async () => {
    if (!viewer.ready || !school) return;
    try {
      const next = await loadFeed(viewer, me, limit);
      setData(next);
      setFailed(false);
      setFresh(false);
      const missing = next.items.map((p) => p.shared_ref).filter((r) => r && !next.items.some((p) => p.key === r));
      const originals = missing.length ? await loadShared(missing, viewer, me) : [];
      setExtra(Object.fromEntries(originals.map((p) => [p.key, p])));
      const keys = next.items.map((p) => p.key);
      if (!next.ready || !keys.length) return;
      const [r, c] = await Promise.all([
        supabase.from('feed_post_reactions').select('post_key, user_key, reaction').eq('school_id', school).in('post_key', keys),
        supabase.from('feed_post_comments').select('*').eq('school_id', school).in('post_key', keys).order('created_at'),
      ]);
      setReactions(r.data || []);
      setComments(c.data || []);
      const ids = (c.data || []).map((x) => x.id);
      const l = ids.length ? await supabase.from('feed_comment_likes').select('comment_id, user_key').in('comment_id', ids) : { data: [] };
      setLikes(l.data || []);
    } catch { setFailed(true); }
  }, [viewer, me, limit, school]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!viewer.ready || !school) return;
    let q = supabase.from('classes').select('id, name').eq('school_id', school).order('name');
    if (viewer.classIds !== null && role !== 'discipline') q = q.in('id', viewer.classIds.length ? viewer.classIds : [-1]);
    q.then(({ data: rows }) => setClasses(rows || []));
  }, [viewer, school, role]);

  useEffect(() => {
    if (!viewer.ready || !school || !supabase.channel) return undefined;
    const channel = supabase.channel(`feed-${school}-${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'feed_posts', filter: `school_id=eq.${school}` },
        ({ new: p }) => { if (p.author_key !== me && canSee(p, viewer, me)) setFresh(true); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [viewer, school, me]);

  const audiences = useMemo(() => {
    const list = [{ value: 'school', label: t('cm_kindSchool') }];
    if (role !== 'discipline') list.push(...classes.map((c) => ({ value: `class:${c.id}`, label: c.name })));
    if (role !== 'parent') list.push({ value: 'staff', label: t('so_staffOnly') });
    return list;
  }, [classes, role, t]);

  const classLabel = (p) => {
    if (p.audience === 'school') return t('cm_kindSchool');
    if (p.audience === 'staff') return t('cm_kindStaff');
    return classes.find((c) => String(c.id) === String(p.class_id))?.name || t('cm_kindClass');
  };

  const storyGroups = useMemo(() => {
    const map = new Map();
    (data?.stories || []).forEach((s) => {
      if (!map.has(s.author_key)) map.set(s.author_key, { key: s.author_key, name: s.author_name, stories: [] });
      map.get(s.author_key).stories.push(s);
    });
    return [...map.values()].sort((a, b) => (b.key === me) - (a.key === me));
  }, [data, me]);

  /* ---------- actions ---------- */
  const submit = async ({ body, files, audience }) => {
    const { mode, editing } = composer;
    try {
      if (editing) {
        const { error } = await supabase.from('feed_posts').update({ body, edited_at: new Date().toISOString() }).eq('id', editing.id);
        if (error) throw error;
      } else {
        const media = [];
        for (const file of files) media.push(await uploadMedia(file, school));
        const [kind, classId] = audience.split(':');
        const { error } = await supabase.from('feed_posts').insert({
          school_id: school, author_key: me, author_name: myName, author_role: role === 'vice-principal' ? 'vice_principal' : role,
          kind: mode, audience: kind, class_id: classId || null, body, media,
        });
        if (error) throw error;
      }
      await load();
      return true;
    } catch { return fail('so_postError'); }
  };

  const react = async (post, reaction) => {
    if (!data.ready) return fail('cm_feedSetup');
    const before = reactions;
    const mine = before.find((r) => r.post_key === post.key && r.user_key === me);
    const rest = before.filter((r) => !(r.post_key === post.key && r.user_key === me));
    const off = mine?.reaction === reaction;
    setReactions(off ? rest : [...rest, { post_key: post.key, user_key: me, reaction }]);
    const { error } = off
      ? await supabase.from('feed_post_reactions').delete().match({ school_id: school, post_key: post.key, user_key: me })
      : await supabase.from('feed_post_reactions').upsert({ school_id: school, post_key: post.key, user_key: me, reaction });
    if (error) { setReactions(before); return fail(); }
    return true;
  };

  /* Tell the author somebody answered them. A failure here is not the reader's problem. */
  const tell = (key, title, body) => {
    const [kind, id] = (key || '').split(':');
    if (!NOTIFY_AS[kind] || key === me) return;
    supabase.from('notifications').insert({
      school_id: school, sender_name: myName, sender_role: role, title, content: body.slice(0, 200), target_type: NOTIFY_AS[kind], target_id: id,
    }).then(() => {}, () => {});
  };

  const sendComment = async (body, replyTo) => {
    const parent = replyTo ? replyTo.parent_id || replyTo.id : null;
    const { data: row, error } = await supabase.from('feed_post_comments')
      .insert({ post_key: commentsFor.key, parent_id: parent, school_id: school, user_key: me, user_name: myName, body })
      .select().single();
    if (error) return fail();
    setComments((all) => [...all, row]);
    const to = replyTo ? replyTo.user_key : commentsFor.author_key;
    tell(to, t(replyTo ? 'so_repliedTitle' : 'so_commentedTitle').replace('{name}', myName), body);
    return true;
  };

  const likeComment = async (c) => {
    const liked = likes.some((l) => l.comment_id === c.id && l.user_key === me);
    const before = likes;
    setLikes(liked ? before.filter((l) => !(l.comment_id === c.id && l.user_key === me)) : [...before, { comment_id: c.id, user_key: me }]);
    const { error } = liked
      ? await supabase.from('feed_comment_likes').delete().match({ comment_id: c.id, user_key: me })
      : await supabase.from('feed_comment_likes').insert({ comment_id: c.id, user_key: me, school_id: school });
    if (error) { setLikes(before); fail(); }
  };

  const deleteComment = async (c) => {
    const { error } = await supabase.from('feed_post_comments').delete().eq('id', c.id);
    if (error) return fail();
    setComments((all) => all.filter((x) => x.id !== c.id && x.parent_id !== c.id));
    return true;
  };

  const remove = async () => {
    const post = removing;
    setRemoving(null);
    const { error } = await supabase.from('feed_posts').delete().eq('id', post.id);
    if (error) return fail();
    const paths = post.media.map((m) => m.url.split('/feed_media/')[1]).filter(Boolean);
    if (paths.length) supabase.storage.from('feed_media').remove(paths);
    load();
    return true;
  };

  const shareToFeed = async () => {
    const original = sharing.shared_ref && !sharing.body && !sharing.media.length ? sharing.shared_ref : sharing.key;
    const source = data.items.find((p) => p.key === original) || extra[original] || sharing;
    // A share keeps the original audience, so a class or staff post never reaches more people.
    const audience = ['school', 'class', 'staff'].includes(source.audience) ? source.audience : 'school';
    const { error } = await supabase.from('feed_posts').insert({
      school_id: school, author_key: me, author_name: myName, author_role: role === 'vice-principal' ? 'vice_principal' : role,
      kind: 'post', audience, class_id: audience === 'class' ? String(source.class_id) : null, body: caption.trim(), shared_ref: original,
    });
    if (error) return fail();
    setSharing(null);
    toast({ title: t('so_shared') });
    load();
    return true;
  };

  const shareOutside = async () => {
    const p = sharing;
    const text = [p.title, p.body, p.media[0]?.url].filter(Boolean).join('\n\n');
    setSharing(null);
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast({ title: t('cm_copied') }); }
    } catch { /* share sheet closed */ }
  };

  const toggleSave = (post) => {
    const next = saved.includes(post.key) ? saved.filter((k) => k !== post.key) : [...saved, post.key];
    setSaved(next);
    write(savedKey, next);
  };
  const copy = (post) => navigator.clipboard?.writeText(post.body).then(() => toast({ title: t('cm_copied') }), () => fail());
  const markSeen = (story) => setSeen((all) => {
    if (all.includes(story.key)) return all;
    const next = [...all, story.key].slice(-200);
    write(seenKey, next);
    return next;
  });

  /* ---------- screen ---------- */
  if (failed && !data) {
    return (
      <div className="flex flex-col items-center gap-3 p-10 text-center">
        <p className="text-sm text-muted-foreground">{t('so_loadError')}</p>
        <button type="button" onClick={load} className="min-h-[44px] rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground">{t('cm_retry')}</button>
      </div>
    );
  }
  if (!data) return <div className="mx-auto max-w-xl p-3"><ListSkeleton rows={5} /></div>;

  const shown = data.items.filter((p) => {
    if (author) return p.author_key === author.author_key;
    if (filter === 'news') return p.official;
    if (filter === 'saved') return saved.includes(p.key);
    return true;
  });

  return (
    <div className="min-h-full bg-muted/60 pb-24">
      <div className="mx-auto max-w-xl space-y-2.5 sm:px-3 sm:pt-3">
        {!data.ready && <p className="bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink sm:rounded-2xl">{t('cm_feedSetup')}</p>}

        {author ? (
          <div className="border-b border-border bg-card p-4 shadow-sm sm:rounded-2xl sm:border">
            <button type="button" onClick={() => setAuthor(null)} className="flex min-h-[36px] items-center gap-2 text-sm font-bold text-primary"><ArrowLeft className="h-4 w-4" />{t('so_allPosts')}</button>
            <div className="mt-2 flex flex-col items-center text-center">
              <UserAvatar userKey={author.author_key} name={author.author_name} className="h-24 w-24 text-2xl" />
              <h2 className="mt-3 text-xl font-bold">{author.author_name}</h2>
              <p className="text-sm text-muted-foreground">{t(roleKey(author.author_role))} · {t('so_nPosts').replace('{n}', shown.length)}</p>
            </div>
          </div>
        ) : data.ready && (
          <>
            <div className="border-b border-border bg-card p-3 shadow-sm sm:rounded-2xl sm:border">
              <div className="flex items-center gap-2.5">
                <UserAvatar userKey={me} name={myName} />
                <button type="button" onClick={() => setComposer({ mode: 'post' })} className="h-11 min-w-0 flex-1 truncate rounded-full bg-muted px-4 text-left text-[15px] text-muted-foreground hover:bg-muted/70">{t('so_whatsNew')}</button>
                <label className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full bg-primary-soft text-primary">
                  <ImagePlus className="h-5 w-5" /><span className="sr-only">{t('so_addMedia')}</span>
                  <input type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { setComposer({ mode: 'post', files: [...e.target.files] }); e.target.value = ''; }} />
                </label>
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto border-y border-border bg-card p-3 shadow-sm [scrollbar-width:none] sm:rounded-2xl sm:border" aria-label={t('so_stories')}>
              <button type="button" onClick={() => setComposer({ mode: 'story' })} className="relative h-40 w-[104px] shrink-0 overflow-hidden rounded-2xl border border-border bg-muted">
                <span className="grid h-[100px] place-items-center bg-primary-soft"><UserAvatar userKey={me} name={myName} className="h-14 w-14" /></span>
                <span className="absolute left-1/2 top-[84px] grid h-8 w-8 -translate-x-1/2 place-items-center rounded-full border-4 border-card bg-primary text-primary-foreground"><Plus className="h-3.5 w-3.5" /></span>
                <span className="block px-1 pt-5 text-xs font-bold leading-tight">{t('so_newStory')}</span>
              </button>
              {storyGroups.map((g, i) => {
                const last = g.stories[g.stories.length - 1];
                const media = last.media[0];
                const unseen = g.stories.some((s) => !seen.includes(s.key));
                return (
                  <button key={g.key} type="button" onClick={() => setStoryAt(i)} className="relative h-40 w-[104px] shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-slate-900 text-white">
                    {media?.type === 'image' && <img src={media.url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                    {media?.type === 'video' && <video src={media.url} muted preload="metadata" className="absolute inset-0 h-full w-full object-cover" />}
                    {!media && <span className="absolute inset-x-2 top-14 line-clamp-4 text-xs font-bold">{last.body}</span>}
                    <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
                    <span className={cn('absolute left-2 top-2 rounded-full p-0.5', unseen ? 'bg-primary ring-2 ring-white' : 'bg-white/50')}><UserAvatar userKey={g.key} name={g.name} className="h-8 w-8 text-[11px]" /></span>
                    <span className="absolute inset-x-2 bottom-2 line-clamp-2 text-left text-xs font-bold leading-tight">{g.key === me ? t('so_yourStory') : g.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2 px-3 sm:px-0">
              {[['all', 'so_forYou'], ['news', 'so_announcements'], ['saved', 'so_saved']].map(([value, label]) => (
                <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
                  className={cn('min-h-[36px] rounded-full px-4 text-[13px] font-bold', filter === value ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground')}>{t(label)}</button>
              ))}
            </div>
          </>
        )}

        {fresh && (
          <div className="sticky top-2 z-10 flex justify-center">
            <button type="button" onClick={load} className="flex min-h-[40px] items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground shadow-lg"><ArrowUp className="h-4 w-4" />{t('so_newPosts')}</button>
          </div>
        )}

        {shown.length === 0 && (
          <div className="flex flex-col items-center px-8 py-14 text-center">
            <span className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-primary-soft text-primary"><Megaphone className="h-7 w-7" /></span>
            <p className="font-bold">{t(filter === 'saved' ? 'so_noSaved' : 'cm_feedEmpty')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t(filter === 'saved' ? 'so_noSavedText' : 'so_emptyText')}</p>
          </div>
        )}

        {shown.map((post) => (
          <PostCard key={post.key} post={post} me={me} classLabel={classLabel}
            shared={post.shared_ref ? data.items.find((p) => p.key === post.shared_ref) || extra[post.shared_ref] : null}
            reactions={reactions.filter((r) => r.post_key === post.key)}
            commentCount={comments.filter((c) => c.post_key === post.key).length}
            shareCount={data.items.filter((p) => p.shared_ref === post.key).length}
            saved={saved.includes(post.key)}
            canEdit={!post.official && post.author_key === me}
            canDelete={!post.official && (post.author_key === me || moderator)}
            onReact={(r) => react(post, r)}
            onComment={() => (data.ready ? setCommentsFor(post) : fail('cm_feedSetup'))}
            onShare={() => { setCaption(''); setSharing(post); }}
            onSave={() => toggleSave(post)}
            onCopy={() => copy(post)}
            onEdit={() => setComposer({ mode: 'post', editing: post })}
            onDelete={() => setRemoving(post)}
            onAuthor={setAuthor}
            onOpenMedia={(list, index) => setPhoto({ list, index })}
          />
        ))}

        {data.more && filter === 'all' && !author && (
          <div className="flex justify-center py-3">
            <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="min-h-[44px] rounded-full bg-card px-6 text-sm font-bold text-primary shadow-sm">{t('so_loadMore')}</button>
          </div>
        )}
      </div>

      <Composer mode={composer?.mode} editing={composer?.editing} initialFiles={composer?.files} audiences={audiences} me={me} myName={myName}
        onClose={() => setComposer(null)} onSubmit={submit} />
      <Comments post={commentsFor} comments={comments.filter((c) => c.post_key === commentsFor?.key)} likes={likes} me={me} myName={myName} canModerate={moderator}
        onClose={() => setCommentsFor(null)} onSend={sendComment} onLike={likeComment} onDelete={deleteComment} />

      <Popup open={Boolean(sharing)} onClose={() => setSharing(null)} title={t('cm_share')}>
        {data.ready && (
          <>
            <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={3} maxLength={5000} placeholder={t('so_shareHint')} aria-label={t('so_shareHint')}
              className="w-full resize-none rounded-2xl border border-input bg-background p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <button type="button" onClick={shareToFeed} className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground">
              <Share2 className="h-4 w-4" />{t('so_shareToFeed')}
            </button>
          </>
        )}
        <button type="button" onClick={shareOutside} className="mt-2 min-h-[48px] w-full rounded-full bg-muted text-sm font-bold">{t('so_shareOutside')}</button>
      </Popup>

      <Popup open={Boolean(removing)} onClose={() => setRemoving(null)} icon={Trash2} tone="danger" title={t('so_deleteTitle')} description={t('so_deleteText')}>
        <PopupButtons tone="danger" cancelLabel={t('cancel')} onCancel={() => setRemoving(null)} confirmLabel={t('so_delete')} onConfirm={remove} />
      </Popup>

      <PhotoViewer view={photo} onClose={() => setPhoto(null)} />
      <StoryViewer groups={storyGroups} start={storyAt} me={me} canModerate={moderator} onSeen={markSeen} onDelete={setRemoving} onClose={() => setStoryAt(null)} />
    </div>
  );
};

export default Feed;
