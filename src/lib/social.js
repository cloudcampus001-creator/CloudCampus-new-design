/* Data rules for the Community feed. */
import { supabase } from '@/lib/customSupabaseClient';
import { inFeed } from '@/lib/audience';

export const REACTIONS = { like: '👍', love: '❤️', haha: '😂', wow: '😮', sad: '😢', clap: '👏' };
export const STAFF_MODERATORS = ['administrator', 'vice_principal', 'discipline'];
export const roleKey = (role = '') => `role_${{ vice_principal: 'vp', administrator: 'admin' }[role] || role}`;

export const canSee = (post, v, me) => {
  if (post.author_key === me || post.audience === 'school') return true;
  if (post.audience === 'staff') return v.role !== 'parent';
  if (v.classIds === null || v.role === 'discipline') return true;
  return v.classIds.some((id) => String(id) === String(post.class_id));
};

const fromPost = (p) => ({ ...p, key: `p:${p.id}`, official: false, media: Array.isArray(p.media) ? p.media : [] });
const isImage = (url = '') => /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(url);
const fromNotice = (n) => ({
  key: `n:${n.id}`, id: n.id, official: true, author_name: n.sender_name, author_role: n.sender_role,
  audience: n.target_type, class_id: n.target_id, title: n.title, body: n.content || '', created_at: n.created_at,
  media: n.file_url ? [{ url: n.file_url, type: isImage(n.file_url) ? 'image' : 'file' }] : [],
});

export async function loadFeed(viewer, me, limit) {
  const school = parseInt(viewer.schoolId, 10);
  const dayAgo = new Date(Date.now() - 864e5).toISOString();
  const [posts, stories, notices] = await Promise.all([
    supabase.from('feed_posts').select('*').eq('school_id', school).eq('kind', 'post').order('created_at', { ascending: false }).limit(limit),
    supabase.from('feed_posts').select('*').eq('school_id', school).eq('kind', 'story').gte('created_at', dayAgo).order('created_at').limit(100),
    supabase.from('notifications').select('*').eq('school_id', school).order('created_at', { ascending: false }).limit(limit),
  ]);
  if (notices.error && posts.error) throw posts.error;
  const all = [
    ...(posts.data || []).filter((p) => canSee(p, viewer, me)).map(fromPost),
    ...(notices.data || []).filter((n) => inFeed(n, viewer)).map(fromNotice),
  ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return {
    items: all.slice(0, limit),
    more: all.length > limit || (posts.data?.length || 0) === limit || (notices.data?.length || 0) === limit,
    stories: (stories.data || []).filter((p) => canSee(p, viewer, me)).map(fromPost),
    ready: !posts.error,
  };
}

/* The original of a shared post that is not already on screen. */
export async function loadShared(refs, viewer, me) {
  const ids = (prefix) => refs.filter((r) => r.startsWith(prefix)).map((r) => r.slice(2));
  const school = parseInt(viewer.schoolId, 10);
  const get = (table, list) => (list.length ? supabase.from(table).select('*').eq('school_id', school).in('id', list) : { data: [] });
  const [p, n] = await Promise.all([get('feed_posts', ids('p:')), get('notifications', ids('n:'))]);
  return [
    ...(p.data || []).filter((x) => canSee(x, viewer, me)).map(fromPost),
    ...(n.data || []).filter((x) => inFeed(x, viewer)).map(fromNotice),
  ];
}

/* Photos are resized before upload so they stay quick on mobile data. */
const compress = (file) => new Promise((resolve) => {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return resolve(file);
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.82);
  };
  img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
  img.src = url;
});

export const MAX_UPLOAD = 25 * 1024 * 1024;

export async function uploadMedia(file, schoolId) {
  const body = await compress(file);
  const video = file.type.startsWith('video/');
  const ext = video ? (file.name.split('.').pop() || 'mp4').toLowerCase() : body === file ? (file.type.split('/')[1] || 'jpg') : 'jpg';
  const path = `${parseInt(schoolId, 10)}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('feed_media').upload(path, body, { contentType: body.type || file.type });
  if (error) throw error;
  return { url: supabase.storage.from('feed_media').getPublicUrl(path).data.publicUrl, type: video ? 'video' : 'image' };
}

export function timeAgo(value, t, formatDate) {
  const minutes = Math.floor((Date.now() - new Date(value)) / 60000);
  if (minutes < 1) return t('so_now');
  if (minutes < 60) return t('so_min').replace('{n}', minutes);
  if (minutes < 1440) return t('so_hour').replace('{n}', Math.floor(minutes / 60));
  return formatDate(value, { day: 'numeric', month: 'short' });
}
