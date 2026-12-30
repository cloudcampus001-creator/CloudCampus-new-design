/* The latest message and the unread count of every conversation. */
import { supabase } from '@/lib/customSupabaseClient';

const COLUMNS = 'conversation_id, sender_id, sender_role, content, created_at, chat_attachments(file_type)';

export const previewText = (message, me, t) => {
  if (!message) return '';
  const type = message.chat_attachments?.[0]?.file_type || '';
  const kind = type.startsWith('audio') ? 'cal_voice' : type.startsWith('image') ? 'cal_photo' : 'cal_attachment';
  const body = message.content?.trim() || t(kind);
  const mine = `${message.sender_role}:${message.sender_id}` === me;
  return mine ? `${t('cal_you')}: ${body}` : body;
};

export async function loadReads(schoolId, me, localKey) {
  let local = {};
  try { local = JSON.parse(localStorage.getItem(localKey)) || {}; } catch { /* ignore */ }
  const { data } = await supabase.from('chat_reads').select('conversation_id, last_read_at').eq('school_id', schoolId).eq('user_key', me);
  (data || []).forEach((r) => {
    const id = String(r.conversation_id);
    if (!local[id] || new Date(r.last_read_at) > new Date(local[id])) local[id] = r.last_read_at;
  });
  return local;
}

export function saveRead(schoolId, me, localKey, conversationId, at) {
  try {
    const all = JSON.parse(localStorage.getItem(localKey)) || {};
    all[String(conversationId)] = at;
    localStorage.setItem(localKey, JSON.stringify(all));
  } catch { /* ignore */ }
  supabase.from('chat_reads')
    .upsert({ school_id: schoolId, conversation_id: String(conversationId), user_key: me, last_read_at: at })
    .then(() => {}, () => {});
}

export async function loadPreviews(ids, me, reads) {
  if (!ids.length) return {};
  const { data } = await supabase.from('chat_messages').select(COLUMNS).in('conversation_id', ids)
    .order('created_at', { ascending: false }).limit(1000);
  const rows = data || [];
  /* A quiet conversation can fall outside the newest 1000 messages. */
  const missing = ids.filter((id) => !rows.some((m) => m.conversation_id === id));
  if (rows.length === 1000) {
    const older = await Promise.all(missing.map((id) => supabase.from('chat_messages').select(COLUMNS)
      .eq('conversation_id', id).order('created_at', { ascending: false }).limit(1)));
    older.forEach((r) => rows.push(...(r.data || [])));
  }
  const out = {};
  ids.forEach((id) => {
    const list = rows.filter((m) => m.conversation_id === id);
    const read = reads[String(id)];
    let unread = 0;
    for (const m of list) { // newest first
      const mine = `${m.sender_role}:${m.sender_id}` === me;
      if (read ? new Date(m.created_at) <= new Date(read) : mine) break; // never opened: unanswered ones
      if (!mine) unread += 1;
    }
    out[id] = { last: list[0] || null, unread };
  });
  return out;
}
