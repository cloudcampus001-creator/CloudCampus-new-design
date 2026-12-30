import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, X, Loader2 } from 'lucide-react';
import Popup from '@/components/ui/sheet-dialog';
import UserAvatar from '@/components/UserAvatar';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/components/ui/use-toast';
import { MAX_UPLOAD } from '@/lib/social';

/* Writes a new post or story, or edits the text of a post. */
const Composer = ({ mode, editing, audiences, me, myName, onClose, onSubmit, initialFiles }) => {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [body, setBody] = useState('');
  const [files, setFiles] = useState([]);
  const [audience, setAudience] = useState('school');
  const [busy, setBusy] = useState(false);
  const picker = useRef(null);
  const story = mode === 'story';
  const max = story ? 1 : 4;

  const add = (list) => {
    const ok = [...list].filter((f) => /^(image|video)\//.test(f.type));
    if (ok.some((f) => f.size > MAX_UPLOAD)) toast({ variant: 'destructive', title: t('error'), description: t('so_tooBig') });
    setFiles((now) => [...now, ...ok.filter((f) => f.size <= MAX_UPLOAD).map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, max));
  };

  useEffect(() => {
    if (!mode) return;
    setBody(editing?.body || '');
    setFiles([]);
    setAudience(audiences[0]?.value || 'school');
    if (initialFiles?.length) add(initialFiles);
  }, [mode, editing]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), [files.length === 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const valid = body.trim() || files.length || editing?.media?.length || editing?.shared_ref;
  const submit = async () => {
    setBusy(true);
    const ok = await onSubmit({ body: body.trim(), files: files.map((f) => f.file), audience });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Popup open={Boolean(mode)} onClose={onClose} title={t(editing ? 'so_edit' : story ? 'so_newStory' : 'so_newPost')}>
      <div className="-mt-2 flex items-center gap-3">
        <UserAvatar userKey={me} name={myName} className="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{myName}</p>
          {!editing && (
            <select value={audience} onChange={(e) => setAudience(e.target.value)} aria-label={t('so_audience')}
              className="mt-1 h-8 max-w-full rounded-lg border-0 bg-muted px-2 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {audiences.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          )}
        </div>
      </div>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={story ? 3 : 4} maxLength={story ? 200 : 5000}
        placeholder={t('so_whatsNew')} aria-label={t('so_whatsNew')}
        className="mt-3 w-full resize-none bg-transparent leading-relaxed outline-none placeholder:text-muted-foreground" />
      {files.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          {files.map((f, i) => (
            <div key={f.url} className="relative overflow-hidden rounded-xl bg-muted">
              {f.file.type.startsWith('video/') ? <video src={f.url} muted className="aspect-square w-full object-cover" /> : <img src={f.url} alt="" className="aspect-square w-full object-cover" />}
              <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={t('so_remove')}
                className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white"><X className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}
      {!editing && files.length < max && (
        <button type="button" onClick={() => picker.current.click()} className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border text-sm font-bold text-primary hover:bg-muted">
          <ImagePlus className="h-4 w-4" />{t('so_addMedia')}
        </button>
      )}
      <input ref={picker} type="file" accept="image/*,video/*" multiple={!story} hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <button type="button" onClick={submit} disabled={!valid || busy}
        className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground disabled:opacity-50">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}{t(editing ? 'so_saveChanges' : 'so_post')}
      </button>
    </Popup>
  );
};

export default Composer;
