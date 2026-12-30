/* Full-screen viewers: stories and photos. */
import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { useLanguage } from '@/contexts/LanguageContext';
import { timeAgo } from '@/lib/social';

const Screen = ({ open, onClose, label, children }) => (
  <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[80] bg-black" />
      <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[81] mx-auto flex max-w-lg flex-col text-white outline-none">
        <Dialog.Title className="sr-only">{label}</Dialog.Title>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
);

const round = 'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[rgb(255_255_255/0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

export const PhotoViewer = ({ view, onClose }) => {
  const { t } = useLanguage();
  const [i, setI] = useState(0);
  useEffect(() => { setI(view?.index || 0); }, [view]);
  const list = view?.list || [];
  return (
    <Screen open={Boolean(view)} onClose={onClose} label={t('so_openPhoto')}>
      <div className="flex justify-end p-3"><button type="button" onClick={onClose} aria-label={t('th_close')} className={round}><X className="h-5 w-5" /></button></div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center pb-6">
        {list[i] && <img src={list[i].url} alt="" className="max-h-full max-w-full object-contain" />}
        {i > 0 && <button type="button" onClick={() => setI(i - 1)} aria-label={t('back')} className={`${round} absolute left-2`}><ChevronLeft className="h-5 w-5" /></button>}
        {i < list.length - 1 && <button type="button" onClick={() => setI(i + 1)} aria-label={t('so_next')} className={`${round} absolute right-2`}><ChevronRight className="h-5 w-5" /></button>}
      </div>
    </Screen>
  );
};

/* groups: [{ key, name, stories: [] }] */
export const StoryViewer = ({ groups, start, me, canModerate, onSeen, onDelete, onClose }) => {
  const { t, formatDate } = useLanguage();
  const [at, setAt] = useState({ g: 0, s: 0 });
  useEffect(() => { if (start !== null) setAt({ g: start, s: 0 }); }, [start]);
  const open = start !== null;
  const group = open ? groups[at.g] : null;
  const story = group?.stories[at.s];
  const media = story?.media[0];

  const next = () => {
    if (at.s < group.stories.length - 1) setAt({ g: at.g, s: at.s + 1 });
    else if (at.g < groups.length - 1) setAt({ g: at.g + 1, s: 0 });
    else onClose();
  };
  const prev = () => {
    if (at.s > 0) setAt({ g: at.g, s: at.s - 1 });
    else if (at.g > 0) setAt({ g: at.g - 1, s: 0 });
  };

  useEffect(() => {
    if (!story) return undefined;
    onSeen(story);
    if (media?.type === 'video') return undefined;
    const timer = setTimeout(next, 6000);
    return () => clearTimeout(timer);
  }, [story?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Screen open={open && Boolean(story)} onClose={onClose} label={t('so_stories')}>
      {story && (
        <>
          <div className="flex gap-1 px-3 pt-3">
            {group.stories.map((s, i) => (
              <span key={s.key} className="h-1 flex-1 overflow-hidden rounded-full bg-[rgb(255_255_255/0.3)]">
                <span key={`${story.key}-${i}`} className={`block h-full bg-white ${i < at.s ? 'w-full' : i === at.s ? (media?.type === 'video' ? 'w-full' : 'story-fill') : 'w-0'}`} />
              </span>
            ))}
          </div>
          <div className="flex items-center gap-3 p-3">
            <UserAvatar userKey={group.key} name={group.name} className="h-10 w-10" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{group.name}</p>
              <p className="text-xs text-white/70">{timeAgo(story.created_at, t, formatDate)}</p>
            </div>
            {(story.author_key === me || canModerate) && <button type="button" onClick={() => { onClose(); onDelete(story); }} aria-label={t('so_delete')} className={round}><Trash2 className="h-4 w-4" /></button>}
            <button type="button" onClick={onClose} aria-label={t('th_close')} className={round}><X className="h-5 w-5" /></button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center">
            {media ? (media.type === 'video'
              ? <video key={media.url} src={media.url} autoPlay playsInline controls onEnded={next} className="max-h-full max-w-full" />
              : <img src={media.url} alt="" className="max-h-full max-w-full object-contain" />
            ) : (
              <div className="grid h-full w-full place-items-center bg-gradient-to-br from-primary to-slate-900 p-8 text-center text-2xl font-bold leading-snug">{story.body}</div>
            )}
            <button type="button" onClick={prev} aria-label={t('back')} className="absolute inset-y-0 left-0 w-1/4" />
            <button type="button" onClick={next} aria-label={t('so_next')} className="absolute right-0 top-0 h-3/4 w-1/4" />
          </div>
          {media && story.body && <p className="p-4 text-center text-sm">{story.body}</p>}
        </>
      )}
    </Screen>
  );
};
