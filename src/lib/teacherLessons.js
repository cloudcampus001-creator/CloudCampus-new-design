/* Pure helpers for the teacher's day: which lesson is now, next, done or missed. */
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const hhmm = (time) => (time || '').slice(0, 5);
export const clock = (date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
export const localDate = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const lessonKey = (slot) => `${slot.class_id}|${slot.subject}`;

export const slotsForDay = (timetable, day) =>
  timetable.filter((s) => s.day_of_week === day).sort((a, b) => a.start_time.localeCompare(b.start_time));

/** A lesson runs from its start time up to, but not including, its end time. */
export const isRunning = (slot, now) => hhmm(slot.start_time) <= clock(now) && clock(now) < hhmm(slot.end_time);

/**
 * Today's lessons with their state.
 * Logbook entries have no timetable id, so when the same class + subject appears
 * twice in a day, the n-th entry counts for the n-th lesson.
 * registers === null means the register table is not installed yet: only the
 * logbook can then be checked.
 */
export function todayLessons(timetable, logs, registers, now) {
  const seen = {};
  return slotsForDay(timetable, DAY_NAMES[now.getDay()]).map((slot) => {
    const key = lessonKey(slot);
    const nth = seen[key] || 0;
    seen[key] = nth + 1;
    const log = logs.filter((l) => `${l.class_id}|${l.subject}` === key)[nth];
    const logged = Boolean(log);
    const submission = registers?.find((r) => String(r.timetable_id) === String(slot.id));
    const registered = registers === null ? null : Boolean(submission);

    const running = isRunning(slot, now);
    const over = clock(now) >= hhmm(slot.end_time);
    const complete = logged && registered !== false;
    const partial = !complete && (logged || registered === true);

    let state = 'upcoming';
    if (complete) state = 'done';
    else if (running) state = 'current';
    else if (over) state = partial ? 'partial' : 'missed';

    return { ...slot, logged, logId: log?.id, registered, submission, running, state };
  });
}

/**
 * The next lesson that has not started yet. Days the school has closed
 * (holidays on the calendar) are skipped, so it may look several weeks ahead.
 */
export function nextLesson(timetable, now, isClosed = () => false) {
  for (let offset = 0; offset <= 70; offset += 1) {
    const date = new Date(now);
    date.setDate(now.getDate() + offset);
    if (isClosed(localDate(date))) continue;
    const slot = slotsForDay(timetable, DAY_NAMES[date.getDay()])
      .find((s) => offset > 0 || hhmm(s.start_time) > clock(now));
    if (slot) return { ...slot, date, offset };
  }
  return null;
}

/** One row per class + subject the teacher teaches. */
export function teachingList(timetable) {
  const map = new Map();
  timetable.forEach((s) => {
    if (!map.has(lessonKey(s))) {
      map.set(lessonKey(s), { classId: s.class_id, subject: s.subject, className: s.classes?.name || '' });
    }
  });
  return [...map.values()].sort((a, b) => a.className.localeCompare(b.className) || a.subject.localeCompare(b.subject));
}
