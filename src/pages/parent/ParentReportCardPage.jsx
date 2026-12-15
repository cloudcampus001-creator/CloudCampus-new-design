/**
 * ParentReportCardPage.jsx
 * Parent sees only VP-published report cards.
 * PDF/bulletin is shown in the internal ReportCardViewerModal — no download.
 * Generated on-demand from live data (no storage dependency).
 */
import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  GraduationCap, Loader2, FileText,
  Lock, CheckCircle2, Bell, AlertCircle, Eye,
} from 'lucide-react';
import { Helmet } from 'react-helmet';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import PageTransition from '@/components/PageTransition';
import { ReportCardViewerModal } from '@/components/ReportCardViewerModal';
import {
  fetchSchoolTemplate, buildCardHtml,
  computeSeqAvg, computeTermAvgForSubject, computeGeneralAvg,
  fmt, getMention,
} from '@/lib/reportCardBuilder';

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.06 } } };
const fadeUp  = { hidden: { opacity: 0, y: 14 }, visible: { opacity: 1, y: 0, transition: { duration: 0.28 } } };

const scoreColor = (avg) => {
  if (avg == null) return 'text-muted-foreground';
  if (avg >= 10)  return 'text-success';
  if (avg >= 8)   return 'text-warning';
  return 'text-destructive';
};

const ParentReportCardPage = () => {
  const { t, locale } = useLanguage();
  const studentMatricule = localStorage.getItem('studentMatricule');
  const classId          = localStorage.getItem('classId');
  const schoolId         = localStorage.getItem('schoolId');
  const studentName      = localStorage.getItem('studentName') || t('studentLabel');

  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState(null);
  const [publications, setPublications] = useState([]);
  const [currentYear,  setCurrentYear]  = useState(null);
  const [previewAvgs,  setPreviewAvgs]  = useState({});

  const [viewerOpen,    setViewerOpen]    = useState(false);
  const [viewerHtml,    setViewerHtml]    = useState('');
  const [viewerTitle,   setViewerTitle]   = useState('');
  const [generatingId,  setGeneratingId]  = useState(null);

  /* ── Load publications + preview averages ── */
  useEffect(() => {
    if (!schoolId || !classId || !studentMatricule) return;
    (async () => {
      setLoading(true); setError(null);
      try {
        const { data: year, error: ye } = await supabase
          .from('academic_years').select('id,name')
          .eq('school_id', +schoolId).eq('is_current', true).maybeSingle();
        if (ye) throw ye;
        if (!year) { setLoading(false); return; }
        setCurrentYear(year);

        const { data: pubs, error: pe } = await supabase
          .from('report_card_publications').select('*')
          .eq('class_id', +classId).eq('academic_year_id', year.id)
          .order('published_at', { ascending: false });
        if (pe) throw pe;
        setPublications(pubs || []);

        if (!pubs?.length) { setLoading(false); return; }

        const [{ data: marks }, { data: seqs }, { data: coeffs }] = await Promise.all([
          supabase.from('student_marks').select('subject,mark,total_marks,sequence_id')
            .eq('student_matricule', studentMatricule).eq('academic_year_id', year.id),
          supabase.from('sequences').select('*').eq('academic_year_id', year.id),
          supabase.from('subject_coefficients').select('subject_name,coefficient').eq('class_id', +classId),
        ]);

        const cmap = {};
        (coeffs || []).forEach(c => { cmap[c.subject_name] = c.coefficient; });

        const avgs = {};
        for (const pub of pubs) {
          const scopeSeqs = pub.period_type === 'sequence'
            ? (seqs || []).filter(s => s.id === pub.period_id)
            : (seqs || []).filter(s => s.term_id === pub.period_id);
          const subjects = [...new Set((marks || []).filter(m => scopeSeqs.some(s => s.id === m.sequence_id)).map(m => m.subject))];
          const subjectAvgs = {};
          subjects.forEach(subj => {
            subjectAvgs[subj] = pub.period_type === 'sequence'
              ? computeSeqAvg(marks || [], pub.period_id, subj)
              : computeTermAvgForSubject(marks || [], seqs || [], pub.period_id, subj);
          });
          avgs[pub.id] = computeGeneralAvg(subjectAvgs, cmap);
        }
        setPreviewAvgs(avgs);
      } catch (e) { setError(e.message); }
      finally { setLoading(false); }
    })();
  }, [schoolId, classId, studentMatricule]);

  /* ── Generate and open bulletin in viewer ── */
  const openViewer = useCallback(async (pub) => {
    setGeneratingId(pub.id);
    try {
      const [
        template,
        { data: student },
        { data: allSeqs },
        { data: marks },
        { data: coeffRows },
        { data: absRows },
        { data: enrollments },
      ] = await Promise.all([
        fetchSchoolTemplate(schoolId),
        supabase.from('students').select('name,matricule,date_of_birth,gender').eq('matricule', studentMatricule).maybeSingle(),
        supabase.from('sequences').select('*').eq('academic_year_id', currentYear.id).order('sequence_index'),
        supabase.from('student_marks').select('subject,mark,total_marks,sequence_id')
          .eq('student_matricule', studentMatricule).eq('academic_year_id', currentYear.id),
        supabase.from('subject_coefficients').select('subject_name,coefficient').eq('class_id', +classId),
        supabase.from('absences').select('duration,is_justified')
          .eq('student_matricule', studentMatricule).eq('academic_year_id', currentYear.id),
        supabase.from('student_enrollments').select('student_matricule')
          .eq('class_id', +classId).eq('academic_year_id', currentYear.id),
      ]);

      const scopeSequences = pub.period_type === 'sequence'
        ? (allSeqs || []).filter(s => s.id === pub.period_id)
        : (allSeqs || []).filter(s => s.term_id === pub.period_id);

      const cmap = {};
      (coeffRows || []).forEach(c => { cmap[c.subject_name] = c.coefficient; });

      const subjects = [...new Set((marks || [])
        .filter(m => scopeSequences.some(s => s.id === m.sequence_id))
        .map(m => m.subject)
      )].sort();

      const subjectRows = subjects.map(subj => {
        const seqAvgs = {};
        scopeSequences.forEach(seq => { seqAvgs[seq.id] = computeSeqAvg(marks || [], seq.id, subj); });
        const avg = pub.period_type === 'sequence'
          ? seqAvgs[pub.period_id]
          : computeTermAvgForSubject(marks || [], allSeqs || [], pub.period_id, subj);
        return { subject: subj, coeff: cmap[subj] || 1, seqAvgs, avg };
      });

      const subjectAvgsMap = {};
      subjectRows.forEach(r => { subjectAvgsMap[r.subject] = r.avg; });
      const generalAvg = computeGeneralAvg(subjectAvgsMap, cmap);

      let classmateList = (enrollments || []).map(e => e.student_matricule);
      if (!classmateList.length) {
        const { data: fb } = await supabase.from('students').select('matricule').eq('class_id', +classId);
        classmateList = (fb || []).map(s => s.matricule);
      }
      let rank = null;
      if (classmateList.length > 1 && generalAvg != null) {
        const { data: cmMarks } = await supabase.from('student_marks')
          .select('student_matricule,subject,mark,total_marks,sequence_id')
          .in('student_matricule', classmateList).eq('academic_year_id', currentYear.id);
        const marksMap = {};
        (cmMarks || []).forEach(m => {
          if (!marksMap[m.student_matricule]) marksMap[m.student_matricule] = [];
          marksMap[m.student_matricule].push(m);
        });
        const cmAvgs = classmateList.map(mat => {
          const cm = marksMap[mat] || [];
          const sa = {};
          subjects.forEach(subj => {
            sa[subj] = pub.period_type === 'sequence'
              ? computeSeqAvg(cm, pub.period_id, subj)
              : computeTermAvgForSubject(cm, allSeqs || [], pub.period_id, subj);
          });
          return computeGeneralAvg(sa, cmap);
        });
        rank = cmAvgs.filter(a => a != null && a > generalAvg).length + 1;
      }

      const justified   = (absRows || []).filter(a => a.is_justified).reduce((s, a) => s + (a.duration || 0), 0);
      const unjustified = (absRows || []).filter(a => !a.is_justified).reduce((s, a) => s + (a.duration || 0), 0);

      const termId = pub.period_type === 'sequence' ? scopeSequences[0]?.term_id : pub.period_id;
      const cq = supabase.from('report_card_comments').select('*')
        .eq('student_matricule', studentMatricule).eq('academic_year_id', currentYear.id);
      if (termId) cq.eq('term_id', termId); else cq.is('term_id', null);
      const { data: commentRow } = await cq.maybeSingle();

      const html = buildCardHtml({
        student:       student || { name: studentName, matricule: studentMatricule },
        template,
        year:          currentYear,
        periodName:    pub.period_name,
        periodType:    pub.period_type,
        subjectRows,
        scopeSequences,
        generalAvg,
        rank,
        totalStudents: classmateList.length || pub.total_students || 1,
        absences:      { justified, unjustified },
        comment:       commentRow || null,
        autoPrint:     false,
      });

      setViewerHtml(html);
      setViewerTitle(t('parentReportCardViewerTitle').replace('{period}', pub.period_name));
      setViewerOpen(true);
    } catch (e) {
      alert(t('parentReportCardGenerateError').replace('{error}', e.message));
    } finally {
      setGeneratingId(null);
    }
  }, [currentYear, schoolId, classId, studentMatricule, studentName, t]);

  if (loading) return (
    <div className="flex items-center justify-center py-24">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );

  if (error) return (
    <div className="flex items-center gap-2 text-destructive py-12 justify-center text-sm">
      <AlertCircle className="h-5 w-5" /> {error}
    </div>
  );

  return (
    <PageTransition>
      <Helmet>
        <title>{t('parentReportCardTitle')} · CloudCampus</title>
        <meta name="description" content={t('parentReportCardMetaDesc')} />
      </Helmet>
      <div className="max-w-3xl mx-auto space-y-4">

        <motion.div variants={fadeUp} initial="hidden" animate="visible" className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-display font-semibold tracking-tight">{t('parentReportCardTitle')}</h1>
            <p className="text-sm text-muted-foreground">{studentName} · {currentYear?.name || '—'}</p>
          </div>
        </motion.div>

        {!publications.length ? (
          <motion.div variants={fadeUp} initial="hidden" animate="visible"
            className="bg-card border border-border rounded-xl p-10 text-center space-y-4">
            <div className="h-16 w-16 rounded-xl bg-surface border border-border flex items-center justify-center mx-auto">
              <Lock className="h-8 w-8 text-muted-foreground/40" />
            </div>
            <div>
              <p className="font-semibold">{t('parentReportCardEmptyTitle')}</p>
              <p className="text-sm text-muted-foreground mt-1">
                {t('parentReportCardEmptyDesc')}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Bell className="h-3.5 w-3.5" /> {t('parentReportCardEmptyHint')}
            </div>
          </motion.div>
        ) : (
          <motion.div variants={stagger} initial="hidden" animate="visible" className="space-y-3">
            <p className="text-xs text-muted-foreground px-1">
              <span className="font-medium text-foreground">{publications.length}</span>{' '}
              {publications.length > 1 ? t('parentReportCardAvailablePlural') : t('parentReportCardAvailable')}
            </p>

            {publications.map(pub => {
              const myAvg  = previewAvgs[pub.id];
              const isGen  = generatingId === pub.id;
              return (
                <motion.div key={pub.id} variants={fadeUp}
                  className="bg-card border border-border rounded-xl hover:bg-muted transition-colors overflow-hidden">
                  <div className="flex items-center gap-3 p-3">
                    <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-sm">{pub.period_name}</p>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-success-soft border border-success-border text-success">
                          <CheckCircle2 className="h-2.5 w-2.5" /> {t('parentReportCardPublished')}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium border bg-primary/10 border-primary/20 text-primary">
                          {pub.period_type === 'sequence' ? t('sequence') : t('term')}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {new Date(pub.published_at).toLocaleDateString(locale)} · {pub.published_by_vp_name || t('role_vp')}
                      </p>
                    </div>

                    {myAvg != null && (
                      <div className="text-right shrink-0 mr-2 hidden sm:block">
                        <p className={cn('text-2xl font-display tabular-nums', scoreColor(myAvg))}>{fmt(myAvg)}</p>
                        <p className="text-[10px] text-muted-foreground">{getMention(myAvg)}</p>
                      </div>
                    )}

                    <button
                      onClick={() => openViewer(pub)}
                      disabled={isGen}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium transition-colors hover:bg-primary/90 active:scale-95 shrink-0 disabled:opacity-60">
                      {isGen ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                      <span className="hidden sm:inline">{isGen ? t('loading') : t('view')}</span>
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}

        <motion.div variants={fadeUp} initial="hidden" animate="visible"
          className="flex items-start gap-3 p-3 rounded-xl bg-primary-soft border border-primary/20 text-xs text-muted-foreground">
          <Bell className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <p>{t('parentReportCardNotice')}</p>
        </motion.div>
      </div>

      <ReportCardViewerModal
        isOpen={viewerOpen}
        onClose={() => setViewerOpen(false)}
        htmlContent={viewerHtml}
        title={viewerTitle}
        subtitle={studentName}
        canDownload={false}
      />
    </PageTransition>
  );
};

export default ParentReportCardPage;
