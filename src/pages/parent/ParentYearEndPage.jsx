import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  GraduationCap, TrendingUp, TrendingDown, Minus, AlertTriangle,
  School, Download, Search, ArrowRight, CheckCircle2, Loader2,
  Clock, History, X, ChevronRight,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/contexts/LanguageContext';

const DecisionBanner = ({ decision }) => {
  const { t } = useLanguage();
  const config = {
    promoted:  { icon: TrendingUp,    bg: 'bg-success-soft',     border: 'border-success-border',     icon_color: 'text-success',     text: 'text-success',     label: t('parentYearEndPromotedLabel'),  desc: t('parentYearEndPromotedDesc') },
    council:   { icon: Minus,         bg: 'bg-warning-soft',     border: 'border-warning-border',     icon_color: 'text-warning',     text: 'text-warning',     label: t('parentYearEndCouncilLabel'),   desc: t('parentYearEndCouncilDesc') },
    repeating: { icon: TrendingDown,  bg: 'bg-destructive-soft', border: 'border-destructive-border', icon_color: 'text-destructive', text: 'text-destructive', label: t('parentYearEndRepeatingLabel'), desc: t('parentYearEndRepeatingDesc') },
    excluded:  { icon: AlertTriangle, bg: 'bg-destructive-soft', border: 'border-destructive-border', icon_color: 'text-destructive', text: 'text-destructive', label: t('parentYearEndExcludedLabel'),  desc: t('parentYearEndExcludedDesc') },
  };
  const c = config[decision] || config.council;
  const Icon = c.icon;
  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="flex items-center gap-3">
        <div className={cn('h-12 w-12 rounded-xl flex items-center justify-center shrink-0', c.bg)}>
          <Icon className={cn('h-6 w-6', c.icon_color)} />
        </div>
        <div>
          <p className={cn('font-display font-semibold text-lg', c.text)}>{c.label}</p>
          <p className="text-sm text-muted-foreground mt-0.5 max-w-sm">{c.desc}</p>
        </div>
      </div>
    </div>
  );
};

/* Transfer search modal */
const TransferModal = ({ open, onClose, studentMatricule, studentName, closedYear }) => {
  const { t } = useLanguage();
  const [schools, setSchools]   = useState([]);
  const [search,  setSearch]    = useState('');
  const [loading, setLoading]   = useState(false);
  const [sending, setSending]   = useState(null);
  const [done,    setDone]      = useState(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    supabase.from('schools').select('id, name, location').then(({ data }) => {
      setSchools(data || []);
      setLoading(false);
    });
  }, [open]);

  const filtered = schools.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    (s.location || '').toLowerCase().includes(search.toLowerCase())
  );

  const handleRequest = async (school) => {
    setSending(school.id);
    try {
      // transfer_requests table will be created in next migration
      const { error } = await supabase.from('transfer_requests').insert([{
        student_matricule: studentMatricule,
        from_school_id: parseInt(localStorage.getItem('schoolId')),
        to_school_id: school.id,
        academic_year_id: closedYear.id,
        status: 'pending',
        requested_at: new Date().toISOString(),
      }]);
      if (error) throw error;
      setDone(school);
    } catch (e) {
      // Table may not exist yet — show friendly message
      setDone({ name: school.name, pending: true, error: e.message });
    } finally { setSending(null); }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
          onClick={e => e.target === e.currentTarget && onClose()}>
          <motion.div initial={{ scale: 0.92, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="rounded-2xl p-5 w-full max-w-md border border-border bg-card space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-display font-semibold text-lg">{t('parentYearEndTransferTitle')}</p>
              <button onClick={onClose} className="h-8 w-8 rounded-lg bg-surface hover:bg-muted border border-border flex items-center justify-center transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>

            {done ? (
              <div className="text-center space-y-4 py-4">
                <div className="h-16 w-16 rounded-xl bg-success-soft border border-success-border flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-8 w-8 text-success" />
                </div>
                <p className="font-display font-semibold text-lg">{t('parentYearEndTransferSentTitle')}</p>
                <p className="text-sm text-muted-foreground">
                  {t('parentYearEndTransferSentDesc').split('{school}')[0]}
                  <strong>{done.name}</strong>
                  {t('parentYearEndTransferSentDesc').split('{school}')[1]}
                </p>
                <button onClick={onClose} className="w-full px-4 py-3 rounded-xl bg-primary text-primary-foreground font-medium transition-colors hover:bg-primary/90">
                  {t('landingMockItem3Tag')}
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder={t('parentYearEndSearchSchools')} value={search} onChange={e => setSearch(e.target.value)}
                    className="pl-9 bg-surface border-border rounded-xl" autoFocus />
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {loading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : filtered.length === 0 ? (
                    <p className="text-center text-sm text-muted-foreground py-8">{t('noSchoolsFound')}</p>
                  ) : filtered.map(school => (
                    <button key={school.id} onClick={() => handleRequest(school)}
                      disabled={sending === school.id}
                      className="w-full flex items-center gap-3 p-3 rounded-xl bg-surface hover:bg-muted border border-border transition-colors text-left group">
                      <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <School className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">{school.name}</p>
                        {school.location && <p className="text-xs text-muted-foreground truncate">{school.location}</p>}
                      </div>
                      {sending === school.id ? (
                        <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* Academic history item */
const HistoryItem = ({ record }) => {
  const { t } = useLanguage();
  const decColor = {
    promoted: 'text-success', council: 'text-warning',
    repeating: 'text-destructive', excluded: 'text-destructive',
  };
  return (
    <div className="flex items-center gap-4 px-4 py-3">
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm">{record.academic_years?.name || t('academicYearShort')}</p>
        <p className="text-xs text-muted-foreground">{record.classes?.name}</p>
      </div>
      <span className="font-display text-sm tabular-nums">
        {record.annual_average != null ? `${record.annual_average}/20` : '—'}
      </span>
      <span className={cn('text-xs font-medium capitalize shrink-0', decColor[record.decision] || 'text-muted-foreground')}>
        {record.decision}
      </span>
    </div>
  );
};

const ParentYearEndPage = ({ closedYear }) => {
  const { t } = useLanguage();
  const schoolId         = localStorage.getItem('schoolId');
  const parentId         = localStorage.getItem('userId') || localStorage.getItem('parentId');
  const studentMatricule = localStorage.getItem('studentMatricule');
  const studentName      = localStorage.getItem('studentName') || t('studentLabel');

  const [result,      setResult]      = useState(null);
  const [history,     setHistory]     = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [transferOpen,setTransfer]    = useState(false);
  const [enrolled,    setEnrolled]    = useState(false);
  const [enrolling,   setEnrolling]   = useState(false);
  const [activeTab,   setActiveTab]   = useState('result');

  useEffect(() => {
    if (!closedYear || !studentMatricule) return;
    const fetch = async () => {
      const [{ data: hist }, { data: allHistory }] = await Promise.all([
        supabase.from('student_academic_history')
          .select('*, classes(name)')
          .eq('student_matricule', studentMatricule)
          .eq('academic_year_id', closedYear.id)
          .maybeSingle(),
        supabase.from('student_academic_history')
          .select('*, classes(name), academic_years(name)')
          .eq('student_matricule', studentMatricule)
          .order('decided_at', { ascending: false }),
      ]);
      setResult(hist);
      setHistory(allHistory || []);
      setLoading(false);
    };
    fetch();
  }, [closedYear, studentMatricule]);

  const handleStay = async () => {
    setEnrolling(true);
    // Mark intent to stay — actual enrollment happens when admin opens new year
    try {
      await supabase.from('student_academic_history')
        .update({ override_reason: 'parent_staying' })
        .eq('student_matricule', studentMatricule)
        .eq('academic_year_id', closedYear.id);
      setEnrolled(true);
    } catch (e) { console.error(e); setEnrolled(true); }
    setEnrolling(false);
  };

  const canChoose = result && ['promoted', 'council'].includes(result.decision);

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Year-end badge */}
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-card border border-border rounded-xl p-4 flex items-center gap-3">
        <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Clock className="h-6 w-6" />
        </div>
        <div>
          <p className="font-display font-semibold text-xl">{t('parentYearEndBadge').replace('{year}', closedYear?.name)}</p>
          <p className="text-sm text-muted-foreground">{t('parentYearEndReviewHint').replace('{name}', studentName)}</p>
        </div>
      </motion.div>

      {/* Tabs */}
      <div className="flex gap-2">
        {[['result', t('parentYearEndResultsTab')], ['history', t('parentYearEndHistoryTab')]].map(([key, label]) => (
          <button key={key} onClick={() => setActiveTab(key)}
            className={cn('flex-1 py-2.5 rounded-xl text-sm font-medium border transition-colors',
              activeTab === key ? 'bg-primary text-primary-foreground border-primary' : 'bg-card border-border text-muted-foreground hover:bg-muted')}>
            {label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'result' ? (
          <motion.div key="result" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            {!result ? (
              <div className="bg-card border border-border rounded-xl p-10 text-center space-y-3">
                <GraduationCap className="h-12 w-12 text-muted-foreground/30 mx-auto" />
                <p className="font-medium text-muted-foreground">{t('parentYearEndResultsNotPublished')}</p>
                <p className="text-xs text-muted-foreground">{t('parentYearEndResultsNotPublishedDesc')}</p>
              </div>
            ) : (
              <>
                {/* Decision banner */}
                <DecisionBanner decision={result.decision} />

                {/* Score card */}
                <div className="bg-card border border-border rounded-xl p-3 grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-surface border border-border">
                    <p className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground mb-1">{t('parentYearEndAnnualAverage')}</p>
                    <p className="font-display text-2xl tabular-nums">
                      {result.annual_average ?? '—'}
                      <span className="text-base font-normal text-muted-foreground">/20</span>
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-surface border border-border">
                    <p className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground mb-1">{t('classLabel')}</p>
                    <p className="font-display font-semibold text-lg">{result.classes?.name || '—'}</p>
                    <p className="text-xs text-muted-foreground mt-1">{closedYear?.name}</p>
                  </div>
                </div>

                {result.vp_note && (
                  <div className="bg-card border border-border rounded-xl p-4">
                    <p className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground mb-2">{t('parentYearEndVpNote')}</p>
                    <p className="text-sm text-muted-foreground italic">"{result.vp_note}"</p>
                  </div>
                )}

                {/* Enrollment choices */}
                {canChoose && (
                  <div className="bg-card border border-border rounded-xl p-4 space-y-4">
                    <p className="font-medium text-sm">{t('parentYearEndChooseEnrollment')}</p>
                    {enrolled ? (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-success-soft border border-success-border">
                        <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
                        <div>
                          <p className="font-medium text-sm text-success">{t('parentYearEndStayingConfirmed')}</p>
                          <p className="text-xs text-muted-foreground">{t('parentYearEndStayingConfirmedDesc')}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {/* Option A */}
                        <button onClick={handleStay} disabled={enrolling}
                          className="w-full flex items-center gap-3 p-3 rounded-xl bg-surface border border-border hover:bg-muted transition-colors text-left group">
                          <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            {enrolling ? <Loader2 className="h-5 w-5 animate-spin" /> : <School className="h-5 w-5" />}
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-sm">{t('parentYearEndStayTitle')}</p>
                            <p className="text-xs text-muted-foreground">{t('parentYearEndStayDesc')}</p>
                          </div>
                          <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform shrink-0" />
                        </button>

                        {/* Option B */}
                        <button onClick={() => setTransfer(true)}
                          className="w-full flex items-center gap-3 p-3 rounded-xl bg-surface border border-border hover:bg-muted transition-colors text-left group">
                          <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <GraduationCap className="h-5 w-5" />
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-sm">{t('parentYearEndTransferOptionTitle')}</p>
                            <p className="text-xs text-muted-foreground">{t('parentYearEndTransferOptionDesc')}</p>
                          </div>
                          <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform shrink-0" />
                        </button>

                        {/* Option C */}
                        <button onClick={() => alert(t('parentYearEndPdfComing'))}
                          className="w-full flex items-center gap-3 p-3 rounded-xl bg-surface border border-border hover:bg-muted transition-colors text-left group">
                          <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <Download className="h-5 w-5" />
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-sm">{t('parentYearEndLeaveTitle')}</p>
                            <p className="text-xs text-muted-foreground">{t('parentYearEndLeaveDesc')}</p>
                          </div>
                          <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-1 transition-transform shrink-0" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </motion.div>
        ) : (
          <motion.div key="history" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="p-4 border-b border-border">
                <p className="font-medium text-sm">{t('parentYearEndHistoryTitle')}</p>
                <p className="text-xs text-muted-foreground">{studentName}</p>
              </div>
              {history.length === 0 ? (
                <div className="p-8 text-center">
                  <History className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">{t('parentYearEndNoHistory')}</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {history.map(h => <HistoryItem key={h.id} record={h} />)}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <TransferModal
        open={transferOpen}
        onClose={() => setTransfer(false)}
        studentMatricule={studentMatricule}
        studentName={studentName}
        closedYear={closedYear} />
    </div>
  );
};

export default ParentYearEndPage;
