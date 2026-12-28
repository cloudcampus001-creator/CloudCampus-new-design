import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { Check, Loader2, MapPin, UserX } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/components/ui/use-toast';
import useTeacherSchedule, { useNow } from '@/hooks/useTeacherSchedule';
import useCampusCheck from '@/hooks/useCampusCheck';
import { hhmm, localDate, todayLessons } from '@/lib/teacherLessons';
import { ListSkeleton, Segmented } from '@/components/ui/kit';
import { cn } from '@/lib/utils';
import { BackHeader, LoadError } from './shared';

const field = 'w-full rounded-xl border border-input bg-card px-3 py-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const submit = 'flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-board text-sm font-bold text-white disabled:opacity-40';

const Done = ({ text }) => (
  <div className="flex items-center gap-3 rounded-2xl bg-primary-soft p-4 text-sm font-bold text-primary">
    <Check className="h-5 w-5 shrink-0" />{text}
  </div>
);

/* ── logbook ───────────────────────────────────────────── */
const Logbook = ({ lesson, campus, onSaved }) => {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [topic, setTopic] = useState('');
  const [subTopics, setSubTopics] = useState('');
  const [planned, setPlanned] = useState([]);
  const [plannedId, setPlannedId] = useState('');
  const [saving, setSaving] = useState(false);
  const teacherId = parseInt(localStorage.getItem('userId'), 10);
  const schoolId = parseInt(localStorage.getItem('schoolId'), 10);

  /* Lessons still to teach in the syllabus, if the teacher built one. */
  useEffect(() => {
    supabase.from('syllabus_chapters').select('title, position, syllabus_lessons(id, title, position, taught_at)')
      .eq('teacher_id', teacherId).eq('class_id', lesson.class_id).eq('subject', lesson.subject).order('position')
      .then(({ data }) => setPlanned((data || []).flatMap((c) =>
        [...c.syllabus_lessons].sort((a, b) => a.position - b.position)
          .filter((l) => !l.taught_at).map((l) => ({ ...l, chapter: c.title })))));
  }, [teacherId, lesson.class_id, lesson.subject]);

  const pick = (id) => {
    setPlannedId(id);
    const item = planned.find((p) => p.id === id);
    if (item) { setTopic(item.chapter); setSubTopics(item.title); }
  };

  const save = async (e) => {
    e.preventDefault();
    if (!campus.allowed || !topic.trim()) return;
    setSaving(true);
    const { error } = await supabase.from('e_logbook_entries').insert({
      teacher_id: teacherId,
      class_id: lesson.class_id,
      subject: lesson.subject,
      topic: topic.trim(),
      sub_topics: subTopics.trim(),
      status: 'pending',
      school_id: schoolId,
      teacher_name: localStorage.getItem('userName'),
      geo_verified: campus.verified,
      created_at: new Date().toISOString(),
    });
    if (error) {
      toast({ variant: 'destructive', title: t('error'), description: t('logError') });
    } else {
      if (plannedId) {
        const { error: markError } = await supabase.from('syllabus_lessons')
          .update({ taught_at: new Date().toISOString() }).eq('id', plannedId);
        if (markError) toast({ variant: 'destructive', title: t('error'), description: t('th_syllabusNotTicked') });
      }
      toast({ title: t('success'), description: t('logSuccess') });
      await onSaved();
    }
    setSaving(false);
  };

  if (lesson.logged) return <Done text={t('th_logbookSigned')} />;

  return (
    <form onSubmit={save} className="space-y-4">
      {planned.length > 0 && (
        <label className="block space-y-1.5 text-sm font-semibold">
          {t('th_fromSyllabus')}
          <select className={field} value={plannedId} onChange={(e) => pick(e.target.value)}>
            <option value="">{t('th_chooseLesson')}</option>
            {planned.map((p) => <option key={p.id} value={p.id}>{p.chapter}: {p.title}</option>)}
          </select>
        </label>
      )}
      <label className="block space-y-1.5 text-sm font-semibold">
        {t('th_topic')}
        <input className={field} value={topic} onChange={(e) => setTopic(e.target.value)} required />
      </label>
      <label className="block space-y-1.5 text-sm font-semibold">
        {t('th_subtopics')}
        <textarea className={field} rows={4} value={subTopics} onChange={(e) => setSubTopics(e.target.value)} />
      </label>
      <button type="submit" className={submit} disabled={saving || !campus.allowed}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}{t('th_signLogbook')}
      </button>
    </form>
  );
};

/* ── register ──────────────────────────────────────────── */
const Register = ({ lesson, campus, trackable, now, onSaved }) => {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [students, setStudents] = useState(null);
  const [failed, setFailed] = useState(false);
  const [absent, setAbsent] = useState(() => new Set());
  const [saving, setSaving] = useState(false);
  const [savedHere, setSavedHere] = useState(false);
  const teacherId = parseInt(localStorage.getItem('userId'), 10);
  const schoolId = parseInt(localStorage.getItem('schoolId'), 10);

  useEffect(() => {
    supabase.from('students').select('matricule, name').eq('class_id', lesson.class_id).order('name')
      .then(({ data, error }) => { if (error) setFailed(true); else setStudents(data || []); });
  }, [lesson.class_id]);

  const toggle = (id) => setAbsent((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const save = async () => {
    if (!campus.allowed || saving) return;
    setSaving(true);
    let claimed = null;
    try {
      /* Claim the lesson first: the unique key stops a second save. */
      if (trackable) {
        const { data, error } = await supabase.from('register_submissions').insert({
          school_id: schoolId, teacher_id: teacherId, class_id: lesson.class_id,
          timetable_id: String(lesson.id), lesson_date: localDate(now), absent_count: absent.size,
        }).select('id').single();
        if (error?.code === '23505') { await onSaved(); return; }
        if (error) throw error;
        claimed = data.id;
      }
      if (absent.size > 0) {
        const { error } = await supabase.from('absences').insert([...absent].map((matricule) => ({
          student_matricule: matricule,
          class_id: lesson.class_id,
          teacher_id: teacherId,
          date: new Date().toISOString().split('T')[0],
          hours: 1,
          status: 'unjustified',
          school_id: schoolId,
        })));
        if (error) throw error;
      }
      setSavedHere(true);
      toast({ title: t('success'), description: t('attendanceSuccess') });
      await onSaved();
    } catch (err) {
      console.error(err);
      if (claimed) await supabase.from('register_submissions').delete().eq('id', claimed);
      toast({ variant: 'destructive', title: t('error'), description: t('th_registerError') });
    } finally {
      setSaving(false);
    }
  };

  if (lesson.registered || savedHere) return <Done text={t('th_registerSaved')} />;
  if (failed) return <p role="alert" className="rounded-2xl bg-card p-4 text-sm">{t('th_loadError')}</p>;
  if (students === null) return <ListSkeleton rows={6} />;
  if (students.length === 0) return <p className="rounded-2xl bg-card p-4 text-sm">{t('noStudentsEnrolled')}</p>;

  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground">{t('th_tapAbsent')}</p>
      <ul className="space-y-2">
        {students.map((s) => {
          const away = absent.has(s.matricule);
          return (
            <li key={s.matricule}>
              <button type="button" aria-pressed={away} onClick={() => toggle(s.matricule)}
                className={cn('flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-4 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  away ? 'border-bad bg-bad-soft' : 'border-transparent bg-card')}>
                <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
                {away
                  ? <span className="flex items-center gap-1 text-sm font-bold text-bad"><UserX className="h-4 w-4" />{t('th_absent')}</span>
                  : <span className="text-sm text-muted-foreground">{t('th_present')}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-[88px] mt-4 bg-background py-2">
        <button type="button" onClick={save} className={submit} disabled={saving || !campus.allowed}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {t('th_saveRegister').replace('{n}', absent.size)}
        </button>
      </div>
    </div>
  );
};

const LessonPage = () => {
  const { t } = useLanguage();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'register' ? 'register' : 'elog';
  const { timetable, logs, registers, loading, error, reload } = useTeacherSchedule(now);
  const lesson = todayLessons(timetable, logs, registers, now).find((l) => l.running);
  const campus = useCampusCheck(Boolean(lesson));
  const blocked = {
    checking: t('th_checkingLocation'), outside: t('th_notOnCampus'),
    denied: t('th_locationDenied'), error: t('th_locationError'),
  }[campus.status];

  return (
    <>
      <Helmet><title>{t('th_currentClass')} · CloudCampus</title></Helmet>
      <BackHeader to="/dashboard/teacher"
        title={lesson ? lesson.subject : t('th_currentClass')}
        subtitle={lesson && `${lesson.classes?.name} · ${t('th_till')} ${hhmm(lesson.end_time)}`} />
      {loading ? <ListSkeleton rows={4} /> : error ? <LoadError onRetry={reload} /> : !lesson ? (
        <p className="rounded-2xl bg-card p-5 text-sm text-muted-foreground">{t('noActiveClassDesc')}</p>
      ) : (
        <div className="space-y-4">
          <Segmented value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })}
            options={[{ value: 'elog', label: t('th_logbook') }, { value: 'register', label: t('th_register') }]} />
          {blocked && (
            <div role="status" className="flex items-center gap-2 rounded-2xl bg-bad-soft p-3 text-sm">
              <MapPin className="h-4 w-4 shrink-0" /><span className="flex-1">{blocked}</span>
              {campus.status !== 'checking' && <button type="button" onClick={campus.retry} className="min-h-[32px] font-bold underline">{t('th_retry')}</button>}
            </div>
          )}
          {/* Both stay mounted so typed text and ticked names survive a tab switch. */}
          <div hidden={tab !== 'elog'}><Logbook key={lesson.id} lesson={lesson} campus={campus} onSaved={reload} /></div>
          <div hidden={tab !== 'register'}>
            <Register key={lesson.id} lesson={lesson} campus={campus} trackable={registers !== null} now={now} onSaved={reload} />
          </div>
        </div>
      )}
    </>
  );
};

export default LessonPage;
