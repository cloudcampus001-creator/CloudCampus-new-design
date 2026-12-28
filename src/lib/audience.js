/* Who a notification is for. Shared by the Feeds tab and the Notifications pages. */

const same = (a, b) => String(a) === String(b);

/* Some class posts are really meant for one student: only that family sees them. */
const otherStudent = (n, v) =>
  n.audience_type === 'student' && !(v.role === 'parent' && same(n.student_matricule, v.matricule));

const PERSONAL = { teacher: 'teacher', vice_principal: 'vice_principal', discipline: 'discipline_master', parent: 'parent' };

export const isPersonal = (n, v) =>
  n.target_type === PERSONAL[v.role] && same(n.target_id, v.role === 'parent' ? v.matricule : v.id);

/* Inbox: school-wide, addressed to me, plus my class (parents) or staff (discipline). */
export const inInbox = (n, v) => {
  if (otherStudent(n, v)) return false;
  if (n.target_type === 'school' || isPersonal(n, v)) return true;
  if (v.role === 'parent') return n.target_type === 'class' && same(n.target_id, v.classId);
  return v.role === 'discipline' && n.target_type === 'staff';
};

/* Feeds: public posts only (school, my classes, staff). classIds === null means every class. */
export const inFeed = (n, v) => {
  if (n.audience_type === 'student') return false;
  if (n.target_type === 'school') return true;
  if (n.target_type === 'staff') return v.role !== 'parent';
  if (n.target_type !== 'class') return false;
  return v.classIds === null || v.classIds.some((id) => same(id, n.target_id));
};

export const readKey = (v) => {
  if (v.role === 'parent') return `notif_read_at_${v.schoolId}_${v.matricule}`;
  const short = { teacher: 'teacher', vice_principal: 'vp', discipline: 'discipline' }[v.role] || v.role;
  return `notif_read_at_${short}_${v.schoolId}_${v.id}`;
};
