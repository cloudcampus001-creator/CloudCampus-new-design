import React, { useState, useEffect } from 'react';
import { Upload, FileText, Loader2, Send, Book, AlertCircle, X } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import SearchableStudentSelect from '@/components/SearchableStudentSelect';
import { BackHeader } from './home/shared';
import { cn } from '@/lib/utils';

const DAY = 24 * 60 * 60 * 1000;
const inDays = (n) => new Date(Date.now() + n * DAY).toISOString();
const field = 'w-full bg-transparent px-4 outline-none placeholder:text-muted-foreground';

const Chips = ({ label, options, value, onChange }) => (
  <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label={label}>
    {options.map((o) => (
      <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
        className={cn('flex min-h-[40px] shrink-0 items-center gap-2 rounded-full px-4 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          value === o.value ? 'bg-board text-white' : 'bg-card text-muted-foreground')}>
        {o.icon && <o.icon className="h-3.5 w-3.5" />}{o.label}
      </button>
    ))}
  </div>
);

const PublishPage = () => {
  const { t } = useLanguage();
  const { toast } = useToast();
  const teacherId = localStorage.getItem('userId');
  const schoolId = localStorage.getItem('schoolId');
  const teacherName = localStorage.getItem('userName') || t('role_teacher');

  const [mode, setMode] = useState(() => (new URLSearchParams(window.location.search).get('mode') === 'file' ? 'file' : 'message'));
  const [classes, setClasses] = useState([]);
  const [target, setTarget] = useState(''); // class id, or 'all' (messages only)
  const [students, setStudents] = useState([]);
  const [fetching, setFetching] = useState(false);
  const [student, setStudent] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [docType, setDocType] = useState('document');
  const [subject, setSubject] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!teacherId) return;
    supabase.from('timetables').select('class_id, subject, classes(id, name)').eq('teacher_id', teacherId)
      .then(({ data }) => {
        const unique = new Map();
        data?.forEach((row) => {
          if (row.classes && !unique.has(row.class_id)) unique.set(row.class_id, { id: String(row.classes.id), name: row.classes.name, subject: row.subject });
        });
        const list = [...unique.values()];
        setClasses(list);
        if (list.length === 1) { setTarget(list[0].id); setSubject(list[0].subject || ''); }
      });
  }, [teacherId]);

  useEffect(() => {
    setStudent(''); setStudents([]);
    if (mode !== 'message' || !target || target === 'all') return undefined;
    let live = true;
    setFetching(true);
    supabase.from('students').select('matricule, name').eq('class_id', target).order('name')
      .then(({ data }) => { if (live) { setStudents(data || []); setFetching(false); } });
    return () => { live = false; };
  }, [target, mode]);

  const chooseTarget = (value) => {
    setTarget(value);
    const cls = classes.find((c) => c.id === value);
    if (cls?.subject) setSubject(cls.subject);
  };
  const chooseMode = (value) => { setMode(value); if (value === 'file' && target === 'all') setTarget(''); };

  const chooseFile = (picked) => {
    if (!picked) return;
    if (picked.size > 50 * 1024 * 1024) { toast({ variant: 'destructive', title: t('error'), description: t('fileTooLarge') }); return; }
    setFile(picked);
  };

  const DOC_TYPES = [
    { value: 'document', label: t('material'), icon: FileText },
    { value: 'assignment', label: t('assignment'), icon: Book },
    { value: 'exam', label: t('exam'), icon: AlertCircle },
  ];

  const sendMessage = async () => {
    const payload = { sender_name: teacherName, sender_role: 'teacher', title: title.trim(), content: message.trim(), school_id: parseInt(schoolId), expires_at: inDays(7) };
    const rows = student
      ? [{ ...payload, target_type: 'parent', target_id: student, audience_type: 'student', student_matricule: student }]
      : (target === 'all' ? classes.map((c) => c.id) : [target]).map((id) => ({ ...payload, target_type: 'class', target_id: parseInt(id), audience_type: 'parent' }));
    const { error } = await supabase.from('notifications').insert(rows);
    if (error) throw error;
    setTitle(''); setMessage(''); setStudent('');
  };

  const publishFile = async () => {
    const clean = file.name.replace(/[^a-zA-Z0-9.-]/g, '_').slice(-60);
    const path = `${schoolId}/${target}/${Date.now()}_${clean}`;
    const { error: uploadError } = await supabase.storage.from('documents').upload(path, file, { cacheControl: '3600', upsert: false });
    if (uploadError) throw uploadError;
    const url = supabase.storage.from('documents').getPublicUrl(path).data.publicUrl;
    const { error } = await supabase.from('documents').insert({
      class_id: parseInt(target), teacher_id: teacherId, teacher_name: teacherName,
      subject: subject.trim() || 'General', file_name: file.name, file_url: url,
      document_type: docType, school_id: parseInt(schoolId), created_at: new Date().toISOString(),
    });
    if (error) throw error;
    const type = DOC_TYPES.find((d) => d.value === docType).label;
    const { error: noticeError } = await supabase.from('notifications').insert({
      sender_name: teacherName, sender_role: 'teacher',
      title: t('publishNotifTitle').replace('{type}', type).replace('{subject}', subject.trim() || file.name),
      content: t('publishNotifContent').replace('{type}', type).replace('{file}', file.name).replace('{subject}', subject.trim() || t('publishYourClass')),
      target_type: 'class', target_id: parseInt(target), school_id: parseInt(schoolId), file_url: url, audience_type: 'parent', expires_at: inDays(14),
    });
    if (noticeError) console.error(noticeError);
    setFile(null);
  };

  const ready = target && (mode === 'message' ? title.trim() && message.trim() : file);
  const submit = async (e) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    try {
      if (mode === 'message') { await sendMessage(); toast({ title: t('notifSent') }); }
      else { await publishFile(); toast({ title: t('publishSuccess') }); }
    } catch (err) {
      toast({ variant: 'destructive', title: t('error'), description: err.message || t(mode === 'message' ? 'notifError' : 'publishError') });
    } finally { setBusy(false); }
  };

  const recipient = student ? students.find((s) => s.matricule === student)?.name
    : target === 'all' ? t('allMyClasses') : classes.find((c) => c.id === target)?.name;
  const targets = [...classes.map((c) => ({ value: c.id, label: c.name })), ...(mode === 'message' && classes.length > 1 ? [{ value: 'all', label: t('allMyClasses') }] : [])];

  return (
    <>
      <Helmet><title>{`${t('pb_title')} — CloudCampus`}</title></Helmet>
      <BackHeader title={t('pb_title')} />
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-card p-1 shadow-sm" role="group">
          {[['message', 'pb_message'], ['file', 'pb_file']].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => chooseMode(value)}
              className={cn('min-h-[42px] rounded-full text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                mode === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
              {t(label)}
            </button>
          ))}
        </div>

        <section className="space-y-2.5">
          <h2 className="text-sm font-bold">{t('pb_to')}</h2>
          {classes.length === 0
            ? <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">{t('marksNoCourses')}</p>
            : <Chips label={t('pb_to')} options={targets} value={target} onChange={chooseTarget} />}
          {mode === 'message' && target && target !== 'all' && (
            <SearchableStudentSelect students={students} value={student} onChange={setStudent} loading={fetching} placeholder={t('pb_wholeClass')} />
          )}
        </section>

        {mode === 'message' ? (
          <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card shadow-sm focus-within:ring-2 focus-within:ring-ring">
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={t('notifTitle')} aria-label={t('notifTitle')} className={cn(field, 'h-14 font-bold')} />
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={6} placeholder={t('notifMessage')} aria-label={t('notifMessage')} className={cn(field, 'block resize-none py-3 leading-relaxed')} />
          </div>
        ) : (
          <>
            <Chips label={t('documentType')} options={DOC_TYPES} value={docType} onChange={setDocType} />
            {file ? (
              <div className="flex items-center gap-3 rounded-3xl bg-card p-4 shadow-sm">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary"><FileText className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{file.name}</p>
                  <p className="text-xs text-muted-foreground">{(file.size / 1048576).toFixed(2)} MB</p>
                </div>
                <button type="button" onClick={() => setFile(null)} aria-label={t('so_remove')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted"><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-border bg-card px-4 py-9 text-center focus-within:ring-2 focus-within:ring-ring">
                <input type="file" className="sr-only" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" onChange={(e) => { chooseFile(e.target.files[0]); e.target.value = ''; }} />
                <span className="grid h-14 w-14 place-items-center rounded-full bg-primary-soft text-primary"><Upload className="h-6 w-6" /></span>
                <span className="text-sm font-bold">{t('pb_choose')}</span>
                <span className="text-xs text-muted-foreground">PDF · Word · PNG · JPG</span>
              </label>
            )}
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t('subjectTitle')} aria-label={t('subjectTitle')}
              className="h-14 w-full rounded-2xl border-0 bg-card px-4 font-semibold shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </>
        )}

        <button type="submit" disabled={!ready || busy}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-board px-4 text-sm font-bold text-white disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === 'message' ? <Send className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
          <span className="truncate">{recipient ? t(mode === 'message' ? 'pb_sendTo' : 'pb_shareWith').replace('{name}', recipient) : t(mode === 'message' ? 'sendMessageButton' : 'publishFileButton')}</span>
        </button>
      </form>
    </>
  );
};

export default PublishPage;
