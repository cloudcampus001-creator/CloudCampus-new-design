/**
 * RoleSelectionPage.jsx
 * Compact role list. All roles are visible at a glance on small screens.
 */
import React from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  User, GraduationCap, Shield, Key, ArrowLeft,
  Cloud, UserCheck, ChevronRight,
} from 'lucide-react';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeToggle } from '@/components/ThemeToggle';

const stagger = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05, delayChildren: 0.1 } },
};
const rowVariant = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' } },
};

const RoleSelectionPage = () => {
  const { schoolId } = useParams();
  const navigate     = useNavigate();
  const { t }        = useLanguage();

  const roles = [
    {
      id: 'parent', titleKey: 'role_parent', descKey: 'roleDesc_parent',
      icon: User,
      path: `/login/parent/${schoolId}`,
    },
    {
      id: 'teacher', titleKey: 'role_teacher', descKey: 'roleDesc_teacher',
      icon: GraduationCap,
      path: `/login/teacher/${schoolId}`,
    },
    {
      id: 'discipline', titleKey: 'role_discipline', descKey: 'roleDesc_discipline',
      icon: Shield,
      path: `/login/discipline/${schoolId}`,
    },
    {
      id: 'vice_principal', titleKey: 'role_vp', descKey: 'roleDesc_vp',
      icon: UserCheck,
      path: `/login/vice-principal/${schoolId}`,
    },
    {
      id: 'admin', titleKey: 'role_admin', descKey: 'roleDesc_admin',
      icon: Key,
      path: `/login/administrator/${schoolId}`,
    },
  ];

  return (
    <>
      <Helmet>
        <title>{t('whoAreYou')} · CloudCampus</title>
        <meta name="description" content={t('selectYourRole')} />
      </Helmet>

      <div className="min-h-screen min-h-dvh bg-background font-sans">
        <header className="flex items-center justify-between px-4 py-3">
          <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-2 cursor-pointer" onClick={() => navigate('/')}>
            <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
              <Cloud className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-black text-base tracking-tight">
              Cloud<span className="text-primary">Campus</span>
            </span>
          </motion.div>
          <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </motion.div>
        </header>

        <div className="max-w-3xl mx-auto px-4 py-4 space-y-4">
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
            className="text-center space-y-2">
            <button onClick={() => navigate(`/select-school`)}
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors group">
              <ArrowLeft className="h-4 w-4 group-hover:-translate-x-0.5 transition-transform" />
              {t('backToSchools')}
            </button>
            <h1 className="text-2xl font-black tracking-tight">{t('whoAreYou')}</h1>
            <p className="text-muted-foreground text-sm max-w-md mx-auto">{t('selectYourRole')}</p>
          </motion.div>

          <motion.div variants={stagger} initial="hidden" animate="visible"
            className="w-full max-w-md mx-auto space-y-2">
            {roles.map((role) => {
              const Icon = role.icon;
              return (
                <motion.div key={role.id} variants={rowVariant}>
                  <Link
                    to={role.path}
                    className="group flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-2 transition-all hover:bg-muted active:scale-[0.99]"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{t(role.titleKey)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t(role.descKey)}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </div>
    </>
  );
};

export default RoleSelectionPage;
