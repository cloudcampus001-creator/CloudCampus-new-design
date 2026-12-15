import React, { useEffect, useState } from 'react';
import { FileText, BookOpen, Search, X } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Input } from '@/components/ui/input';
import { Helmet } from 'react-helmet';
import { DocumentViewerModal } from '@/components/DocumentViewerModal';
import PageTransition from '@/components/PageTransition';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  PageHeader, Segmented, ListCard, ListRow, Chip, EmptyState, ListSkeleton, StatTile,
} from '@/components/ui/kit';

const DocsPage = () => {
  const { t, formatDate } = useLanguage();
  const [docs, setDocs]             = useState([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [activeTab, setActiveTab]   = useState('all');
  const [selectedDoc, setSelectedDoc] = useState(null);

  const classId = localStorage.getItem('classId');

  const TABS = [
    { value: 'all',        label: t('all') },
    { value: 'assignment', label: t('assignments') },
    { value: 'document',   label: t('documents') },
  ];

  useEffect(() => {
    if (!classId) return;
    (async () => {
      setLoading(true);
      try {
        const { data } = await supabase.from('documents').select('*')
          .eq('class_id', parseInt(classId)).order('created_at', { ascending: false });
        setDocs(data || []);
      } finally { setLoading(false); }
    })();
  }, [classId]);

  const isAssignment = (d) => d.document_type === 'assignment' || d.document_type === 'exam';

  const filtered = docs.filter(d => {
    const matchSearch =
      d.file_name?.toLowerCase().includes(search.toLowerCase()) ||
      d.subject?.toLowerCase().includes(search.toLowerCase());
    const matchTab =
      activeTab === 'all'        ? true :
      activeTab === 'assignment' ? isAssignment(d) :
      d.document_type === 'document';
    return matchSearch && matchTab;
  });

  const assignmentChip = (doc) => {
    if (!isAssignment(doc)) return null;
    const raw = doc.due_date || doc.dueDate || doc.created_at;
    if (!raw) return null;
    const due = new Date(raw);
    if (Number.isNaN(due.getTime())) return null;
    const today = new Date();
    const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const startDue = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    const diff = Math.round((startDue - startToday) / 86400000);
    if (diff === 0) return { tone: 'sun', label: t('docsDueToday') };
    if (diff < 0) return { tone: 'bad', label: t('docsOverdue') };
    return { tone: 'ink', label: formatDate(raw) };
  };

  return (
    <>
      <Helmet>
        <title>{t('documents')} — CloudCampus</title>
        <meta name="description" content={t('accessDocuments')} />
      </Helmet>
      <PageTransition>
        <div className="mx-auto max-w-3xl space-y-4">
          <PageHeader
            title={t('studyMaterials')}
            subtitle={loading ? t('loading') : `${docs.length} ${t('documents').toLowerCase()}`}
          />

          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t('searchFilesSubjects')}
                className="h-11 rounded-xl border-border bg-card pl-9 pr-9"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label={t('close')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <Segmented
              options={TABS}
              value={activeTab}
              onChange={setActiveTab}
            />
          </div>

          {loading && <ListSkeleton rows={5} />}

          {!loading && filtered.length === 0 && (
            <EmptyState
              icon={FileText}
              title={search ? `${t('searchNoResults')} "${search}"` : t('noFilesYet')}
              text={t('teacherNoUpload')}
            />
          )}

          {!loading && filtered.length > 0 && (
            <ListCard>
              {filtered.map((doc) => {
                const Icon = isAssignment(doc) ? BookOpen : FileText;
                const chip = assignmentChip(doc);
                const subtitle = [doc.subject, doc.teacher_name].filter(Boolean).join(' · ');
                return (
                  <ListRow
                    key={doc.id}
                    icon={Icon}
                    tone={isAssignment(doc) ? 'sun' : 'primary'}
                    title={<span className="font-bold">{doc.file_name}</span>}
                    subtitle={subtitle}
                    meta={(
                      <span className="flex items-center gap-2">
                        <span>{formatDate(doc.created_at)}</span>
                        {chip && <Chip tone={chip.tone}>{chip.label}</Chip>}
                      </span>
                    )}
                    onClick={() => setSelectedDoc(doc)}
                  />
                );
              })}
            </ListCard>
          )}
        </div>
      </PageTransition>

      <DocumentViewerModal isOpen={!!selectedDoc} onClose={() => setSelectedDoc(null)} doc={selectedDoc} />
    </>
  );
};

export default DocsPage;
