import React, { useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { useAvatar, saveMyAvatar, myKey } from '@/lib/avatars';
import { useToast } from '@/components/ui/use-toast';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

export const initialsOf = (name = '') =>
  name.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

/* The person's picture, or their initials. Size it with className. */
const UserAvatar = ({ userKey, name, className, fallbackClassName = 'bg-primary-soft text-primary' }) => {
  const picture = useAvatar(userKey);
  return (
    <span className={cn('grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full text-sm font-bold', !picture && fallbackClassName, className)}>
      {picture ? <img src={picture} alt="" className="h-full w-full object-cover" /> : initialsOf(name)}
    </span>
  );
};

/* My own picture with a camera button to change it. */
export const AvatarEditor = ({ name, className, fallbackClassName }) => {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const { t } = useLanguage();

  const choose = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try { await saveMyAvatar(file); toast({ title: t('th_profileSaved') }); }
    catch { toast({ variant: 'destructive', title: t('error'), description: t('av_error') }); }
    finally { setBusy(false); }
  };

  return (
    <span className="relative inline-block">
      <UserAvatar userKey={myKey()} name={name} className={className} fallbackClassName={fallbackClassName} />
      <button type="button" onClick={() => input.current.click()} disabled={busy} aria-label={t('th_changePhoto')}
        className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full border-2 border-card bg-board text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={choose} />
    </span>
  );
};

export default UserAvatar;
