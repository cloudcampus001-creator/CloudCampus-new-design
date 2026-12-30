import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ChevronDown, Search, User, Eye, EyeOff, Check, Loader2, School } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { saveSession } from '@/lib/sessionPersistence';
import { loadRemembered, saveRemembered } from '@/lib/remember';
import { useLanguage } from '@/contexts/LanguageContext';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeToggle } from '@/components/ThemeToggle';
import Popup from '@/components/ui/sheet-dialog';
import logo from '@/assets/logo-mark.png';
import { cn } from '@/lib/utils';

const HOME = {
  parent: '/dashboard/parent', teacher: '/dashboard/teacher', discipline: '/dashboard/discipline',
  'vice-principal': '/dashboard/vice-principal', administrator: '/dashboard/administrator',
};
const ROLE_LABEL = {
  parent: 'role_parent', teacher: 'role_teacher', discipline: 'role_discipline',
  'vice-principal': 'role_vp', administrator: 'role_admin',
};

/*
 * There is no role picker: the same name and password are checked against every
 * account type the password could belong to.
 */
const attempts = (name, password, schoolId) => {
  const list = [
    { role: 'parent', studentName: name, matricule: password, schoolId },
    { role: 'administrator', name, password, schoolId },
  ];
  if (/^\d+$/.test(password)) {
    list.push(
      { role: 'teacher', name, id: password, schoolId },
      { role: 'discipline', name, dmId: password, schoolId },
      { role: 'vice-principal', name, vpId: password, schoolId },
    );
  }
  return list;
};

const tryLogin = async (body) => {
  const { data, error } = await supabase.functions.invoke('cloud-campus-auth', { body });
  if (!error && data?.session) return { ok: data };
  const status = error?.context?.status;
  return { failed: status === 401 || status === 400 ? 'credentials' : 'server' };
};

const field = 'h-12 w-full rounded-xl border border-transparent bg-white px-4 text-base text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus-visible:border-[#0b6fb8] focus-visible:ring-2 focus-visible:ring-[#0b6fb8]/40 dark:bg-slate-900 dark:text-slate-100';
const label = 'mb-1.5 block text-sm font-semibold';

const SchoolPicker = ({ schools, value, onChange, loading, failed, onRetry }) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const box = useRef(null);
  const selected = schools.find((s) => String(s.id) === String(value));
  const found = useMemo(
    () => schools.filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase())),
    [schools, query],
  );

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const choose = (school) => { onChange(school.id); setOpen(false); setQuery(''); };

  return (
    <div ref={box} className="relative" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button type="button" id="school" aria-haspopup="listbox" aria-expanded={open}
        onClick={() => (failed ? onRetry() : setOpen(!open))} className={cn(field, 'flex items-center gap-3 text-left')}>
        <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-slate-400')}>
          {loading ? t('loading') : failed ? t('lg_schoolsFailed') : selected ? selected.name : t('lg_selectSchool')}
        </span>
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
          : <ChevronDown className={cn('h-4 w-4 text-slate-400 transition-transform', open && 'rotate-180')} />}
      </button>
      {open && !loading && (
        <div className="absolute inset-x-0 top-[calc(100%+0.375rem)] z-20 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <div className="flex items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-700">
            <Search className="h-4 w-4 text-slate-400" />
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('lg_searchSchool')} placeholder={t('lg_searchSchool')}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (found[0]) choose(found[0]); } }}
              className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none" />
          </div>
          <ul role="listbox" className="max-h-56 overflow-y-auto p-1.5">
            {found.length === 0 && <li className="px-3 py-4 text-center text-sm text-slate-500">{t('lg_noSchool')}</li>}
            {found.map((s) => (
              <li key={s.id} role="option" aria-selected={s === selected}>
                <button type="button" onClick={() => choose(s)}
                  className={cn('flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800', s === selected && 'bg-sky-50 dark:bg-slate-800')}>
                  <School className="h-4 w-4 shrink-0 text-[#0b6fb8]" />
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  {s === selected && <Check className="h-4 w-4 text-[#0b6fb8]" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

const LoginPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [saved] = useState(loadRemembered);
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [schoolId, setSchoolId] = useState(saved?.schoolId || localStorage.getItem('cc_last_school') || '');
  const [name, setName] = useState(saved?.name || '');
  const [password, setPassword] = useState(saved?.password || '');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(Boolean(saved));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [choices, setChoices] = useState(null);
  const [help, setHelp] = useState(false);

  const loadSchools = async () => {
    setLoading(true);
    setFailed(false);
    const { data, error: e } = await supabase.from('schools').select('id, name').order('name');
    setSchools(data || []);
    setFailed(Boolean(e));
    setLoading(false);
  };
  useEffect(() => { loadSchools(); }, []);

  const enter = async ({ session, userMeta }) => {
    const { error: e } = await supabase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
    if (e) { setError(t('lg_server')); return; }
    saveSession({
      userRole: userMeta.role, userId: userMeta.userId, userName: userMeta.userName, schoolId: userMeta.schoolId,
      classId: userMeta.classId, studentName: userMeta.studentName, studentMatricule: userMeta.studentMatricule,
    });
    saveRemembered(remember ? { schoolId: String(schoolId), name: name.trim(), password: password.trim() } : null);
    localStorage.setItem('cc_last_school', String(schoolId));
    navigate(HOME[userMeta.role] || '/', { replace: true });
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!schoolId) { setError(t('lg_needSchool')); return; }
    if (!name.trim() || !password.trim()) { setError(t('lg_needBoth')); return; }
    setBusy(true);
    const results = await Promise.all(attempts(name.trim(), password.trim(), String(schoolId)).map(tryLogin));
    const matches = results.filter((r) => r.ok).map((r) => r.ok);
    if (matches.length === 1) await enter(matches[0]);
    else if (matches.length > 1) setChoices(matches);
    else setError(t(results.some((r) => r.failed === 'server') ? 'lg_server' : 'lg_wrong'));
    setBusy(false);
  };

  return (
    <main className="relative min-h-dvh overflow-x-hidden bg-gradient-to-b from-white via-[#dcecfb] to-[#8fbcf0] px-5 pb-8 pt-4 text-slate-900 dark:from-[#07131f] dark:via-[#0a2036] dark:to-[#0d3459] dark:text-slate-100">
      <Helmet><title>{t('login')} · CloudCampus</title></Helmet>
      <div className="relative z-10 flex justify-end gap-2"><LanguageSwitcher /><ThemeToggle /></div>

      <div className="mx-auto flex w-full max-w-sm flex-col">
        <header className="relative mb-6 mt-4 flex flex-col items-center text-center">
          <span aria-hidden className="absolute -top-4 left-6 h-32 w-32 rounded-full bg-gradient-to-b from-[#bcd9f7]/70 to-transparent dark:from-[#1b5c91]/40" />
          <img src={logo} alt="CloudCampus" className="relative h-24 w-auto" />
          <p className="relative mt-2 text-3xl font-bold tracking-tight">
            <span className="text-[#003f7d] dark:text-sky-200">Cloud</span><span className="text-[#0089c9]">Campus</span>
          </p>
          <p className="relative text-xs font-semibold text-slate-600 dark:text-slate-300">{t('lg_tagline')}</p>
        </header>

        <section className="rounded-3xl border border-white/70 bg-white/45 p-4 shadow-[0_20px_50px_-20px_rgb(20_70_130/0.45)] backdrop-blur-xl dark:border-white/10 dark:bg-white/5">
          <div className="rounded-2xl border border-white/80 bg-gradient-to-br from-[#cfe0fb]/80 to-white/60 px-3 py-4 text-center dark:border-white/10 dark:from-white/10 dark:to-white/5">
            <h1 className="text-xl font-bold">{t('lg_welcome')}</h1>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t('lg_welcomeSub')}</p>
          </div>

          <form onSubmit={submit} className="mt-4 space-y-3.5" noValidate>
            <div>
              <label htmlFor="school" className={label}>{t('lg_school')}</label>
              <SchoolPicker schools={schools} value={schoolId} onChange={(v) => { setSchoolId(v); setError(''); }} loading={loading} failed={failed} onRetry={loadSchools} />
            </div>
            <div>
              <label htmlFor="username" className={label}>{t('lg_userName')}</label>
              <div className="relative">
                <input id="username" name="username" autoComplete="username" autoCapitalize="words" spellCheck={false} value={name}
                  onChange={(e) => { setName(e.target.value); setError(''); }} placeholder={t('lg_userNameHint')} className={cn(field, 'pr-11')} />
                <User className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
            </div>
            <div>
              <label htmlFor="password" className={label}>{t('lg_password')}</label>
              <div className="relative">
                <input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" spellCheck={false}
                  value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} placeholder={t('lg_passwordHint')} className={cn(field, 'pr-12')} />
                <button type="button" onClick={() => setShow(!show)} aria-label={t(show ? 'lg_hide' : 'lg_show')} aria-pressed={show}
                  className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b6fb8]">
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-[#0b6fb8]" />
                {t('lg_remember')}
              </label>
              <button type="button" onClick={() => setHelp(true)} className="min-h-[32px] text-red-600 dark:text-red-400">{t('lg_forgot')}</button>
            </div>

            {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-center text-sm font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300">{error}</p>}

            <button type="submit" disabled={busy}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0b63ab] text-sm font-bold text-white shadow-lg transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b63ab] focus-visible:ring-offset-2 disabled:opacity-70">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}{t(busy ? 'lg_signingIn' : 'lg_button')}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-600 dark:text-slate-300">
            {t('lg_noAccount')}{' '}
            <button type="button" onClick={() => navigate('/contact')} className="font-bold text-slate-900 dark:text-white">{t('contactUs')}</button>
          </p>
        </section>
      </div>

      <Popup open={help} onClose={() => setHelp(false)} icon={User} title={t('lg_forgot')} description={t('lg_forgotText')} />
      <Popup open={Boolean(choices)} onClose={() => setChoices(null)} icon={User} title={t('lg_which')} description={t('lg_whichText')}>
        <div className="space-y-2">
          {choices?.map((c) => (
            <button key={c.userMeta.role} type="button" onClick={() => { setChoices(null); enter(c); }}
              className="min-h-[48px] w-full rounded-full bg-muted text-sm font-bold">{t(ROLE_LABEL[c.userMeta.role])}</button>
          ))}
        </div>
      </Popup>
    </main>
  );
};

export default LoginPage;
