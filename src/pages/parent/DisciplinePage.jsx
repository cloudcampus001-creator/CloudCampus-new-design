import React, { useEffect, useState } from 'react';
import {
  AlertTriangle, CheckCircle, Clock, FileText, Info, Loader2,
  Plus, Shield, Upload,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import PageTransition from '@/components/PageTransition';
import {
  PageHeader, Segmented, StatTile, ListCard, ListRow, Chip, EmptyState, ListSkeleton,
} from '@/components/ui/kit';

const STATUS = {
  pending:  { key: 'statusPending',  tone: 'sun' },
  approved: { key: 'statusApproved', tone: 'ok' },
  rejected: { key: 'statusRejected', tone: 'bad' },
};

const DisciplinePage = () => {
  const { t, formatDate } = useLanguage();
  const { toast } = useToast();
  const [absencesCount, setAbsencesCount]   = useState(0);
  const [punishments, setPunishments]       = useState([]);
  const [justifications, setJustifications] = useState([]);
  const [loading, setLoading]               = useState(true);
  const [submitting, setSubmitting]         = useState(false);
  const [formData, setFormData]             = useState({ message: '', file: null });
  const [fileName, setFileName]             = useState('');
  const [selectedPunish, setSelectedPunish] = useState(null);
  const [activeTab, setActiveTab]           = useState('punishments');
  const [formOpen, setFormOpen]             = useState(false);

  const studentMatricule = localStorage.getItem('studentMatricule');
  const parentName       = localStorage.getItem('userName');
  const classId          = localStorage.getItem('classId');
  const schoolId         = localStorage.getItem('schoolId');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [absRes, punRes, jusRes] = await Promise.all([
        supabase.from('absences').select('hours').eq('student_matricule', studentMatricule).eq('status', 'unjustified'),
        supabase.from('punishments').select('*').eq('student_matricule', studentMatricule).order('created_at', { ascending: false }),
        supabase.from('justifications').select('*').eq('student_matricule', studentMatricule).order('created_at', { ascending: false }),
      ]);
      setAbsencesCount((absRes.data || []).reduce((s, a) => s + a.hours, 0));
      setPunishments(punRes.data || []);
      setJustifications(jusRes.data || []);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

  const handleFileChange = (e) => {
    const f = e.target.files[0];
    setFormData(p => ({ ...p, file: f }));
    setFileName(f?.name || '');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      let fileUrl = null;
      if (formData.file) {
        const ext  = formData.file.name.split('.').pop();
        const name = `${studentMatricule}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from('justifications').upload(name, formData.file);
        if (upErr) throw upErr;
        const { data: { publicUrl } } = supabase.storage.from('justifications').getPublicUrl(name);
        fileUrl = publicUrl;
      }
      const { data: cls } = await supabase.from('classes').select('dm_id').eq('id', classId).single();
      const { error } = await supabase.from('justifications').insert({
        student_matricule: studentMatricule, parent_id: studentMatricule,
        parent_name: parentName, class_id: classId, dm_id: cls?.dm_id,
        message: formData.message, file_url: fileUrl, status: 'pending', school_id: schoolId,
      });
      if (error) throw error;
      toast({ title: `✓ ${t('success')}`, description: t('submitSuccess') });
      setFormData({ message: '', file: null }); setFileName('');
      setFormOpen(false);
      fetchData();
    } catch {
      toast({ variant: 'destructive', title: t('error'), description: t('submitError') });
    } finally { setSubmitting(false); }
  };

  const tabOptions = [
    { value: 'punishments',   label: t('punishments'),   count: loading ? undefined : punishments.length },
    { value: 'justifications', label: t('justifications'), count: loading ? undefined : justifications.length },
  ];

  return (
    <>
      <Helmet>
        <title>{t('disciplineCentre')} — CloudCampus</title>
        <meta name="description" content={t('disciplineDesc')} />
      </Helmet>
      <PageTransition>
        <div className="mx-auto max-w-2xl space-y-4">
          <PageHeader
            title={t('disciplineCentre')}
            subtitle={t('disciplineDesc')}
            action={(
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:scale-[0.99]"
              >
                <Plus className="h-4 w-4" />
                {t('justifyAbsenceAction')}
              </button>
            )}
          />

          <div className="grid grid-cols-2 gap-3">
            <StatTile
              icon={absencesCount > 0 ? AlertTriangle : CheckCircle}
              tone={absencesCount > 0 ? 'bad' : 'ok'}
              value={loading ? '—' : `${absencesCount}h`}
              label={t('unjustifiedAbsenceHours')}
            />
            <StatTile
              icon={Shield}
              tone="sun"
              value={loading ? '—' : punishments.length}
              label={t('punishments')}
            />
          </div>

          <Segmented options={tabOptions} value={activeTab} onChange={setActiveTab} />

          {activeTab === 'punishments' && (
            <>
              {loading && <ListSkeleton rows={3} />}
              {!loading && punishments.length === 0 && (
                <EmptyState icon={Shield} title={t('noPunishments')} />
              )}
              {!loading && punishments.length > 0 && (
                <ListCard title={t('conductRecords')}>
                  {punishments.map((p) => (
                    <ListRow
                      key={p.id}
                      icon={Shield}
                      tone="sun"
                      title={p.reason}
                      subtitle={p.punishment}
                      meta={formatDate(p.created_at)}
                      onClick={() => setSelectedPunish(p)}
                    />
                  ))}
                </ListCard>
              )}
            </>
          )}

          {activeTab === 'justifications' && (
            <>
              {loading && <ListSkeleton rows={3} />}
              {!loading && justifications.length === 0 && (
                <EmptyState icon={Clock} title={t('noJustifications')} />
              )}
              {!loading && justifications.length > 0 && (
                <ListCard title={t('justificationHistory')}>
                  {justifications.map((j) => {
                    const s = STATUS[j.status] || STATUS.pending;
                    return (
                      <ListRow
                        key={j.id}
                        icon={FileText}
                        tone={s.tone}
                        title={j.message}
                        subtitle={formatDate(j.created_at)}
                        right={<Chip tone={s.tone}>{t(s.key)}</Chip>}
                      />
                    );
                  })}
                </ListCard>
              )}
            </>
          )}
        </div>
      </PageTransition>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('justifyAbsences')}</DialogTitle>
            <DialogDescription>{t('sentToDM')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="justification-message" className="text-sm font-medium">{t('justificationMessage')}</Label>
              <Textarea
                id="justification-message"
                value={formData.message}
                onChange={e => setFormData(p => ({ ...p, message: e.target.value }))}
                className="min-h-[120px] resize-none rounded-xl border-border bg-card placeholder:text-muted-foreground/70"
                placeholder={`${t('message')}...`}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">{t('attachDocument')}</Label>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-surface px-4 py-3 transition-colors hover:bg-muted">
                <Upload className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate text-sm text-muted-foreground">{fileName || t('attachFilePlaceholder')}</span>
                <input type="file" onChange={handleFileChange} className="hidden" />
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting
                ? <><Loader2 className="h-4 w-4 animate-spin" />{t('submitting')}</>
                : <><Upload className="h-4 w-4" />{t('submit')}</>}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedPunish} onOpenChange={(open) => { if (!open) setSelectedPunish(null); }}>
        <DialogContent className="max-w-md">
          {selectedPunish && (
            <>
              <DialogHeader>
                <DialogTitle>{t('conductRecord')}</DialogTitle>
                <DialogDescription>
                  {formatDate(selectedPunish.created_at, { day: 'numeric', month: 'long', year: 'numeric' })}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-1 rounded-xl border border-border bg-surface p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('reason')}</p>
                <p className="text-sm font-semibold text-foreground">{selectedPunish.reason}</p>
              </div>
              <div className="space-y-1 rounded-xl border border-border bg-surface p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('punishment')}</p>
                <p className="text-sm text-foreground">{selectedPunish.punishment}</p>
              </div>
              <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>{t('reportedBy')}: <span className="font-semibold capitalize text-foreground">{selectedPunish.signaled_by_role?.replace('_', ' ')}</span></span>
              </p>
              <button
                type="button"
                onClick={() => setSelectedPunish(null)}
                className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
              >
                {t('close')}
              </button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default DisciplinePage;
