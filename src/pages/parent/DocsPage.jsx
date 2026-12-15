import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { FileText, BookOpen, Search, Eye, Calendar, User, X } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Input } from '@/components/ui/input';
import { Helmet } from 'react-helmet';
import { DocumentViewerModal } from '@/components/DocumentViewerModal';
import PageTransition from '@/components/PageTransition';
import { DocSkeleton } from '@/components/Skeletons';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.05 } } };
const card    = { hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0, transition: { duration: 0.32 } } };

const DocsPage = () => {
  const { t } = useLanguage();
  const [docs, setDocs]           = useState([]);
  const [loading, setLoading]     = useState(true);
  const [search, setSearch]       = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [selectedDoc, setSelectedDoc] = useState(null);

  const classId = localStorage.getItem('classId');

  const TABS = [
    { id: 'all',        label: t('allFiles')    },
    { id: 'document',   label: t('notesSlides') },
    { id: 'assignment', label: t('assignments') },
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

  return (
    <>
      <Helmet>
        <title>{t('documents')} — CloudCampus</title>
        <meta name="description" content={t('accessDocuments')} />
      </Helmet>
      <PageTransition>
        <div className="max-w-3xl mx-auto space-y-4">

          {/* Header */}
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-display font-semibold tracking-tight">
                {t('studyMaterials')}
              </h1>
              <p className="text-muted-foreground text-sm mt-0.5">
                {loading ? t('loading') : `${docs.length} ${t('documents').toLowerCase()}`}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input value={search} onChange={e => setSearch(e.target.value)}
                placeholder={t('searchFilesSubjects')}
                className="pl-9 bg-card border-border rounded-xl h-10" />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </motion.div>

          {/* Tabs */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
            className="flex gap-1 p-1 bg-surface border border-border rounded-xl w-fit">
            {TABS.map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                )}>
                {tab.label}
                {!loading && (
                  <span className={cn('ml-2 text-[10px]', activeTab === tab.id ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
                    {tab.id === 'all'        ? docs.length :
                     tab.id === 'assignment' ? docs.filter(isAssignment).length :
                     docs.filter(d => d.document_type === 'document').length}
                  </span>
                )}
              </button>
            ))}
          </motion.div>

          {/* Skeletons */}
          {loading && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[0,1,2,3,4,5].map(i => <DocSkeleton key={i} />)}
            </div>
          )}

          {/* Empty */}
          {!loading && filtered.length === 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="bg-card border border-border rounded-xl p-10 flex flex-col items-center text-center gap-3">
              <div className="p-4 rounded-xl bg-primary/10 text-primary"><FileText className="h-8 w-8" /></div>
              <div>
                <h2 className="font-semibold text-base">
                  {search ? `${t('searchNoResults')} "${search}"` : t('noFilesYet')}
                </h2>
                <p className="text-sm text-muted-foreground mt-1">{t('teacherNoUpload')}</p>
              </div>
            </motion.div>
          )}

          {/* Grid */}
          {!loading && filtered.length > 0 && (
            <motion.div variants={stagger} initial="hidden" animate="visible"
              className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filtered.map((doc) => (
                <motion.div key={doc.id} variants={card}>
                  <div
                    className="bg-card border border-border rounded-xl p-3 flex gap-3 group cursor-pointer hover:bg-muted transition-colors active:scale-[0.99]"
                    onClick={() => setSelectedDoc(doc)}
                  >
                    <div className="p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
                      {isAssignment(doc)
                        ? <BookOpen className="h-5 w-5" />
                        : <FileText  className="h-5 w-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm leading-tight truncate">{doc.file_name}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{doc.subject}</p>
                      <div className="flex items-center gap-3 mt-2 text-[10px] text-muted-foreground">
                        <span className="flex items-center gap-1"><User className="h-2.5 w-2.5" />{doc.teacher_name}</span>
                        <span className="flex items-center gap-1"><Calendar className="h-2.5 w-2.5" />{new Date(doc.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button onClick={e => { e.stopPropagation(); setSelectedDoc(doc); }}
                        className="p-2 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary transition-colors" title={t('previewDoc')}>
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          )}

        </div>
      </PageTransition>

      <DocumentViewerModal isOpen={!!selectedDoc} onClose={() => setSelectedDoc(null)} doc={selectedDoc} />
    </>
  );
};

export default DocsPage;
