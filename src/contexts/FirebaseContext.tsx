import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
  BLUEPRINT_LIMITS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  clampStr,
} from '../lib/firebase';

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  photoUrl?: string;
  role: 'ADMIN' | 'MEMBER';
  schoolId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CloudUserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  address?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

interface FirebaseContextValue {
  firebaseUser: User | null;
  userProfile: CloudUserProfile | null;
  userPrivateInfo: CloudUserPrivateInfo | null;
  isBootstrappedAdmin: boolean;
  isAdmin: boolean;
  authReady: boolean;
  authBusy: boolean;
  authError: string;
  authErrorCode: string;
  isEmbeddedIframe: boolean;
  currentHostname: string;
  signInWithGoogle: () => Promise<User | null>;
  signInWithGoogleRedirect: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
  retryProfileSync: () => Promise<void>;
  updateMyCloudProfile: (patch: {
    displayName?: string;
    schoolId?: string;
    phone?: string;
    address?: string;
  }) => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function detectEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function getHostname(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname || '';
}

function formatGoogleAuthError(err: any): { code: string; message: string } {
  const code = String(err?.code || '');
  const hostname = getHostname();
  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      message: `Domain "${hostname}" is not authorized in Firebase Auth yet. Add "${hostname}" to Firebase Console → Authentication → Settings → Authorized domains (and your Google OAuth Authorized JavaScript Origins), or sign in using your School ID above.`,
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      code,
      message: detectEmbeddedIframe()
        ? 'Your browser blocked the Google sign-in popup inside this embedded view. Allow popups or open the portal in a new tab to sign in.'
        : 'Browser blocked the Google sign-in popup. Allow popups or try Redirect Sign-In.',
    };
  }
  if (code === 'auth/popup-closed-by-user') {
    return {
      code,
      message:
        'Google sign-in popup was closed before completing. If your browser blocks third-party popups, try opening in a new tab or using Redirect Sign-In.',
    };
  }
  if (code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: 'Another sign-in window is already active. Please click Continue with Google once more.',
    };
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return {
      code,
      message:
        'This embedded frame does not support inline popup authentication. Open the portal in a new browser tab to complete Google sign-in.',
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      code,
      message: 'Network error reaching Firebase Authentication. Check your internet connection and try again.',
    };
  }
  return {
    code: code || 'auth/unknown',
    message: err?.message || 'Google sign-in failed.',
  };
}

function formatSyncError(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed === 'object' && parsed.error) {
        return `Cloud Firestore sync failed (${parsed.operationType || 'write'} on ${parsed.path || 'profile'}): ${parsed.error}`;
      }
    } catch {
      // plain Error message
    }
    return err.message;
  }
  return 'Unable to sync cloud profile.';
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<CloudUserProfile | null>(null);
  const [userPrivateInfo, setUserPrivateInfo] = useState<CloudUserPrivateInfo | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authErrorCode, setAuthErrorCode] = useState('');

  const isEmbeddedIframe = detectEmbeddedIframe();
  const currentHostname = getHostname();

  const ensureUserProfileDocs = useCallback(async (u: User): Promise<void> => {
    const profilePath = `users/${u.uid}`;
    const privatePath = `users/${u.uid}/private/info`;
    try {
      const profileRef = doc(db, 'users', u.uid);
      const privateRef = doc(db, 'users', u.uid, 'private', 'info');
      const [profileSnap, privateSnap] = await Promise.all([
        getDoc(profileRef),
        getDoc(privateRef),
      ]);

      const isBootstrap =
        Boolean(u.emailVerified) &&
        u.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      if (!profileSnap.exists() || !privateSnap.exists()) {
        const batch = writeBatch(db);
        if (!profileSnap.exists()) {
          const payload: Record<string, unknown> = {
            uid: u.uid,
            displayName:
              clampStr(u.displayName || u.email || 'Campus User', BLUEPRINT_LIMITS.displayNameMax) ||
              'Campus User',
            role: isBootstrap ? 'ADMIN' : 'MEMBER',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (u.photoURL) {
            payload.photoUrl = clampStr(u.photoURL, BLUEPRINT_LIMITS.photoUrlMax);
          }
          batch.set(profileRef, payload);
        }
        if (!privateSnap.exists()) {
          batch.set(privateRef, {
            uid: u.uid,
            email: clampStr(u.email || `${u.uid}@firebase.local`, BLUEPRINT_LIMITS.emailMax),
            phone: '',
            address: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      setAuthError('');
      setAuthErrorCode('');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `${profilePath} | ${privatePath}`);
      } catch (wrapped) {
        setAuthErrorCode('firestore/sync-failed');
        setAuthError(formatSyncError(wrapped));
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    getRedirectResult(auth).catch((err) => {
      if (!active) return;
      const formatted = formatGoogleAuthError(err);
      setAuthErrorCode(formatted.code);
      setAuthError(formatted.message);
    });

    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (!active) return;
      setFirebaseUser(u);
      if (!u) {
        setUserProfile(null);
        setUserPrivateInfo(null);
        setHasAdminDoc(false);
        setAuthReady(true);
        return;
      }

      await ensureUserProfileDocs(u);
      if (active) {
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, [ensureUserProfileDocs]);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const uid = firebaseUser.uid;
    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as CloudUserProfile);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        } catch (wrapped) {
          setAuthErrorCode('firestore/listener-error');
          setAuthError(formatSyncError(wrapped));
        }
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', uid, 'private', 'info'),
      (snap) => {
        if (snap.exists()) {
          setUserPrivateInfo(snap.data() as CloudUserPrivateInfo);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}/private/info`);
        } catch (wrapped) {
          setAuthErrorCode('firestore/listener-error');
          setAuthError(formatSyncError(wrapped));
        }
      }
    );

    const unsubAdmin = onSnapshot(
      doc(db, 'admins', uid),
      (snap) => {
        setHasAdminDoc(snap.exists());
      },
      () => {
        setHasAdminDoc(false);
      }
    );

    return () => {
      unsubProfile();
      unsubPrivate();
      unsubAdmin();
    };
  }, [authReady, firebaseUser]);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthError('');
    setAuthErrorCode('');
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      return cred.user;
    } catch (err: any) {
      const code = String(err?.code || '');
      if (
        !isEmbeddedIframe &&
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          await signInWithRedirect(auth, googleAuthProvider);
          return null;
        } catch (redirectErr: any) {
          const formatted = formatGoogleAuthError(redirectErr);
          setAuthErrorCode(formatted.code);
          setAuthError(formatted.message);
          return null;
        }
      }
      const formatted = formatGoogleAuthError(err);
      setAuthErrorCode(formatted.code);
      setAuthError(formatted.message);
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const signInWithGoogleRedirect = async (): Promise<void> => {
    setAuthError('');
    setAuthErrorCode('');
    setAuthBusy(true);
    try {
      await signInWithRedirect(auth, googleAuthProvider);
    } catch (err: any) {
      const formatted = formatGoogleAuthError(err);
      setAuthErrorCode(formatted.code);
      setAuthError(formatted.message);
      setAuthBusy(false);
    }
  };

  const signOutGoogle = async (): Promise<void> => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setUserProfile(null);
      setUserPrivateInfo(null);
      setHasAdminDoc(false);
      setAuthError('');
      setAuthErrorCode('');
    } finally {
      setAuthBusy(false);
    }
  };

  const retryProfileSync = async (): Promise<void> => {
    if (!firebaseUser) return;
    setAuthBusy(true);
    try {
      await ensureUserProfileDocs(firebaseUser);
    } finally {
      setAuthBusy(false);
    }
  };

  const updateMyCloudProfile = async (patch: {
    displayName?: string;
    schoolId?: string;
    phone?: string;
    address?: string;
  }): Promise<void> => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    if (patch.displayName !== undefined || patch.schoolId !== undefined) {
      const path = `users/${uid}`;
      try {
        const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.displayName !== undefined) {
          const cleanName = clampStr(patch.displayName, BLUEPRINT_LIMITS.displayNameMax);
          if (cleanName.length >= 1) updatePayload.displayName = cleanName;
        }
        if (patch.schoolId !== undefined) {
          updatePayload.schoolId = clampStr(patch.schoolId, BLUEPRINT_LIMITS.schoolIdMax);
        }
        await updateDoc(doc(db, 'users', uid), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
    if (patch.phone !== undefined || patch.address !== undefined) {
      const path = `users/${uid}/private/info`;
      try {
        const privPayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.phone !== undefined) privPayload.phone = clampStr(patch.phone, BLUEPRINT_LIMITS.phoneMax);
        if (patch.address !== undefined) privPayload.address = clampStr(patch.address, BLUEPRINT_LIMITS.addressMax);
        await updateDoc(doc(db, 'users', uid, 'private', 'info'), privPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  };

  const isBootstrappedAdmin = Boolean(
    firebaseUser?.emailVerified &&
      firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
  const isAdmin = isBootstrappedAdmin || hasAdminDoc || userProfile?.role === 'ADMIN';

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        userProfile,
        userPrivateInfo,
        isBootstrappedAdmin,
        isAdmin,
        authReady,
        authBusy,
        authError,
        authErrorCode,
        isEmbeddedIframe,
        currentHostname,
        signInWithGoogle,
        signInWithGoogleRedirect,
        signOutGoogle,
        retryProfileSync,
        updateMyCloudProfile,
        clearAuthError: () => {
          setAuthError('');
          setAuthErrorCode('');
        },
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
