import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Cloud,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { SchoolSettings } from '../types';
import { useFirebase } from '../contexts/FirebaseContext';
import { CloudDatabaseHub, CloudHubSection } from './CloudDatabaseHub';

interface CloudPortalProps {
  settings: SchoolSettings | null;
  darkMode: boolean;
  onToggleDark: () => void;
  onOpenSchoolSignIn?: () => void;
  externalTabRequest?: { tab: string; searchTerm?: string; nonce: number } | null;
}

export const CloudPortal: React.FC<CloudPortalProps> = ({
  settings,
  darkMode,
  onToggleDark,
  onOpenSchoolSignIn,
  externalTabRequest,
}) => {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    authBusy,
    authError,
    signOutGoogle,
    retryProfileSync,
    clearAuthError,
  } = useFirebase();
  const [section, setSection] = useState<CloudHubSection>('students');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!externalTabRequest) return;
    const raw = String(externalTabRequest.tab || '').trim();
    const clean = raw.replace(/^cloud:/i, '').replace(/^guest:/i, '');
    if (clean === 'school-login' || clean === 'login') {
      onOpenSchoolSignIn?.();
      return;
    }
    if (clean === 'students' || clean === 'fees' || clean === 'notices' || clean === 'records') {
      setSection(clean);
      setSidebarOpen(false);
    }
  }, [externalTabRequest, onOpenSchoolSignIn]);

  const schoolName = settings?.schoolName || 'Macro Vision Academy Burhanpur';
  const logoUrl = settings?.logoUrl || '/assets/mva_25years_logo.png';

  const navItems: Array<{ id: CloudHubSection; label: string; icon: React.ReactNode }> = [
    { id: 'students', label: 'Cloud Students DB', icon: <Users className="w-4 h-4" /> },
    { id: 'fees', label: 'Cloud Fee Ledger', icon: <Wallet className="w-4 h-4" /> },
    { id: 'notices', label: 'Cloud Notices', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'records', label: 'Profile & Cloud Notes', icon: <Lock className="w-4 h-4" /> },
  ];

  const renderSidebar = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 h-16 flex items-center gap-3 border-b border-slate-200/80 dark:border-blue-400/20 shrink-0">
        <div className="rounded-lg bg-white px-1.5 py-1 shadow-sm shrink-0">
          <img
            src={logoUrl}
            alt={schoolName}
            referrerPolicy="no-referrer"
            className="h-7 w-auto object-contain"
          />
        </div>
        <div className="min-w-0">
          <div className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
            MVA Burhanpur
          </div>
          <div className="text-[11px] text-slate-500 dark:text-blue-200/80 truncate">
            {isAdmin ? 'Cloud Admin Console' : 'Cloud Member Workspace'}
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const active = item.id === section;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <span className="shrink-0">{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
        <div className="rounded-xl bg-slate-100 dark:bg-slate-900 p-3">
          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {userProfile?.displayName || firebaseUser?.displayName || 'Google User'}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
            {firebaseUser?.email}
          </div>
        </div>
        {onOpenSchoolSignIn && (
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              onOpenSchoolSignIn();
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>School ID Sign In</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void signOutGoogle()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-950/30 dark:hover:text-rose-300 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-transparent text-slate-900 dark:text-slate-100">
      <aside className="hidden lg:block w-64 shrink-0 bg-white/85 dark:bg-[#051238]/76 backdrop-blur-xl border-r border-slate-200/80 dark:border-blue-400/25 sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-950/60 backdrop-blur-xs flex">
          <aside className="w-64 bg-white/95 dark:bg-[#051238]/92 backdrop-blur-xl h-full border-r border-slate-200 dark:border-blue-400/25 relative">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute right-3 top-4 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebar()}
          </aside>
          <div className="flex-1" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/85 dark:bg-[#051238]/76 backdrop-blur-xl border-b border-slate-200/80 dark:border-blue-400/25 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
              <Cloud className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400 shrink-0" />
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
                {schoolName}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 hidden sm:inline shrink-0" />
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {navItems.find((i) => i.id === section)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenSchoolSignIn && (
              <button
                type="button"
                onClick={onOpenSchoolSignIn}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
                <span>School ID Sign In</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-5">
          {authError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-3">
              <span className="flex-1 min-w-[200px]">{authError}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void retryProfileSync()}
                  className="px-3 py-1 rounded-lg bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950 font-semibold disabled:opacity-60"
                >
                  Retry Sync
                </button>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-800 font-semibold"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
          <CloudDatabaseHub settings={settings} initialSection={section} />
        </main>
      </div>
    </div>
  );
};
