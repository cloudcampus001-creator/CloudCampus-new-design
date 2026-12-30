/*
 * One profile picture per person, for every role. Pictures are loaded in
 * batches (only the people actually on screen) and cached for the session.
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';

const cache = new Map();      // key -> picture or null
const listeners = new Set();
let queue = new Set();
let timer = null;

const emit = () => listeners.forEach((fn) => fn());
const schoolId = () => parseInt(localStorage.getItem('schoolId'), 10);
const cacheKey = (key) => `${schoolId()}|${key}`;

/* "teacher:4", "parent:ST-001", "vice_principal:2" … */
export const userKey = (role, id) => `${role === 'vice-principal' ? 'vice_principal' : role}:${id}`;

export const myKey = () => {
  const role = localStorage.getItem('userRole') || '';
  const id = role === 'parent' ? localStorage.getItem('studentMatricule') : localStorage.getItem('userId');
  return userKey(role, id);
};

async function flush() {
  timer = null;
  const keys = [...queue];
  queue = new Set();
  const school = schoolId();
  for (let i = 0; i < keys.length; i += 100) {
    const part = keys.slice(i, i + 100);
    const { data, error } = await supabase.from('user_avatars').select('user_key, avatar').eq('school_id', school).in('user_key', part);
    if (error) continue;
    const found = new Map((data || []).map((r) => [r.user_key, r.avatar]));
    part.forEach((key) => cache.set(`${school}|${key}`, found.get(key) || null));
  }
  emit();
}

function request(key) {
  if (!key || key.endsWith(':') || key.endsWith(':null') || cache.has(cacheKey(key))) return;
  queue.add(key);
  if (!timer) timer = setTimeout(flush, 30);
}

export function useAvatar(key) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const fn = () => redraw((n) => n + 1);
    listeners.add(fn);
    request(key);
    return () => listeners.delete(fn);
  }, [key]);
  return key ? cache.get(cacheKey(key)) || null : null;
}

/* Centre-crops to a small square so it stays light enough to store in a row. */
export const shrinkImage = (file, size = 256) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const side = Math.min(img.width, img.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
    URL.revokeObjectURL(url);
    resolve(canvas.toDataURL('image/jpeg', 0.82));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
  img.src = url;
});

export async function saveMyAvatar(file) {
  const avatar = await shrinkImage(file);
  const key = myKey();
  const { error } = await supabase.from('user_avatars')
    .upsert({ school_id: schoolId(), user_key: key, avatar, updated_at: new Date().toISOString() });
  if (error) throw error;
  cache.set(cacheKey(key), avatar);
  emit();
  return avatar;
}
