import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Send, Paperclip, Search, ChevronLeft,
  MessageSquare, MessageSquarePlus, Plus, User, Loader2, FileText, X, Mic, Trash2,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import Feed from '@/components/community/Feed';
import useVoiceRecorder from '@/hooks/useVoiceRecorder';
import { supabase } from '@/lib/customSupabaseClient';
import { Input } from '@/components/ui/input';
import UserAvatar from '@/components/UserAvatar';
import { userKey } from '@/lib/avatars';
import { loadPreviews, loadReads, saveRead, previewText } from '@/lib/chatPreview';
import { useToast } from '@/components/ui/use-toast';
import { format } from 'date-fns';
import { useLanguage } from '@/contexts/LanguageContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Chip, EmptyState, ListSkeleton } from '@/components/ui/kit';
import { cn } from '@/lib/utils';

const ChatInterface = ({ currentUserRole, currentUserId, currentUserName, relatedContext }) => {
  const { toast } = useToast();
  const { t, dateFnsLocale } = useLanguage();
  
  // -- VIEW STATE -- yeah
  const [activeConv, setActiveConv] = useState(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  // -- DATA STATE --
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [contacts, setContacts] = useState([]);
  
  // -- UI STATE --
  const [loading, setLoading] = useState(true);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [sending, setSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [contactFilter, setContactFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [startingChat, setStartingChat] = useState(false);
  const [searching, setSearching] = useState(false);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'chats' ? 'chats' : 'feeds';
  const setTab = (next) => setParams(next === 'chats' ? { tab: 'chats' } : {}, { replace: true });
  
  // -- FILE UPLOAD --
  const [selectedFile, setSelectedFile] = useState(null);
  const fileInputRef = useRef(null);

  // -- REFS --
  const messagesEndRef = useRef(null);
  const chatChannelRef = useRef(null);
  const inputRef = useRef(null);

  // -- UNREAD COUNTS (from the messages themselves) + PHONE VIEWPORT --
  const readKey = `cc_chat_read_${currentUserRole}_${currentUserId}`;
  const meKey = `${currentUserRole}:${currentUserId}`;
  const mySchool = parseInt(relatedContext?.schoolId || localStorage.getItem('schoolId'), 10);
  const [unread, setUnread] = useState({});
  const activeConvRef = useRef(null);
  const conversationsRef = useRef([]);
  const [vv, setVv] = useState(() => ({
    height: window.visualViewport ? window.visualViewport.height : window.innerHeight,
    top: window.visualViewport ? window.visualViewport.offsetTop : 0,
  }));

  useEffect(() => { activeConvRef.current = activeConv; }, [activeConv]);
  useEffect(() => { conversationsRef.current = conversations; }, [conversations]);

  /* The open conversation counts as read, including messages arriving while open. */
  useEffect(() => {
    const id = activeConv?.id;
    const last = messages[messages.length - 1];
    if (!id || (last && last.conversation_id && last.conversation_id !== id)) return;
    saveRead(mySchool, meKey, readKey, id, new Date().toISOString());
    setUnread((u) => (u[id] ? { ...u, [id]: 0 } : u));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConv?.id, messages.length]);

  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return undefined;
    const update = () => setVv({ height: v.height, top: v.offsetTop });
    v.addEventListener('resize', update);
    v.addEventListener('scroll', update);
    return () => {
      v.removeEventListener('resize', update);
      v.removeEventListener('scroll', update);
    };
  }, []);

  // =================================================================================
  // 1. INITIALIZATION & REALTIME
  // =================================================================================
  
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!currentUserId) return;
    fetchConversations();
    
    const channel = supabase
      .channel('public:chat_messages_v2')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, (payload) => {
        handleRealtimeMessage(payload.new);
      })
      .subscribe();

    chatChannelRef.current = channel;
    return () => { supabase.removeChannel(channel); };
  }, [currentUserId, currentUserRole]);

  const handleRealtimeMessage = (newMsg) => {
    if (
      String(newMsg.sender_id) !== String(currentUserId) &&
      activeConvRef.current?.id !== newMsg.conversation_id &&
      conversationsRef.current.some(c => c.id === newMsg.conversation_id)
    ) {
      setUnread(u => ({ ...u, [newMsg.conversation_id]: (u[newMsg.conversation_id] || 0) + 1 }));
    }
    setActiveConv(current => {
      if (current && current.id === newMsg.conversation_id) {
        setMessages(prev => {
          if (prev.some(m => m.id === newMsg.id)) return prev;
          return [...prev, { ...newMsg, chat_attachments: [] }];
        });
        if (newMsg.message_type === 'mixed') setTimeout(() => loadAttachments(newMsg.id), 2500);
        setTimeout(scrollToBottom, 100);
      }
      return current;
    });

    setConversations(prev => {
      const idx = prev.findIndex(c => c.id === newMsg.conversation_id);
      if (idx === -1) { fetchConversations(); return prev; }
      const updated = { ...prev[idx], last_message_at: newMsg.created_at, preview: previewText(newMsg, meKey, t) };
      const newList = [...prev];
      newList.splice(idx, 1);
      return [updated, ...newList];
    });
  };

  // =================================================================================
  // 2. DATA FETCHING
  // =================================================================================
  const fetchConversations = async () => {
    if (!currentUserId) return;
    try {
      const userIdentifier = `${currentUserRole}:${currentUserId}`;
      const { data: convs, error } = await supabase
        .from('chat_conversations')
        .select('*')
        .contains('participant_ids', [userIdentifier])
        .order('last_message_at', { ascending: false });

      if (error) throw error;

      const enriched = await Promise.all(convs.map(async (conv) => {
        if (conv.is_group) return conv;
        const otherIdStr = conv.participant_ids.find(id => id !== userIdentifier);
        if (!otherIdStr) return { ...conv, display_name: t('chatSavedMessages') };
        const [otherRole, otherId] = otherIdStr.split(':');
        const { data: participantData } = await supabase
          .from('chat_participants')
          .select('user_name')
          .eq('conversation_id', conv.id)
          .eq('user_id', otherId)
          .eq('user_role', otherRole)
          .limit(1)
          .maybeSingle();
        return {
          ...conv,
          display_name: participantData?.user_name || t('chatUnknownUser'),
          other_role: otherRole,
          other_key: userKey(otherRole, otherId),
          initial: (participantData?.user_name || '?')[0]
        };
      }));

      const previews = await loadPreviews(enriched.map((c) => c.id), userIdentifier, await loadReads(mySchool, meKey, readKey));
      setUnread(Object.fromEntries(Object.entries(previews).map(([id, p]) => [id, p.unread])));
      setConversations(enriched.map((c) => {
        const last = previews[c.id]?.last;
        return { ...c, preview: previewText(last, userIdentifier, t), last_message_at: last?.created_at || c.last_message_at };
      }).sort((a, b) => new Date(b.last_message_at || 0) - new Date(a.last_message_at || 0)));
    } catch (err) {
      console.error('Fetch convos error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchContacts = async () => {
    if (!currentUserId) {
      toast({ title: t('error'), description: t('chatErrorSessionNotFound') });
      return;
    }
    const schoolId = relatedContext?.schoolId;
    if (!schoolId || !Number.isFinite(schoolId) || schoolId <= 0) {
      toast({ variant: 'destructive', title: t('error'), description: t('chatErrorSchoolMissing') });
      return;
    }
    setContactsLoading(true);
    try {
      // Primary: call the RPC (works for most roles)
      const { data: rpcData, error } = await supabase.rpc('get_chat_contacts', {
        p_school_id: schoolId,
        p_user_role: currentUserRole,
        p_user_id:   String(currentUserId),
      });
      if (error) throw error;
      const rpcContacts = rpcData || [];
      const schoolContacts = [];
      const myDisplayName = currentUserName || currentUserRole;

      const [{ data: admins }, { data: vps }, { data: dms }, { data: teachers }, { data: students }] =
        await Promise.all([
          supabase.from('administrators').select('id, name').eq('school_id', schoolId),
          supabase.from('vice_principals').select('id, name').eq('school_id', schoolId),
          supabase.from('discipline_masters').select('id, name').eq('school_id', schoolId),
          supabase.from('teachers').select('id, name').eq('school_id', schoolId),
          supabase.from('students').select('*').eq('school_id', schoolId),
        ]);

      (admins || []).forEach(a => schoolContacts.push({
        contact_id: String(a.id), contact_role: 'administrator',
        display_name: a.name, group_name: 'Administration',
        sort_order: 1, my_display_name: myDisplayName,
      }));

      (vps || []).forEach(vp => schoolContacts.push({
        contact_id: String(vp.id), contact_role: 'vice_principal',
        display_name: vp.name, group_name: 'Vice principals',
        sort_order: 2, my_display_name: myDisplayName,
      }));

      (dms || []).forEach(dm => schoolContacts.push({
        contact_id: String(dm.id), contact_role: 'discipline',
        display_name: dm.name, group_name: 'Discipline',
        sort_order: 3, my_display_name: myDisplayName,
      }));

      (teachers || []).forEach(teacher => schoolContacts.push({
        contact_id: String(teacher.id), contact_role: 'teacher',
        display_name: teacher.name, group_name: 'Teachers',
        sort_order: 4, my_display_name: myDisplayName,
      }));

      const seenParents = new Set();
      (students || []).forEach(student => {
        const parentName = student.parent_name || student.parentName || `${t('parentOf')} ${student.name || ''}`.trim();
        const parentContactId = String(student.parent_id || student.id);
        const parentKey = `parent:${parentContactId}`;
        if (seenParents.has(parentKey)) return;
        seenParents.add(parentKey);
        schoolContacts.push({
          contact_id: parentContactId, contact_role: 'parent',
          display_name: parentName, group_name: 'Parents',
          sort_order: 5, my_display_name: myDisplayName,
        });
      });

      const merged = [...rpcContacts, ...schoolContacts];
      const seenContacts = new Set();
      const contacts = merged.filter(c => {
        const key = `${c.contact_role}:${c.contact_id}`;
        if (String(c.contact_id) === String(currentUserId) && c.contact_role === currentUserRole) return false;
        if (seenContacts.has(key)) return false;
        seenContacts.add(key);
        return true;
      });

      contacts.sort((a, b) => {
        const groupCompare = (a.group_name || '').localeCompare(b.group_name || '');
        if (groupCompare !== 0) return groupCompare;
        return (a.display_name || '').localeCompare(b.display_name || '');
      });

      setContacts(contacts);
    } catch (err) {
      console.error("Contacts fetch error:", err);
      toast({ variant: 'destructive', title: t('error'), description: t('chatErrorLoadContacts') });
    } finally {
      setContactsLoading(false);
    }
  };

  const loadAttachments = async (messageId) => {
    const { data } = await supabase.from('chat_attachments').select('*').eq('message_id', messageId);
    if (data?.length) setMessages(prev => prev.map(m => (m.id === messageId ? { ...m, chat_attachments: data } : m)));
  };

  const loadMessages = async (convId) => {
    const { data } = await supabase
      .from('chat_messages')
      .select(`*, chat_attachments(*)`)
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true });
    setMessages(data || []);
    setTimeout(scrollToBottom, 100);
  };

  // =================================================================================
  // 3. ACTIONS
  // =================================================================================
  const handleStartChat = async (contact) => {
    if (startingChat) return;
    setStartingChat(true);
    try {
      const { data: convId, error } = await supabase.rpc('get_or_create_direct_conversation_v2', {
        p_user1_id: String(currentUserId),
        p_user1_role: currentUserRole,
        p_user1_display_name: contact.my_display_name || currentUserName || t('chatUnknownUser'),
        p_user2_id: contact.contact_id,
        p_user2_role: contact.contact_role,
        p_user2_display_name: contact.display_name
      });
      if (error) throw error;
      setShowNewChat(false);
      const existingConv = conversations.find(c => c.id === convId);
      if (existingConv) {
        setActiveConv(existingConv);
        loadMessages(convId);
      } else {
        const newConv = {
          id: convId,
          display_name: contact.display_name,
          initial: contact.display_name[0],
          last_message_at: new Date().toISOString(),
          participant_ids: [`${currentUserRole}:${currentUserId}`, `${contact.contact_role}:${contact.contact_id}`]
        };
        setConversations(prev => [newConv, ...prev]);
        setActiveConv(newConv);
        loadMessages(convId);
      }
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: t('error'), description: t('createChatError') });
    } finally {
      setStartingChat(false);
      setLoading(false);
    }
  };

  /* Sends typed text with an optional file, or a voice note on its own. */
  const deliver = async (text, file) => {
    if ((!text && !file) || !activeConv) return;
    setSending(true);
    try {
      const { data: msg, error } = await supabase
        .from('chat_messages')
        .insert({
          conversation_id: activeConv.id,
          sender_id: String(currentUserId),
          sender_role: currentUserRole,
          sender_name: currentUserName,
          content: text,
          message_type: file ? 'mixed' : 'text'
        })
        .select()
        .single();
      if (error) throw error;
      setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, { ...msg, chat_attachments: [] }]));
      setTimeout(scrollToBottom, 100);
      const preview = previewText({ ...msg, chat_attachments: file ? [{ file_type: file.type }] : [] }, meKey, t);
      setConversations((prev) => {
        const found = prev.find((c) => c.id === msg.conversation_id);
        return found ? [{ ...found, preview, last_message_at: msg.created_at }, ...prev.filter((c) => c !== found)] : prev;
      });

      if (file) {
        const fileExt = file.name.split('.').pop();
        const filePath = `${activeConv.id}/${msg.id}/${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage.from('chat_media').upload(filePath, file);
        if (uploadError) throw uploadError;
        const { data: { publicUrl } } = supabase.storage.from('chat_media').getPublicUrl(filePath);
        const { error: attachError } = await supabase.from('chat_attachments').insert({
          message_id: msg.id,
          file_name: file.name,
          file_path: filePath,
          file_type: file.type,
          file_size: file.size,
          file_url: publicUrl
        });
        if (attachError) throw attachError;
        await loadAttachments(msg.id);
      }

      await supabase.from('chat_conversations')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', activeConv.id);

      setMessageInput('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: t('error'), description: t('sendError') });
    } finally {
      setSending(false);
    }
  };

  const sendMessage = (e) => {
    e.preventDefault();
    deliver(messageInput.trim(), selectedFile);
    inputRef.current?.focus();
  };

  const voice = useVoiceRecorder(
    (file) => deliver('', file),
    () => toast({ variant: 'destructive', title: t('error'), description: t('cm_micDenied') }),
  );

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSelectConv = (conv) => {
    voice.stop(false);
    setActiveConv(conv);
    loadMessages(conv.id);
  };

  // =================================================================================
  // UI HELPERS
  // =================================================================================
  const availableGroups = Array.from(new Set(contacts.map(c => c.group_name))).sort();

  const getFilteredContacts = () => contacts.filter(c => {
    const matchesSearch = c.display_name?.toLowerCase().includes(contactFilter.toLowerCase());
    const matchesGroup = groupFilter === 'all' || c.group_name === groupFilter;
    return matchesSearch && matchesGroup;
  });

  const getSortedGroups = (filteredContacts) => {
    const grouped = filteredContacts.reduce((acc, c) => {
      const key = c.group_name || 'Others';
      if (!acc[key]) acc[key] = { items: [], order: c.sort_order || 99 };
      acc[key].items.push(c);
      return acc;
    }, {});
    return Object.entries(grouped).sort((a, b) => a[1].order - b[1].order);
  };

  const filteredContacts = getFilteredContacts();
  const sortedGroups = getSortedGroups(filteredContacts);

  const getRoleTone = (role) => ({
    parent: 'sun',
    teacher: 'primary',
    discipline: 'bad',
    vice_principal: 'info',
    administrator: 'ink',
    admin: 'ink',
  }[role] || 'ink');

  const getGroupLabel = (group) => {
    const map = {
      Administration: t('administrationGroup'),
      Teachers: t('teachersGroup'),
      Parents: t('chatGroupParents'),
      Discipline: t('chatGroupDiscipline'),
      'Vice principals': t('chatGroupVicePrincipals'),
      Others: t('chatGroupOthers'),
    };
    return map[group] || t('profileSheetUnknown');
  };

  const formatRole = (role) => {
    const map = {
      parent: t('role_parent'),
      teacher: t('role_teacher'),
      administrator: t('administratorLabel'),
      vice_principal: t('role_vp'),
      discipline: t('role_discipline'),
    };
    return map[role] || t('profileSheetUnknown');
  };

  const AVATAR_TONES = [
    'bg-primary/10 text-primary',
    'bg-sun-soft text-sun-ink',
    'bg-info-soft text-info',
    'bg-bad-soft text-bad',
    'bg-ok-soft text-ok',
  ];

  const getAvatarTone = (name = '') => {
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) {
      hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
    }
    return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
  };

  // Group messages by date for date separators
  const groupMessagesByDate = (msgs) => {
    const groups = [];
    let currentDate = null;
    msgs.forEach(msg => {
      const msgDate = format(new Date(msg.created_at), 'yyyy-MM-dd', { locale: dateFnsLocale });
      if (msgDate !== currentDate) {
        currentDate = msgDate;
        groups.push({ type: 'date', date: msg.created_at });
      }
      groups.push({ type: 'message', msg });
    });
    return groups;
  };

  const formatDateSeparator = (dateStr) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (format(date, 'yyyy-MM-dd', { locale: dateFnsLocale }) === format(today, 'yyyy-MM-dd', { locale: dateFnsLocale })) return t('notifToday');
    if (format(date, 'yyyy-MM-dd', { locale: dateFnsLocale }) === format(yesterday, 'yyyy-MM-dd', { locale: dateFnsLocale })) return t('notifYesterday');
    return format(date, 'MMMM d, yyyy', { locale: dateFnsLocale });
  };

  const formatConversationTime = (value) => {
    if (!value) return '';
    const date = new Date(value);
    const today = new Date();
    const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((startOfDay(today) - startOfDay(date)) / 86400000);
    if (diffDays === 0) return format(date, 'HH:mm', { locale: dateFnsLocale });
    if (diffDays === 1) return t('yesterday');
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };

    let lastMessage = null;
  const messageItems = groupMessagesByDate(messages).map((item) => {
    if (item.type === 'date') {
      lastMessage = null;
      return item;
    }
    const msg = item.msg;
    const sameGroup = Boolean(lastMessage) &&
      lastMessage.sender_id === msg.sender_id &&
      (new Date(msg.created_at).getTime() - new Date(lastMessage.created_at).getTime()) <= 5 * 60 * 1000;
    lastMessage = msg;
    return { ...item, sameGroup };
  });

  // =================================================================================
  // 4. RENDER

  const openNewChat = () => { setShowNewChat(true); fetchContacts(); };
  const overlay = isMobile && Boolean(activeConv);

  const filteredConvs = conversations.filter(c =>
    c.display_name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const bubbleAvatar = (key, name, mine) => (
    <UserAvatar userKey={key} name={name} className="h-9 w-9 text-xs" fallbackClassName={mine ? 'bg-primary text-primary-foreground' : getAvatarTone(name)} />
  );
  const totalUnread = Object.values(unread).reduce((sum, n) => sum + n, 0);
  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  const body = (
    <div
      className={cn('flex w-full overflow-hidden bg-background', overlay ? 'fixed inset-x-0 z-[70]' : 'h-full')}
      style={overlay ? { top: vv.top, height: vv.height } : { minHeight: 0 }}
    >
      {/* ===================== COMMUNITY: FEEDS / CHATS ===================== */}
      <div
        className={cn(
          'relative w-full shrink-0 flex-col bg-card',
          tab === 'chats' && 'border-r border-border md:w-[340px] lg:w-[380px]',
          overlay ? 'hidden' : 'flex'
        )}
      >
        <div className="flex min-h-[60px] items-center gap-2 border-b border-border px-4">
          <h1 className="flex-1 text-[22px] font-bold">{t('cm_community')}</h1>
          {tab === 'chats' && (
            <button type="button" aria-label={t('searchChats')} aria-pressed={searching}
              onClick={() => { setSearching(!searching); setSearchQuery(''); }}
              className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {searching ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
            </button>
          )}
        </div>

        <div className="px-3 pt-3">
          <div role="tablist" className="mx-auto grid max-w-md grid-cols-2 rounded-full bg-muted p-1">
            {[['feeds', t('cm_feeds')], ['chats', t('cm_chats')]].map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
                className={cn('flex h-10 items-center justify-center gap-2 rounded-full text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  tab === value ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground')}>
                {label}
                {value === 'chats' && totalUnread > 0 && (
                  <span className={cn('grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px]', tab === value ? 'bg-primary-foreground text-primary' : 'bg-primary text-primary-foreground')}>{totalUnread > 99 ? '99+' : totalUnread}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {tab === 'chats' && searching && (
          <div className="px-3 pt-2">
            <Input autoFocus value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchChats')} className="h-11 rounded-full border-0 bg-muted px-4 text-base" />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto pt-1">
          {tab === 'feeds' ? (
            <Feed role={currentUserRole} displayName={currentUserName} />
          ) : (
            <div className="pb-20">
              {loading && <div className="p-3"><ListSkeleton rows={6} /></div>}

              {!loading && conversations.length === 0 && (
                <div className="p-4">
                  <EmptyState icon={MessageSquare} title={t('chatNoConversations')} text={t('chatNoConversationsHint')} />
                </div>
              )}

              {filteredConvs.map(conv => {
                const isActive = activeConv?.id === conv.id;
                const count = unread[conv.id] || 0;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleSelectConv(conv)}
                    className={cn(
                      'flex w-full items-start gap-3 px-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      isActive ? 'bg-muted' : 'hover:bg-muted/60 active:bg-muted'
                    )}
                  >
                    <UserAvatar userKey={conv.is_group ? null : conv.other_key} name={conv.display_name} className="mt-3 h-12 w-12 text-base" fallbackClassName={getAvatarTone(conv.display_name)} />
                    <span className="flex min-w-0 flex-1 gap-3 border-b border-border py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold">{conv.display_name}</span>
                        <span className={cn('mt-0.5 line-clamp-2 min-h-[2.5rem] break-words text-[13px] leading-5',
                          count ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                          {conv.preview || t('chatStartConversation')}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className={cn('text-xs', count ? 'font-bold text-primary' : 'text-muted-foreground')}>
                          {formatConversationTime(conv.last_message_at)}
                        </span>
                        {count > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">
                            {count > 99 ? '99+' : count}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {tab === 'chats' && (
          <button type="button" onClick={openNewChat} aria-label={t('chatNewDiscussion')}
            className="absolute bottom-3 right-4 z-10 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            <MessageSquarePlus className="h-6 w-6" />
          </button>
        )}
      </div>

      {/* ===================== CONVERSATION ===================== */}
      {tab === 'chats' && (
        <div className={cn('min-w-0 flex-1 flex-col bg-card', !activeConv && isMobile ? 'hidden' : 'flex')}>
          {activeConv ? (
            <>
              <header className="flex min-h-[60px] shrink-0 items-center gap-1 border-b border-border px-2">
                <button type="button" onClick={() => { voice.stop(false); setActiveConv(null); }} aria-label={t('back')}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden">
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <UserAvatar userKey={activeConv.is_group ? null : activeConv.other_key} name={activeConv.display_name} className="ml-1 h-10 w-10 md:ml-2" fallbackClassName={getAvatarTone(activeConv.display_name)} />
                <h2 className="ml-2 truncate text-lg font-bold">{activeConv.display_name}</h2>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-8">
                {messageItems.map((item, idx) => {
                  if (item.type === 'date') {
                    return (
                      <div key={`d-${idx}`} className="my-3 text-center text-xs font-semibold text-muted-foreground">
                        {formatDateSeparator(item.date)}
                      </div>
                    );
                  }
                  const msg = item.msg;
                  const isMe = msg.sender_id === String(currentUserId);
                  const sameGroup = item.sameGroup;
                  const showName = !isMe && !sameGroup && activeConv.is_group;
                  const attachments = msg.chat_attachments || [];
                  return (
                    <div key={msg.id} className={cn('flex items-start gap-2', isMe && 'flex-row-reverse', sameGroup ? 'mt-1' : 'mt-3')}>
                      {sameGroup ? <span className="w-9 shrink-0" /> : bubbleAvatar(userKey(msg.sender_role, msg.sender_id), isMe ? currentUserName : activeConv.is_group ? msg.sender_name : activeConv.display_name, isMe)}
                      <div
                        className={cn(
                          'max-w-[75%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-snug sm:max-w-[65%]',
                          isMe ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
                          !sameGroup && (isMe ? 'rounded-tr-md' : 'rounded-tl-md')
                        )}
                      >
                        {showName && (
                          <p className="mb-0.5 text-xs font-bold text-primary">
                            {msg.sender_name}
                            <span className="ml-1.5 font-normal text-muted-foreground">{formatRole(msg.sender_role)}</span>
                          </p>
                        )}

                        {attachments.map(att => (
                          <div key={att.id} className="mb-1 overflow-hidden rounded-xl">
                            {att.file_type?.startsWith('audio/') ? (
                              <audio controls preload="metadata" src={att.file_url} className="h-10 w-56 max-w-full" />
                            ) : att.file_type?.startsWith('image/') ? (
                              <button type="button" onClick={() => window.open(att.file_url)} className="block">
                                <img src={att.file_url} alt={t('notifAttachment')} className="max-h-64 w-full rounded-xl object-cover" />
                              </button>
                            ) : (
                              <a href={att.file_url} target="_blank" rel="noopener noreferrer"
                                className={cn('flex items-center gap-2.5 rounded-xl p-2', isMe ? 'bg-primary-foreground/15' : 'bg-card')}>
                                <FileText className="h-5 w-5 shrink-0" />
                                <span className="truncate text-sm">{att.file_name}</span>
                              </a>
                            )}
                          </div>
                        ))}

                        {msg.content && <p className="whitespace-pre-wrap break-words">{msg.content}</p>}
                        {!msg.content && attachments.length === 0 && <Loader2 className="h-4 w-4 animate-spin" />}
                        <p className={cn('mt-1 text-right text-[10px] leading-none', isMe ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
                          {format(new Date(msg.created_at), 'HH:mm', { locale: dateFnsLocale })}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <form onSubmit={sendMessage} className="shrink-0 px-3 pt-2"
                style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
                {selectedFile && (
                  <div className="mb-2 flex items-center gap-2 rounded-2xl bg-muted p-2">
                    <Paperclip className="ml-2 h-4 w-4 text-primary" />
                    <span className="flex-1 truncate text-sm">{selectedFile.name}</span>
                    <button type="button" aria-label={t('close')}
                      onClick={() => { setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                      className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-card">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  {voice.recording ? (
                    <div className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-muted pl-4 pr-1">
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
                      <span className="flex-1 truncate text-sm font-semibold tabular-nums" role="status">{t('cm_recording')} {clock(voice.seconds)}</span>
                      <button type="button" onClick={() => voice.stop(false)} aria-label={t('th_cancel')}
                        className="grid h-10 w-10 place-items-center rounded-full text-bad hover:bg-card">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex h-12 min-w-0 flex-1 items-center rounded-full bg-muted pl-1.5 pr-4 focus-within:ring-2 focus-within:ring-ring">
                      <button type="button" onClick={() => fileInputRef.current?.click()} aria-label={t('chatAttachFile')}
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground">
                        <Paperclip className="h-4 w-4" />
                      </button>
                      <input ref={inputRef} value={messageInput} onChange={(e) => setMessageInput(e.target.value)}
                        placeholder={t('cm_typeHere')} aria-label={t('cm_typeHere')} autoComplete="off"
                        className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground" />
                      <input type="file" className="hidden" ref={fileInputRef} onChange={e => setSelectedFile(e.target.files[0])} />
                    </div>
                  )}
                  {voice.recording || messageInput.trim() || selectedFile ? (
                    <button
                      type={voice.recording ? 'button' : 'submit'}
                      onClick={voice.recording ? (e) => { e.preventDefault(); voice.stop(true); } : undefined}
                      disabled={sending} aria-label={t('send')} key="send"
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow disabled:opacity-50">
                      {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                    </button>
                  ) : (
                    <button type="button" key="mic" onClick={voice.start} disabled={sending} aria-label={t('cm_recordVoice')}
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-muted text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
                      {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mic className="h-5 w-5" />}
                    </button>
                  )}
                </div>
              </form>
            </>
          ) : (
            <div className="hidden flex-1 items-center justify-center p-8 md:flex">
              <EmptyState icon={MessageSquare} title={t('chatSelectConversation')} />
            </div>
          )}
        </div>
      )}

      <Dialog open={showNewChat} onOpenChange={setShowNewChat}>
        <DialogContent className="flex h-[85vh] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:h-[80vh] sm:max-w-md sm:p-0 max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:translate-x-0 max-sm:translate-y-0 max-sm:w-full max-sm:max-w-none max-sm:h-[88dvh] max-sm:rounded-b-none max-sm:rounded-t-3xl">
          <DialogHeader className="shrink-0 border-b border-border px-4 pt-4 pb-3">
            <DialogTitle className="text-base font-bold">
              {t('chatNewDiscussion')}
            </DialogTitle>

            <div className="relative mt-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('chatSearchContacts')}
                className="h-10 rounded-xl border-0 bg-muted pl-9 text-sm"
                value={contactFilter}
                onChange={e => setContactFilter(e.target.value)}
              />
            </div>

            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {[{ value: 'all', label: t('all') }, ...availableGroups.map(group => ({ value: group, label: getGroupLabel(group) }))].map(group => {
                const active = groupFilter === group.value;
                return (
                  <button
                    key={group.value}
                    type="button"
                    onClick={() => setGroupFilter(group.value)}
                    className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors ${active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
                  >
                    {group.label}
                  </button>
                );
              })}
            </div>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {contactsLoading ? (
              <div className="p-4">
                <ListSkeleton rows={5} />
              </div>
            ) : sortedGroups.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={User}
                  title={t('noContacts')}
                  text={t('chatNoContactsHint')}
                />
              </div>
            ) : (
              <div>
                {sortedGroups.map(([groupName, groupData]) => (
                  <div key={groupName}>
                    <div className="sticky top-0 z-10 bg-card px-4 py-2 text-xs font-bold text-muted-foreground">
                      {getGroupLabel(groupName)}
                    </div>
                    {groupData.items.map((contact, i) => {
                      const tone = getAvatarTone(contact.display_name);
                      return (
                        <button
                          key={contact.contact_id + i}
                          onClick={() => handleStartChat(contact)}
                          disabled={startingChat}
                          className="flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-0 hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <UserAvatar userKey={userKey(contact.contact_role, contact.contact_id)} name={contact.display_name} fallbackClassName={tone} />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-sm font-bold">{contact.display_name}</span>
                              <Chip tone={getRoleTone(contact.contact_role)}>
                                {formatRole(contact.contact_role)}
                              </Chip>
                            </span>
                          </span>
                          {startingChat && <Loader2 className="h-3 w-3 shrink-0 animate-spin text-muted-foreground" />}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );

  return overlay ? createPortal(body, document.body) : body;
};

export default ChatInterface;
