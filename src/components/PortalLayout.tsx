import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  Bell,
  ChevronRight,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { AuthUser, NotificationItem, SchoolSettings } from '../types';
import { apiFetch } from '../lib/api';
import { setCachedPrintSettings } from '../lib/printDocuments';

export interface NavTab {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface PortalLayoutProps {
  user: AuthUser;
  settings: SchoolSettings | null;
  tabs: NavTab[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  onGlobalSearchPick?: (type: 'student' | 'teacher' | 'notice', payload: any) => void;
  previewMode?: boolean;
  previewBanner?: React.ReactNode;
  children: React.ReactNode;
}

export const PortalLayout: React.FC<PortalLayoutProps> = ({
  user,
  settings,
  tabs,
  activeTab,
  onSelectTab,
  onLogout,
  darkMode,
  onToggleDark,
  onGlobalSearchPick,
  previewMode = false,
  previewBanner,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    students: any[];
    teachers: any[];
    notices: any[];
  } | null>(null);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdErr, setPwdErr] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdCleared, setPwdCleared] = useState(false);

  const schoolName = settings?.schoolName || 'Macro Vision Academy Burhanpur';
  const logoUrl = settings?.logoUrl || '/assets/mva_25years_logo.png';
  const currentTabLabel = tabs.find((t) => t.id === activeTab)?.label || 'Overview';

  useEffect(() => {
    setCachedPrintSettings(settings);
  }, [settings]);

  const handleSelfPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr('');
    setPwdSuccess('');
    setPwdBusy(true);
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwdErr(d.error || 'Could not update password.');
        return;
      }
      setPwdSuccess('Your portal password has been updated.');
      setPwdCleared(true);
      setCurrentPassword('');
      setNewPassword('');
      setTimeout(() => {
        setPwdModalOpen(false);
        setPwdSuccess('');
      }, 1400);
    } finally {
      setPwdBusy(false);
    }
  };

  const loadNotifications = async () => {
    try {
      const res = await apiFetch('/api/notifications');
      if (res.ok) setNotifications(await res.json());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [user.id]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/search?q=${encodeURIComponent(searchQuery.trim())}`);
        if (res.ok) setSearchResults(await res.json());
      } catch {
        // ignore
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markRead = async (id: number, targetTab?: string) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    if (targetTab) {
      onSelectTab(targetTab);
      setNotifOpen(false);
    }
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const roleSubtitle = previewMode
    ? 'Student Portal · Teacher Access'
    : user.role === 'ADMIN'
      ? 'Administration Console'
      : user.role === 'WING_HEAD'
        ? `${user.wingName || 'Campus Wing'} · ${user.designation || 'Wing Head'}`
        : user.role === 'ENROLLMENT_STAFF'
          ? 'Student Enrollment Staff'
          : user.role === 'FEE_STAFF'
            ? 'Fees Management Staff'
            : user.role === 'TEACHER'
              ? `Faculty · ${user.assignedClassName || 'Class Teacher'}`
              : 'Student & Family Portal';

  const renderSidebarContent = () => (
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
            {roleSubtitle}
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {tabs.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onSelectTab(tab.id);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <span className="shrink-0">{tab.icon}</span>
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
        <div className="rounded-xl bg-slate-100 dark:bg-slate-900 p-3">
          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {user.fullName}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
            {user.username} · {user.role}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setPwdErr('');
            setPwdSuccess('');
            setPwdModalOpen(true);
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          style={previewMode ? { display: 'none' } : undefined}
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>Change Password</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-950/30 dark:hover:text-rose-300 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{previewMode ? 'Exit Student Portal' : 'Sign Out'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-transparent text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white/85 dark:bg-[#051238]/76 backdrop-blur-xl border-r border-slate-200/80 dark:border-blue-400/25 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 lg:hidden bg-slate-950/60 backdrop-blur-xs flex"
          >
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-64 bg-white/95 dark:bg-[#051238]/92 backdrop-blur-xl h-full border-r border-slate-200 dark:border-blue-400/25 relative"
            >
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation"
                className="absolute right-3 top-4 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
              {renderSidebarContent()}
            </motion.aside>
            <div className="flex-1" onClick={() => setSidebarOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="sticky top-0 z-30 h-16 bg-white/85 dark:bg-[#051238]/76 backdrop-blur-xl border-b border-slate-200/80 dark:border-blue-400/25 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-blue-400/30"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
                {schoolName}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 hidden sm:inline shrink-0" />
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {currentTabLabel}
              </span>
            </div>
          </div>

          {/* Global 15,000-Record Search */}
          <div className="relative flex-1 max-w-md hidden md:block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search students, faculty, notices..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-8 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults(null);
                }}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {searchResults && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-xl p-2 z-40 max-h-80 overflow-y-auto space-y-2">
                {searchResults.students.length === 0 &&
                searchResults.teachers.length === 0 &&
                searchResults.notices.length === 0 ? (
                  <div className="text-xs text-slate-500 p-3 text-center">No matching records found.</div>
                ) : (
                  <>
                    {searchResults.students.length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400 px-2 py-1">Students</div>
                        {searchResults.students.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setSearchResults(null);
                              onGlobalSearchPick?.('student', st);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex items-center justify-between gap-2"
                          >
                            <span className="font-medium truncate">{st.fullName}</span>
                            <span className="font-mono text-[11px] text-slate-500 shrink-0">
                              {st.schoolId} · {st.className}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.teachers.length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400 px-2 py-1">Faculty</div>
                        {searchResults.teachers.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setSearchResults(null);
                              onGlobalSearchPick?.('teacher', t);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex items-center justify-between gap-2"
                          >
                            <span className="font-medium">{t.fullName}</span>
                            <span className="font-mono text-[11px] text-slate-500">{t.username}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.notices.length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400 px-2 py-1">Notices</div>
                        {searchResults.notices.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setSearchResults(null);
                              onGlobalSearchPick?.('notice', n);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs truncate"
                          >
                            {n.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Notifications"
              className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-600 text-white text-[10px] font-mono flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-xl p-3 z-50">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-bold">Notifications ({unreadCount} Unread)</span>
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 mt-1">
                  {notifications.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">All caught up.</div>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="py-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className={`text-xs font-semibold ${n.isRead ? 'text-slate-500' : 'text-slate-900 dark:text-white'}`}>
                            {n.title}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {n.body}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => markRead(n.id, n.targetTab)}
                          className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 shrink-0 hover:underline"
                        >
                          Open
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Animated Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {previewBanner}
          {!previewMode && user.mustChangePassword && !pwdCleared && (
            <div className="mb-5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Password Update Recommended:</strong> Your administrator marked your temporary password for a personal update.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPwdModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold shrink-0"
              >
                Update Password Now
              </button>
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {pwdModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Change My Portal Password</h3>
              </div>
              <button
                type="button"
                onClick={() => setPwdModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSelfPasswordChange} className="space-y-3">
              {pwdErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {pwdErr}
                </div>
              )}
              {pwdSuccess && (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  {pwdSuccess}
                </div>
              )}
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Current Password *</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">New Password (min 6 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwdModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwdBusy}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {pwdBusy ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
