import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';

/* Distance in metres between two points (Haversine). */
function distance(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = (v) => (v * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Is the phone inside the school's radius?
 * status: idle | checking | inside | outside | denied | error
 * As before, a school with no saved coordinates is not restricted.
 * This runs on the phone only, so it discourages cheating but cannot prevent it.
 */
export default function useCampusCheck(active) {
  const [status, setStatus] = useState('idle');
  const [verified, setVerified] = useState(false);

  const check = useCallback(async () => {
    setStatus('checking');
    const schoolId = parseInt(localStorage.getItem('schoolId'), 10);
    const { data: school, error } = await supabase
      .from('schools').select('latitude, longitude, geo_radius_meters').eq('id', schoolId).maybeSingle();
    if (error) { setStatus('error'); return; }
    if (school?.latitude == null || school?.longitude == null) { setVerified(false); setStatus('inside'); return; }
    if (!navigator.geolocation) { setStatus('error'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const ok = distance(pos.coords.latitude, pos.coords.longitude, school.latitude, school.longitude)
          <= (school.geo_radius_meters ?? 300);
        setVerified(ok);
        setStatus(ok ? 'inside' : 'outside');
      },
      (err) => setStatus(err.code === 1 ? 'denied' : 'error'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }, []);

  useEffect(() => { if (active) check(); else setStatus('idle'); }, [active, check]);

  return { status, verified, allowed: status === 'inside', retry: check };
}
