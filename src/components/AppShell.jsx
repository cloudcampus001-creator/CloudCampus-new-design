import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Bell, Cloud, LogOut, MoreHorizontal, X } from 'lucide-react';
import { LogoDropdown } from '@/components/LogoDropdown';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

const getInitials = (name = '') =>
  name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) || '?';

const AppShell = ({
  navItems = [],
  user = {},
  unreadCount = 0,
  onNotificationsClick,
  onProfileClick,
  onSignOut,
  schoolName = '',
  children,
}) => {
  const { t } = useLanguage();
  const [moreOpen, setMoreOpen] = useState(false);

  const hasExtras = navItems.length > 5;
  const visibleItems = hasExtras ? navItems.slice(0, 4) : navItems.slice(0, 5);
  const extraItems = hasExtras ? navItems.slice(4) : [];
  const initials = getInitials(user.name);

  const bellButton = (
    <button
      type="button"
      onClick={onNotificationsClick}
      aria-label={t('notifications')}
      className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-muted"
    >
      <Bell className="h-5 w-5" />
      {unreadCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground">
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </button>
  );

  const avatarButton = (
    <button
      type="button"
      onClick={onProfileClick}
      aria-label={t('profile')}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-sm font-bold text-accent-foreground transition-opacity hover:opacity-90"
    >
      {initials}
    </button>
  );

  return (
    <div className="min-h-dvh bg-background font-sans text-foreground">
      <div className="lg:flex">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col gap-5 bg-sidebar px-3.5 py-5 text-sidebar-foreground lg:flex">
          <div className="px-2">
            <LogoDropdown>
              <div className="flex items-center gap-2.5 text-lg font-bold">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary text-primary-foreground">
                  <Cloud className="h-4 w-4" />
                </span>
                <span>CloudCampus</span>
              </div>
            </LogoDropdown>
          </div>

          {schoolName && (
            <div className="mx-1 truncate rounded-xl bg-sidebar-accent px-3 py-2.5 text-sm text-sidebar-muted">
              {schoolName}
            </div>
          )}

          <nav className="flex flex-col gap-1">
            {navItems.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground'
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-auto space-y-3">
            <div className="flex items-center gap-2 px-1">
              <ThemeToggle />
              <LanguageSwitcher />
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-sidebar-accent p-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-sm font-bold text-accent-foreground">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{user.name}</p>
                <p className="truncate text-xs text-sidebar-muted">{user.roleLabel}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label={t('logout')}
                className="shrink-0 rounded-lg p-2 text-sidebar-muted transition-colors hover:bg-sidebar hover:text-sidebar-foreground"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>

        <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
          {/* Desktop top bar */}
          <header className="sticky top-0 z-30 hidden h-16 items-center justify-end gap-2 border-b border-border bg-background/95 px-7 backdrop-blur lg:flex">
            {bellButton}
            {avatarButton}
          </header>

          {/* Mobile top bar */}
          <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-4 backdrop-blur lg:hidden">
            <LogoDropdown>
              <div className="flex items-center gap-2 text-base font-bold">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary text-primary-foreground">
                  <Cloud className="h-4 w-4" />
                </span>
                <span>CloudCampus</span>
              </div>
            </LogoDropdown>
            <div className="flex-1" />
            <LanguageSwitcher />
            <ThemeToggle />
            {bellButton}
            {avatarButton}
          </header>

          <main className="flex-1 pb-24 lg:pb-0">
            <div className="mx-auto w-full max-w-6xl px-4 py-4 lg:px-7 lg:py-6">
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* Mobile bottom nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 flex border-t border-border bg-card px-1.5 pt-1.5 lg:hidden"
        style={{ paddingBottom: 'calc(0.375rem + env(safe-area-inset-bottom))' }}
      >
        {visibleItems.map(item => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.end} className="min-w-0 flex-1">
              {({ isActive }) => (
                <div className={cn(
                  'flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold',
                  isActive ? 'text-primary' : 'text-muted-foreground'
                )}>
                  <span className={cn('rounded-full px-4 py-0.5 transition-colors', isActive && 'bg-primary-soft')}>
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="w-full truncate text-center">{item.label}</span>
                </div>
              )}
            </NavLink>
          );
        })}
        {hasExtras && (
          <button type="button" onClick={() => setMoreOpen(true)} className="min-w-0 flex-1">
            <div className={cn(
              'flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold',
              moreOpen ? 'text-primary' : 'text-muted-foreground'
            )}>
              <span className={cn('rounded-full px-4 py-0.5 transition-colors', moreOpen && 'bg-primary-soft')}>
                <MoreHorizontal className="h-[18px] w-[18px]" />
              </span>
              <span className="w-full truncate text-center">{t('appShellMore')}</span>
            </div>
          </button>
        )}
      </nav>

      {/* More sheet */}
      {hasExtras && moreOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button
            type="button"
            aria-label={t('close')}
            onClick={() => setMoreOpen(false)}
            className="absolute inset-0 bg-black/40"
          />
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-2xl border border-border bg-card p-3"
            style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-sm font-semibold">{t('appShellMore')}</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label={t('close')}
                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-1">
              {extraItems.map(item => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) => cn(
                      'flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-foreground hover:bg-muted'
                    )}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AppShell;
