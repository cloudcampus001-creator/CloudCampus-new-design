import React, { useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import Popup from '@/components/ui/sheet-dialog';
import UserAvatar from '@/components/UserAvatar';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { timeAgo } from '@/lib/social';

const Comments = ({ post, comments, likes, me, myName, canModerate, onClose, onSend, onLike, onDelete }) => {
  const { t, formatDate } = useLanguage();
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [sending, setSending] = useState(false);
  const input = useRef(null);
  useEffect(() => { setDraft(''); setReplyTo(null); }, [post?.key]);

  const submit = async (e) => {
    e.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true);
    if (await onSend(draft.trim(), replyTo)) { setDraft(''); setReplyTo(null); }
    setSending(false);
  };

  const Row = ({ c, small }) => {
    const n = likes.filter((l) => l.comment_id === c.id).length;
    const liked = likes.some((l) => l.comment_id === c.id && l.user_key === me);
    return (
      <div className="flex gap-2.5">
        <UserAvatar userKey={c.user_key} name={c.user_name} className={small ? 'h-7 w-7 text-[10px]' : 'h-9 w-9 text-xs'} />
        <div className="min-w-0 flex-1">
          <div className="inline-block max-w-full rounded-2xl rounded-tl-md bg-muted px-3 py-2">
            <p className="text-xs font-bold">{c.user_name}</p>
            <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
          </div>
          <div className="mt-1 flex items-center gap-4 px-2 text-xs font-bold text-muted-foreground">
            <span className="font-medium">{timeAgo(c.created_at, t, formatDate)}</span>
            <button type="button" onClick={() => onLike(c)} aria-pressed={liked} className={cn('min-h-[24px]', liked && 'text-primary')}>{t('cm_like')}{n > 0 && ` · ${n}`}</button>
            <button type="button" onClick={() => { setReplyTo(c); input.current?.focus(); }} className="min-h-[24px]">{t('so_reply')}</button>
            {(c.user_key === me || canModerate) && <button type="button" onClick={() => onDelete(c)} className="min-h-[24px]">{t('so_delete')}</button>}
          </div>
        </div>
      </div>
    );
  };

  const top = comments.filter((c) => !c.parent_id);
  return (
    <Popup open={Boolean(post)} onClose={onClose} title={t('cm_comments')}>
      <ul className="-mt-2 max-h-[45dvh] min-h-[80px] space-y-3 overflow-y-auto">
        {top.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">{t('cm_noComments')}</li>}
        {top.map((c) => (
          <li key={c.id}>
            {Row({ c })}
            <div className="ml-11 mt-2 space-y-2">
              {comments.filter((r) => r.parent_id === c.id).map((r) => <div key={r.id}>{Row({ c: r, small: true })}</div>)}
            </div>
          </li>
        ))}
      </ul>
      {replyTo && (
        <p className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-1.5 text-xs">
          <span className="truncate">{t('so_replyingTo').replace('{name}', replyTo.user_name)}</span>
          <button type="button" onClick={() => setReplyTo(null)} aria-label={t('cancel')}><X className="h-3.5 w-3.5" /></button>
        </p>
      )}
      <form onSubmit={submit} className="mt-3 flex items-center gap-2">
        <UserAvatar userKey={me} name={myName} className="h-9 w-9 text-xs" />
        <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder={t('cm_addComment')} aria-label={t('cm_addComment')}
          className="h-11 min-w-0 flex-1 rounded-full border border-input bg-background px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        <button type="submit" disabled={!draft.trim() || sending} aria-label={t('send')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </Popup>
  );
};

export default Comments;
