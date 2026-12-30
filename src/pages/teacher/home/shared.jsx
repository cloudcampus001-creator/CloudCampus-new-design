import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Check, ClipboardList, MapPin, RefreshCw } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import Popup, { PopupButtons } from '@/components/ui/sheet-dialog';

/* Shown when a teacher opens a section that already has an entry. */
export const ExistsPopup = ({ section, onModify, onExit }) => {
  const { t } = useLanguage();
  return (
    <Popup open={Boolean(section)} onClose={onExit} icon={section === 'register' ? ClipboardList : BookOpen}
      title={t('th_existsTitle')}
      description={section ? t(section === 'register' ? 'th_registerExists' : 'th_logbookExists') : undefined}>
      <PopupButtons cancelLabel={t('th_exit')} onCancel={onExit} confirmLabel={t('th_modify')} onConfirm={onModify} />
    </Popup>
  );
};

export const BackHeader = ({ title, subtitle, to, onBack }) => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  return (
    <div className="mb-4 flex items-center gap-3">
      <button type="button" aria-label={t('back')} onClick={() => (onBack ? onBack() : to ? navigate(to) : navigate(-1))}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <ArrowLeft className="h-5 w-5" />
      </button>
      <div className="min-w-0">
        <h1 className="truncate text-xl font-bold leading-tight">{title}</h1>
        {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
      </div>
    </div>
  );
};

export const LoadError = ({ onRetry }) => {
  const { t } = useLanguage();
  return (
    <div role="alert" className="rounded-2xl bg-card p-5 text-center">
      <p className="text-sm font-semibold">{t('th_loadError')}</p>
      <button type="button" onClick={onRetry}
        className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary-soft px-5 text-sm font-bold text-primary">
        <RefreshCw className="h-4 w-4" />{t('th_retry')}
      </button>
    </div>
  );
};

/* Log book and register: always side by side, faded when off campus. */
export const LessonActions = ({ lesson, campus }) => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [exists, setExists] = useState(null);
  const open = (id, edit) => navigate(`/dashboard/teacher/lesson?tab=${id}`, { state: edit ? { edit: id } : null });
  const actions = [
    { id: 'elog', icon: BookOpen, label: t('th_logbook'), done: lesson.logged },
    { id: 'register', icon: ClipboardList, label: t('th_register'), done: lesson.registered === true },
  ];
  const message = {
    checking: t('th_checkingLocation'),
    outside: t('th_notOnCampus'),
    denied: t('th_locationDenied'),
    error: t('th_locationError'),
  }[campus.status];

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {actions.map(({ id, icon: Icon, label, done }) => (
          <button key={id} type="button" disabled={!campus.allowed}
            onClick={() => (done ? setExists(id) : open(id))}
            className={cn(
              'flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-2 text-sm font-bold',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-40',
              done ? 'border border-leaf text-leaf' : 'bg-leaf text-board',
            )}>
            {done ? <Check className="h-4 w-4 shrink-0" aria-label={t('th_state_done')} /> : <Icon className="h-4 w-4 shrink-0" />}
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>
      <ExistsPopup section={exists} onExit={() => setExists(null)} onModify={() => open(exists, true)} />
      {message && (
        <div role="status" className="mt-2 flex items-center justify-between gap-2 text-xs text-white/80">
          <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 shrink-0" />{message}</span>
          {campus.status !== 'checking' && (
            <button type="button" onClick={campus.retry} className="min-h-[32px] shrink-0 font-bold text-leaf underline">
              {t('th_retry')}
            </button>
          )}
        </div>
      )}
    </>
  );
};
