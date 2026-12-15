/**
 * RoleSelectionPage.jsx
 * Role picker with an ink brand panel on desktop and a compact role list.
 */
import React from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  User, BookOpen, Scale, Users, Shield, ArrowLeft, ChevronRight,
} from 'lucide-react';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeToggle } from '@/components/ThemeToggle';
import { TONES } from '@/components/ui/kit';
import { cn } from '@/lib/utils';

const RoleSelectionPage = () => {
  const { schoolId } = useParams();
  const { t }        = useLanguage();

  const roles = [
    {
      id: 'parent', titleKey: 'role_parent', descKey: 'roleDesc_parent',
      icon: User, tone: 'sun',
      path: `/login/parent/${schoolId}`,
    },
    {
      id: 'teacher', titleKey: 'role_teacher', descKey: 'roleDesc_teacher',
      icon: BookOpen, tone: 'primary',
      path: `/login/teacher/${schoolId}`,
    },
    {
      id: 'discipline', titleKey: 'role_discipline', descKey: 'roleDesc_discipline',
      icon: Scale, tone: 'bad',
      path: `/login/discipline/${schoolId}`,
    },
    {
      id: 'vice_principal', titleKey: 'role_vp', descKey: 'roleDesc_vp',
      icon: Users, tone: 'info',
      path: `/login/vice-principal/${schoolId}`,
    },
    {
      id: 'admin', titleKey: 'role_admin', descKey: 'roleDesc_admin',
      icon: Shield, tone: 'ink',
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
        <div className="grid min-h-screen min-h-dvh lg:grid-cols-[1.1fr_1fr]">
          <aside className="hidden flex-col justify-end gap-3.5 bg-ink p-14 text-white lg:flex">
            <div className="flex items-center gap-2.5 font-display text-[17px] font-bold">
              <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-primary font-display text-base font-bold text-primary-foreground">
                C
              </span>
              CloudCampus
            </div>
            <h1 className="max-w-[14ch] font-display text-[44px] font-bold leading-tight">
              {t('roleBrandTagline')}
            </h1>
            <p className="max-w-[38ch] text-sm text-[#B7C6D4]">
              {t('roleBrandSubtitle')}
            </p>
          </aside>

          <main className="mx-auto flex w-full max-w-[520px] flex-col gap-3.5 p-5 pb-7 lg:justify-center lg:p-10">
            <div className="flex items-center justify-between gap-2">
              <Link
                to="/"
                className="flex items-center gap-2.5 font-display text-[17px] font-bold"
              >
                <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-primary font-display text-base font-bold text-primary-foreground">
                  C
                </span>
                CloudCampus
              </Link>
              <div className="flex items-center gap-2">
                <LanguageSwitcher />
                <ThemeToggle />
              </div>
            </div>

            <Link
              to="/select-school"
              className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              {t('backToSchools')}
            </Link>

            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold tracking-tight lg:text-3xl">
                {t('whoAreYou')}
              </h1>
              <p className="text-sm text-muted-foreground">{t('selectYourRole')}</p>
            </div>

            <div className="grid gap-2.5">
              {roles.map((role) => {
                const Icon = role.icon;
                return (
                  <Link
                    key={role.id}
                    to={role.path}
                    className="flex min-h-[62px] w-full items-center gap-3.5 rounded-[14px] border border-border bg-card px-3.5 py-3 text-left transition-colors duration-fast hover:border-primary active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', (TONES[role.tone] || TONES.primary).tile)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{t(role.titleKey)}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">{t(role.descKey)}</span>
                    </span>
                    <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                );
              })}
            </div>
          </main>
        </div>
      </div>
    </>
  );
};

export default RoleSelectionPage;
