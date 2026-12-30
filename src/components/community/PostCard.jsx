import React, { useEffect, useRef, useState } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal, ThumbsUp, MessageSquareText, Share2, Paperclip, Megaphone, Globe, Users, ShieldCheck, Bookmark, Copy, Pencil, Trash2 } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { REACTIONS, roleKey, timeAgo } from '@/lib/social';

const AudienceIcon = ({ audience }) => {
  const Icon = audience === 'school' ? Globe : audience === 'staff' ? ShieldCheck : Users;
  return <Icon className="h-3 w-3" />;
};

export const Media = ({ media, onOpen }) => {
  const { t } = useLanguage();
  const visual = media.filter((m) => m.type !== 'file');
  const files = media.filter((m) => m.type === 'file');
  const n = Math.min(visual.length, 4);
  return (
    <>
      {n > 0 && (
        <div className={cn('mt-3 grid gap-0.5 overflow-hidden bg-muted', n > 1 && 'grid-cols-2')}>
          {visual.slice(0, 4).map((m, i) => (m.type === 'video' ? (
            <video key={m.url} src={m.url} controls playsInline preload="metadata" className={cn('max-h-[420px] w-full bg-black', n === 3 && i === 0 && 'col-span-2')} />
          ) : (
            <button key={m.url} type="button" onClick={() => onOpen(visual, i)} aria-label={t('so_openPhoto')}
              className={cn('relative block w-full overflow-hidden', n === 3 && i === 0 && 'col-span-2')}>
              <img src={m.url} alt="" loading="lazy" className={cn('w-full object-cover', n === 1 ? 'max-h-[440px]' : 'aspect-square', n === 3 && i === 0 && 'aspect-[2/1]')} />
            </button>
          )))}
        </div>
      )}
      {files.map((m) => (
        <a key={m.url} href={m.url} target="_blank" rel="noopener noreferrer" className="mx-4 mt-3 flex items-center gap-2.5 rounded-xl bg-muted px-3.5 py-3 text-sm font-semibold">
          <Paperclip className="h-4 w-4 text-primary" />{t('notifAttachment')}
        </a>
      ))}
    </>
  );
};

const Text = ({ children }) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  if (!children) return null;
  const long = children.length > 240 || children.split('\n').length > 5;
  const short = !long && children.length < 90;
  return (
    <div className="px-4">
      <p className={cn('mt-2 whitespace-pre-wrap break-words', short ? 'text-[17px] leading-snug' : 'text-[15px] leading-relaxed', long && !open && 'line-clamp-5')}>{children}</p>
      {long && <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-sm font-bold text-muted-foreground">{t(open ? 'cm_less' : 'cm_more')}</button>}
    </div>
  );
};

const Head = ({ post, classLabel, onAuthor, children }) => {
  const { t, formatDate } = useLanguage();
  const name = post.author_name || t('cm_school');
  return (
    <header className="flex items-center gap-3 px-4">
      <button type="button" onClick={onAuthor} disabled={!onAuthor} aria-label={name} className="rounded-full">
        {post.official
          ? <span className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-foreground"><Megaphone className="h-5 w-5" /></span>
          : <UserAvatar userKey={post.author_key} name={name} className="h-11 w-11" />}
      </button>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onAuthor} disabled={!onAuthor} className="block max-w-full truncate text-left text-[15px] font-bold leading-tight">{name}</button>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <span className="truncate">{post.official ? t('so_announcement') : t(roleKey(post.author_role))}</span>
          <span aria-hidden>·</span>
          <span className="shrink-0">{timeAgo(post.created_at, t, formatDate)}{post.edited_at ? ` · ${t('so_edited')}` : ''}</span>
          <span aria-hidden>·</span>
          <span className="flex shrink-0 items-center gap-1"><AudienceIcon audience={post.audience} />{classLabel}</span>
        </p>
      </div>
      {children}
    </header>
  );
};

const Item = ({ icon: Icon, label, onSelect, danger }) => (
  <Menu.Item onSelect={onSelect} className={cn('flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-muted', danger && 'text-bad')}>
    <Icon className="h-4 w-4" />{label}
  </Menu.Item>
);

const LikeButton = ({ mine, onReact }) => {
  const { t } = useLanguage();
  const [picker, setPicker] = useState(false);
  const timer = useRef(null);
  const held = useRef(false);
  const box = useRef(null);
  const start = () => { clearTimeout(timer.current); held.current = false; timer.current = setTimeout(() => { held.current = true; setPicker(true); }, 380); };
  const stop = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);
  /* A tap anywhere else closes the picker. */
  useEffect(() => {
    if (!picker) return undefined;
    const outside = (e) => { if (!box.current?.contains(e.target)) setPicker(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [picker]);
  return (
    <div ref={box} className="relative flex-1" onPointerLeave={(e) => { stop(); if (e.pointerType === 'mouse') setPicker(false); }}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') timer.current = setTimeout(() => setPicker(true), 500); }}>
      {picker && (
        <div role="menu" className="absolute bottom-full left-0 z-20 flex gap-0.5 rounded-full border border-border bg-card p-1.5 shadow-xl animate-in fade-in zoom-in-95">
          {Object.entries(REACTIONS).map(([key, emoji]) => (
            <button key={key} type="button" role="menuitem" aria-label={t(`so_r_${key}`)} onClick={() => { setPicker(false); onReact(key); }}
              className="grid h-10 w-10 place-items-center rounded-full text-2xl transition-transform hover:-translate-y-1 hover:scale-110">{emoji}</button>
          ))}
        </div>
      )}
      <button type="button" aria-pressed={Boolean(mine)}
        onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
        onClick={() => { stop(); if (held.current) { held.current = false; return; } setPicker(false); onReact(mine || 'like'); }}
        className={cn('flex min-h-[44px] w-full select-none items-center justify-center gap-2 rounded-xl text-sm font-bold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          mine ? 'text-primary' : 'text-muted-foreground')}>
        {mine && mine !== 'like' ? <span className="text-base">{REACTIONS[mine]}</span> : <ThumbsUp className="h-4 w-4" />}
        {t(mine ? `so_r_${mine}` : 'cm_like')}
      </button>
    </div>
  );
};

const PostCard = ({ post, shared, classLabel, reactions, me, commentCount, shareCount, saved, canEdit, canDelete, onReact, onComment, onShare, onSave, onCopy, onEdit, onDelete, onAuthor, onOpenMedia }) => {
  const { t } = useLanguage();
  const mine = reactions.find((r) => r.user_key === me)?.reaction;
  const top = [...new Set(reactions.map((r) => r.reaction))].slice(0, 3);
  return (
    <article className="border-y border-border bg-card pt-3 shadow-sm sm:rounded-2xl sm:border">
      <Head post={post} classLabel={classLabel(post)} onAuthor={post.official ? undefined : () => onAuthor(post)}>
        <Menu.Root modal={false}>
          <Menu.Trigger aria-label={t('so_more')} className="-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <MoreHorizontal className="h-5 w-5" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align="end" className="z-[60] min-w-[200px] rounded-2xl border border-border bg-card p-1.5 text-card-foreground shadow-xl">
              <Item icon={Bookmark} label={t(saved ? 'so_unsave' : 'so_save')} onSelect={onSave} />
              {post.body && <Item icon={Copy} label={t('so_copy')} onSelect={onCopy} />}
              {canEdit && <Item icon={Pencil} label={t('so_edit')} onSelect={onEdit} />}
              {canDelete && <Item icon={Trash2} label={t('so_delete')} onSelect={onDelete} danger />}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </Head>

      {post.title && <h3 className="mt-2.5 break-words px-4 text-[16px] font-bold leading-snug">{post.title}</h3>}
      <Text>{post.body}</Text>
      <Media media={post.media} onOpen={onOpenMedia} />

      {post.shared_ref && (shared ? (
        <div className="mx-4 mt-3 overflow-hidden rounded-2xl border border-border py-3">
          <Head post={shared} classLabel={classLabel(shared)} />
          {shared.title && <h4 className="mt-2 px-4 font-bold">{shared.title}</h4>}
          <Text>{shared.body}</Text>
          <Media media={shared.media} onOpen={onOpenMedia} />
        </div>
      ) : (
        <p className="mx-4 mt-3 rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{t('so_gone')}</p>
      ))}

      {(reactions.length > 0 || commentCount > 0 || shareCount > 0) && (
        <div className="mx-4 flex items-center justify-between gap-3 py-2.5 text-[13px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            {reactions.length > 0 && <><span className="text-sm tracking-tight">{top.map((r) => REACTIONS[r]).join('')}</span><span className="tabular-nums">{reactions.length}</span></>}
          </span>
          <button type="button" onClick={onComment} className="flex gap-3">
            {commentCount > 0 && <span>{t(commentCount === 1 ? 'so_oneComment' : 'so_nComments').replace('{n}', commentCount)}</span>}
            {shareCount > 0 && <span>{t(shareCount === 1 ? 'so_oneShare' : 'so_nShares').replace('{n}', shareCount)}</span>}
          </button>
        </div>
      )}

      <footer className="mx-2 mt-1 flex gap-1 border-t border-border py-1">
        <LikeButton mine={mine} onReact={onReact} />
        <button type="button" onClick={onComment} className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <MessageSquareText className="h-4 w-4" />{t('so_comment')}
        </button>
        <button type="button" onClick={onShare} className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Share2 className="h-4 w-4" />{t('cm_share')}
        </button>
      </footer>
    </article>
  );
};

export default PostCard;
