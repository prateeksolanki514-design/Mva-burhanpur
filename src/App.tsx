/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AuthUser, SchoolSettings } from './types';
import { LandingPage } from './components/LandingPage';
import { AdminPortal } from './components/AdminPortal';
import { TeacherPortal } from './components/TeacherPortal';
import { EnrollmentStaffPortal } from './components/EnrollmentStaffPortal';
import { FeeStaffPortal } from './components/FeeStaffPortal';
import { WingHeadPortal } from './components/WingHeadPortal';
import { FamilyPortal } from './components/FamilyPortal';
import { CloudPortal } from './components/CloudPortal';
import { CosmicCampusBackdrop } from './components/CosmicCampusBackdrop';
import { VoiceAssistant } from './components/VoiceAssistant';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirebaseProvider, useFirebase } from './contexts/FirebaseContext';
import {
  apiFetch,
  clearAuthToken,
  safeReadJson,
  safeStorageGet,
  safeStorageSet,
} from './lib/api';

function AppShell() {
  const { firebaseUser, authReady } = useFirebase();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [bootLoading, setBootLoading] = useState(true);
  const [cloudViewDismissed, setCloudViewDismissed] = useState(false);
  const [initialAdminTab, setInitialAdminTab] = useState<string | undefined>(undefined);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return safeStorageGet('mva_theme') !== 'light';
  });
  const [externalTabRequest, setExternalTabRequest] = useState<{
    tab: string;
    searchTerm?: string;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (firebaseUser) {
      setCloudViewDismissed(false);
    }
  }, [firebaseUser?.uid]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      safeStorageSet('mva_theme', 'dark');
    } else {
      root.classList.remove('dark');
      safeStorageSet('mva_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    Promise.all([
      apiFetch('/api/school/settings')
        .then(async (r) => {
          const parsed = await safeReadJson<SchoolSettings>(r);
          return parsed.ok && parsed.data && typeof parsed.data.schoolName === 'string' ? parsed.data : null;
        })
        .catch(() => null),
      apiFetch('/api/auth/me')
        .then(async (r) => {
          if (r.status === 401 || r.status === 403) {
            clearAuthToken();
            return null;
          }
          const parsed = await safeReadJson<{ user?: AuthUser }>(r);
          return parsed.ok ? parsed.data : null;
        })
        .catch(() => null),
    ])
      .then(([s, me]) => {
        if (s) setSettings(s);
        if (me?.user) setUser(me.user);
      })
      .finally(() => setBootLoading(false));
  }, []);

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore offline logout
    } finally {
      clearAuthToken();
      setInitialAdminTab(undefined);
      setUser(null);
    }
  };

  if (bootLoading || !authReady) {
    return (
      <div className="relative min-h-screen">
        <CosmicCampusBackdrop darkMode={darkMode} />
        <div className="relative z-10 min-h-screen flex items-center justify-center text-slate-700 dark:text-blue-100 text-sm font-medium">
          Loading Macro Vision Academy Burhanpur...
        </div>
      </div>
    );
  }

  const inCloudWorkspace = !user && Boolean(firebaseUser) && !cloudViewDismissed;

  return (
    <div className="relative min-h-screen">
      <CosmicCampusBackdrop darkMode={darkMode} />
      <div className="relative z-10 min-h-screen">
        {inCloudWorkspace ? (
          <CloudPortal
            settings={settings}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            onOpenSchoolSignIn={() => setCloudViewDismissed(true)}
            externalTabRequest={externalTabRequest}
          />
        ) : !user ? (
          <LandingPage
            settings={settings}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            onLoginSuccess={(u) => setUser(u)}
            onAdminRouteIntent={(tab) => setInitialAdminTab(tab)}
            onOpenCloudWorkspace={firebaseUser ? () => setCloudViewDismissed(false) : undefined}
            cloudUserEmail={firebaseUser?.email ?? undefined}
            externalTabRequest={externalTabRequest}
          />
        ) : user.role === 'ADMIN' ? (
          <AdminPortal
            user={user}
            settings={settings}
            onSettingsUpdated={setSettings}
            onLogout={handleLogout}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            externalTabRequest={externalTabRequest}
            initialTab={initialAdminTab}
          />
        ) : user.role === 'ENROLLMENT_STAFF' ? (
          <EnrollmentStaffPortal
            user={user}
            settings={settings}
            onLogout={handleLogout}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            externalTabRequest={externalTabRequest}
          />
        ) : user.role === 'FEE_STAFF' ? (
          <FeeStaffPortal
            user={user}
            settings={settings}
            onLogout={handleLogout}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            externalTabRequest={externalTabRequest}
          />
        ) : user.role === 'WING_HEAD' ? (
          <WingHeadPortal
            user={user}
            settings={settings}
            onLogout={handleLogout}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            externalTabRequest={externalTabRequest}
          />
        ) : user.role === 'TEACHER' ? (
          <TeacherPortal
            user={user}
            settings={settings}
            onLogout={handleLogout}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            externalTabRequest={externalTabRequest}
          />
        ) : (
          <FamilyPortal
            user={user}
            settings={settings}
            onLogout={handleLogout}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            externalTabRequest={externalTabRequest}
          />
        )}

        <VoiceAssistant
          user={user}
          workspaceMode={inCloudWorkspace ? 'CLOUD' : user ? 'PORTAL' : 'GUEST'}
          onNavigateTab={(tab, searchTerm) => {
            if (inCloudWorkspace && (tab === 'cloud:school-login' || tab === 'guest:login' || tab === 'login')) {
              setCloudViewDismissed(true);
            }
            setExternalTabRequest({ tab, searchTerm, nonce: Date.now() });
          }}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <AppShell />
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
