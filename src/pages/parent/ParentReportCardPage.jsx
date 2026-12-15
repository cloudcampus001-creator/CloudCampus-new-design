/**
 * ParentReportCardPage.jsx
 * Parent sees only VP-published report cards.
 * PDF/bulletin is shown in the internal ReportCardViewerModal — no download.
 * Generated on-demand from live data (no storage dependency).
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertCircle, Bell, Eye, FileText, GraduationCap, Loader2, Lock,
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
import {
  PageHeader, Segmented, ListCard, ListRow, Chip, EmptyState, ListSkeleton, StatTile,
} from '@/components/ui/kit';

const scoreColor = (avg) => {
  if (avg == null) return 'text-muted-foreground';
  if (avg >= 10)  return 'text-ok';
  if (avg >= 8)   return 'text-sun-ink';
  return 'text-bad';
};

const ParentReportCardPage = () => {
  const { t, formatDate } = useLanguage();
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
  const [periodFilter,  setPeriodFilter]  = useState('all');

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

  const filterOptions = [
    { value: 'all', label: t('all'), count: publications.length },
    ...(publications.some(p => p.period_type === 'sequence')
      ? [{ value: 'sequence', label: t('sequence'), count: publications.filter(p => p.period_type === 'sequence').length }]
      : []),
    ...(publications.some(p => p.period_type === 'term')
      ? [{ value: 'term', label: t('term'), count: publications.filter(p => p.period_type === 'term').length }]
      : []),
  ];
  const filteredPubs = periodFilter === 'all'
    ? publications
    : publications.filter(p => p.period_type === periodFilter);
  const latestAvg = publications.length ? previewAvgs[publications[0].id] : null;

  return (
    <>
      <Helmet>
        <title>{t('parentReportCardTitle')} · CloudCampus</title>
        <meta name="description" content={t('parentReportCardMetaDesc')} />
      </Helmet>
      <PageTransition>
        <div className="mx-auto max-w-3xl space-y-4">
          <PageHeader
            title={t('parentReportCardTitle')}
            subtitle={[studentName, currentYear?.name].filter(Boolean).join(' · ')}
          />

          {loading && <ListSkeleton rows={3} />}

          {!loading && error && (
            <EmptyState icon={AlertCircle} title={t('error')} text={error} />
          )}

          {!loading && !error && !publications.length && (
            <EmptyState
              icon={Lock}
              title={t('parentReportCardEmptyTitle')}
              text={t('parentReportCardEmptyDesc')}
              action={(
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Bell className="h-3.5 w-3.5" />
                  {t('parentReportCardEmptyHint')}
                </p>
              )}
            />
          )}

          {!loading && !error && publications.length > 0 && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <StatTile
                  icon={GraduationCap}
                  tone={latestAvg == null ? 'ink' : latestAvg >= 10 ? 'ok' : 'bad'}
                  value={latestAvg != null ? fmt(latestAvg) : '—'}
                  label={t('average')}
                  chip={latestAvg != null ? getMention(latestAvg) : undefined}
                  chipTone={latestAvg == null ? 'ink' : latestAvg >= 10 ? 'ok' : 'bad'}
                />
                <StatTile
                  icon={FileText}
                  tone="primary"
                  value={publications.length}
                  label={t('parentReportCardCount')}
                  chip={t('parentReportCardPublished')}
                  chipTone="ok"
                />
              </div>

              {filterOptions.length > 2 && (
                <Segmented options={filterOptions} value={periodFilter} onChange={setPeriodFilter} />
              )}

              <ListCard
                title={
                  filteredPubs.length === 1
                    ? t('parentReportCardAvailable').replace('{count}', filteredPubs.length)
                    : t('parentReportCardAvailablePlural').replace('{count}', filteredPubs.length)
                }
              >
                {filteredPubs.map((pub) => {
                  const myAvg = previewAvgs[pub.id];
                  const isGen = generatingId === pub.id;
                  const typeLabel = pub.period_type === 'sequence' ? t('sequence') : t('term');
                  return (
                    <ListRow
                      key={pub.id}
                      icon={FileText}
                      tone={pub.period_type === 'sequence' ? 'sun' : 'primary'}
                      title={(
                        <span className="flex items-center gap-2">
                          <span className="min-w-0 truncate">{pub.period_name}</span>
                          <Chip tone={pub.period_type === 'sequence' ? 'sun' : 'info'} className="shrink-0 px-2 py-0.5 text-[10px]">
                            {typeLabel}
                          </Chip>
                        </span>
                      )}
                      subtitle={`${t('parentReportCardPublished')} · ${formatDate(pub.published_at)} · ${pub.published_by_vp_name || t('role_vp')}`}
                      right={(
                        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                          {myAvg != null && (
                            <span className="hidden text-right sm:block">
                              <span className={cn('block font-display text-lg font-bold leading-none tabular-nums', scoreColor(myAvg))}>
                                {fmt(myAvg)}
                              </span>
                              <span className="mt-0.5 block text-[10px] text-muted-foreground">
                                {getMention(myAvg)}
                              </span>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openViewer(pub)}
                            disabled={isGen}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95 disabled:opacity-60"
                          >
                            {isGen ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                            <span>{isGen ? t('loading') : t('view')}</span>
                          </button>
                        </div>
                      )}
                    />
                  );
                })}
              </ListCard>
            </>
          )}

          <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p>{t('parentReportCardNotice')}</p>
          </div>
        </div>
      </PageTransition>

      <ReportCardViewerModal
        isOpen={viewerOpen}
        onClose={() => setViewerOpen(false)}
        htmlContent={viewerHtml}
        title={viewerTitle}
        subtitle={studentName}
        canDownload={false}
      />
    </>
  );
};

export default ParentReportCardPage;
