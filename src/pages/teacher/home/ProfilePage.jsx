import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ArrowLeft, Bell, BookOpen, Bot, CalendarDays, Camera, ChevronRight, ClipboardList, Info, LogOut, Mail, Settings } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/components/ui/use-toast';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeToggle } from '@/components/ThemeToggle';
import Popup from '@/components/ui/sheet-dialog';
import useTeacherSchedule, { useNow } from '@/hooks/useTeacherSchedule';
import useTeacherProfile from '@/hooks/useTeacherProfile';
import { slotsForDay, DAY_NAMES, teachingList } from '@/lib/teacherLessons';
import { ListSkeleton } from '@/components/ui/kit';

const initials = (name) => name.split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'T';
const round = 'grid h-11 w-11 place-items-center rounded-full bg-card shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const field = 'w-full rounded-2xl border border-input bg-background px-4 py-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/* Square-crops a chosen picture to 256px so it stays small in the database. */
const shrink = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const side = Math.min(img.width, img.height);
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
    URL.revokeObjectURL(url);
    resolve(canvas.toDataURL('image/jpeg', 0.82));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
  img.src = url;
});

const Stat = ({ value, label }) => (
  <div className="px-2 text-center">
    <p className="text-2xl font-bold tabular-nums">{value}</p>
    <p className="text-xs text-muted-foreground">{label}</p>
  </div>
);

const Tile = ({ icon: Icon, title, sub, onClick }) => (
  <button type="button" onClick={onClick}
    className="rounded-3xl bg-card p-4 text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
    <span className="mb-4 grid h-10 w-10 place-items-center rounded-full bg-primary-soft text-primary"><Icon className="h-4 w-4" /></span>
    <span className="block font-bold">{title}</span>
    <span className="block text-xs text-muted-foreground">{sub}</span>
  </button>
);

const ProfilePage = ({ onSignOut }) => {
  const { t, formatDate } = useLanguage();
  const { toast } = useToast();
  const navigate = useNavigate();
  const now = useNow();
  const { timetable } = useTeacherSchedule(now);
  const { profile, missing, save } = useTeacherProfile();
  const [popup, setPopup] = useState(null); // 'edit' | 'settings' | 'signout'
  const [draft, setDraft] = useState({ bio: '', phone: '' });
  const [saving, setSaving] = useState(false);
  const [activity, setActivity] = useState(null);
  const [covered, setCovered] = useState(null);
  const fileInput = useRef(null);
  const teacherId = localStorage.getItem('userId');
  const name = localStorage.getItem('userName') || t('role_teacher');

  const loadActivity = useCallback(async () => {
    const [logs, regs, chapters] = await Promise.all([
      supabase.from('e_logbook_entries').select('id, topic, subject, created_at')
        .eq('teacher_id', teacherId).order('created_at', { ascending: false }).limit(5),
      supabase.from('register_submissions').select('id, absent_count, created_at')
        .eq('teacher_id', teacherId).order('created_at', { ascending: false }).limit(5),
      supabase.from('syllabus_chapters').select('syllabus_lessons(taught_at)').eq('teacher_id', teacherId),
    ]);
    const items = [
      ...(logs.data || []).map((l) => ({ id: `l${l.id}`, icon: BookOpen, title: t('th_signedLog'), sub: `${l.subject} · ${l.topic}`, at: l.created_at })),
      ...(regs.data || []).map((r) => ({ id: `r${r.id}`, icon: ClipboardList, title: t('th_savedRegister'), sub: t('th_absentCount').replace('{n}', r.absent_count), at: r.created_at })),
    ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6);
    setActivity(items);
    const all = (chapters.data || []).flatMap((c) => c.syllabus_lessons);
    setCovered(all.length ? Math.round((all.filter((l) => l.taught_at).length / all.length) * 100) : null);
  }, [teacherId, t]);

  useEffect(() => { loadActivity(); }, [teacherId]); // eslint-disable-line react-hooks/exhaustive-deps

  const teaching = teachingList(timetable);
  const todayCount = slotsForDay(timetable, DAY_NAMES[now.getDay()]).length;

  const openEdit = () => {
    if (missing) { toast({ variant: 'destructive', title: t('error'), description: t('th_profileSetup') }); return; }
    setDraft({ bio: profile?.bio || '', phone: profile?.phone || '' });
    setPopup('edit');
  };

  const persist = async (changes) => {
    setSaving(true);
    const ok = await save(changes);
    setSaving(false);
    toast(ok ? { title: t('success'), description: t('th_profileSaved') }
      : { variant: 'destructive', title: t('error'), description: t(missing ? 'th_profileSetup' : 'th_profileError') });
    return ok;
  };

  const choosePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { await persist({ avatar: await shrink(file) }); }
    catch { toast({ variant: 'destructive', title: t('error'), description: t('th_photoError') }); }
  };

  return (
    <>
      <Helmet><title>{t('profile')} · CloudCampus</title></Helmet>
      <div className="flex items-center justify-between">
        <button type="button" aria-label={t('back')} onClick={() => navigate('/dashboard/teacher')} className={round}><ArrowLeft className="h-4 w-4" /></button>
        <button type="button" aria-label={t('notifications')} onClick={() => navigate('/dashboard/teacher/notifications')} className={round}><Bell className="h-4 w-4" /></button>
      </div>

      <div className="mt-2 flex flex-col items-center text-center">
        <div className="relative">
          <div className="grid h-28 w-28 place-items-center overflow-hidden rounded-full border-4 border-card bg-board text-3xl font-bold text-leaf shadow-md">
            {profile?.avatar ? <img src={profile.avatar} alt="" className="h-full w-full object-cover" /> : initials(name)}
          </div>
          <button type="button" aria-label={t('th_changePhoto')} disabled={saving}
            onClick={() => (missing ? openEdit() : fileInput.current.click())}
            className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full border-2 border-card bg-board text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Camera className="h-4 w-4" />
          </button>
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={choosePhoto} />
        </div>
        <h1 className="mt-4 text-2xl font-bold">{name}</h1>
        <p className="mt-1 max-w-xs whitespace-pre-line text-sm text-muted-foreground">
          {profile?.bio || [t('role_teacher'), ...new Set(teaching.map((x) => x.subject))].join(' · ')}
        </p>
      </div>

      <div className="my-5 grid grid-cols-3 divide-x divide-border">
        <Stat value={new Set(teaching.map((x) => x.classId)).size} label={t('th_statClasses')} />
        <Stat value={new Set(teaching.map((x) => x.subject)).size} label={t('th_statSubjects')} />
        <Stat value={timetable.length} label={t('th_statLessons')} />
      </div>

      <div className="flex gap-3">
        <button type="button" onClick={openEdit}
          className="min-h-[52px] flex-1 rounded-full bg-board text-sm font-bold text-white shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          {t('th_editProfile')}
        </button>
        <button type="button" aria-label={t('th_settings')} onClick={() => setPopup('settings')} className={`${round} h-[52px] w-[52px]`}>
          <Settings className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Tile icon={BookOpen} title={t('th_syllabusCard')}
          sub={covered === null ? t('th_syllabusEmpty') : t('th_syllabusCardSub').replace('{n}', covered)}
          onClick={() => { sessionStorage.setItem('th_homeTab', 'syllabus'); navigate('/dashboard/teacher'); }} />
        <Tile icon={CalendarDays} title={t('th_todayCard')} sub={t('th_todayCardSub').replace('{n}', todayCount)}
          onClick={() => navigate('/dashboard/teacher/calendar')} />
      </div>

      <h2 className="mb-2 mt-6 text-base font-bold">{t('th_recentActivity')}</h2>
      {activity === null ? <ListSkeleton rows={3} /> : activity.length === 0 ? (
        <p className="rounded-3xl bg-card p-5 text-sm text-muted-foreground">{t('th_noActivity')}</p>
      ) : (
        <ul className="divide-y divide-border rounded-3xl bg-card px-4 shadow-sm">
          {activity.map(({ id, icon: Icon, title, sub, at }) => (
            <li key={id} className="flex items-center gap-3 py-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-muted"><Icon className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{title}</span>
                <span className="block truncate text-xs text-muted-foreground">{sub}</span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatDate(at, { day: 'numeric', month: 'short' })}</span>
            </li>
          ))}
        </ul>
      )}

      <Popup open={popup === 'edit'} onClose={() => setPopup(null)} title={t('th_editProfile')} description={t('th_nameLocked')}>
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          if (await persist({ bio: draft.bio.trim(), phone: draft.phone.trim() })) setPopup(null);
        }}>
          <label className="block space-y-1.5 text-sm font-semibold">{t('th_bio')}
            <textarea rows={3} maxLength={160} className={field} value={draft.bio} placeholder={t('th_bioPlaceholder')}
              onChange={(e) => setDraft({ ...draft, bio: e.target.value })} />
          </label>
          <label className="block space-y-1.5 text-sm font-semibold">{t('th_phone')}
            <input type="tel" maxLength={30} className={field} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
          </label>
          <button type="submit" disabled={saving} className="min-h-[52px] w-full rounded-full bg-board text-sm font-bold text-white disabled:opacity-40">{t('th_save')}</button>
        </form>
      </Popup>

      <Popup open={popup === 'settings'} onClose={() => setPopup(null)} title={t('th_settings')}>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-2">
            <span className="text-sm font-semibold">{t('th_appearance')}</span>
            <span className="flex gap-2"><LanguageSwitcher /><ThemeToggle /></span>
          </div>
          {[[Bot, t('landingAITitle'), '/cloud-ai'], [Info, t('profileSheetAboutLabel'), '/about'], [Mail, t('contactUs'), '/contact']].map(([Icon, label, path]) => (
            <button key={path} type="button" onClick={() => navigate(path)}
              className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl bg-muted px-4 text-left text-sm font-semibold">
              <Icon className="h-4 w-4" /><span className="flex-1">{label}</span><ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          ))}
          <button type="button" onClick={onSignOut}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-bad-soft text-sm font-bold text-bad">
            <LogOut className="h-4 w-4" />{t('profileSheetSignOut')}
          </button>
        </div>
      </Popup>
    </>
  );
};

export default ProfilePage;
