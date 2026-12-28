import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';

/* The signed-in person, plus the classes whose posts they should see. */
export default function useViewer(role) {
  const id = localStorage.getItem('userId') || localStorage.getItem('studentMatricule') || '';
  const schoolId = localStorage.getItem('schoolId') || '';
  const matricule = localStorage.getItem('studentMatricule') || '';
  const classId = localStorage.getItem('classId') || '';
  const name = localStorage.getItem('userName') || localStorage.getItem('studentName') || '';
  const [classIds, setClassIds] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    const done = (ids) => { if (live) { setClassIds(ids); setReady(true); } };
    if (role === 'administrator') done(null);
    else if (role === 'parent') done(classId ? [classId] : []);
    else if (role === 'teacher') {
      supabase.from('timetables').select('class_id').eq('teacher_id', id)
        .then(({ data }) => done([...new Set((data || []).map((r) => r.class_id))]));
    } else if (role === 'vice_principal') {
      supabase.from('vice_principals').select('classes_managing').eq('id', id).single()
        .then(({ data }) => done((data?.classes_managing || []).map((c) => (typeof c === 'object' ? c.id : c))));
    } else done([]);
    return () => { live = false; };
  }, [role, id, classId]);

  return useMemo(
    () => ({ role, id, schoolId, matricule, classId, name, classIds, ready }),
    [role, id, schoolId, matricule, classId, name, classIds, ready],
  );
}
