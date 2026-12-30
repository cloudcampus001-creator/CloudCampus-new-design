import React from 'react';
import { myKey } from '@/lib/avatars';
import UserAvatar from '@/components/UserAvatar';
import FloatingNav from '@/components/nav/FloatingNav';
import { NavLink } from 'react-router-dom';
import { Bell, Cloud, LogOut } from 'lucide-react';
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
      <UserAvatar userKey={myKey()} name={user.name} fallbackClassName="" className="h-full w-full rounded-xl" />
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
                <UserAvatar userKey={myKey()} name={user.name} fallbackClassName="" className="h-full w-full rounded-xl" />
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

          <main className="flex-1 pb-28 lg:pb-0">
            <div className="mx-auto w-full max-w-6xl px-4 py-4 lg:px-7 lg:py-6">
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* Mobile bottom nav */}
      <FloatingNav className="lg:hidden" items={navItems} />
    </div>
  );
};

export default AppShell;
