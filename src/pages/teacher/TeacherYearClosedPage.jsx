import React, { useState, useEffect } from 'react';
import {
  BookOpen, Star, Clock, BarChart3,
  CheckCircle2, Award,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  PageHeader, StatTile, Chip, ListCard, ListRow, ListSkeleton,
} from '@/components/ui/kit';

const TeacherYearClosedPage = ({ closedYear }) => {
  const { t } = useLanguage();
  const schoolId  = localStorage.getItem('schoolId');
  const teacherId = localStorage.getItem('userId');
  const [stats,   setStats]   = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!closedYear) return;
    const fetch = async () => {
      const [{ data: marks }, { data: logbook }] = await Promise.all([
        supabase.from('student_marks').select('subject, mark, total_marks')
          .eq('school_id', parseInt(schoolId)).eq('academic_year_id', closedYear.id).eq('teacher_id', teacherId),
        supabase.from('e_logbook_entries').select('status, subject')
          .eq('school_id', parseInt(schoolId)).eq('academic_year_id', closedYear.id).eq('teacher_id', teacherId),
      ]);
      const m = marks || [];
      const l = logbook || [];
      const subjects = [...new Set(m.map(x => x.subject))];
      const avgPerSubject = subjects.map(sub => {
        const subMarks = m.filter(x => x.subject === sub);
        const avg = subMarks.reduce((acc, x) => acc + (x.mark / x.total_marks) * 20, 0) / subMarks.length;
        return { subject: sub, count: subMarks.length, avg: Math.round(avg * 100) / 100 };
      });
      setStats({
        totalMarks: m.length,
        subjects: subjects.length,
        logbookEntries: l.length,
        approvedLogbook: l.filter(x => x.status === 'approved').length,
        avgPerSubject,
      });
      setLoading(false);
    };
    fetch();
  }, [closedYear, schoolId, teacherId]);

  const summary = stats && (
    stats.subjects !== 1
      ? t('teacherYearClosedSummary')
      : t('teacherYearClosedSummaryOne')
  ).replace('{count}', stats.totalMarks).replace('{subjects}', stats.subjects);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={closedYear?.name}
        subtitle={t('teacherYearClosedHero')}
      />

      <div className="rounded-2xl border border-border bg-card p-5 text-center shadow-sm">
        <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <BookOpen className="h-7 w-7" />
        </div>
        {!loading && stats && (
          <Chip tone="ok" className="max-w-full whitespace-normal text-center">
            <Award className="h-4 w-4 shrink-0" />
            <span>{summary}</span>
          </Chip>
        )}
      </div>

      {loading ? (
        <ListSkeleton rows={3} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatTile
              icon={Star}
              tone="sun"
              value={stats.totalMarks}
              label={t('teacherYearClosedMarksEntered')}
            />
            <StatTile
              icon={BookOpen}
              tone="info"
              value={stats.logbookEntries}
              label={t('teacherYearClosedLogbookEntries')}
            />
            <StatTile
              icon={CheckCircle2}
              tone="ok"
              value={stats.approvedLogbook}
              label={t('teacherYearClosedApprovedLogbooks')}
            />
            <StatTile
              icon={BarChart3}
              tone="primary"
              value={stats.subjects}
              label={t('teacherYearClosedSubjectsTaught')}
            />
          </div>

          {stats.avgPerSubject.length > 0 && (
            <ListCard title={t('teacherYearClosedAveragesTitle')}>
              {stats.avgPerSubject.map(s => (
                <ListRow
                  key={s.subject}
                  title={s.subject}
                  subtitle={(s.count !== 1
                    ? t('teacherYearClosedMarkCount')
                    : t('teacherYearClosedMarkCountOne')
                  ).replace('{count}', s.count)}
                  right={(
                    <span className="shrink-0 font-bold tabular-nums text-foreground">{s.avg}/20</span>
                  )}
                />
              ))}
            </ListCard>
          )}

          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink-soft text-muted-foreground">
              <Clock className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-foreground">{t('teacherYearClosedStandbyTitle')}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{t('teacherYearClosedStandbyDesc')}</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default TeacherYearClosedPage;
