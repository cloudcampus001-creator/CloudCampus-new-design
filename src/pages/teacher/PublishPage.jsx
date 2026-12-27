import React, { useState, useEffect } from 'react';
import {
  Upload, FileText, Bell, Loader2, CheckCircle, AlertCircle,
  Book, Send, ArrowLeft, ChevronRight
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import SearchableStudentSelect from '@/components/SearchableStudentSelect';
import PageTransition from '@/components/PageTransition';
import { cn } from '@/lib/utils';
import { PageHeader, Segmented } from '@/components/ui/kit';

const PublishPage = () => {
  const { t }     = useLanguage();
  const { toast } = useToast();

  /* ── which mode: null | 'document' | 'notification' ─── */
  const [mode, setMode] = useState(null);

  /* ── shared ─────────────────────────────────────────── */
  const [classes, setClasses]               = useState([]);
  const [loading, setLoading]               = useState(false);

  /* ── document form ───────────────────────────────────── */
  const [docType,        setDocType]        = useState('document');
  const [selectedClass,  setSelectedClass]  = useState('');
  const [subject,        setSubject]        = useState('');
  const [file,           setFile]           = useState(null);
  const [fileName,       setFileName]       = useState('');

  /* ── notification form ───────────────────────────────── */
  const [notifType,      setNotifType]      = useState('individual'); // individual | class | all
  const [notifClass,     setNotifClass]     = useState('');
  const [students,       setStudents]       = useState([]);
  const [fetchingStuds,  setFetchingStuds]  = useState(false);
  const [selectedStudent,setSelectedStudent]= useState('');
  const [notifTitle,     setNotifTitle]     = useState('');
  const [notifMessage,   setNotifMessage]   = useState('');

  const teacherId   = localStorage.getItem('userId');
  const schoolId    = localStorage.getItem('schoolId');
  const teacherName = localStorage.getItem('userName') || t('role_teacher');

  /* ── load teacher's classes ─────────────────────────── */
  useEffect(() => {
    if (!teacherId) return;
    supabase.from('timetables').select('class_id, subject, classes(id, name)').eq('teacher_id', teacherId)
      .then(({ data }) => {
        const seen = new Set(), unique = [];
        data?.forEach(item => {
          if (item.classes && !seen.has(item.class_id)) {
            seen.add(item.class_id);
            unique.push({ id: item.classes.id, name: item.classes.name, defaultSubject: item.subject });
          }
        });
        setClasses(unique);
      });
  }, [teacherId]);

  /* ── students when notif class changes ─────────────── */
  useEffect(() => {
    if (notifClass && notifType === 'individual') {
      setFetchingStuds(true);
      setSelectedStudent('');
      supabase.from('students').select('matricule, name').eq('class_id', notifClass).order('name')
        .then(({ data }) => { setStudents(data || []); setFetchingStuds(false); });
    } else {
      setStudents([]); setSelectedStudent('');
    }
  }, [notifClass, notifType]);

  /* ────────────────────────────────────────────────────── */
  /*  PUBLISH DOCUMENT                                      */
  /* ────────────────────────────────────────────────────── */
  const handleFileChange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) {
      toast({ variant: 'destructive', title: t('error'), description: t('fileTooLarge') }); return;
    }
    setFile(f); setFileName(f.name);
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!file || !selectedClass) {
      toast({ variant: 'destructive', title: t('error'), description: t('publishClassFileRequired') }); return;
    }
    setLoading(true);
    try {
      const sanitized  = file.name.replace(/[^a-zA-Z0-9.-]/g, '_').substring(0, 50);
      const uniquePath = `${schoolId}/${selectedClass}/${Date.now()}_${sanitized}`;
      const { error: upErr } = await supabase.storage.from('documents').upload(uniquePath, file, { cacheControl: '3600', upsert: false });
      if (upErr) throw new Error(upErr.message);
      const { data: { publicUrl } } = supabase.storage.from('documents').getPublicUrl(uniquePath);
      const { error: dbErr } = await supabase.from('documents').insert({
        class_id: parseInt(selectedClass), teacher_id: teacherId, teacher_name: teacherName,
        subject: subject || 'General', file_name: fileName, file_url: publicUrl,
        document_type: docType, school_id: parseInt(schoolId), created_at: new Date().toISOString(),
      });
      if (dbErr) throw new Error(dbErr.message);
      // auto-notification (non-critical)
      try {
        const typeLabel = DOC_TYPES.find(d => d.id === docType)?.label || docType;
        await supabase.from('notifications').insert({
          sender_name: teacherName, sender_role: 'teacher',
          title: t('publishNotifTitle').replace('{type}', typeLabel).replace('{subject}', subject || fileName),
          content: t('publishNotifContent').replace('{type}', typeLabel).replace('{file}', fileName).replace('{subject}', subject || t('publishYourClass')),
          target_type: 'class', target_id: parseInt(selectedClass),
          school_id: parseInt(schoolId), file_url: publicUrl, audience_type: 'parent',
          expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        });
      } catch {} // non-critical — don't block publish on notification failure
      toast({ title: `✓ ${t('success')}`, description: t('publishSuccess') });
      setFile(null); setFileName(''); setSelectedClass(''); setSubject('');
    } catch (err) {
      toast({ variant: 'destructive', title: t('error'), description: err.message || t('publishError') });
    } finally { setLoading(false); }
  };

  /* ────────────────────────────────────────────────────── */
  /*  SEND NOTIFICATION                                     */
  /* ────────────────────────────────────────────────────── */
  const handleNotify = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
        sender_name: teacherName, sender_role: 'teacher',
        title: notifTitle, content: notifMessage,
        school_id: parseInt(schoolId),
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      };
      if (notifType === 'all') {
        await Promise.all(classes.map(cls =>
          supabase.from('notifications').insert({ ...payload, target_type: 'class', target_id: cls.id, audience_type: 'parent', audience_id: null })
        ));
      } else if (notifType === 'class') {
        if (!notifClass) throw new Error(t('notifySelectClassError'));
        await supabase.from('notifications').insert({ ...payload, target_type: 'class', target_id: parseInt(notifClass), audience_type: 'parent', audience_id: null });
      } else {
        if (!selectedStudent) throw new Error(t('notifySelectStudentError'));
        await supabase.from('notifications').insert({ ...payload, target_type: 'parent', target_id: selectedStudent, audience_type: 'student', student_matricule: selectedStudent, audience_id: null });
      }
      toast({ title: `✓ ${t('success')}`, description: t('notifSent') });
      setNotifTitle(''); setNotifMessage(''); setNotifClass(''); setSelectedStudent(''); setStudents([]);
    } catch (err) {
      toast({ variant: 'destructive', title: t('error'), description: err.message || t('notifError') });
    } finally { setLoading(false); }
  };

  /* ────────────────────────────────────────────────────── */
  const DOC_TYPES = [
    { id: 'document',   label: t('material'),    icon: FileText     },
    { id: 'assignment', label: t('assignment'),  icon: Book         },
    { id: 'exam',       label: t('exam'),        icon: AlertCircle  },
  ];
  const NOTIF_TYPES = [
    { id: 'individual', label: t('individual')   },
    { id: 'class',      label: t('wholeClass')   },
    { id: 'all',        label: t('allMyClasses') },
  ];

  const selectedClassName = classes.find(c => c.id.toString() === selectedClass)?.name;
  const notifClassName = classes.find(c => c.id.toString() === notifClass)?.name;
  const selectedStudentName = students.find(s => s.matricule === selectedStudent)?.name;
  const docRecipient = selectedClassName
    ? t('publishRecipientsClass').replace('{class}', selectedClassName)
    : t('publishRecipientsEmpty');
  const notifRecipient = notifType === 'all'
    ? t('publishRecipientsAll')
    : notifType === 'class'
      ? (notifClassName
          ? t('publishRecipientsClass').replace('{class}', notifClassName)
          : t('publishRecipientsEmpty'))
      : (selectedStudentName
          ? t('publishRecipientsStudent').replace('{student}', selectedStudentName)
          : t('publishRecipientsEmpty'));

  return (
    <>
      <Helmet>
        <title>{t('publishCenter')} — CloudCampus</title>
        <meta name="description" content={t('publishCenterDesc')} />
      </Helmet>
      <PageTransition>
        <div className="mx-auto max-w-3xl space-y-4">

          {mode && (
            <button
              type="button"
              onClick={() => setMode(null)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-4 w-4" /> {t('back')}
            </button>
          )}

          <PageHeader title={t('publishCenter')} subtitle={t('publishCenterDesc')} />

          {/* ── CHOOSER ────────────────────────────── */}
          {!mode && (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-muted-foreground">{t('publishWhat')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode('document')}
                  className="flex min-h-[150px] w-full flex-col rounded-2xl border border-border bg-card p-5 text-left shadow-sm transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                    <Upload className="h-6 w-6" />
                  </span>
                  <span className="block font-display text-lg font-bold text-foreground">{t('publishShareFile')}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{t('publishDocumentDesc')}</span>
                  <span className="mt-auto flex items-center gap-1 pt-4 text-sm font-semibold text-primary">
                    {t('publishFileButton')} <ChevronRight className="h-4 w-4" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('notification')}
                  className="flex min-h-[150px] w-full flex-col rounded-2xl border border-border bg-card p-5 text-left shadow-sm transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-info-soft text-info">
                    <Bell className="h-6 w-6" />
                  </span>
                  <span className="block font-display text-lg font-bold text-foreground">{t('publishSendMessage')}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{t('publishNotificationDesc')}</span>
                  <span className="mt-auto flex items-center gap-1 pt-4 text-sm font-semibold text-info">
                    {t('sendMessageButton')} <ChevronRight className="h-4 w-4" />
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ── DOCUMENT FORM ───────────────────────── */}
          {mode === 'document' && (
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Upload className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-foreground">{t('publishShareFile')}</h2>
                  <p className="text-xs text-muted-foreground">{t('publishDocumentDesc')}</p>
                </div>
              </div>

              <form onSubmit={handlePublish} className="space-y-5">
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t('documentType')}</Label>
                  <Segmented
                    options={DOC_TYPES.map(dt => ({ value: dt.id, label: dt.label }))}
                    value={docType}
                    onChange={setDocType}
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold">{t('targetClass')}</Label>
                    <Select value={selectedClass} onValueChange={(val) => {
                      setSelectedClass(val);
                      const cls = classes.find(c => c.id.toString() === val);
                      if (cls?.defaultSubject) setSubject(cls.defaultSubject);
                    }}>
                      <SelectTrigger className="h-11 rounded-xl border-border bg-card focus-visible:ring-2 focus-visible:ring-ring">
                        <SelectValue placeholder={t('selectClass')} />
                      </SelectTrigger>
                      <SelectContent>
                        {classes.map(c => <SelectItem key={c.id} value={c.id.toString()}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold">{t('subjectTitle')}</Label>
                    <Input
                      value={subject}
                      onChange={e => setSubject(e.target.value)}
                      className="h-11 rounded-xl border-border bg-card focus-visible:ring-2 focus-visible:ring-ring"
                      placeholder={t('publishSubjectPlaceholder')}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t('uploadFile')}</Label>
                  <label className={cn(
                    'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors focus-within:ring-2 focus-within:ring-ring',
                    file ? 'border-ok/40 bg-ok-soft' : 'border-border bg-muted/30 hover:bg-muted/50'
                  )}>
                    <input type="file" onChange={handleFileChange} className="hidden"
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" />
                    <span className={cn(
                      'mb-3 grid h-12 w-12 place-items-center rounded-2xl',
                      file ? 'bg-card text-ok' : 'bg-card text-muted-foreground'
                    )}>
                      {file
                        ? <CheckCircle className="h-6 w-6" />
                        : <Upload className="h-6 w-6" />}
                    </span>
                    <span className="font-semibold text-foreground">{file ? fileName : t('uploadFileDrop')}</span>
                    <span className="mt-1 text-xs text-muted-foreground">
                      {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : t('uploadFileSupport')}
                    </span>
                  </label>
                </div>

                <div className="rounded-xl border border-border bg-muted/40 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('publishRecipientsLabel')}</p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">{docRecipient}</p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  {loading
                    ? <><Loader2 className="h-5 w-5 animate-spin" />{t('publishing')}</>
                    : <><Upload className="h-5 w-5" />{t('publishFileButton')}</>}
                </button>
              </form>
            </div>
          )}

          {/* ── NOTIFICATION FORM ───────────────────── */}
          {mode === 'notification' && (
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-info-soft text-info">
                  <Bell className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-foreground">{t('publishSendMessage')}</h2>
                  <p className="text-xs text-muted-foreground">{t('publishNotificationDesc')}</p>
                </div>
              </div>

              <form onSubmit={handleNotify} className="space-y-5">
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t('recipientType')}</Label>
                  <Segmented
                    options={NOTIF_TYPES.map(type => ({ value: type.id, label: type.label }))}
                    value={notifType}
                    onChange={(value) => { setNotifType(value); setNotifClass(''); setSelectedStudent(''); }}
                  />
                </div>

                {notifType !== 'all' && (
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold">{t('classLabel')}</Label>
                    <Select value={notifClass} onValueChange={setNotifClass}>
                      <SelectTrigger className="h-11 rounded-xl border-border bg-card focus-visible:ring-2 focus-visible:ring-ring">
                        <SelectValue placeholder={t('selectClass')} />
                      </SelectTrigger>
                      <SelectContent>
                        {classes.map(c => <SelectItem key={c.id} value={c.id.toString()}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {notifType === 'individual' && notifClass && (
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold">{t('selectStudent')}</Label>
                    <SearchableStudentSelect
                      students={students} value={selectedStudent} onChange={setSelectedStudent}
                      loading={fetchingStuds} placeholder={t('publishSearchStudentPlaceholder')} />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t('notifTitle')}</Label>
                  <Input
                    value={notifTitle}
                    onChange={e => setNotifTitle(e.target.value)}
                    className="h-11 rounded-xl border-border bg-card focus-visible:ring-2 focus-visible:ring-ring"
                    placeholder={t('notifyTitlePlaceholder')}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t('notifMessage')}</Label>
                  <Textarea
                    value={notifMessage}
                    onChange={e => setNotifMessage(e.target.value)}
                    className="min-h-[130px] resize-none rounded-xl border-border bg-card focus-visible:ring-2 focus-visible:ring-ring"
                    placeholder={t('notifMessagePlaceholder')}
                    required
                  />
                </div>

                <div className="rounded-xl border border-border bg-muted/40 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('publishRecipientsLabel')}</p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">{notifRecipient}</p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  {loading
                    ? <><Loader2 className="h-5 w-5 animate-spin" />{t('submitting')}</>
                    : <><Send className="h-5 w-5" />{t('sendMessageButton')}</>}
                </button>
              </form>
            </div>
          )}
        </div>
      </PageTransition>
    </>
  );
};

export default PublishPage;
