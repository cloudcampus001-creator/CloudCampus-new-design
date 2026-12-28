import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';

/* Bio, phone and photo. `missing` is true until migration 003 has run. */
export default function useTeacherProfile() {
  const teacherId = parseInt(localStorage.getItem('userId'), 10);
  const schoolId = parseInt(localStorage.getItem('schoolId'), 10);
  const [profile, setProfile] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.from('teacher_profiles').select('bio, phone, avatar').eq('teacher_id', teacherId).maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setMissing(['42P01', 'PGRST205'].includes(error.code));
        else setProfile(data || {});
      });
    return () => { alive = false; };
  }, [teacherId]);

  const save = useCallback(async (changes) => {
    const { error } = await supabase.from('teacher_profiles').upsert({
      teacher_id: teacherId, school_id: schoolId, ...changes, updated_at: new Date().toISOString(),
    });
    if (!error) setProfile((p) => ({ ...p, ...changes }));
    return !error;
  }, [teacherId, schoolId]);

  return { profile, missing, save };
}
