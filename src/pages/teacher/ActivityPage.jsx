/**
 * ActivityPage.jsx
 * Teacher live activity: e-Logbook + Attendance Register.
 *
 * Validation layers:
 *  1. Time window  — teacher must be in an active timetable period
 *  2. Geolocation  — teacher must be within school.geo_radius_meters
 *                    (skipped if school has no coordinates configured)
 *  3. Duplicate    — if a logbook entry already exists for this period today,
 *                    show the signed state instead of the blank form
 *                    (persists across refreshes — re-checked on every mount)
 */
import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Send, UserCheck, UserX, Loader2, Clock, BookOpen, Save,
  ClipboardList, MapPin, CheckCircle2, XCircle, AlertTriangle,
  RefreshCw, Navigation, CheckCheck,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
  PageHeader, Segmented, ListCard, ListRow, EmptyState, ListSkeleton, Chip,
} from '@/components/ui/kit';

/* ── Haversine distance (metres) ──────────────────────── */
function haversineMeters(lat1, lon1, lat2, lon2) {
  const R  = 6371000;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a  =
    Math.sin(Δφ / 2) ** 2 +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/* ── Geo status banner ────────────────────────────────── */
const GeoStatusBanner = ({ status, distance, radius, onRetry, t }) => {
  if (status === 'not_configured' || status === 'idle') return null;

  const cfg = {
    checking: { icon: <Loader2 className="h-4 w-4 animate-spin" />, text: t('geoVerifying'),                                                         cls: 'bg-info-soft border-info/30 text-info' },
    verified: { icon: <CheckCircle2 className="h-4 w-4" />,          text: `${t('geoVerified')} · ${Math.round(distance ?? 0)} m`,                cls: 'bg-ok-soft border-ok/30 text-ok'       },
    failed:   { icon: <XCircle className="h-4 w-4" />,               text: `${t('geoFailed')} (${Math.round(distance ?? 0)} m / ${radius} m)`,    cls: 'bg-bad-soft border-bad/30 text-bad'    },
    denied:   { icon: <AlertTriangle className="h-4 w-4" />,         text: t('geoDenied'),                                                         cls: 'bg-sun-soft border-sun/30 text-sun-ink' },
    error:    { icon: <AlertTriangle className="h-4 w-4" />,         text: t('geoError'),                                                          cls: 'bg-sun-soft border-sun/30 text-sun-ink' },
  }[status] ?? null;

  if (!cfg) return null;

  return (
    <div className={cn('flex items-start gap-3 rounded-2xl border p-3.5 text-sm shadow-sm', cfg.cls)}>
      <span className="mt-0.5 shrink-0">{cfg.icon}</span>
      <span className="flex-1 leading-snug">{cfg.text}</span>
      {(status === 'failed' || status === 'denied' || status === 'error') && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-bold transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RefreshCw className="h-3.5 w-3.5" /> {t('geoRetry')}
        </button>
      )}
    </div>
  );
};

/* ── Already-signed card ──────────────────────────────── */
const AlreadySignedCard = ({ entry, t }) => (
  <div className="space-y-4 rounded-2xl border border-ok/30 bg-card p-4 shadow-sm">
    <div className="flex items-center gap-3">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ok-soft text-ok">
        <CheckCheck className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <p className="font-display text-base font-bold text-foreground">{t('alreadySigned')}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {new Date(entry.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
          {' · '}
          {new Date(entry.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
        </p>
      </div>
    </div>

    <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <div>
        <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{t('topicTaught')}</p>
        <p className="text-sm font-semibold text-foreground">{entry.topic}</p>
      </div>
      {entry.sub_topics && (
        <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{t('subTopics')}</p>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{entry.sub_topics}</p>
        </div>
      )}
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2">
      <Chip tone={entry.status === 'completed' ? 'ok' : entry.status === 'viewed' ? 'info' : 'sun'}>
        {entry.status === 'completed' ? t('reviewedByVP') : entry.status === 'viewed' ? t('seenByVP') : t('pendingVPReview')}
      </Chip>
      {entry.geo_verified && (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ok">
          <Navigation className="h-3.5 w-3.5" /> {t('locationVerifiedBadge')}
        </span>
      )}
    </div>

    {entry.vp_comment && (
      <div className="rounded-xl border border-info/30 bg-info-soft p-3.5">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-info">{t('vpComment')}</p>
        <p className="text-sm leading-relaxed text-foreground">{entry.vp_comment}</p>
      </div>
    )}
  </div>
);

/* ═══════════════════════════════════════════════════════ */
const ActivityPage = () => {
  const { toast } = useToast();
  const { t }     = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading,        setLoading]        = useState(true);
  const [currentClass,   setCurrentClass]   = useState(null);
  const [nextLesson,     setNextLesson]     = useState(null);
  const [students,       setStudents]       = useState([]);
  const [absentStudents, setAbsentStudents] = useState(new Set());
  const [logData,        setLogData]        = useState({ topic: '', subTopics: '' });
  const [submittingLog,  setSubmittingLog]  = useState(false);
  const [submittingAtt,  setSubmittingAtt]  = useState(false);
  const tabParam = searchParams.get('tab') === 'elog' ? 'elog' : 'register';
  const [activeTab,      setActiveTab]      = useState(tabParam);

  // null = still loading | false = no entry found | object = entry found
  const [existingEntry,  setExistingEntry]  = useState(null);
  const [hasExistingAbsences, setHasExistingAbsences] = useState(false);
  const [showAbsenceConfirm,  setShowAbsenceConfirm]  = useState(false);

  const [geoStatus,   setGeoStatus]   = useState('idle');
  const [geoDistance, setGeoDistance] = useState(null);
  const [schoolGeo,   setSchoolGeo]   = useState(null);

  const teacherId   = localStorage.getItem('userId');
  const schoolId    = localStorage.getItem('schoolId');
  const teacherName = localStorage.getItem('userName');

  useEffect(() => { setActiveTab(tabParam); }, [tabParam]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  /* ── geolocation ────────────────────────────────────── */
  const checkGeo = useCallback((geo) => {
    if (!geo?.latitude || !geo?.longitude) { setGeoStatus('not_configured'); return; }
    if (!navigator.geolocation)            { setGeoStatus('denied');         return; }
    setGeoStatus('checking');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const dist   = haversineMeters(pos.coords.latitude, pos.coords.longitude, geo.latitude, geo.longitude);
        const radius = geo.geo_radius_meters ?? 300;
        setGeoDistance(dist);
        setGeoStatus(dist <= radius ? 'verified' : 'failed');
      },
      (err) => setGeoStatus(err.code === 1 ? 'denied' : 'error'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }, []);

  /* ── main init ──────────────────────────────────────── */
  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);

        /* 1. Active timetable period */
        const now         = new Date();
        const days        = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
        const currentDay  = days[now.getDay()];
        const currentTime =
          `${String(now.getHours()).padStart(2,'0')}:` +
          `${String(now.getMinutes()).padStart(2,'0')}:` +
          `${String(now.getSeconds()).padStart(2,'0')}`;

        const { data: timetable, error: ttErr } = await supabase
          .from('timetables').select('*, classes(id, name)')
          .eq('teacher_id', teacherId).eq('day_of_week', currentDay)
          .lte('start_time', currentTime).gte('end_time', currentTime)
          .maybeSingle();

        if (ttErr && ttErr.code !== 'PGRST116') throw ttErr;

        if (timetable) {
          setCurrentClass(timetable);

          /* 2. Students */
          const { data: sts } = await supabase
            .from('students').select('*').eq('class_id', timetable.class_id).order('name');
          setStudents(sts || []);

          /* 3. Check for existing logbook entry today for this class+subject+teacher
           *    Uses today's UTC boundaries so refresh never loses the state */
          const todayStart = new Date(); todayStart.setHours(0,0,0,0);
          const todayEnd   = new Date(); todayEnd.setHours(23,59,59,999);

          const { data: existing } = await supabase
            .from('e_logbook_entries').select('*')
            .eq('teacher_id', parseInt(teacherId))
            .eq('class_id',   timetable.class_id)
            .eq('subject',    timetable.subject)
            .gte('created_at', todayStart.toISOString())
            .lte('created_at', todayEnd.toISOString())
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          // maybeSingle() returns null when nothing found, or the row
          setExistingEntry(existing ?? false);

          const { data: existingAbs } = await supabase
            .from('absences').select('id')
            .eq('class_id', timetable.class_id)
            .eq('teacher_id', parseInt(teacherId))
            .eq('date', new Date().toISOString().split('T')[0])
            .limit(1);
          setHasExistingAbsences((existingAbs || []).length > 0);
        } else {
          setExistingEntry(false);
          const { data: nextSlot } = await supabase
            .from('timetables').select('*, classes(id, name)')
            .eq('teacher_id', teacherId).eq('day_of_week', currentDay)
            .gt('start_time', currentTime)
            .order('start_time', { ascending: true })
            .limit(1)
            .maybeSingle();
          setNextLesson(nextSlot || null);
        }

        /* 4. School geo */
        const { data: school } = await supabase
          .from('schools').select('latitude, longitude, geo_radius_meters')
          .eq('id', parseInt(schoolId)).maybeSingle();

        const geo = school?.latitude ? school : null;
        setSchoolGeo(geo);
        if (timetable) checkGeo(geo);

      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    init();
  }, [teacherId, schoolId, checkGeo]);

  const toggleAbsence = (matricule) => {
    setAbsentStudents((prev) => {
      const next = new Set(prev);
      next.has(matricule) ? next.delete(matricule) : next.add(matricule);
      return next;
    });
  };

  const geoBlocking =
    schoolGeo?.latitude &&
    (geoStatus === 'failed' || geoStatus === 'denied' || geoStatus === 'error' || geoStatus === 'checking');

  /* ── submit log ─────────────────────────────────────── */
  const handleSubmitLog = async (e) => {
    e.preventDefault();
    if (geoBlocking) {
      toast({ variant: 'destructive', title: t('geoRequired') || 'Location required', description: t('geoRequiredDesc') || 'You must be at school to sign the logbook.' });
      return;
    }
    setSubmittingLog(true);
    try {
      const { data: newEntry, error } = await supabase
        .from('e_logbook_entries')
        .insert({
          teacher_id:   parseInt(teacherId),
          class_id:     currentClass.class_id,
          subject:      currentClass.subject,
          topic:        logData.topic,
          sub_topics:   logData.subTopics,
          status:       'pending',
          school_id:    parseInt(schoolId),
          teacher_name: teacherName,
          geo_verified: geoStatus === 'verified',
          created_at:   new Date().toISOString(),
        })
        .select()
        .single();
      if (error) throw error;
      toast({ title: `✓ ${t('success')}`, description: t('logSuccess') });
      setLogData({ topic: '', subTopics: '' });
      // switch to confirmed state immediately — no need to refresh
      setExistingEntry(newEntry);
    } catch {
      toast({ variant: 'destructive', title: t('error'), description: t('logError') });
    } finally {
      setSubmittingLog(false);
    }
  };

  /* ── submit attendance ──────────────────────────────── */
  const handleSubmitAttendance = async () => {
    if (geoBlocking) {
      toast({ variant: 'destructive', title: t('geoRequired') || 'Location required', description: t('geoRequiredDesc') || 'You must be at school to submit the register.' });
      return;
    }
    setSubmittingAtt(true);
    try {
      const absentees = Array.from(absentStudents);
      if (absentees.length > 0) {
        const { error } = await supabase.from('absences').insert(
          absentees.map((matricule) => ({
            student_matricule: matricule,
            class_id:          currentClass.class_id,
            teacher_id:        parseInt(teacherId),
            date:              new Date().toISOString().split('T')[0],
            hours:             1,
            status:            'unjustified',
            school_id:         parseInt(schoolId),
          })),
        );
        if (error) throw error;
      }
      toast({ title: `✓ ${t('success')}`, description: t('attendanceSuccess') });
      setAbsentStudents(new Set());
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: t('error'), description: t('error') });
    } finally {
      setSubmittingAtt(false);
    }
  };

  const handleRegisterSave = async () => {
    if (!geoBlocking && hasExistingAbsences) {
      setShowAbsenceConfirm(true);
      return;
    }
    await handleSubmitAttendance();
  };

  /* ── loading ────────────────────────────────────────── */
  if (loading) {
    return (
      <PageTransition>
        <div className="mx-auto max-w-3xl space-y-4">
          <ListSkeleton rows={3} />
        </div>
      </PageTransition>
    );
  }

  /* ── no active class ────────────────────────────────── */
  if (!currentClass) {
    return (
      <>
        <Helmet>
          <title>{t('liveActivityTitle')} — CloudCampus</title>
          <meta name="description" content={t('liveActivityTitle')} />
        </Helmet>
        <PageTransition>
          <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader title={t('liveActivityTitle')} />
            <EmptyState
              icon={Clock}
              title={t('noActiveClass')}
              text={t('noActiveClassDesc')}
              action={nextLesson ? (
                <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-3 text-left shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {t('teacherHomeNextLesson')}
                  </p>
                  <p className="mt-1 truncate font-semibold text-foreground">{nextLesson.classes?.name || ''}</p>
                  <p className="truncate text-sm text-muted-foreground">{nextLesson.subject}</p>
                  <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                    {nextLesson.start_time?.slice(0, 5)} – {nextLesson.end_time?.slice(0, 5)}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t('noClassesScheduled')}</p>
              )}
            />
          </div>
        </PageTransition>
      </>
    );
  }

  /* ── main ───────────────────────────────────────────── */
  return (
    <>
      <Helmet>
        <title>{t('liveActivityTitle')} — CloudCampus</title>
        <meta name="description" content={t('liveActivityTitle')} />
      </Helmet>
      <PageTransition>
        <div className="mx-auto max-w-3xl space-y-4 pb-28 lg:pb-24">
          <PageHeader
            title={currentClass.classes?.name || ''}
            subtitle={(
              <span className="tabular-nums">
                {currentClass.subject} · {currentClass.start_time?.slice(0, 5)} – {currentClass.end_time?.slice(0, 5)}
              </span>
            )}
          />

          <GeoStatusBanner
            status={geoStatus}
            distance={geoDistance}
            radius={schoolGeo?.geo_radius_meters ?? 300}
            onRetry={() => checkGeo(schoolGeo)}
            t={t}
          />

          <Segmented
            options={[
              { value: 'register', label: t('activityTabRegister') },
              { value: 'elog',     label: t('activityTabELog') },
            ]}
            value={activeTab}
            onChange={handleTabChange}
          />

          {activeTab === 'register' && (
            <div className="space-y-4">
              <ListCard
                title={t('attendanceRegister')}
                action={absentStudents.size > 0 ? (
                  <Chip tone="bad">{absentStudents.size} {t('absent_count')}</Chip>
                ) : undefined}
              >
                <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
                  {t('attendanceNote')}
                </p>
                {students.map((student) => {
                  const isAbsent = absentStudents.has(student.matricule);
                  return (
                    <ListRow
                      key={student.matricule}
                      icon={isAbsent ? UserX : UserCheck}
                      tone={isAbsent ? 'bad' : 'ok'}
                      title={student.name}
                      subtitle={student.matricule}
                      onClick={() => toggleAbsence(student.matricule)}
                      className={isAbsent ? 'bg-bad-soft/40' : undefined}
                      right={(
                        <span className={cn(
                          'inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold',
                          isAbsent ? 'text-bad' : 'text-ok'
                        )}>
                          {isAbsent ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                          {isAbsent ? t('absent') : t('present')}
                        </span>
                      )}
                    />
                  );
                })}
              </ListCard>
            </div>
          )}

          {activeTab === 'elog' && (
            existingEntry ? (
              <AlreadySignedCard entry={existingEntry} t={t} />
            ) : (
              <div className="space-y-5 rounded-2xl border border-border bg-card p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <BookOpen className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display font-bold text-foreground">{t('eLogBook')}</h2>
                    <p className="truncate text-xs text-muted-foreground">
                      {currentClass.classes?.name} · {currentClass.subject}
                    </p>
                  </div>
                  {schoolGeo?.latitude && (
                    <div className="shrink-0">
                      {geoStatus === 'verified' && <Chip tone="ok"><Navigation className="h-3 w-3" /> {t('geoInRange')}</Chip>}
                      {geoStatus === 'checking' && <Chip tone="info"><Loader2 className="h-3 w-3 animate-spin" /> {t('geoLocating')}</Chip>}
                      {!['verified','checking','not_configured','idle'].includes(geoStatus) && <Chip tone="bad"><MapPin className="h-3 w-3" /> {t('geoOutOfRange')}</Chip>}
                    </div>
                  )}
                </div>

                <form onSubmit={handleSubmitLog} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="activity-topic" className="text-sm font-semibold">{t('topicTaught')}</Label>
                    <Input
                      id="activity-topic"
                      value={logData.topic}
                      onChange={e => setLogData(p => ({ ...p, topic: e.target.value }))}
                      placeholder="e.g. Newton's Laws of Motion"
                      className="h-12 rounded-xl border-border bg-surface text-base focus-visible:ring-2 focus-visible:ring-ring"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="activity-subtopics" className="text-sm font-semibold">{t('subTopics')}</Label>
                    <Textarea
                      id="activity-subtopics"
                      value={logData.subTopics}
                      onChange={e => setLogData(p => ({ ...p, subTopics: e.target.value }))}
                      placeholder="e.g. First Law, Inertia, Examples…"
                      className="min-h-[160px] resize-none rounded-xl border-border bg-surface text-base focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingLog || geoBlocking}
                    className={cn(
                      'inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
                      geoBlocking
                        ? 'cursor-not-allowed bg-surface text-muted-foreground'
                        : 'bg-primary text-primary-foreground hover:opacity-90'
                    )}
                  >
                    {submittingLog
                      ? <><Loader2 className="h-4 w-4 animate-spin" /> {t('submitting')}</>
                      : geoBlocking
                        ? <><MapPin className="h-4 w-4" /> {t('geoRequired') || 'Location required'}</>
                        : <><Send className="h-4 w-4" /> {t('signSendVP')}</>}
                  </button>
                </form>
              </div>
            )
          )}
        </div>
      </PageTransition>

      {activeTab === 'register' && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 px-4 lg:bottom-4">
          <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-2 shadow-sm">
            <button
              type="button"
              onClick={handleRegisterSave}
              disabled={submittingAtt || geoBlocking}
              className={cn(
                'inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
                geoBlocking
                  ? 'cursor-not-allowed bg-surface text-muted-foreground'
                  : 'bg-primary text-primary-foreground hover:opacity-90'
              )}
            >
              {submittingAtt
                ? <><Loader2 className="h-4 w-4 animate-spin" /> {t('submitting')}</>
                : (
                  <>
                    {geoBlocking ? <MapPin className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                    {t('saveRegisterWithAbsent').replace('{count}', String(absentStudents.size))}
                  </>
                )}
            </button>
          </div>
        </div>
      )}

      <AlertDialog open={showAbsenceConfirm} onOpenChange={setShowAbsenceConfirm}>
        <AlertDialogContent className="rounded-2xl border border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-sun-ink" /> {t('existingAbsencesTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription>{t('existingAbsencesDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px]">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-[44px]"
              onClick={async () => { setShowAbsenceConfirm(false); await handleSubmitAttendance(); }}
            >
              {t('saveAnyway')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ActivityPage;
