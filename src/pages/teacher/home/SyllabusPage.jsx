import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { CheckCircle2, ChevronDown, Circle, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/components/ui/use-toast';
import { ListSkeleton } from '@/components/ui/kit';
import { cn } from '@/lib/utils';
import { BackHeader, LoadError } from './shared';
import Popup, { PopupButtons } from '@/components/ui/sheet-dialog';

const field = 'w-full min-w-0 rounded-xl border border-input bg-card px-3 py-2.5 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const addButton = 'flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-board px-4 text-sm font-bold text-white disabled:opacity-40';

const SyllabusPage = () => {
  const { t, formatDate } = useLanguage();
  const { toast } = useToast();
  const [params] = useSearchParams();
  const classId = parseInt(params.get('classId'), 10);
  const subject = params.get('subject') || '';
  const teacherId = parseInt(localStorage.getItem('userId'), 10);
  const schoolId = parseInt(localStorage.getItem('schoolId'), 10);

  const [className, setClassName] = useState('');
  const [chapters, setChapters] = useState(null);
  const [problem, setProblem] = useState(null); // 'setup' | 'load'
  const [open, setOpen] = useState(null);
  const [chapterTitle, setChapterTitle] = useState('');
  const [lessonText, setLessonText] = useState('');
  const [busy, setBusy] = useState(false);
  const [doomed, setDoomed] = useState(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('syllabus_chapters')
      .select('id, title, position, syllabus_lessons(id, title, position, taught_at)')
      .eq('teacher_id', teacherId).eq('class_id', classId).eq('subject', subject).order('position');
    if (error) { setProblem(['42P01', 'PGRST205', 'PGRST200'].includes(error.code) ? 'setup' : 'load'); return; }
    setProblem(null);
    setChapters(data.map((c) => ({ ...c, lessons: [...c.syllabus_lessons].sort((a, b) => a.position - b.position) })));
  }, [teacherId, classId, subject]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    supabase.from('classes').select('name').eq('id', classId).maybeSingle()
      .then(({ data }) => setClassName(data?.name || ''));
  }, [classId]);

  /* Runs one write, reports failure, then refreshes. */
  const write = async (request) => {
    setBusy(true);
    const { error } = await request;
    if (error) toast({ variant: 'destructive', title: t('error'), description: t('th_saveError') });
    else await load();
    setBusy(false);
    return !error;
  };

  const nextPosition = (items) => items.reduce((max, i) => Math.max(max, i.position + 1), 0);

  const addChapter = async (e) => {
    e.preventDefault();
    if (!chapterTitle.trim()) return;
    const ok = await write(supabase.from('syllabus_chapters').insert({
      school_id: schoolId, teacher_id: teacherId, class_id: classId, subject,
      title: chapterTitle.trim(), position: nextPosition(chapters),
    }));
    if (ok) setChapterTitle('');
  };

  /* One lesson per line, so a whole list can be pasted at once. */
  const addLessons = async (e, chapter) => {
    e.preventDefault();
    const titles = lessonText.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!titles.length) return;
    const start = nextPosition(chapter.lessons);
    const ok = await write(supabase.from('syllabus_lessons').insert(
      titles.map((title, i) => ({ school_id: schoolId, chapter_id: chapter.id, title, position: start + i })),
    ));
    if (ok) setLessonText('');
  };

  const remove = (table, id, label) => setDoomed({ table, id, label });
  const confirmRemove = () => {
    write(supabase.from(doomed.table).delete().eq('id', doomed.id));
    setDoomed(null);
  };

  const all = (chapters || []).flatMap((c) => c.lessons);
  const done = all.filter((l) => l.taught_at).length;
  const percent = all.length ? Math.round((done / all.length) * 100) : 0;
  const next = all.find((l) => !l.taught_at);

  return (
    <>
      <Helmet><title>{t('th_syllabusOf').replace('{subject}', subject)} · CloudCampus</title></Helmet>
      <BackHeader to="/dashboard/teacher" title={subject} subtitle={className} />
      <Popup open={Boolean(doomed)} onClose={() => setDoomed(null)} icon={Trash2} tone="danger"
        title={doomed ? t('th_confirmDelete').replace('{name}', doomed.label) : ''}>
        <PopupButtons tone="danger" cancelLabel={t('th_cancel')} onCancel={() => setDoomed(null)}
          confirmLabel={t('th_delete')} onConfirm={confirmRemove} />
      </Popup>
      {problem === 'setup' && <p role="alert" className="rounded-2xl bg-card p-5 text-sm">{t('th_setupNeeded')}</p>}
      {problem === 'load' && <LoadError onRetry={load} />}
      {!problem && chapters === null && <ListSkeleton rows={4} />}
      {!problem && chapters !== null && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-board p-4 text-white">
            <p className="flex justify-between text-sm font-bold">
              <span>{t('th_lessonsDone').replace('{done}', done).replace('{n}', all.length)}</span>
              <span className="text-leaf">{percent}%</span>
            </p>
            <div className="mt-2 h-2 rounded-full" style={{ background: 'rgb(255 255 255 / 0.15)' }}><div className="h-2 rounded-full bg-leaf" style={{ width: `${percent}%` }} /></div>
          </div>

          {chapters.length === 0 && <p className="px-1 text-sm text-muted-foreground">{t('th_emptySyllabus')}</p>}

          {chapters.map((chapter, index) => {
            const expanded = open === chapter.id;
            return (
              <section key={chapter.id} className="rounded-2xl bg-card">
                <button type="button" aria-expanded={expanded}
                  onClick={() => { setOpen(expanded ? null : chapter.id); setLessonText(''); }}
                  className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="min-w-0 flex-1 font-bold">{index + 1}. {chapter.title}</span>
                  <span className="text-sm text-muted-foreground">{chapter.lessons.filter((l) => l.taught_at).length}/{chapter.lessons.length}</span>
                  <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', expanded && 'rotate-180')} />
                </button>
                {expanded && (
                  <div className="border-t border-border px-2 pb-3">
                    <ul>
                      {chapter.lessons.map((lesson) => (
                        <li key={lesson.id} className="flex items-center gap-1 border-b border-border">
                          <button type="button" aria-pressed={Boolean(lesson.taught_at)} disabled={busy}
                            onClick={() => write(supabase.from('syllabus_lessons')
                              .update({ taught_at: lesson.taught_at ? null : new Date().toISOString() }).eq('id', lesson.id))}
                            className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left">
                            {lesson.taught_at
                              ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                              : <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />}
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold">{lesson.title}</span>
                              <span className="block text-xs text-muted-foreground">
                                {lesson.taught_at ? `${t('th_taughtOn')} ${formatDate(lesson.taught_at)}`
                                  : lesson.id === next?.id ? t('th_nextLesson') : ''}
                              </span>
                            </span>
                          </button>
                          <button type="button" aria-label={`${t('delete')} ${lesson.title}`} disabled={busy}
                            onClick={() => remove('syllabus_lessons', lesson.id, lesson.title)}
                            className="grid h-11 w-11 shrink-0 place-items-center text-muted-foreground">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                    <form onSubmit={(e) => addLessons(e, chapter)} className="mt-3 space-y-2 px-2">
                      <textarea className={field} rows={2} value={lessonText} onChange={(e) => setLessonText(e.target.value)}
                        aria-label={t('th_addLessons')} placeholder={t('th_onePerLine')} />
                      <div className="flex justify-between gap-2">
                        <button type="button" disabled={busy} onClick={() => remove('syllabus_chapters', chapter.id, chapter.title)}
                          className="min-h-[44px] text-sm font-semibold text-bad">{t('th_deleteChapter')}</button>
                        <button type="submit" disabled={busy || !lessonText.trim()} className={addButton}>
                          <Plus className="h-4 w-4" />{t('th_addLessons')}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </section>
            );
          })}

          <form onSubmit={addChapter} className="flex gap-2">
            <input className={field} value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)}
              aria-label={t('th_newChapter')} placeholder={t('th_newChapter')} />
            <button type="submit" disabled={busy || !chapterTitle.trim()} className={addButton}>
              <Plus className="h-4 w-4" />{t('add')}
            </button>
          </form>
        </div>
      )}
    </>
  );
};

export default SyllabusPage;
