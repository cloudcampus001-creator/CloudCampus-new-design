import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  GraduationCap, Save, Loader2, AlertTriangle, UserX,
  CheckCheck, Lock, Calendar, Info, ArrowLeft,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/components/ui/use-toast';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import PageTransition from '@/components/PageTransition';
import { cn } from '@/lib/utils';
import {
  PageHeader, ListCard, ListRow, Chip, EmptyState, ListSkeleton,
} from '@/components/ui/kit';

/* ── Status badge for sequences ─────────────────────────── */
const SeqBadge = ({ status }) => {
  const { t } = useLanguage();
  if (status === 'open')   return <span className="ml-1 rounded-full bg-ok-soft px-2 py-0.5 text-[10px] font-bold text-ok">{t('marksStatusOpen')}</span>;
  if (status === 'closed') return <span className="ml-1 rounded-full bg-ink-soft px-2 py-0.5 text-[10px] font-bold text-muted-foreground">{t('marksStatusClosed')}</span>;
  return <span className="ml-1 rounded-full bg-sun-soft px-2 py-0.5 text-[10px] font-bold text-sun-ink">{t('marksStatusUpcoming')}</span>;
};

const MarksPage = () => {
  const { toast } = useToast();
  const { t }     = useLanguage();

  const teacherId = localStorage.getItem('userId');
  const schoolId  = localStorage.getItem('schoolId');

  /* ── Core selectors ─────────────────────────────────── */
  const [classOptions,    setClassOptions]    = useState([]);
  const [courseOptions,   setCourseOptions]   = useState([]);
  const [courseStats,     setCourseStats]     = useState({});
  const [loadingCourses,  setLoadingCourses]  = useState(true);
  const [sequenceOptions, setSequenceOptions] = useState([]);  // from DB
  const [currentYear,     setCurrentYear]     = useState(null);

  const [selectedClass,   setSelectedClass]   = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedSeqId,   setSelectedSeqId]   = useState('');  // UUID
  const [selectedSeqObj,  setSelectedSeqObj]  = useState(null); // full record
  const inputRefs = useRef([]);

  /* ── Mark state ─────────────────────────────────────── */
  const [students,        setStudents]        = useState([]);
  const [marks,           setMarks]           = useState({});
  const [totalMarks,      setTotalMarks]      = useState(20);
  const [savedMarks,      setSavedMarks]      = useState({});
  const [missing,         setMissing]         = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [checkingDup,     setCheckingDup]     = useState(false);
  const [marksLoadError,  setMarksLoadError]  = useState(false);
  const [saving,          setSaving]          = useState(false);
  const [showWarning,     setShowWarning]     = useState(false);
  const [showFillZero,    setShowFillZero]    = useState(false);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [pendingRemovals, setPendingRemovals] = useState([]);
  const [dupInfo,         setDupInfo]         = useState(null);
  const [loadingSeqs,     setLoadingSeqs]     = useState(false);

  /* ── 0. Fetch current academic year + its sequences ── */
  useEffect(() => {
    if (!schoolId) return;
    const fetchYearAndSeqs = async () => {
      setLoadingSeqs(true);
      try {
        // Get current open year
        const { data: year } = await supabase
          .from('academic_years')
          .select('*')
          .eq('school_id', parseInt(schoolId))
          .eq('is_current', true)
          .eq('status', 'open')
          .maybeSingle();

        setCurrentYear(year || null);

        if (year) {
          // Get all sequences for this year, ordered
          const { data: seqs } = await supabase
            .from('sequences')
            .select('*, terms(name, term_index)')
            .eq('school_id', parseInt(schoolId))
            .eq('academic_year_id', year.id)
            .order('sequence_index');
          setSequenceOptions(seqs || []);
          // Auto-select the open sequence if there is one
          const openSeq = (seqs || []).find(s => s.status === 'open');
          if (openSeq) {
            setSelectedSeqId(openSeq.id);
            setSelectedSeqObj(openSeq);
          }
        } else {
          setSequenceOptions([]);
        }
      } catch (e) { console.error(e); }
      finally { setLoadingSeqs(false); }
    };
    fetchYearAndSeqs();
  }, [schoolId]);

  /* ── 1. Load teacher classes and class+subject cards ── */
  useEffect(() => {
    let cancelled = false;
    const loadCourses = async () => {
      setLoadingCourses(true);
      try {
        const { data } = await supabase
          .from('timetables')
          .select('class_id, subject, classes(id, name)')
          .eq('teacher_id', teacherId);
        if (cancelled) return;

        const seenClasses = new Set();
        const classes = [];
        const seenCourses = new Set();
        const courses = [];

        (data || []).forEach(item => {
          if (!item.classes || !item.subject) return;
          const classId = item.classes.id ?? item.class_id;
          if (!seenClasses.has(classId)) {
            seenClasses.add(classId);
            classes.push({ id: classId, name: item.classes.name });
          }
          const key = `${String(classId)}::${item.subject}`;
          if (!seenCourses.has(key)) {
            seenCourses.add(key);
            courses.push({
              key,
              classId,
              className: item.classes.name,
              subject: item.subject,
            });
          }
        });

        setClassOptions(classes);
        setCourseOptions(courses);
      } catch (err) { console.error(err); }
      finally { if (!cancelled) setLoadingCourses(false); }
    };
    loadCourses();
    return () => { cancelled = true; };
  }, [teacherId]);

  /* ── 2. Entered / enrolled counts per class+subject ─── */
  useEffect(() => {
    let cancelled = false;
    if (!selectedSeqId || courseOptions.length === 0) {
      setCourseStats({});
      return;
    }
    const loadStats = async () => {
      try {
        setCourseStats({});
        const { data: marksRows } = await supabase
          .from('student_marks')
          .select('class_id, subject, student_matricule, mark')
          .eq('teacher_id', teacherId)
          .eq('sequence_id', selectedSeqId);
        if (cancelled) return;

        const enteredMap = {};
        (marksRows || []).forEach(r => {
          if (r.mark === null || r.mark === undefined) return;
          const k = `${String(r.class_id)}::${r.subject}`;
          enteredMap[k] = (enteredMap[k] || 0) + 1;
        });

        const entries = await Promise.all(courseOptions.map(async (course) => {
          const classId = course.classId;
          const { data: subjectConfig } = await supabase.from('class_subjects')
            .select('is_obligatory').eq('class_id', classId).eq('subject', course.subject).maybeSingle();
          const isObligatory = subjectConfig === null || subjectConfig?.is_obligatory !== false;
          let enrolled = [];
          if (isObligatory) {
            const { data } = await supabase.from('students').select('matricule')
              .eq('class_id', classId);
            enrolled = data || [];
          } else {
            const { data: enrolRows } = await supabase.from('student_subject_enrollments')
              .select('student_matricule').eq('class_id', classId).eq('subject', course.subject);
            const mats = (enrolRows || []).map(e => e.student_matricule);
            if (mats.length > 0) {
              const { data } = await supabase.from('students').select('matricule')
                .in('matricule', mats);
              enrolled = data || [];
            }
          }
          const key = `${String(classId)}::${course.subject}`;
          return [course.key, { entered: enteredMap[key] || 0, enrolled: enrolled.length }];
        }));

        if (cancelled) return;
        setCourseStats(Object.fromEntries(entries));
      } catch (err) { console.error(err); }
    };
    loadStats();
    return () => { cancelled = true; };
  }, [courseOptions, selectedSeqId, teacherId]);

  /* ── 3. Subject → enrolled students ─────────────────── */
  useEffect(() => {
    if (!selectedClass || !selectedSubject) {
      setStudents([]); setMarks({}); setMissing([]); return;
    }
    let cancelled = false;
    const fetch = async () => {
      setLoadingStudents(true);
      setStudents([]); setMarks({}); setMissing([]);
      try {
        const { data: subjectConfig } = await supabase.from('class_subjects')
          .select('is_obligatory').eq('class_id', selectedClass).eq('subject', selectedSubject).maybeSingle();
        const isObligatory = subjectConfig === null || subjectConfig?.is_obligatory !== false;
        let enrolled = [];
        if (isObligatory) {
          const { data } = await supabase.from('students').select('*')
            .eq('class_id', selectedClass).order('name');
          enrolled = data || [];
        } else {
          const { data: enrolRows } = await supabase.from('student_subject_enrollments')
            .select('student_matricule').eq('class_id', selectedClass).eq('subject', selectedSubject);
          const mats = (enrolRows || []).map(e => e.student_matricule);
          if (mats.length > 0) {
            const { data } = await supabase.from('students').select('*')
              .in('matricule', mats).order('name');
            enrolled = data || [];
          }
        }
        if (cancelled) return;
        setStudents(enrolled); setMarks({}); setMissing([]);
      } catch (err) { console.error(err); }
      finally { if (!cancelled) setLoadingStudents(false); }
    };
    fetch();
    return () => { cancelled = true; };
  }, [selectedClass, selectedSubject]);

  /* ── 4. Sequence selected → detect existing marks ───── */
  useEffect(() => {
    setMarks({}); setSavedMarks({}); setTotalMarks(20);
    setMarksLoadError(false); setDupInfo(null);
    if (!selectedClass || !selectedSubject || !selectedSeqId || students.length === 0) {
      setMissing([]); setCheckingDup(false); return;
    }
    let cancelled = false;
    const detect = async () => {
      setCheckingDup(true);
      try {
        // Check by sequence_id (new way) first, fallback to assessment_name (old way)
        const { data: existing, error } = await supabase.from('student_marks')
          .select('student_matricule, mark, total_marks')
          .eq('class_id', selectedClass)
          .eq('subject', selectedSubject)
          .eq('teacher_id', teacherId)
          .eq('sequence_id', selectedSeqId);

        if (cancelled) return;
        if (error) throw error;

        const saved = {};
        const prefilled = {};
        let loadedTotal = null;
        (existing || []).forEach(r => {
          saved[r.student_matricule] = { mark: r.mark, total_marks: r.total_marks };
          if (r.mark !== null && r.mark !== undefined) prefilled[r.student_matricule] = String(r.mark);
          if (loadedTotal === null && r.total_marks !== null && r.total_marks !== undefined) loadedTotal = r.total_marks;
        });

        const alreadyHave = new Set((existing || []).map(r => r.student_matricule));
        setMissing(students.filter(s => !alreadyHave.has(s.matricule)));
        setDupInfo(alreadyHave.size > 0 ? { count: alreadyHave.size } : null);
        setSavedMarks(saved);
        setMarks(prefilled);
        if (loadedTotal !== null) setTotalMarks(String(loadedTotal));
      } catch (err) {
        if (cancelled) return;
        console.error(err);
        setMarksLoadError(true);
        setMarks({}); setSavedMarks({}); setMissing([]); setDupInfo(null);
      } finally { if (!cancelled) setCheckingDup(false); }
    };
    detect();
    return () => { cancelled = true; };
  }, [selectedClass, selectedSubject, selectedSeqId, students, teacherId]);

  /* Keep selectedSeqObj in sync with selectedSeqId */
  useEffect(() => {
    const obj = sequenceOptions.find(s => s.id === selectedSeqId) || null;
    setSelectedSeqObj(obj);
  }, [selectedSeqId, sequenceOptions]);

  const selectCourse = (course) => {
    setSelectedClass(String(course.classId));
    setSelectedSubject(course.subject);
  };

  const handleBack = () => {
    setSelectedClass('');
    setSelectedSubject('');
  };

  const handleMarkChange = (matricule, value) => {
    if (value === '' || (Number(value) >= 0 && Number(value) <= totalMarks))
      setMarks(prev => ({ ...prev, [matricule]: value }));
  };

  const handleMarkKeyDown = (e, idx) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const next = inputRefs.current[idx + 1];
    if (next) next.focus();
  };

  const fillMissingWithZero = () => {
    setMarks(prev => {
      const updated = { ...prev };
      missing.forEach(s => { if (!updated[s.matricule]) updated[s.matricule] = '0'; });
      return updated;
    });
    setShowFillZero(false);
    toast({ title: t('success'), description: t('marksStudentsFilled').replace('{count}', missing.length) });
  };

  const doSubmit = async () => {
    setSaving(true);
    try {
      const marksData = students
        .filter(s => marks[s.matricule] !== '' && marks[s.matricule] !== undefined)
        .map(s => ({
          student_matricule: s.matricule,
          teacher_id:        parseInt(teacherId),
          class_id:          parseInt(selectedClass),
          subject:           selectedSubject,
          // Backward compat: keep assessment_name as the sequence name
          assessment_name:   selectedSeqObj?.name || selectedSeqId,
          // New fields: proper FK links
          sequence_id:       selectedSeqId,
          academic_year_id:  currentYear?.id || null,
          mark:              parseFloat(marks[s.matricule]),
          total_marks:       parseFloat(totalMarks),
          school_id:         parseInt(schoolId),
          created_at:        new Date().toISOString(),
        }));

      if (marksData.length === 0) throw new Error(t('marksNoMarksEntered'));

      // Delete existing marks for this teacher/class/subject/sequence
      const { error: deleteError } = await supabase.from('student_marks').delete()
        .eq('class_id', parseInt(selectedClass))
        .eq('subject', selectedSubject)
        .eq('sequence_id', selectedSeqId)
        .eq('teacher_id', parseInt(teacherId));
      if (deleteError) throw deleteError;

      const { error } = await supabase.from('student_marks').insert(marksData);
      if (error) throw error;

      // Notify parents
      const teacherName = localStorage.getItem('userName') || t('role_teacher');
      const className = classOptions.find(c => c.id.toString() === selectedClass)?.name || '';
      try {
        const changedMarks = marksData.filter(m => {
          const previous = savedMarks[m.student_matricule];
          if (!previous) return true;
          return Number(previous.mark) !== Number(m.mark) || Number(previous.total_marks) !== Number(m.total_marks);
        });
        const notifications = changedMarks.map(m => {
          const on20 = ((m.mark / m.total_marks) * 20).toFixed(2);
          const appreciation =
            on20 >= 16 ? 'Excellent' : on20 >= 14 ? 'Very Good / Très Bien' :
            on20 >= 12 ? 'Good / Bien' : on20 >= 10 ? 'Average / Assez Bien' :
            'Below Average / Insuffisant';
          const classPart = className ? ` · ${className}` : '';
          return {
            sender_name: teacherName, sender_role: 'teacher',
            title: t('marksNotifTitle').replace('{subject}', selectedSubject),
            content: t('marksNotifContent')
              .replace('{mark}', m.mark)
              .replace('{total}', m.total_marks)
              .replace('{on20}', on20)
              .replace('{subject}', selectedSubject)
              .replace('{seq}', selectedSeqObj?.name || '')
              .replace('{class}', classPart)
              .replace('{appreciation}', appreciation),
            target_type: 'parent', target_id: m.student_matricule,
            school_id: parseInt(schoolId), created_at: new Date().toISOString(),
          };
        });
        if (notifications.length > 0) await supabase.from('notifications').insert(notifications);
      } catch (e) { console.error('Notification error:', e); }

      const nextSaved = {};
      marksData.forEach(m => {
        nextSaved[m.student_matricule] = { mark: m.mark, total_marks: m.total_marks };
      });
      setSavedMarks(nextSaved);
      toast({ title: `✓ ${t('success')}`, description: t('marksSaved') });
      setMarks({}); setDupInfo(null); setMissing([]);
    } catch (err) {
      toast({ variant: 'destructive', title: t('error'), description: err.message || t('marksError') });
    } finally { setSaving(false); }
  };

  const proceedSubmit = async () => {
    if (dupInfo) setShowWarning(true); else await doSubmit();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedClass || !selectedSubject || !selectedSeqId) {
      toast({ variant: 'destructive', title: t('error'), description: t('marksSelectAllError') }); return;
    }
    if (selectedSeqObj?.status === 'closed') {
      toast({ variant: 'destructive', title: t('error'), description: t('marksSequenceClosedToast'), description: t('marksSequenceClosedDesc') }); return;
    }
    if (marksLoadError) {
      toast({ variant: 'destructive', title: t('error'), description: t('marksLoadFailed') }); return;
    }
    const filled = Object.values(marks).filter(v => v !== '' && v !== undefined);
    if (filled.length === 0) {
      toast({ variant: 'destructive', title: t('error'), description: t('marksEnterOneError') }); return;
    }
    const toRemove = students.filter(s => {
      const previous = savedMarks[s.matricule];
      const cleared = marks[s.matricule] === undefined || marks[s.matricule] === '';
      return previous && previous.mark !== null && previous.mark !== undefined && cleared;
    });
    if (toRemove.length > 0) {
      setPendingRemovals(toRemove);
      setShowRemoveConfirm(true);
      return;
    }
    await proceedSubmit();
  };

  const showEntry    = Boolean(selectedClass && selectedSubject && selectedSeqId);
  const missingCount = missing.filter(s => marks[s.matricule] === undefined || marks[s.matricule] === '').length;
  const isSeqClosed  = selectedSeqObj?.status === 'closed';
  const isSeqUpcoming = selectedSeqObj?.status === 'upcoming';
  const isReadOnly   = isSeqClosed || isSeqUpcoming;
  const selectedCourse = courseOptions.find(c =>
    String(c.classId) === selectedClass && c.subject === selectedSubject
  );
  const selectedClassName =
    selectedCourse?.className ||
    classOptions.find(c => String(c.id) === selectedClass)?.name ||
    '';
  const enteredCount = students.filter(s => marks[s.matricule] !== '' && marks[s.matricule] !== undefined).length;

  /* Group sequences by term for the dropdown */
  const seqsByTerm = sequenceOptions.reduce((acc, seq) => {
    const termName = seq.terms?.name || t('marksUnknownTerm');
    if (!acc[termName]) acc[termName] = [];
    acc[termName].push(seq);
    return acc;
  }, {});

  const readOnlyBanners = (
    <>
      {isSeqClosed && (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5">
          <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {t('marksSeqClosedBanner').split('{status}')[0]}<strong>{t('marksSeqClosedStatus')}</strong>{t('marksSeqClosedBanner').split('{status}')[1]}
          </p>
        </div>
      )}
      {isSeqUpcoming && (
        <div className="flex items-center gap-3 rounded-2xl border border-sun/30 bg-sun-soft p-3.5 text-sun-ink">
          <Calendar className="h-4 w-4 shrink-0" />
          <p className="text-sm">
            {t('marksSeqUpcomingBanner').split('{status}')[0]}<strong>{t('marksSeqUpcomingStatus')}</strong>{t('marksSeqUpcomingBanner').split('{status}')[1]}
          </p>
        </div>
      )}
    </>
  );

  return (
    <>
      <Helmet>
        <title>{t('enterMarks')} — CloudCampus</title>
        <meta name="description" content={t('enterMarks')} />
      </Helmet>

      {/* Overwrite dialog */}
      <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent className="rounded-2xl border border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-sun-ink" /> {t('marksExistWarning')}
            </AlertDialogTitle>
            <AlertDialogDescription>{t('marksExistDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px]">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className="min-h-[44px]"
              onClick={async () => { setShowWarning(false); await doSubmit(); }}>
              {t('yesReplace')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Remove saved marks dialog */}
      <AlertDialog open={showRemoveConfirm} onOpenChange={setShowRemoveConfirm}>
        <AlertDialogContent className="rounded-2xl border border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" /> {t('marksRemoveTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('marksRemoveDesc').replace('{count}', String(pendingRemovals.length))}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px]">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className="min-h-[44px] bg-destructive hover:bg-destructive/90"
              onClick={async () => { setShowRemoveConfirm(false); await proceedSubmit(); }}>
              {t('marksRemoveConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Fill zero dialog */}
      <AlertDialog open={showFillZero} onOpenChange={setShowFillZero}>
        <AlertDialogContent className="rounded-2xl border border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <UserX className="h-5 w-5 text-sun-ink" /> {t('fillZeroTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{missingCount}</strong> {t('fillZeroDesc')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px]">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className="min-h-[44px]" onClick={fillMissingWithZero}>
              {t('fillWithZero')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {!showEntry ? (
        <PageTransition>
          <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader
              title={t('enterMarks')}
              subtitle={currentYear ? (
                <>
                  {t('marksYearLabel')}{' '}
                  <span className="font-semibold text-foreground">{currentYear.name}</span>
                  {sequenceOptions.find(s => s.status === 'open') && (
                    <> · <span className="font-semibold text-primary">
                      {t('marksSequenceIsOpen').replace('{seq}', sequenceOptions.find(s => s.status === 'open')?.name)}
                    </span></>
                  )}
                </>
              ) : undefined}
            />

            {!loadingSeqs && !currentYear && (
              <div className="flex items-start gap-3 rounded-2xl border border-sun/30 bg-sun-soft p-4 text-sun-ink">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-bold">{t('marksNoActiveYear')}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t('marksNoActiveYearDesc')}</p>
                </div>
              </div>
            )}

            {!loadingSeqs && currentYear && sequenceOptions.length > 0 && !sequenceOptions.find(s => s.status === 'open') && (
              <div className="flex items-start gap-3 rounded-2xl border border-info/30 bg-info-soft p-4 text-info">
                <Info className="mt-0.5 h-5 w-5 shrink-0" />
                <p className="text-xs">{t('marksNoOpenSequence')}</p>
              </div>
            )}

            <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
              <Label className="flex items-center gap-2 text-sm font-semibold">
                {t('sequence')}
                {loadingSeqs && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
              </Label>
              <Select value={selectedSeqId} onValueChange={setSelectedSeqId} disabled={sequenceOptions.length === 0}>
                <SelectTrigger className={cn(
                  'h-11 rounded-xl border-border bg-surface focus-visible:ring-2 focus-visible:ring-ring',
                  selectedSeqObj?.status === 'open' && 'border-ok/40'
                )}>
                  <SelectValue placeholder={
                    sequenceOptions.length === 0
                      ? t('marksNoSequencesConfigured')
                      : t('selectSequence')
                  } />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(seqsByTerm).map(([termName, seqs]) => (
                    <React.Fragment key={termName}>
                      <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">{termName}</div>
                      {seqs.map(seq => (
                        <SelectItem key={seq.id} value={seq.id}>
                          <div className="flex items-center gap-2">
                            <span>{seq.name}</span>
                            <SeqBadge status={seq.status} />
                          </div>
                        </SelectItem>
                      ))}
                    </React.Fragment>
                  ))}
                </SelectContent>
              </Select>
              {readOnlyBanners}
            </div>

            {loadingCourses ? (
              <ListSkeleton rows={3} />
            ) : courseOptions.length === 0 ? (
              <EmptyState icon={GraduationCap} title={t('marksNoCourses')} />
            ) : (
              <div className="space-y-2">
                {courseOptions.map(course => {
                  const stats = courseStats[course.key];
                  const isSelected = String(course.classId) === selectedClass && course.subject === selectedSubject;
                  return (
                    <button
                      key={course.key}
                      type="button"
                      onClick={() => selectCourse(course)}
                      className={cn(
                        'flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-left shadow-sm transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        isSelected ? 'border-primary' : 'border-border'
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-foreground">{course.className}</span>
                        <span className="block truncate text-sm text-muted-foreground">{course.subject}</span>
                      </span>
                      <Chip tone={stats && stats.entered > 0 ? 'ok' : 'ink'} className="shrink-0 tabular-nums">
                        {stats ? `${stats.entered} / ${stats.enrolled}` : '— / —'}
                      </Chip>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </PageTransition>
      ) : (
        <PageTransition>
          <div className="mx-auto max-w-3xl space-y-4 pb-28 lg:pb-24">

            <button
              type="button"
              onClick={handleBack}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-4 w-4" /> {t('back')}
            </button>

            <PageHeader
              title={`${selectedClassName} · ${selectedSubject}`}
              subtitle={selectedSeqObj?.name || ''}
            />

            {readOnlyBanners}

            {dupInfo && !checkingDup && (
              <div className="flex items-start gap-3 rounded-2xl border border-sun/30 bg-sun-soft p-3.5 text-sun-ink">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="text-sm">{t('marksExistBanner')}</p>
              </div>
            )}

            {marksLoadError && (
              <div className="flex items-start gap-3 rounded-2xl border border-bad/30 bg-bad-soft p-3.5 text-bad">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="text-sm">{t('marksLoadFailed')}</p>
              </div>
            )}

            <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold">{t('studentMarks')}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {students.length} {t('studentsEnrolled')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor="marks-total" className="whitespace-nowrap text-sm font-semibold">{t('totalMarks')}:</Label>
                  <Input
                    id="marks-total"
                    type="number"
                    inputMode="decimal"
                    className="h-11 w-20 rounded-xl border-border bg-surface text-center text-base tabular-nums focus-visible:ring-2 focus-visible:ring-ring"
                    value={totalMarks}
                    onChange={e => setTotalMarks(e.target.value)}
                    min={1}
                    disabled={isReadOnly}
                  />
                </div>
              </div>

              {missingCount > 0 && !isReadOnly && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sun/30 bg-sun-soft p-3.5 text-sun-ink">
                  <div className="flex items-center gap-2">
                    <UserX className="h-4 w-4 shrink-0" />
                    <p className="text-sm"><strong>{missingCount}</strong> {t('missingMarksBanner')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFillZero(true)}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-sun/30 bg-card px-3 text-xs font-semibold text-sun-ink transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> {t('fillWithZero')}
                  </button>
                </div>
              )}

              {students.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">{t('noStudentsEnrolled')}</p>
              ) : (
                <form id="marks-form" onSubmit={handleSubmit} className="max-h-[55vh] overflow-y-auto">
                  {students.map((student, idx) => {
                    const val = marks[student.matricule];
                    const hasMark = val !== undefined && val !== '';
                    return (
                      <ListRow
                        key={student.matricule}
                        title={student.name}
                        subtitle={<span className="tabular-nums">{student.matricule}</span>}
                        className={hasMark ? 'bg-ok-soft/40' : undefined}
                        right={(
                          <div className="flex shrink-0 items-center gap-2">
                            <Input
                              ref={el => { inputRefs.current[idx] = el; }}
                              type="text"
                              inputMode="decimal"
                              placeholder="—"
                              className="h-11 w-20 rounded-xl border-border bg-card text-right text-base tabular-nums focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                              value={val ?? ''}
                              onChange={e => handleMarkChange(student.matricule, e.target.value)}
                              onKeyDown={e => handleMarkKeyDown(e, idx)}
                              disabled={isReadOnly}
                            />
                            <span className="w-10 shrink-0 text-sm tabular-nums text-muted-foreground">/ {totalMarks}</span>
                          </div>
                        )}
                      />
                    );
                  })}
                </form>
              )}
            </div>
          </div>
        </PageTransition>
      )}

      {showEntry && !isReadOnly && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 px-4 lg:bottom-4">
          <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-2 shadow-sm">
            <button
              type="submit"
              form="marks-form"
              disabled={saving || students.length === 0 || marksLoadError}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              {saving
                ? <><Loader2 className="h-4 w-4 animate-spin" />{t('savingMarks')}</>
                : <><Save className="h-4 w-4" />{t('marksSaveWithProgress').replace('{entered}', String(enteredCount)).replace('{total}', String(students.length))}</>}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default MarksPage;
