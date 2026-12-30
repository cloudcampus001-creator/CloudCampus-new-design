import React, { useState, useEffect, useMemo, useRef } from 'react';
import { GraduationCap, Loader2, AlertTriangle, UserX, CheckCheck, Lock, Calendar, Save } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import Popup, { PopupButtons } from '@/components/ui/sheet-dialog';
import UserAvatar from '@/components/UserAvatar';
import { ListSkeleton, EmptyState } from '@/components/ui/kit';
import { BackHeader } from './home/shared';
import { cn } from '@/lib/utils';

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
  const [confirm,         setConfirm]         = useState(null); // 'save' | 'zero'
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
    setMarksLoadError(false);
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
        setSavedMarks(saved);
        setMarks(prefilled);
        if (loadedTotal !== null) setTotalMarks(String(loadedTotal));
      } catch (err) {
        if (cancelled) return;
        console.error(err);
        setMarksLoadError(true);
        setMarks({}); setSavedMarks({}); setMissing([]);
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
    window.scrollTo(0, 0);
  };
  const handleBack = () => { setSelectedClass(''); setSelectedSubject(''); };

  const has = (v) => v !== undefined && v !== null && v !== '';
  const total = Number(totalMarks);

  const handleMarkChange = (matricule, raw) => {
    const value = raw.replace(',', '.');
    if (value === '' || (/^\d*\.?\d{0,2}$/.test(value) && Number(value) <= total))
      setMarks((prev) => ({ ...prev, [matricule]: value }));
  };

  const handleMarkKeyDown = (e, idx) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    inputRefs.current[idx + 1]?.focus();
  };

  /* Only what differs from the database gets written, so saving can never wipe other marks. */
  const changes = useMemo(() => {
    const write = [];
    const remove = [];
    students.forEach((s) => {
      const value = marks[s.matricule];
      const before = savedMarks[s.matricule];
      const stored = before && has(before.mark);
      if (has(value)) {
        if (!stored || Number(before.mark) !== Number(value) || Number(before.total_marks) !== total) write.push(s);
      } else if (stored) remove.push(s);
    });
    return { write, remove, replaced: write.filter((s) => has(savedMarks[s.matricule]?.mark)) };
  }, [students, marks, savedMarks, total]);
  const dirty = changes.write.length + changes.remove.length;

  const fillMissingWithZero = () => {
    setMarks((prev) => {
      const next = { ...prev };
      students.forEach((s) => { if (!has(next[s.matricule])) next[s.matricule] = '0'; });
      return next;
    });
    setConfirm(null);
  };

  const notifyParents = async (rows) => {
    const teacherName = localStorage.getItem('userName') || t('role_teacher');
    const className = classOptions.find((c) => String(c.id) === selectedClass)?.name || '';
    const notifications = rows.map((m) => {
      const on20 = ((m.mark / m.total_marks) * 20).toFixed(2);
      const appreciation =
        on20 >= 16 ? 'Excellent' : on20 >= 14 ? 'Very Good / Très Bien'
          : on20 >= 12 ? 'Good / Bien' : on20 >= 10 ? 'Average / Assez Bien'
            : 'Below Average / Insuffisant';
      return {
        sender_name: teacherName, sender_role: 'teacher',
        title: t('marksNotifTitle').replace('{subject}', selectedSubject),
        content: t('marksNotifContent')
          .replace('{mark}', m.mark).replace('{total}', m.total_marks).replace('{on20}', on20)
          .replace('{subject}', selectedSubject).replace('{seq}', selectedSeqObj?.name || '')
          .replace('{class}', className ? ` · ${className}` : '').replace('{appreciation}', appreciation),
        target_type: 'parent', target_id: m.student_matricule,
        school_id: parseInt(schoolId), created_at: new Date().toISOString(),
      };
    });
    if (notifications.length) await supabase.from('notifications').insert(notifications);
  };

  const doSave = async () => {
    setConfirm(null);
    setSaving(true);
    try {
      const rows = changes.write.map((s) => ({
        student_matricule: s.matricule,
        teacher_id: parseInt(teacherId),
        class_id: parseInt(selectedClass),
        subject: selectedSubject,
        assessment_name: selectedSeqObj?.name || selectedSeqId,
        sequence_id: selectedSeqId,
        academic_year_id: currentYear?.id || null,
        mark: parseFloat(marks[s.matricule]),
        total_marks: total,
        school_id: parseInt(schoolId),
        created_at: new Date().toISOString(),
      }));
      const touched = [...changes.write, ...changes.remove].map((s) => s.matricule);
      const mine = (query) => query
        .eq('class_id', parseInt(selectedClass)).eq('subject', selectedSubject)
        .eq('sequence_id', selectedSeqId).eq('teacher_id', parseInt(teacherId))
        .in('student_matricule', touched);

      const { data: previous, error: readError } = await mine(supabase.from('student_marks').select('*'));
      if (readError) throw readError;
      const { error: deleteError } = await mine(supabase.from('student_marks').delete());
      if (deleteError) throw deleteError;
      if (rows.length) {
        const { error } = await supabase.from('student_marks').insert(rows);
        if (error) {
          // Put the old marks back before reporting the failure.
          if (previous?.length) await supabase.from('student_marks').insert(previous.map(({ id, ...row }) => row));
          throw error;
        }
      }
      try { await notifyParents(rows); } catch (e) { console.error('Notification error:', e); }

      setSavedMarks((all) => {
        const next = { ...all };
        changes.remove.forEach((s) => delete next[s.matricule]);
        rows.forEach((r) => { next[r.student_matricule] = { mark: r.mark, total_marks: r.total_marks }; });
        return next;
      });
      setCourseStats((all) => {
        const key = `${selectedClass}::${selectedSubject}`;
        const course = courseOptions.find((c) => `${c.classId}::${c.subject}` === key);
        if (!course || !all[course.key]) return all;
        return { ...all, [course.key]: { ...all[course.key], entered: students.filter((s) => has(marks[s.matricule])).length } };
      });
      toast({ title: t('marksSaved') });
    } catch (err) {
      toast({ variant: 'destructive', title: t('error'), description: err.message || t('marksError') });
    } finally { setSaving(false); }
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (selectedSeqObj?.status !== 'open' || marksLoadError || !dirty) return;
    if (!(total > 0) || students.some((s) => has(marks[s.matricule]) && Number(marks[s.matricule]) > total)) {
      toast({ variant: 'destructive', title: t('error'), description: t('mk_overTotal') });
      return;
    }
    if (changes.remove.length || changes.replaced.length) setConfirm('save');
    else doSave();
  };

  const showEntry = Boolean(selectedClass && selectedSubject && selectedSeqId);
  const isReadOnly = Boolean(selectedSeqObj) && selectedSeqObj.status !== 'open';
  const className = courseOptions.find((c) => String(c.classId) === selectedClass)?.className || '';
  const entered = students.filter((s) => has(marks[s.matricule])).length;
  const empty = students.length - entered;
  const busy = loadingStudents || checkingDup;

  const notice = (Icon, text, tone = 'bg-muted text-muted-foreground') => (
    <p className={cn('flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold', tone)}><Icon className="h-4 w-4 shrink-0" />{text}</p>
  );
  const lockNotice = isReadOnly && notice(
    selectedSeqObj.status === 'closed' ? Lock : Calendar,
    t(selectedSeqObj.status === 'closed' ? 'mk_closed' : 'mk_upcoming'),
  );

  return (
    <>
      <Helmet><title>{`${t('mk_title')} — CloudCampus`}</title></Helmet>

      <Popup open={confirm === 'save'} onClose={() => setConfirm(null)} icon={AlertTriangle} tone={changes.remove.length ? 'danger' : 'primary'}
        title={t('mk_confirmTitle')}
        description={[
          changes.replaced.length ? t('mk_willReplace').replace('{n}', changes.replaced.length) : '',
          changes.remove.length ? t('mk_willRemove').replace('{n}', changes.remove.length) : '',
        ].filter(Boolean).join(' ')}>
        <PopupButtons tone={changes.remove.length ? 'danger' : 'primary'} cancelLabel={t('cancel')} onCancel={() => setConfirm(null)} confirmLabel={t('mk_save')} onConfirm={doSave} />
      </Popup>

      <Popup open={confirm === 'zero'} onClose={() => setConfirm(null)} icon={UserX} title={t('fillZeroTitle')} description={`${empty} ${t('fillZeroDesc')}`}>
        <PopupButtons cancelLabel={t('cancel')} onCancel={() => setConfirm(null)} confirmLabel={t('fillWithZero')} onConfirm={fillMissingWithZero} />
      </Popup>

      {!showEntry ? (
        <div className="space-y-4">
          <BackHeader title={t('mk_title')} subtitle={currentYear?.name} />

          {!loadingSeqs && !currentYear && notice(AlertTriangle, t('marksNoActiveYear'), 'bg-sun-soft text-sun-ink')}

          {sequenceOptions.length > 0 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label={t('sequence')}>
              {sequenceOptions.map((seq) => {
                const on = seq.id === selectedSeqId;
                return (
                  <button key={seq.id} type="button" aria-pressed={on} onClick={() => setSelectedSeqId(seq.id)}
                    className={cn('flex min-h-[40px] shrink-0 items-center gap-2 rounded-full px-4 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      on ? 'bg-board text-white' : 'bg-card text-muted-foreground')}>
                    {seq.status === 'closed' && <Lock className="h-3 w-3" />}
                    {seq.status === 'upcoming' && <Calendar className="h-3 w-3" />}
                    {seq.status === 'open' && <span className="h-2 w-2 rounded-full bg-leaf" />}
                    {seq.name}
                  </button>
                );
              })}
            </div>
          )}
          {!loadingSeqs && currentYear && sequenceOptions.length === 0 && notice(Calendar, t('marksNoSequencesConfigured'))}
          {lockNotice}

          {loadingCourses ? <ListSkeleton rows={3} /> : courseOptions.length === 0 ? (
            <EmptyState icon={GraduationCap} title={t('marksNoCourses')} />
          ) : (
            <ul className="space-y-2.5">
              {courseOptions.map((course) => {
                const stats = courseStats[course.key];
                const percent = stats?.enrolled ? Math.min(100, Math.round((stats.entered / stats.enrolled) * 100)) : 0;
                return (
                  <li key={course.key}>
                    <button type="button" onClick={() => selectCourse(course)} disabled={!selectedSeqId}
                      className="w-full rounded-3xl bg-card p-4 text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
                      <span className="flex items-center justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block truncate text-base font-bold">{course.subject}</span>
                          <span className="block truncate text-sm text-muted-foreground">{course.className}</span>
                        </span>
                        <span className={cn('shrink-0 text-sm font-bold tabular-nums', percent === 100 ? 'text-primary' : 'text-muted-foreground')}>
                          {stats ? `${stats.entered}/${stats.enrolled}` : '…'}
                        </span>
                      </span>
                      <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-3 pb-20">
          <BackHeader title={selectedSubject} subtitle={[className, selectedSeqObj?.name].filter(Boolean).join(' · ')} onBack={handleBack} />
          {lockNotice}
          {marksLoadError && notice(AlertTriangle, t('marksLoadFailed'), 'bg-bad-soft text-bad')}

          {busy ? <ListSkeleton rows={6} /> : students.length === 0 ? (
            <p className="rounded-3xl bg-card p-8 text-center text-sm text-muted-foreground">{t('noStudentsEnrolled')}</p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 rounded-3xl bg-board p-4 text-white">
                <div>
                  <p className="text-2xl font-bold tabular-nums leading-none">{entered}<span className="text-base text-white/60">/{students.length}</span></p>
                  <p className="mt-1.5 text-xs font-semibold text-white/70">{t('mk_entered')}</p>
                </div>
                {empty > 0 && !isReadOnly && !marksLoadError && (
                  <button type="button" onClick={() => setConfirm('zero')} className="flex min-h-[36px] items-center gap-1.5 rounded-full bg-[rgb(255_255_255/0.12)] px-3 text-xs font-bold">
                    <CheckCheck className="h-3.5 w-3.5" />{t('fillWithZero')}
                  </button>
                )}
                <label className="text-right text-xs font-semibold text-white/70">
                  {t('mk_outOf')}
                  <input type="number" inputMode="decimal" min={1} value={totalMarks} onChange={(e) => setTotalMarks(e.target.value)} disabled={isReadOnly}
                    className="mt-1 block h-10 w-16 rounded-xl border-0 bg-white text-center font-bold tabular-nums text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-leaf" />
                </label>
              </div>

              <form onSubmit={handleSubmit}>
                <ul className="divide-y divide-border overflow-hidden rounded-3xl bg-card shadow-sm">
                  {students.map((student, idx) => (
                    <li key={student.matricule} className="flex items-center gap-3 px-4 py-2.5">
                      <UserAvatar userKey={`parent:${student.matricule}`} name={student.name} />
                      <label htmlFor={`mark-${idx}`} className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold leading-tight">{student.name}</span>
                        <span className="block truncate text-xs tabular-nums text-muted-foreground">{student.matricule}</span>
                      </label>
                      <input id={`mark-${idx}`} ref={(el) => { inputRefs.current[idx] = el; }} type="text" inputMode="decimal" enterKeyHint="next"
                        placeholder="—" value={marks[student.matricule] ?? ''} disabled={isReadOnly || marksLoadError}
                        onChange={(e) => handleMarkChange(student.matricule, e.target.value)}
                        onKeyDown={(e) => handleMarkKeyDown(e, idx)}
                        className={cn('h-11 w-16 shrink-0 rounded-xl border-2 bg-muted text-center font-bold tabular-nums outline-none focus:border-primary focus:bg-card disabled:opacity-60',
                          has(marks[student.matricule]) ? 'border-primary/30 bg-primary-soft' : 'border-transparent')} />
                    </li>
                  ))}
                </ul>
              </form>
            </>
          )}
        </div>
      )}

      {showEntry && !isReadOnly && dirty > 0 && !busy && (
        <div className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 px-4">
          <button type="button" onClick={handleSubmit} disabled={saving || marksLoadError}
            className="mx-auto flex min-h-[50px] w-full max-w-md items-center justify-center gap-2 rounded-full bg-board text-sm font-bold text-white shadow-xl disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? t('savingMarks') : `${t('mk_save')} (${dirty})`}
          </button>
        </div>
      )}
    </>
  );
};

export default MarksPage;
