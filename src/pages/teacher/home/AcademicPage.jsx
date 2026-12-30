import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ArrowRight, BookOpen, CalendarDays, FileText, Send } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { MarksArt, PublishArt } from './IsoArt';

const ROOT = '/dashboard/teacher';
/* Soft depth: a hairline, a contact shadow and a wide, faint one. */
const DEPTH = 'shadow-[0_1px_2px_rgb(0_0_0/0.06),0_18px_36px_-18px_rgb(10_46_40/0.35)]';
const LIFT = 'transition-transform duration-200 active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100';
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/* What the cards report: the open sequence, how far marks have got, and the teaching load. */
const useOverview = () => {
  const [data, setData] = useState(null);
  useEffect(() => {
    const teacherId = localStorage.getItem('userId');
    const schoolId = parseInt(localStorage.getItem('schoolId'), 10);
    let live = true;
    (async () => {
      const { data: slots, error } = await supabase.from('timetables').select('class_id, subject').eq('teacher_id', teacherId);
      if (error) return;
      const courses = new Set((slots || []).filter((s) => s.subject).map((s) => `${s.class_id}::${s.subject}`));
      const next = { periods: slots?.length || 0, courses: courses.size, sequence: null, filled: 0 };
      const { data: year } = await supabase.from('academic_years').select('id')
        .eq('school_id', schoolId).eq('is_current', true).eq('status', 'open').maybeSingle();
      if (year) {
        const { data: seqs } = await supabase.from('sequences').select('id, name, status, sequence_index')
          .eq('school_id', schoolId).eq('academic_year_id', year.id).order('sequence_index');
        next.sequence = (seqs || []).find((s) => s.status === 'open') || null;
        if (next.sequence) {
          const { data: marks } = await supabase.from('student_marks').select('class_id, subject, mark')
            .eq('teacher_id', teacherId).eq('sequence_id', next.sequence.id);
          const started = new Set((marks || []).filter((m) => m.mark !== null && m.mark !== undefined).map((m) => `${m.class_id}::${m.subject}`));
          next.filled = [...courses].filter((c) => started.has(c)).length;
        }
      }
      if (live) setData(next);
    })();
    return () => { live = false; };
  }, []);
  return data;
};

const AcademicPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const data = useOverview();
  const percent = data?.courses ? Math.round((data.filled / data.courses) * 100) : 0;

  const openSyllabus = () => { sessionStorage.setItem('th_homeTab', 'syllabus'); navigate(ROOT); };

  return (
    <>
      <Helmet><title>{t('th_academic')} · CloudCampus</title></Helmet>
      <h1 className="text-2xl font-bold tracking-tight">{t('th_academic')}</h1>
      <p className="mb-4 mt-0.5 text-sm text-muted-foreground">{t('ac_subtitle')}</p>

      <div className="grid grid-cols-2 gap-3">
        {/* Marks: the deep drafting board */}
        <button type="button" onClick={() => navigate(`${ROOT}/marks`)}
          className={cn('col-span-2 overflow-hidden rounded-[28px] bg-board p-5 text-left text-white', DEPTH, LIFT, FOCUS)}>
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block text-2xl font-bold">{t('marks')}</span>
              <span className="mt-1 block text-sm text-white/70">{t('ac_marksHint')}</span>
            </span>
            <MarksArt className="-mr-2 -mt-1 h-32 w-36 shrink-0 text-leaf min-[400px]:h-36 min-[400px]:w-40" />
          </span>
          <span className="mt-3 block rounded-2xl bg-[rgb(255_255_255/0.08)] p-3.5">
            <span className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="truncate">{data ? (data.sequence?.name || t('ac_noSequence')) : '…'}</span>
              {data?.sequence && <span className="shrink-0 text-leaf">{t('ac_filled').replace('{done}', data.filled).replace('{n}', data.courses)}</span>}
            </span>
            <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-[rgb(255_255_255/0.14)]" role="progressbar" aria-label={t('marks')} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
              <span className="block h-full rounded-full bg-leaf transition-all duration-700 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
            </span>
          </span>
        </button>

        {/* Publish: the light sheet, with the two ways in */}
        <section className={cn('col-span-2 overflow-hidden rounded-[28px] bg-card p-5 ring-1 ring-border/60', DEPTH)}>
          <button type="button" onClick={() => navigate(`${ROOT}/publish`)} className={cn('flex w-full items-start justify-between gap-2 rounded-2xl text-left', FOCUS)}>
            <span className="min-w-0">
              <span className="block text-2xl font-bold">{t('publish')}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{t('ac_publishHint')}</span>
            </span>
            <PublishArt className="-mr-2 -mt-2 h-28 w-32 shrink-0 text-primary min-[400px]:h-32 min-[400px]:w-36" />
          </button>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[['message', Send, t('ac_message'), 'bg-primary text-primary-foreground'], ['file', FileText, t('ac_file'), 'bg-primary-soft text-primary']].map(([mode, Icon, label, tone]) => (
              <button key={mode} type="button" onClick={() => navigate(`${ROOT}/publish?mode=${mode}`)}
                className={cn('flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3 text-sm font-bold', tone, LIFT, FOCUS)}>
                <Icon className="h-4 w-4 shrink-0" />{label}
              </button>
            ))}
          </div>
        </section>

        {[
          [BookOpen, t('th_mySyllabus'), data ? t('ac_courses').replace('{n}', data.courses) : '…', openSyllabus],
          [CalendarDays, t('ac_timetable'), data ? t('ac_periods').replace('{n}', data.periods) : '…', () => navigate(`${ROOT}/timetable`)],
        ].map(([Icon, title, detail, onClick]) => (
          <button key={title} type="button" onClick={onClick}
            className={cn('flex min-h-[128px] flex-col justify-between gap-3 rounded-[24px] bg-card p-4 text-left ring-1 ring-border/60', DEPTH, LIFT, FOCUS)}>
            <span className="flex items-center justify-between">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-soft text-primary"><Icon className="h-5 w-5" /></span>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-bold">{title}</span>
              <span className="block truncate text-xs text-muted-foreground">{detail}</span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
};

export default AcademicPage;
