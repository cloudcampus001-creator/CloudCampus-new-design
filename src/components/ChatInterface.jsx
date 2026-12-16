import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Send, Paperclip, Search, ChevronLeft,
  MessageSquare, MessageSquarePlus, Plus, User, Loader2, FileText, Check, X,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
  
  // -- FILE UPLOAD --
  const [selectedFile, setSelectedFile] = useState(null);
  const fileInputRef = useRef(null);

  // -- REFS --
  const messagesEndRef = useRef(null);
  const chatChannelRef = useRef(null);
  const inputRef = useRef(null);

  // -- UNREAD COUNTS + PHONE VIEWPORT (WhatsApp-style extras) --
  const unreadKey = `cc_chat_unread_${currentUserRole}_${currentUserId}`;
  const unreadKeyRef = useRef(unreadKey);
  const [unread, setUnread] = useState({});
  const activeConvRef = useRef(null);
  const conversationsRef = useRef([]);
  const [vv, setVv] = useState(() => ({
    height: window.visualViewport ? window.visualViewport.height : window.innerHeight,
    top: window.visualViewport ? window.visualViewport.offsetTop : 0,
  }));

  const updateUnread = (fn) => {
    setUnread(prev => {
      const next = fn(prev);
      try { localStorage.setItem(unreadKeyRef.current, JSON.stringify(next)); } catch (e) { /* ignore */ }
      return next;
    });
  };

  useEffect(() => {
    unreadKeyRef.current = unreadKey;
    try { setUnread(JSON.parse(localStorage.getItem(unreadKey) || '{}')); } catch (e) { setUnread({}); }
  }, [unreadKey]);

  useEffect(() => { activeConvRef.current = activeConv; }, [activeConv]);
  useEffect(() => { conversationsRef.current = conversations; }, [conversations]);

  useEffect(() => {
    const id = activeConv?.id;
    if (id) updateUnread(u => (u[id] ? { ...u, [id]: 0 } : u));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConv?.id]);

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
      updateUnread(u => ({ ...u, [newMsg.conversation_id]: (u[newMsg.conversation_id] || 0) + 1 }));
    }
    setActiveConv(current => {
      if (current && current.id === newMsg.conversation_id) {
        setMessages(prev => {
          if (prev.some(m => m.id === newMsg.id)) return prev;
          return [...prev, { ...newMsg, chat_attachments: [] }];
        });
        setTimeout(scrollToBottom, 100);
      }
      return current;
    });

    setConversations(prev => {
      const idx = prev.findIndex(c => c.id === newMsg.conversation_id);
      if (idx === -1) { fetchConversations(); return prev; }
      const updated = { ...prev[idx], last_message_at: newMsg.created_at, last_message_preview: newMsg.content };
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
          initial: (participantData?.user_name || '?')[0]
        };
      }));

      setConversations(enriched);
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

  const sendMessage = async (e) => {
    e.preventDefault();
    if ((!messageInput.trim() && !selectedFile) || !activeConv) return;
    setSending(true);
    try {
      const { data: msg, error } = await supabase
        .from('chat_messages')
        .insert({
          conversation_id: activeConv.id,
          sender_id: String(currentUserId),
          sender_role: currentUserRole,
          sender_name: currentUserName,
          content: messageInput.trim(),
          message_type: selectedFile ? 'mixed' : 'text'
        })
        .select()
        .single();
      if (error) throw error;

      if (selectedFile) {
        const fileExt = selectedFile.name.split('.').pop();
        const filePath = `${activeConv.id}/${msg.id}/${Date.now()}.${fileExt}`;
        await supabase.storage.from('chat_media').upload(filePath, selectedFile);
        const { data: { publicUrl } } = supabase.storage.from('chat_media').getPublicUrl(filePath);
        await supabase.from('chat_attachments').insert({
          message_id: msg.id,
          file_name: selectedFile.name,
          file_path: filePath,
          file_type: selectedFile.type,
          file_size: selectedFile.size,
          file_url: publicUrl
        });
      }

      await supabase.from('chat_conversations')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', activeConv.id);

      setMessageInput('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      inputRef.current?.focus();
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: t('error'), description: t('sendError') });
    } finally {
      setSending(false);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSelectConv = (conv) => {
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

  const activeConvTone = activeConv ? getAvatarTone(activeConv.display_name) : '';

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

  // WhatsApp-style palette (CSS variables live in index.css; fallbacks keep it working without them)
  const OUT_BG = 'hsl(var(--chat-out, 166 52% 88%))';
  const IN_BG = 'hsl(var(--chat-in, 0 0% 100%))';
  const wallStyle = {
    backgroundColor: 'hsl(var(--chat-wall, 38 22% 91%))',
    backgroundImage: 'radial-gradient(hsl(var(--foreground) / 0.05) 1px, transparent 1px)',
    backgroundSize: '20px 20px',
  };
  const SENDER_TEXT = ['text-primary', 'text-sun-ink', 'text-info', 'text-bad', 'text-ok'];
  const senderColor = (name = '') => {
    let h = 0;
    for (let i = 0; i < name.length; i += 1) h = ((h << 5) - h + name.charCodeAt(i)) | 0;
    return SENDER_TEXT[Math.abs(h) % SENDER_TEXT.length];
  };
  const filteredConvs = conversations.filter(c =>
    c.display_name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const body = (
    <div
      className={cn('flex w-full overflow-hidden bg-background', overlay ? 'fixed inset-x-0 z-[70]' : 'h-full')}
      style={overlay ? { top: vv.top, height: vv.height } : { minHeight: 0 }}
    >
      {/* ===================== CONVERSATION LIST ===================== */}
      <div
        className={cn(
          'relative w-full shrink-0 flex-col border-r border-border bg-card md:w-[340px] lg:w-[380px]',
          overlay ? 'hidden' : 'flex'
        )}
      >
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <h2 className="font-display text-[22px] font-bold">{t('messages')}</h2>
          <button
            type="button"
            onClick={openNewChat}
            className="hidden h-10 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 md:inline-flex"
          >
            <Plus className="h-4 w-4" />
            {t('new')}
          </button>
        </div>

        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchChats')}
              className="h-10 rounded-full border-0 bg-muted pl-10 text-[15px]"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pb-24 md:pb-0">
          {loading && <div className="p-3"><ListSkeleton rows={6} /></div>}

          {!loading && conversations.length === 0 && (
            <div className="p-4">
              <EmptyState
                icon={MessageSquare}
                title={t('chatNoConversations')}
                text={t('chatNoConversationsHint')}
                action={(
                  <Button onClick={openNewChat} className="rounded-xl font-bold">
                    <Plus className="mr-1.5 h-4 w-4" />
                    {t('chatNewDiscussion')}
                  </Button>
                )}
              />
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
                  'flex w-full items-center gap-3.5 pl-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  isActive ? 'bg-muted' : 'hover:bg-muted/60 active:bg-muted'
                )}
              >
                <Avatar className="h-[49px] w-[49px] shrink-0">
                  <AvatarFallback className={cn(getAvatarTone(conv.display_name), 'text-lg font-bold')}>
                    {conv.initial}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 border-b border-border py-3 pr-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-base font-semibold">{conv.display_name}</span>
                    <span className={cn('shrink-0 text-xs', count ? 'font-semibold text-primary' : 'text-muted-foreground')}>
                      {formatConversationTime(conv.last_message_at)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-sm text-muted-foreground">
                      {conv.last_message_preview || t('chatStartConversation')}
                    </span>
                    {count > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
                        {count > 99 ? '99+' : count}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* New chat button on phones */}
        <button
          type="button"
          onClick={openNewChat}
          aria-label={t('chatNewDiscussion')}
          className="absolute bottom-4 right-4 z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95 md:hidden"
        >
          <MessageSquarePlus className="h-6 w-6" />
        </button>
      </div>

      {/* ===================== CONVERSATION ===================== */}
      <div className={cn('min-w-0 flex-1 flex-col', !activeConv && isMobile ? 'hidden' : 'flex')}>
        {activeConv ? (
          <>
            <header className="flex h-14 shrink-0 items-center gap-1.5 bg-primary px-1.5 text-primary-foreground">
              <button
                type="button"
                onClick={() => setActiveConv(null)}
                aria-label={t('back')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-primary-foreground/10 md:hidden"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <Avatar className="h-10 w-10 shrink-0 md:ml-2">
                <AvatarFallback className="bg-primary-foreground/20 font-bold text-primary-foreground">
                  {activeConv.initial}
                </AvatarFallback>
              </Avatar>
              <div className="ml-1 min-w-0 flex-1">
                <h3 className="truncate text-[17px] font-semibold leading-tight">{activeConv.display_name}</h3>
                {activeConv.other_role && (
                  <p className="truncate text-xs text-primary-foreground/80">{formatRole(activeConv.other_role)}</p>
                )}
              </div>
            </header>

            <div className="flex min-h-0 flex-1 flex-col" style={wallStyle}>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-10">
                {messageItems.map((item, idx) => {
                  if (item.type === 'date') {
                    return (
                      <div key={`d-${idx}`} className="my-3 flex justify-center">
                        <span className="rounded-lg bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
                          {formatDateSeparator(item.date)}
                        </span>
                      </div>
                    );
                  }
                  const msg = item.msg;
                  const isMe = msg.sender_id === String(currentUserId);
                  const sameGroup = item.sameGroup;
                  const showName = !isMe && !sameGroup && activeConv.is_group;
                  const attachments = msg.chat_attachments || [];
                  const time = (
                    <span className="float-right -mb-0.5 ml-3 mt-1.5 flex items-center gap-0.5 text-[11px] leading-none text-muted-foreground">
                      {format(new Date(msg.created_at), 'HH:mm', { locale: dateFnsLocale })}
                      {isMe && <Check className="h-3.5 w-3.5" />}
                    </span>
                  );
                  return (
                    <div
                      key={msg.id}
                      className={cn('flex', isMe ? 'justify-end' : 'justify-start', sameGroup ? 'mt-0.5' : 'mt-2')}
                    >
                      <div
                        className={cn(
                          'max-w-[82%] rounded-lg px-2.5 pb-1.5 pt-1.5 text-[15px] leading-[1.35] shadow-[0_1px_1px_rgba(11,20,26,0.12)] sm:max-w-[65%]',
                          !sameGroup && (isMe ? 'rounded-tr-none' : 'rounded-tl-none')
                        )}
                        style={{ background: isMe ? OUT_BG : IN_BG }}
                      >
                        {showName && (
                          <p className={cn('mb-0.5 text-[13px] font-semibold', senderColor(msg.sender_name))}>
                            {msg.sender_name}
                            <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                              {formatRole(msg.sender_role)}
                            </span>
                          </p>
                        )}

                        {attachments.length > 0 && (
                          <div className="mb-1 space-y-1">
                            {attachments.map(att => (
                              <div key={att.id} className="overflow-hidden rounded-md">
                                {att.file_type?.startsWith('image/') ? (
                                  <img
                                    src={att.file_url}
                                    alt={t('notifAttachment')}
                                    className="max-h-64 w-full cursor-pointer rounded-md object-cover transition-opacity hover:opacity-90"
                                    onClick={() => window.open(att.file_url)}
                                  />
                                ) : (
                                  <a
                                    href={att.file_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-2.5 rounded-md bg-black/5 p-2 transition-opacity hover:opacity-90"
                                  >
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                      <FileText className="h-5 w-5" />
                                    </span>
                                    <span className="truncate text-sm">{att.file_name}</span>
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="after:clear-both after:block after:content-['']">
                          {msg.content && (
                            <span className="whitespace-pre-wrap break-words">{msg.content}</span>
                          )}
                          {time}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={sendMessage}
                className="shrink-0 px-2 pt-1.5"
                style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
              >
                {selectedFile && (
                  <div className="mb-1.5 flex items-center gap-2 rounded-xl bg-card p-2 shadow-sm">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Paperclip className="h-4 w-4" />
                    </span>
                    <span className="flex-1 truncate text-sm">{selectedFile.name}</span>
                    <button
                      type="button"
                      aria-label={t('close')}
                      onClick={() => { setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <div className="flex min-h-[48px] flex-1 items-center rounded-full bg-card pl-4 pr-1 shadow-sm focus-within:ring-2 focus-within:ring-ring">
                    <input
                      ref={inputRef}
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      placeholder={t('typeMessage')}
                      autoComplete="off"
                      className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title={t('chatAttachFile')}
                      aria-label={t('chatAttachFile')}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <Paperclip className="h-5 w-5" />
                    </button>
                    <input
                      type="file"
                      className="hidden"
                      ref={fileInputRef}
                      onChange={e => setSelectedFile(e.target.files[0])}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={(!messageInput.trim() && !selectedFile) || sending}
                    title={t('send')}
                    aria-label={t('send')}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow transition-opacity disabled:opacity-50"
                  >
                    {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                  </button>
                </div>
              </form>
            </div>
          </>
        ) : (
          <div className="hidden flex-1 items-center justify-center p-8 md:flex" style={wallStyle}>
            <div className="w-full max-w-sm">
              <EmptyState
                icon={MessageSquare}
                title={t('chatSelectConversation')}
                action={(
                  <Button onClick={openNewChat} className="rounded-xl font-bold">
                    <Plus className="mr-1.5 h-4 w-4" />
                    {t('chatNewDiscussion')}
                  </Button>
                )}
              />
            </div>
          </div>
        )}
      </div>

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
                          <Avatar className="h-10 w-10 shrink-0">
                            <AvatarFallback className={tone + ' font-bold'}>
                              {contact.display_name[0]}
                            </AvatarFallback>
                          </Avatar>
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
