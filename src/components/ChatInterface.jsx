import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send, Paperclip, Search, ChevronLeft,
  MessageSquare, Plus, User, Loader2, FileText, Check, X,
  RefreshCcw,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useToast } from '@/components/ui/use-toast';
import { format } from 'date-fns';
import { useLanguage } from '@/contexts/LanguageContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Chip, EmptyState, ListSkeleton } from '@/components/ui/kit';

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
        const parentName = student.parent_name || student.parentName;
        if (!parentName) return;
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
  // =================================================================================
  return (
    // Full viewport height, no external padding eating into it
    <div className={`flex w-full bg-background overflow-hidden ${(isMobile && activeConv) ? 'fixed inset-0 z-40 h-dvh' : 'h-full'}`} style={{ minHeight: 0 }}>
      
      {/* ================================================================
          SIDEBAR - Conversation List
          ================================================================ */}
      <div className={`
        flex flex-col border-r border-border
        w-full md:w-[340px] lg:w-[380px] shrink-0
        bg-card
        transition-all duration-300
        ${(activeConv && isMobile) ? 'hidden' : 'flex'}
      `}>
        
        {/* Sidebar Header */}
        <div className="flex shrink-0 items-center justify-between px-4 py-3">
          <h2 className="font-display text-xl font-bold">{t('messages')}</h2>
          <button
            type="button"
            onClick={() => { setShowNewChat(true); fetchContacts(); }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
          >
            <Plus className="h-4 w-4" />
            {t('new')}
          </button>
        </div>

        <div className="shrink-0 px-4 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t('searchChats')}
              className="h-10 rounded-xl border-0 bg-muted pl-9 text-sm"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Conversation List */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading && (
            <div className="p-3">
              <ListSkeleton rows={5} />
            </div>
          )}

          {!loading && conversations.length === 0 && (
            <div className="p-4">
              <EmptyState
                icon={MessageSquare}
                title={t('chatNoConversations')}
                text={t('chatNoConversationsHint')}
                action={(
                  <button
                    type="button"
                    onClick={() => { setShowNewChat(true); fetchContacts(); }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                    {t('chatNewDiscussion')}
                  </button>
                )}
              />
            </div>
          )}

          {conversations
            .filter(c => c.display_name?.toLowerCase().includes(searchQuery.toLowerCase()))
            .map(conv => {
              const tone = getAvatarTone(conv.display_name);
              const isActive = activeConv?.id === conv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => handleSelectConv(conv)}
                  className={`relative flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors ${isActive ? 'bg-primary/10' : 'hover:bg-muted'}`}
                >
                  {isActive && (
                    <span className="absolute bottom-0 left-0 top-0 w-[3px] bg-primary" />
                  )}

                  <Avatar className="h-11 w-11 shrink-0">
                    <AvatarFallback className={tone + ' font-bold'}>
                      {conv.initial}
                    </AvatarFallback>
                  </Avatar>

                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-bold text-foreground">{conv.display_name}</span>
                      {conv.last_message_at && (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatConversationTime(conv.last_message_at)}
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {conv.last_message_preview || t('chatStartConversation')}
                    </span>
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {/* ================================================================
          MAIN CHAT AREA
          ================================================================ */}
      <div className={`
        flex-1 flex flex-col min-w-0
        ${(!activeConv && isMobile) ? 'hidden' : 'flex'}
      `}>
        {activeConv ? (
          <>
            {/* Chat Header */}
            <div className="flex h-16 shrink-0 items-center gap-2 border-b border-border bg-card px-3">
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden h-9 w-9 shrink-0 -ml-1"
                onClick={() => setActiveConv(null)}
              >
                <ChevronLeft className="w-5 h-5" />
              </Button>

              <Avatar className="h-10 w-10 shrink-0">
                <AvatarFallback className={activeConvTone + ' font-bold'}>
                  {activeConv.initial}
                </AvatarFallback>
              </Avatar>

              <h3 className="min-w-0 truncate font-bold">{activeConv.display_name}</h3>
            </div>

            {/* Messages Area */}
            <div className="relative flex-1 overflow-hidden bg-muted/40">
              {/* Messages scroll container — absolute so it fills the relative parent reliably */}
              <div className="absolute inset-0 overflow-y-auto z-10">
                <div className="px-3 py-4 pb-4 sm:px-6">
                  {messageItems.map((item, i) => {
                    if (item.type === 'date') {
                      return (
                        <div key={`date-${i}`} className="my-3 flex justify-center">
                          <Chip tone="ink">{formatDateSeparator(item.date)}</Chip>
                        </div>
                      );
                    }

                    const { msg, sameGroup } = item;
                    const isMe = msg.sender_id === String(currentUserId);

                    return (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.15 }}
                        key={msg.id}
                        className={`flex ${isMe ? 'justify-end' : 'justify-start'} ${sameGroup ? 'mt-0.5' : 'mt-3'}`}
                      >
                        <div className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[82%] sm:max-w-[65%]`}>
                          
                          {/* Sender name for incoming, first message of a group only */}
                          {!isMe && !sameGroup && (
                            <div className="flex items-center gap-1.5 mb-1 ml-1">
                              <span className="text-[11px] font-semibold text-foreground/80">{msg.sender_name}</span>
                              <Chip tone={getRoleTone(msg.sender_role)}>
                                {formatRole(msg.sender_role)}
                              </Chip>
                            </div>
                          )}

                          {/* Bubble */}
                          <div className={`
                            px-3.5 py-2 text-sm relative
                            ${isMe
                              ? 'bg-primary text-primary-foreground rounded-2xl rounded-br-md'
                              : 'bg-card text-card-foreground border border-border rounded-2xl rounded-bl-md'
                            }
                          `}>
                            
                            {/* Attachments */}
                            {msg.chat_attachments && msg.chat_attachments.length > 0 && (
                              <div className="mb-2 space-y-1">
                                {msg.chat_attachments.map(att => (
                                  <div key={att.id} className="rounded-xl overflow-hidden bg-muted">
                                    {att.file_type.startsWith('image/') ? (
                                      <img
                                        src={att.file_url}
                                        alt={t('notifAttachment')}
                                        className="max-h-64 max-w-full rounded-xl object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                        onClick={() => window.open(att.file_url)}
                                      />
                                    ) : (
                                      <a
                                        href={att.file_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-2 p-1.5 transition-opacity hover:opacity-90"
                                      >
                                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${isMe ? 'bg-primary-foreground/15' : 'bg-primary/10 text-primary'}`}>
                                          <FileText className="w-4 h-4" />
                                        </div>
                                        <span className="truncate text-xs">{att.file_name}</span>
                                      </a>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Message Text */}
                            {msg.content && (
                              <p className="whitespace-pre-wrap leading-relaxed break-words">{msg.content}</p>
                            )}

                            {/* Timestamp + Read receipt */}
                            <div className="mt-1 flex items-center justify-end gap-1 text-[11px] opacity-70">
                              <span>{format(new Date(msg.created_at), 'HH:mm', { locale: dateFnsLocale })}</span>
                              {isMe && <Check className="w-3 h-3" />}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              </div>
            </div>

            {/* ---- INPUT BAR ---- */}
            <div className="border-t border-border bg-card p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 shrink-0">
              
              {/* File preview above input */}
              <AnimatePresence>
                {selectedFile && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mb-2 mx-1 bg-muted border border-border rounded-xl px-3 py-2 flex items-center gap-2"
                  >
                    <div className="w-7 h-7 rounded-lg bg-primary/20 flex items-center justify-center shrink-0">
                      <Paperclip className="w-3.5 h-3.5 text-primary" />
                    </div>
                    <span className="text-xs flex-1 truncate text-muted-foreground">{selectedFile.name}</span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 shrink-0 hover:bg-destructive/20 hover:text-destructive"
                      onClick={() => { setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex items-center gap-2">
                
                {/* Attach button */}
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-11 w-11 shrink-0 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted"
                  onClick={() => fileInputRef.current?.click()}
                  title={t('chatAttachFile')}
                >
                  <Paperclip className="w-5 h-5" />
                  <input
                    type="file"
                    className="hidden"
                    ref={fileInputRef}
                    onChange={e => setSelectedFile(e.target.files[0])}
                  />
                </Button>

                {/* Text input */}
                <div className="flex-1 h-11 rounded-2xl bg-muted focus-within:ring-2 ring-ring overflow-hidden">
                  <Input
                    ref={inputRef}
                    value={messageInput}
                    onChange={e => setMessageInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage(e)}
                    placeholder={t('typeMessage')}
                    className="bg-transparent border-none focus-visible:ring-0 h-11 px-4 text-sm placeholder:text-muted-foreground/60"
                  />
                </div>

                {/* Send button */}
                <Button
                  onClick={sendMessage}
                  disabled={(!messageInput.trim() && !selectedFile) || sending}
                  className="h-11 w-11 shrink-0 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground p-0 disabled:opacity-40 transition-all"
                  title={t('send')}
                >
                  {sending
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <Send className="w-4 h-4" />
                  }
                </Button>
              </div>
            </div>
          </>
        ) : (
          /* Empty state - desktop only */
          <div className="flex-1 hidden md:flex items-center justify-center bg-background p-6">
            <div className="w-full max-w-sm">
              <EmptyState
                icon={MessageSquare}
                title={t('chatSelectConversation')}
                action={(
                  <button
                    type="button"
                    onClick={() => { setShowNewChat(true); fetchContacts(); }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                    {t('chatNewDiscussion')}
                  </button>
                )}
              />
            </div>
          </div>
        )}
      </div>

      {/* ================================================================
          NEW CHAT MODAL
          ================================================================ */}
      <Dialog open={showNewChat} onOpenChange={setShowNewChat}>
        <DialogContent className="max-w-sm sm:max-w-md w-[calc(100vw-2rem)] h-[85vh] sm:h-[80vh] flex flex-col p-0 overflow-hidden gap-0 rounded-2xl">
          <DialogHeader className="px-4 pt-4 pb-3 border-b border-border shrink-0">
            <div className="flex items-center justify-between mb-3">
              <DialogTitle className="text-base font-bold">
                {currentUserRole === 'parent' ? t('contactAdministration') : t('newChat')}
              </DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={fetchContacts}
                disabled={contactsLoading}
                title={t('refresh')}
              >
                <RefreshCcw className={`w-4 h-4 ${contactsLoading ? 'animate-spin' : ''}`} />
              </Button>
            </div>

            {/* Filter + Search */}
            <div className="flex flex-col gap-2">
              {availableGroups.length > 2 && (
                <Select value={groupFilter} onValueChange={setGroupFilter}>
                  <SelectTrigger className="h-9 text-xs bg-muted border-border">
                    <SelectValue placeholder={t('chatFilterGroup')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('chatAllContacts')}</SelectItem>
                    {availableGroups.map(group => (
                      <SelectItem key={group} value={group}>{getGroupLabel(group)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t('chatSearchContacts')}
                  className="pl-9 h-9 bg-muted border-border text-sm"
                  value={contactFilter}
                  onChange={e => setContactFilter(e.target.value)}
                />
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="p-3">
              {contactsLoading ? (
                <div className="flex justify-center items-center py-12">
                  <Loader2 className="animate-spin w-6 h-6 text-primary" />
                </div>
              ) : sortedGroups.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground flex flex-col items-center gap-2">
                  <User className="w-10 h-10 opacity-20" />
                  <p className="text-sm font-medium">{t('noContacts')}</p>
                  <p className="text-xs opacity-60">{t('chatNoContactsHint')}</p>
                </div>
              ) : (
                <div className="space-y-5">
                  {sortedGroups.map(([groupName, groupData]) => (
                    <div key={groupName}>
                      <div className="flex items-center gap-2 mb-2 px-1">
                        <h3 className="text-[11px] font-bold text-primary uppercase tracking-wider">{getGroupLabel(groupName)}</h3>
                        <span className="text-[10px] bg-primary/10 text-primary/70 px-1.5 py-0.5 rounded-full">
                          {groupData.items.length}
                        </span>
                      </div>
                      <div className="bg-card border border-border rounded-xl overflow-hidden">
                        {groupData.items.map((contact, i) => {
                          const tone = getAvatarTone(contact.display_name);
                          return (
                            <button
                              key={contact.contact_id + i}
                              onClick={() => handleStartChat(contact)}
                              disabled={startingChat}
                              className="w-full text-left flex items-center gap-3 p-3 hover:bg-primary/10 active:bg-primary/15 transition-colors border-b border-border last:border-0 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <Avatar className="h-10 w-10 shrink-0">
                                <AvatarFallback className={tone + ' font-bold'}>
                                  {contact.display_name[0]}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between">
                                  <p className="font-medium text-sm truncate">{contact.display_name}</p>
                                  {startingChat && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground shrink-0 ml-2" />}
                                </div>
                                <p className="text-[11px] text-muted-foreground truncate opacity-70 mt-0.5">
                                  {contact.contact_role === 'teacher' ? t('role_teacher') :
                                    contact.contact_role === 'parent' ? t('role_parent') :
                                    contact.contact_role === 'vice_principal' ? t('role_vp') :
                                    contact.contact_role === 'discipline' ? t('role_dm') :
                                    contact.contact_role === 'administrator' ? t('administratorLabel') :
                                    t('profileSheetUnknown')}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ChatInterface;