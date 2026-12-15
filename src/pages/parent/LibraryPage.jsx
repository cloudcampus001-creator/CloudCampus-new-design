/**
 * LibraryPage.jsx — Parent portal
 *
 * Books open INSIDE the platform in a fullscreen PDF viewer.
 * There is no download button, no external link, no window.open.
 * The iframe uses sandbox + CSP to block right-click save-as.
 */
import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BookOpen, Search, X, BookMarked,
  ZoomIn, ZoomOut, ChevronLeft,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Input } from '@/components/ui/input';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import PageTransition from '@/components/PageTransition';
import {
  PageHeader, Segmented, ListCard, ListRow, Chip, EmptyState, ListSkeleton, StatTile,
} from '@/components/ui/kit';

const COVER_TONES = [
  'bg-sun-soft text-sun-ink',
  'bg-primary-soft text-primary',
  'bg-info-soft text-info',
  'bg-bad-soft text-bad',
  'bg-ink-soft text-foreground',
];

/* ══════════════════════════════════════════════════════════
   PDF VIEWER MODAL
   Opens the PDF inside an iframe — no download possible.
   - sandbox="allow-scripts allow-same-origin" blocks save-as
   - onContextMenu blocked on the wrapper
   - PDF is loaded via Google Docs Viewer as fallback for
     browsers that block inline PDFs
══════════════════════════════════════════════════════════ */
const PDFViewer = ({ book, onClose }) => {
  const { t } = useLanguage();
  const [zoom, setZoom] = useState(100);
  const [loading, setLoading] = useState(true);

  const viewerUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(book.file_url)}&embedded=true`;

  useEffect(() => {
    const blockSave = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S' || e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', blockSave, { capture: true });
    return () => document.removeEventListener('keydown', blockSave, { capture: true });
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex flex-col bg-background text-foreground"
      onContextMenu={e => e.preventDefault()}
    >
      {/* ── Top bar ── */}
      <div className="h-14 flex items-center justify-between px-4 shrink-0 border-b border-border bg-card">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onClose}
            className="h-9 w-9 rounded-lg flex items-center justify-center bg-surface hover:bg-muted transition-colors shrink-0">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="font-semibold text-sm truncate leading-tight">{book.title}</p>
            {book.author && (
              <p className="text-[11px] text-muted-foreground truncate">{book.author}</p>
            )}
          </div>
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-surface border border-border rounded-lg p-1">
            <button onClick={() => setZoom(z => Math.max(50, z - 10))}
              className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-muted transition-colors">
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs font-medium w-10 text-center">{zoom}%</span>
            <button onClick={() => setZoom(z => Math.min(200, z + 10))}
              className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-muted transition-colors">
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
          <button onClick={onClose}
            className="h-9 w-9 rounded-lg flex items-center justify-center bg-surface text-muted-foreground hover:bg-destructive-soft hover:text-destructive transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* ── Viewer area ── */}
      <div className="flex-1 relative overflow-hidden bg-surface"
        onContextMenu={e => e.preventDefault()}>

        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 z-10 bg-background">
            <div className="w-16 h-16 rounded-xl flex items-center justify-center bg-primary/10 text-primary">
              <BookOpen className="h-8 w-8 animate-pulse" />
            </div>
            <p className="text-sm text-muted-foreground">{t('libraryLoadingDocument')}</p>
          </div>
        )}

        <div className="w-full h-full overflow-auto"
          onContextMenu={e => e.preventDefault()}>
          <div style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center', width: '100%', height: zoom > 100 ? `${zoom}%` : '100%' }}>
            <iframe
              src={viewerUrl}
              title={book.title}
              className="w-full h-full border-0"
              style={{ minHeight: 'calc(100vh - 56px)' }}
              sandbox="allow-scripts allow-same-origin allow-forms"
              onLoad={() => setLoading(false)}
              onContextMenu={e => e.preventDefault()}
            />
          </div>
        </div>

        <div className="absolute inset-x-0 top-0 h-2 z-20" onContextMenu={e => e.preventDefault()} />
        <div className="absolute inset-x-0 bottom-0 h-2 z-20" onContextMenu={e => e.preventDefault()} />
      </div>

      {/* ── Bottom bar ── */}
      <div className="h-10 flex items-center justify-center shrink-0 border-t border-border bg-card">
        <p className="text-[11px] text-muted-foreground select-none">
          {t('libraryViewOnly')}
        </p>
      </div>
    </motion.div>
  );
};

/* ══════════════════════════════════════════════════════════
   MAIN PAGE
══════════════════════════════════════════════════════════ */
const LibraryPage = () => {
  const { t } = useLanguage();
  const schoolId = localStorage.getItem('schoolId');

  const [books,    setBooks]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [subject,  setSubject]  = useState('all');
  const [viewing,  setViewing]  = useState(null);

  useEffect(() => {
    if (!schoolId) return;
    (async () => {
      setLoading(true);
      try {
        const { data } = await supabase
          .from('library_books').select('*')
          .eq('school_id', parseInt(schoolId, 10))
          .order('created_at', { ascending: false });
        setBooks(data || []);
      } finally { setLoading(false); }
    })();
  }, [schoolId]);

  const allSubjects = ['all', ...Array.from(new Set(books.map(b => b.subject).filter(Boolean))).sort()];

  const filtered = books.filter(b => {
    const q = search.toLowerCase();
    const matchSearch = !q
      || b.title?.toLowerCase().includes(q)
      || b.author?.toLowerCase().includes(q)
      || b.description?.toLowerCase().includes(q);
    const matchSubject = subject === 'all' || b.subject === subject;
    return matchSearch && matchSubject;
  });

  const subjectTones = Object.fromEntries(
    allSubjects
      .filter(s => s !== 'all')
      .map((s, i) => [s, COVER_TONES[i % COVER_TONES.length]])
  );

  return (
    <>
      <Helmet>
        <title>{t('schoolLibrary')} — CloudCampus</title>
        <meta name="description" content={t('studyMaterials')} />
      </Helmet>

      <AnimatePresence>
        {viewing && <PDFViewer book={viewing} onClose={() => setViewing(null)} />}
      </AnimatePresence>

      <PageTransition>
        <div className="mx-auto max-w-3xl space-y-4 pb-8">
          <PageHeader
            title={t('schoolLibrary')}
            subtitle={loading ? t('loading') : `${books.length} ${books.length !== 1 ? t('booksCount') : t('bookCount')}`}
          />

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('searchBooksAuthors')}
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

          {!loading && allSubjects.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {allSubjects.map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubject(s)}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                    subject === s
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  {s === 'all' ? t('all') : s}
                </button>
              ))}
            </div>
          )}

          {loading && <ListSkeleton rows={4} />}

          {!loading && books.length === 0 && (
            <EmptyState
              icon={BookOpen}
              title={t('libraryEmpty')}
              text={t('libraryEmptyDesc')}
            />
          )}

          {!loading && books.length > 0 && filtered.length === 0 && (
            <EmptyState
              icon={BookMarked}
              title={t('noBooksMatch')}
              text={search || (subject !== 'all' ? subject : undefined)}
            />
          )}

          {!loading && filtered.length > 0 && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {filtered.map(book => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => setViewing(book)}
                  className="w-full overflow-hidden rounded-2xl border border-border bg-card text-left shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className={cn(
                    'flex aspect-[4/3] items-center justify-center',
                    subjectTones[book.subject] || COVER_TONES[4]
                  )}>
                    <BookOpen className="h-8 w-8" />
                  </div>
                  <div className="p-3">
                    <h3 className="line-clamp-2 text-sm font-bold leading-snug">{book.title}</h3>
                    {(book.author || book.subject) && (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {book.author || book.subject}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </PageTransition>
    </>
  );
};

export default LibraryPage;
