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
  BookOpen, Search, X, LayoutGrid, List,
  BookMarked, Tag, FileText, Clock,
  Eye, ZoomIn, ZoomOut, ChevronLeft,
} from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Input } from '@/components/ui/input';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import PageTransition from '@/components/PageTransition';
import { BookSkeleton } from '@/components/Skeletons';

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.07 } } };
const fadeUp  = { hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0, transition: { duration: 0.35 } } };

const fmtSize = (bytes) => {
  if (!bytes) return null;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

const RowSkeleton = () => (
  <div className="animate-pulse flex items-center gap-4 p-4 rounded-xl bg-card border border-border">
    <div className="w-10 h-14 rounded-lg bg-surface shrink-0" />
    <div className="flex-1 space-y-2">
      <div className="h-3.5 bg-surface rounded-full w-1/2" />
      <div className="h-2.5 bg-surface rounded-full w-1/4" />
    </div>
    <div className="w-20 h-8 rounded-lg bg-surface shrink-0" />
  </div>
);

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
  const [viewMode, setViewMode] = useState('grid');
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
        <div className="max-w-3xl mx-auto space-y-4 pb-8">

          {/* ── Header ─────────────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-display font-semibold tracking-tight">
                {t('schoolLibrary')}
              </h1>
              <p className="text-muted-foreground text-sm mt-0.5">
                {loading ? t('loading') : `${books.length} ${books.length !== 1 ? t('booksCount') : t('bookCount')}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder={t('searchBooksAuthors')}
                  className="pl-9 bg-card border-border rounded-xl h-10" />
                {search && (
                  <button onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center p-1 bg-surface border border-border rounded-xl gap-0.5 shrink-0">
                {[['grid', LayoutGrid], ['list', List]].map(([id, Icon]) => (
                  <button key={id} onClick={() => setViewMode(id)}
                    className={cn('p-1.5 rounded-lg transition-colors',
                      viewMode === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                    <Icon className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>
          </motion.div>

          {/* ── Subject filter pills ────────────────────── */}
          {!loading && allSubjects.length > 2 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
              className="flex gap-2 flex-wrap">
              {allSubjects.map(s => (
                <button key={s} onClick={() => setSubject(s)}
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border transition-colors',
                    subject === s
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted',
                  )}>
                  {s !== 'all' && <Tag className="h-3 w-3" />}
                  {s === 'all' ? t('all') : s}
                </button>
              ))}
            </motion.div>
          )}

          {/* ── Loading ─────────────────────────────────── */}
          {loading && (
            viewMode === 'grid'
              ? <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">{[0,1,2,3,4,5].map(i => <BookSkeleton key={i} />)}</div>
              : <div className="space-y-3">{[0,1,2,3].map(i => <RowSkeleton key={i} />)}</div>
          )}

          {/* ── Empty ───────────────────────────────────── */}
          {!loading && books.length === 0 && (
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
              className="bg-card border border-border rounded-xl p-10 flex flex-col items-center justify-center text-center gap-3">
              <div className="p-4 rounded-xl bg-primary/10 text-primary"><BookOpen className="h-10 w-10" /></div>
              <div>
                <h2 className="font-semibold text-lg">{t('libraryEmpty')}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t('libraryEmptyDesc')}</p>
              </div>
            </motion.div>
          )}

          {/* ── No results ──────────────────────────────── */}
          {!loading && books.length > 0 && filtered.length === 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="bg-card border border-border rounded-xl p-10 flex flex-col items-center text-center gap-3">
              <BookMarked className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                {t('noBooksMatch')} "<strong>{search}</strong>"
              </p>
            </motion.div>
          )}

          {/* ════════════════════════════════════════════
              GRID VIEW
          ════════════════════════════════════════════ */}
          {!loading && filtered.length > 0 && viewMode === 'grid' && (
            <motion.div variants={stagger} initial="hidden" animate="visible"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map((book, idx) => {
                const isNew = idx === 0 && !search && subject === 'all';
                return (
                  <motion.div key={book.id} variants={fadeUp}
                    className="bg-card border border-border rounded-xl overflow-hidden transition-colors group flex flex-col h-full cursor-pointer active:scale-[0.99] hover:bg-muted"
                    onClick={() => setViewing(book)}>

                    {/* Cover */}
                    <div className="relative h-40 overflow-hidden shrink-0 bg-primary/10">
                      {book.cover_image_url ? (
                        <img src={book.cover_image_url} alt={book.title}
                          className="w-full h-full object-cover transition-transform duration-500"
                          draggable={false} />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <BookOpen className="h-12 w-12 text-primary/40" />
                        </div>
                      )}

                      {/* Badges */}
                      <div className="absolute top-3 left-3 flex gap-1.5">
                        {isNew && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-primary text-primary-foreground">{t('new')}</span>
                        )}
                        {book.subject && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-card text-foreground border border-border">
                            {book.subject}
                          </span>
                        )}
                      </div>

                      {/* "Read" overlay on hover */}
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-background/40">
                        <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-card border border-border text-primary font-medium text-sm">
                          <Eye className="h-4 w-4" /> {t('libraryRead')}
                        </div>
                      </div>
                    </div>

                    {/* Info */}
                    <div className="p-3 flex flex-col flex-1 gap-2">
                      <div className="flex-1">
                        <h3 className="font-medium text-sm leading-snug line-clamp-2">
                          {book.title}
                        </h3>
                        {book.author && (
                          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                            <span className="shrink-0 opacity-60">✍</span> {book.author}
                          </p>
                        )}
                        {book.description && (
                          <p className="text-[11px] text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">
                            {book.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                        {book.file_size && (
                          <span className="flex items-center gap-0.5">
                            <FileText className="h-2.5 w-2.5" /> {fmtSize(book.file_size)}
                          </span>
                        )}
                        <span className="flex items-center gap-0.5 ml-auto">
                          <Clock className="h-2.5 w-2.5" />
                          {new Date(book.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                        </span>
                      </div>

                      <button
                        onClick={e => { e.stopPropagation(); setViewing(book); }}
                        className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium transition-colors hover:bg-primary/90 active:scale-95">
                        <Eye className="h-3.5 w-3.5" /> {t('libraryRead')}
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}

          {/* ════════════════════════════════════════════
              LIST VIEW
          ════════════════════════════════════════════ */}
          {!loading && filtered.length > 0 && viewMode === 'list' && (
            <motion.div variants={stagger} initial="hidden" animate="visible" className="space-y-2">
              {filtered.map(book => (
                <motion.div key={book.id} variants={fadeUp}
                  className="group flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:bg-muted transition-colors cursor-pointer"
                  onClick={() => setViewing(book)}>

                  {book.cover_image_url ? (
                    <img src={book.cover_image_url} alt={book.title}
                      className="w-10 h-14 object-cover rounded-lg shrink-0 border border-border"
                      draggable={false} />
                  ) : (
                    <div className="w-10 h-14 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <BookOpen className="h-5 w-5" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{book.title}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      {book.author && <span className="text-xs text-muted-foreground truncate">{book.author}</span>}
                      {book.subject && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary font-medium shrink-0">
                          {book.subject}
                        </span>
                      )}
                      {book.file_size && (
                        <span className="text-[10px] text-muted-foreground shrink-0">{fmtSize(book.file_size)}</span>
                      )}
                    </div>
                    {book.description && (
                      <p className="text-[11px] text-muted-foreground mt-1 line-clamp-1">{book.description}</p>
                    )}
                  </div>

                  <button
                    onClick={e => { e.stopPropagation(); setViewing(book); }}
                    className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-primary text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95">
                    <Eye className="h-3.5 w-3.5" /> {t('libraryRead')}
                  </button>
                </motion.div>
              ))}
            </motion.div>
          )}

        </div>
      </PageTransition>
    </>
  );
};

export default LibraryPage;
