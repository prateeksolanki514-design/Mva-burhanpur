import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Compass,
  CreditCard,
  Eye,
  EyeOff,
  Globe2,
  GraduationCap,
  Home,
  KeyRound,
  Lock,
  MapPin,
  Moon,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { AuthUser, SchoolSettings } from '../types';
import { apiFetch, safeReadJson, setAuthToken } from '../lib/api';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  CAMPUS_AERIAL_PHOTOS,
  Campus3DModel,
  LIGHTING_PALETTES,
  LightingPaletteId,
} from './Campus3DModel';
import { CampusHotspot } from '../three/campusBuilder';
import { MvaCampusGuideView } from './MvaCampusGuideView';

interface LandingPageProps {
  settings: SchoolSettings | null;
  darkMode: boolean;
  onToggleDark: () => void;
  onLoginSuccess: (user: AuthUser) => void;
  onAdminRouteIntent?: (tab?: string) => void;
  onOpenCloudWorkspace?: () => void;
  cloudUserEmail?: string;
  externalTabRequest?: { tab: string; searchTerm?: string; nonce: number } | null;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  settings,
  darkMode,
  onToggleDark,
  onLoginSuccess,
  onAdminRouteIntent,
  onOpenCloudWorkspace,
  cloudUserEmail,
  externalTabRequest,
}) => {
  const [paletteId, setPaletteId] = useState<LightingPaletteId>('daylight-campus');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [tourActive, setTourActive] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [showLabels, setShowLabels] = useState(true);
  const [showPhotoMode, setShowPhotoMode] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [activeHotspot, setActiveHotspot] = useState<CampusHotspot | null>({
    id: 'overview',
    title: CAMERA_PRESETS.overview.label,
    subtitle: CAMERA_PRESETS.overview.description,
  });

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [hintBanner, setHintBanner] = useState('');

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotId, setForgotId] = useState('');
  const [forgotNote, setForgotNote] = useState('');
  const [forgotStatus, setForgotStatus] = useState('');

  const {
    signInWithGoogle,
    signInWithGoogleRedirect,
    authBusy,
    authError,
    authErrorCode,
    isEmbeddedIframe,
    currentHostname,
    clearAuthError,
  } = useFirebase();
  const [copiedDomain, setCopiedDomain] = useState(false);
  const usernameInputRef = useRef<HTMLInputElement | null>(null);
  const schoolName = settings?.schoolName || 'Macro Vision Academy';
  const mvaWordmarkLogo = '/assets/mva_25years_logo.png';
  const studentDisplayCount = settings?.totalStudents
    ? `${settings.totalStudents.toLocaleString()}+`
    : '20,000+';

  const focusSignInWithHint = (hint: string, prefillUser?: string, prefillPass?: string) => {
    setHintBanner(hint);
    setErrorMsg('');
    if (prefillUser !== undefined) {
      setUsername(prefillUser);
      setPassword(prefillPass ?? '');
    }
    usernameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => usernameInputRef.current?.focus(), 250);
  };

  useEffect(() => {
    if (!externalTabRequest) return;
    const raw = String(externalTabRequest.tab || '').trim();
    const target = raw.replace(/^guest:/i, '');
    if (!target) return;

    if (target === 'login') {
      focusSignInWithHint(
        'Enter your assigned Username / School ID & password, or click Continue with Google for Cloud Firestore DB.'
      );
      return;
    }
    if (target === 'forgot-password') {
      setForgotOpen(true);
      focusSignInWithHint('Submit your Username / School ID in the Reset Password window.');
      return;
    }
    if (target === 'tour') {
      setShowPhotoMode(false);
      setAutoOrbit(false);
      setTourActive(true);
      document.getElementById('campus')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (target === 'photos') {
      setTourActive(false);
      setShowPhotoMode(true);
      document.getElementById('campus')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (target === 'campus' || target === 'campus-3d') {
      setShowPhotoMode(false);
      document.getElementById('campus')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const elId = target === 'overview' ? 'top' : target;
    document.getElementById(elId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [externalTabRequest]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const parsed = await safeReadJson<{ error?: string; token?: string; user?: AuthUser }>(res);
      if (parsed.isHtmlOrNonJson || !parsed.data) {
        setErrorMsg(`Unable to reach portal login service (HTTP ${res.status}). Please try again.`);
      } else if (!res.ok) {
        setErrorMsg(parsed.data.error || 'Unable to sign in');
      } else if (parsed.data.user) {
        if (parsed.data.token) {
          setAuthToken(parsed.data.token);
        }
        onLoginSuccess(parsed.data.user);
      }
    } catch {
      setErrorMsg('Unable to sign in right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: forgotId, note: forgotNote }),
      });
      const parsed = await safeReadJson<{ message?: string; error?: string }>(res);
      if (parsed.isHtmlOrNonJson || !parsed.data) {
        setForgotStatus('Please contact the MVA Admin Office (+91 93025 11111) or your class teacher for password assistance.');
      } else {
        setForgotStatus(parsed.data.message || parsed.data.error || 'Request submitted.');
      }
    } catch {
      setForgotStatus('Could not reach server. Please contact school office.');
    }
  };

  return (
    <div id="top" className="min-h-screen flex flex-col bg-transparent text-slate-900 dark:text-slate-100">
      {/* Top Floating Cosmic Glass Header */}
      <header className="sticky top-0 z-30 pt-3 pb-2 px-4 sm:px-6 xl:px-8">
        <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-3">
          {/* Left School Brand Pill */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 sm:gap-3 rounded-2xl bg-white/90 dark:bg-[#06143B]/80 backdrop-blur-xl border border-slate-200/90 dark:border-blue-400/25 px-2.5 py-1.5 shadow-sm dark:shadow-[0_0_24px_rgba(14,165,233,0.18)] whitespace-nowrap shrink-0"
          >
            <div className="rounded-xl bg-white px-2 py-1 shadow-sm shrink-0">
              <img
                src={mvaWordmarkLogo}
                alt="25 Years of Macro Vision Academy"
                referrerPolicy="no-referrer"
                className="h-8 sm:h-9 w-auto object-contain"
              />
            </div>
            <span className="h-7 w-px bg-slate-200 dark:bg-blue-300/25 shrink-0" aria-hidden="true" />
            <div className="pr-1.5 leading-tight">
              <div className="font-display font-bold text-xs sm:text-sm tracking-tight text-[#081B4B] dark:text-white">
                {schoolName.replace(/\s+Burhanpur$/i, '')}
              </div>
              <div className="flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-blue-200/90 mt-0.5">
                <MapPin className="w-3 h-3 text-amber-500 dark:text-amber-400 shrink-0" />
                <span>Burhanpur</span>
              </div>
            </div>
          </a>

          {/* Center Pill Navigation Capsule */}
          <nav
            aria-label="Primary navigation"
            className="hidden xl:flex items-center gap-1 rounded-full bg-white/90 dark:bg-[#06143B]/80 backdrop-blur-xl border border-slate-200/90 dark:border-blue-400/25 p-1.5 shadow-sm dark:shadow-[0_0_28px_rgba(37,99,235,0.2)]"
          >
            <a
              href="#top"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white text-xs font-semibold shadow-[0_0_18px_rgba(14,165,233,0.55)] whitespace-nowrap shrink-0"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </a>
            <a
              href="#portals"
              className="px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 dark:text-blue-100/90 hover:text-[#0033B8] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              Portals
            </a>
            <a
              href="#student-directory"
              className="px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 dark:text-blue-100/90 hover:text-[#0033B8] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              Students
            </a>
            <a
              href="#academics"
              className="px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 dark:text-blue-100/90 hover:text-[#0033B8] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              Academics
            </a>
            <a
              href="#online-fees"
              className="px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 dark:text-blue-100/90 hover:text-[#0033B8] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              Online Fees
            </a>
            <a
              href="#campus"
              className="px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 dark:text-blue-100/90 hover:text-[#0033B8] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              Campus 3D
            </a>
            <a
              href="#cbse-disclosure"
              className="px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 dark:text-blue-100/90 hover:text-[#0033B8] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              CBSE &amp; Admissions
            </a>
          </nav>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle theme"
              className="w-10 h-10 rounded-full border border-slate-200/90 dark:border-blue-400/25 bg-white/90 dark:bg-[#06143B]/80 backdrop-blur-xl text-slate-600 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-blue-900/50 flex items-center justify-center transition-colors shadow-sm"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <a
              href="#cbse-disclosure"
              aria-label="School updates and CBSE admissions"
              className="relative w-10 h-10 rounded-full border border-slate-200/90 dark:border-blue-400/25 bg-white/90 dark:bg-[#06143B]/80 backdrop-blur-xl text-slate-600 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-blue-900/50 flex items-center justify-center transition-colors shadow-sm"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                3
              </span>
            </a>
            <button
              type="button"
              onClick={() => focusSignInWithHint('Sign in with your assigned Admin, Wing Head, Teacher, Staff, or Student School ID.')}
              className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] hover:from-[#1D4ED8] hover:to-[#0284C7] text-white text-xs font-semibold shadow-[0_0_20px_rgba(14,165,233,0.45)] transition-all whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Portal Sign In</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Stage: Floating 3D Campus Island + Glowing Portal Sign In Card */}
      <section id="campus" className="relative pt-3 pb-6">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 xl:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            {/* Left 7 columns: Hero Headline, Motto Pills, Floating 3D Island & Controls */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                {/* Academic Year Capsule */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <a
                    href="#cbse-disclosure"
                    className="inline-flex items-center gap-2 rounded-full bg-white/90 dark:bg-[#081A4E]/80 backdrop-blur-md border border-slate-200 dark:border-blue-400/35 px-4 py-1.5 text-xs font-semibold text-[#0B4DB8] dark:text-blue-100 shadow-sm dark:shadow-[0_0_18px_rgba(37,99,235,0.28)] hover:border-cyan-400/60 transition-colors"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#2563EB] dark:text-cyan-300" />
                    <span>Academic Year {(settings?.currentAcademicYear || '2026-2027').replace('-', '–')}</span>
                  </a>

                  {/* 3D Camera Angle Selector & Animated Campus Photos Switcher */}
                  <div className="inline-flex items-center gap-2 flex-wrap">
                    {!showPhotoMode && (
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-[#081A4E]/80 backdrop-blur-md border border-slate-200 dark:border-blue-400/35 px-3 py-1.5 text-xs shadow-sm">
                        <Globe2 className="w-3.5 h-3.5 text-[#2563EB] dark:text-cyan-300 shrink-0" />
                        <select
                          aria-label="3D campus camera views"
                          value={cameraPreset}
                          onChange={(e) => {
                            setTourActive(false);
                            setCameraPreset(e.target.value as CameraPresetId);
                            setResetSignal((s) => s + 1);
                          }}
                          className="bg-transparent text-xs font-semibold text-slate-800 dark:text-blue-50 focus:outline-none cursor-pointer pr-1"
                        >
                          {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((presetKey) => (
                            <option key={presetKey} value={presetKey} className="bg-white dark:bg-[#07153C]">
                              {CAMERA_PRESETS[presetKey].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowPhotoMode((p) => {
                          const next = !p;
                          if (next) setTourActive(false);
                          return next;
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-[#081A4E]/80 backdrop-blur-md border border-slate-200 dark:border-blue-400/35 text-xs font-semibold text-slate-800 dark:text-blue-50 hover:border-cyan-400/60 shadow-sm transition-colors whitespace-nowrap"
                    >
                      {showPhotoMode ? (
                        <>
                          <Building2 className="w-3.5 h-3.5 text-[#2563EB] dark:text-cyan-300" />
                          <span>Live 3D Island</span>
                        </>
                      ) : (
                        <>
                          <Camera className="w-3.5 h-3.5 text-[#2563EB] dark:text-amber-300" />
                          <span>School Photos ({CAMPUS_AERIAL_PHOTOS.length})</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Headline with Gold Accent */}
                <h1 className="font-display text-[clamp(1.95rem,3.35vw,2.95rem)] font-bold tracking-tight leading-[1.12] text-balance text-[#081B4B] dark:text-white">
                  Everything about your child’s school journey —{' '}
                  <span className="text-[#0033B8] dark:text-[#FBBF24]">in one place.</span>
                </h1>

                {/* Motto Pills: Learn | Lead | Succeed + Active Hotspot Caption */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href="#academics"
                      className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/90 dark:bg-[#081B50]/80 backdrop-blur-md border border-slate-200 dark:border-blue-400/35 text-xs font-semibold text-[#081B4B] dark:text-white shadow-sm dark:shadow-[0_0_20px_rgba(37,99,235,0.25)] hover:border-cyan-400/60 transition-colors"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-sky-500 dark:text-cyan-300" />
                      <span>Learn</span>
                    </a>
                    <a
                      href="#portals"
                      className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/90 dark:bg-[#081B50]/80 backdrop-blur-md border border-slate-200 dark:border-blue-400/35 text-xs font-semibold text-[#081B4B] dark:text-white shadow-sm dark:shadow-[0_0_20px_rgba(37,99,235,0.25)] hover:border-cyan-400/60 transition-colors"
                    >
                      <Trophy className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                      <span>Lead</span>
                    </a>
                    <a
                      href="#cbse-disclosure"
                      className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/90 dark:bg-[#081B50]/80 backdrop-blur-md border border-slate-200 dark:border-blue-400/35 text-xs font-semibold text-[#081B4B] dark:text-white shadow-sm dark:shadow-[0_0_20px_rgba(37,99,235,0.25)] hover:border-cyan-400/60 transition-colors"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-500 dark:text-amber-300 fill-amber-400" />
                      <span>Succeed</span>
                    </a>
                  </div>

                  {activeHotspot && (
                    <span className="text-[11px] font-medium text-slate-600 dark:text-blue-200/80 truncate max-w-[260px]">
                      {activeHotspot.title}
                    </span>
                  )}
                </div>
              </div>

              {/* Unboxed Transparent Live 3D Floating Campus Island / Animated Photos */}
              <div className="relative h-[340px] sm:h-[390px] w-full flex items-center justify-center">
                <div className="w-full h-full">
                  <Campus3DModel
                    paletteId={paletteId}
                    cameraPreset={cameraPreset}
                    autoOrbit={autoOrbit}
                    tourActive={tourActive}
                    resetSignal={resetSignal}
                    showLabels={showLabels}
                    showPhotoMode={showPhotoMode}
                    photoIndex={photoIndex}
                    onSelectPhotoIndex={setPhotoIndex}
                    onSelectPreset={(preset) => setCameraPreset(preset)}
                    onActiveHotspotChange={setActiveHotspot}
                    onStopTour={() => setTourActive(false)}
                  />
                </div>

                {/* Floating Happy Students Callout Card Matching Reference Screenshot */}
                <div className="pointer-events-none absolute top-2 right-2 sm:right-4 z-10 inline-flex items-center gap-3 rounded-2xl bg-white/92 dark:bg-[#07194A]/80 backdrop-blur-xl border border-slate-200/90 dark:border-blue-400/35 px-4 py-2.5 shadow-md dark:shadow-[0_0_28px_rgba(14,165,233,0.3)]">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/15 dark:bg-blue-400/20 border border-blue-400/30 flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5 text-[#2563EB] dark:text-sky-300" />
                  </div>
                  <div className="leading-tight">
                    <div className="font-display text-base sm:text-lg font-bold text-[#081B4B] dark:text-white tabular-nums">
                      {studentDisplayCount}
                    </div>
                    <div className="text-[11px] font-medium text-slate-600 dark:text-blue-200/90">
                      Happy Students
                    </div>
                  </div>
                </div>
              </div>

              {/* Unified Frosted Bottom Island Control Capsule */}
              {!showPhotoMode && (
                <div className="flex justify-center lg:justify-start">
                  <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-white/92 dark:bg-[#061542]/82 backdrop-blur-xl border border-slate-200/90 dark:border-blue-400/30 p-1.5 shadow-sm dark:shadow-[0_0_30px_rgba(14,165,233,0.22)]">
                    <div role="group" aria-label="3D campus lighting" className="inline-flex items-center gap-1">
                      {(Object.keys(LIGHTING_PALETTES) as LightingPaletteId[]).map((key) => {
                        const pal = LIGHTING_PALETTES[key];
                        const isActive = paletteId === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setPaletteId(key)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                              isActive
                                ? 'bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] text-white shadow-[0_0_16px_rgba(14,165,233,0.5)]'
                                : 'text-slate-700 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-white/10'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-white/50 shrink-0"
                              style={{
                                backgroundColor:
                                  key === 'daylight-campus'
                                    ? '#FBBF24'
                                    : key === 'golden-hour'
                                    ? '#F59E0B'
                                    : '#0EA5E9',
                              }}
                            />
                            <span>{pal.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <span className="hidden sm:inline-block w-px h-5 bg-slate-300 dark:bg-blue-400/30 mx-1" aria-hidden="true" />

                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setTourActive((t) => {
                            const next = !t;
                            if (next) setAutoOrbit(false);
                            return next;
                          });
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                          tourActive
                            ? 'bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white shadow-sm'
                            : 'text-slate-700 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        <Compass className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-300" />
                        <span>{tourActive ? 'Stop Tour' : 'Tour'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTourActive(false);
                          setAutoOrbit((o) => !o);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                      >
                        {autoOrbit && !tourActive ? (
                          <>
                            <Pause className="w-3.5 h-3.5 text-[#2563EB] dark:text-cyan-300" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 text-[#2563EB] dark:text-cyan-300" />
                            <span>Spin</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLabels((l) => !l)}
                        aria-pressed={showLabels}
                        aria-label="Toggle 3D building map names"
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                          showLabels
                            ? 'bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white shadow-sm'
                            : 'text-slate-700 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>Names</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTourActive(false);
                          setCameraPreset('overview');
                          setResetSignal((s) => s + 1);
                        }}
                        aria-label="Reset 3D camera angle"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#2563EB] dark:text-cyan-300" />
                        <span>Reset</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>

            {/* Right 5 columns: Glowing Cosmic Frosted Portal Sign In Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 flex items-center"
            >
              <div className="w-full rounded-[28px] border border-slate-200/90 dark:border-cyan-400/45 bg-white/95 dark:bg-gradient-to-b dark:from-[#081C54]/80 dark:via-[#061542]/85 dark:to-[#040F32]/90 backdrop-blur-2xl p-6 sm:p-7 shadow-[0_14px_40px_rgba(15,23,42,0.08)] dark:shadow-[0_0_55px_rgba(14,165,233,0.28),inset_0_1px_0_rgba(186,230,253,0.22)]">
                <div className="flex items-center gap-3.5 pb-5 border-b border-slate-200/80 dark:border-blue-400/20">
                  <div className="rounded-xl bg-white px-2.5 py-1.5 shadow-sm shrink-0">
                    <img
                      src={mvaWordmarkLogo}
                      alt="25 Years of Macro Vision Academy"
                      referrerPolicy="no-referrer"
                      className="h-10 w-auto object-contain"
                    />
                  </div>
                  <span className="h-10 w-px bg-slate-200 dark:bg-blue-400/25 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold tracking-tight text-[#081B4B] dark:text-white">
                      Portal Sign In
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-blue-200/80 mt-0.5">
                      Sign in with your assigned Username or School ID.
                    </p>
                  </div>
                </div>

                {hintBanner && (
                  <div className="mt-4 rounded-xl border border-blue-200 dark:border-cyan-400/35 bg-blue-50/80 dark:bg-blue-950/60 px-3.5 py-2.5 text-xs text-blue-900 dark:text-blue-100">
                    {hintBanner}
                  </div>
                )}

                {(errorMsg || authError) && (
                  <div className="mt-4 rounded-xl border border-rose-300 dark:border-rose-500/45 bg-rose-50 dark:bg-rose-950/55 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 space-y-2">
                    <div>{errorMsg || authError}</div>
                    {!errorMsg && authError && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {authErrorCode === 'auth/unauthorized-domain' && currentHostname && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(currentHostname).catch(() => {});
                              setCopiedDomain(true);
                              setTimeout(() => setCopiedDomain(false), 2000);
                            }}
                            className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-[11px] font-semibold hover:bg-rose-100/60"
                          >
                            {copiedDomain ? `Copied ${currentHostname}` : `Copy Domain (${currentHostname})`}
                          </button>
                        )}
                        {isEmbeddedIframe &&
                          (authErrorCode === 'auth/popup-blocked' ||
                            authErrorCode === 'auth/popup-closed-by-user' ||
                            authErrorCode === 'auth/operation-not-supported-in-this-environment') &&
                          typeof window !== 'undefined' && (
                            <a
                              href={window.location.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-md bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950 text-[11px] font-semibold"
                            >
                              Open in New Tab to Sign In
                            </a>
                          )}
                        {!isEmbeddedIframe &&
                          (authErrorCode === 'auth/popup-blocked' ||
                            authErrorCode === 'auth/popup-closed-by-user' ||
                            authErrorCode === 'auth/operation-not-supported-in-this-environment') && (
                            <button
                              type="button"
                              disabled={authBusy}
                              onClick={() => void signInWithGoogleRedirect()}
                              className="px-2.5 py-1 rounded-md bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950 text-[11px] font-semibold"
                            >
                              Try Redirect Sign-In
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                )}

                <form onSubmit={handleLogin} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="auth-username"
                      className="block text-[13px] font-semibold text-slate-800 dark:text-white mb-1.5"
                    >
                      Username / School ID
                    </label>
                    <div className="relative">
                      <UserCheck className="w-4 h-4 text-slate-500 dark:text-blue-300/75 absolute left-3.5 top-3" />
                      <input
                        ref={usernameInputRef}
                        id="auth-username"
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Enter Username or School ID"
                        className="w-full rounded-xl border border-blue-200 dark:border-blue-400/30 bg-[#EEF4FF]/85 dark:bg-[#040E30]/75 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-blue-200/45 focus:outline-none focus:ring-2 focus:ring-[#2563EB] dark:focus:ring-cyan-400"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="auth-password"
                        className="block text-[13px] font-semibold text-slate-800 dark:text-white"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotOpen(true);
                          setForgotStatus('');
                        }}
                        className="text-xs font-medium text-[#0033B8] dark:text-cyan-300 hover:underline underline-offset-2"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 dark:text-blue-300/75 absolute left-3.5 top-3" />
                      <input
                        id="auth-password"
                        type={showPass ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter Password"
                        className="w-full rounded-xl border border-slate-300 dark:border-blue-400/30 bg-white dark:bg-[#040E30]/75 pl-10 pr-10 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-blue-200/45 focus:outline-none focus:ring-2 focus:ring-[#2563EB] dark:focus:ring-cyan-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((p) => !p)}
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:text-blue-300/75 dark:hover:text-white"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 rounded-full bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#0EA5E9] hover:from-[#3B82F6] hover:to-[#38BDF8] text-white font-semibold text-sm shadow-[0_0_26px_rgba(14,165,233,0.48)] transition-all disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    <span>{loading ? 'Signing In...' : 'Sign In'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="my-4 flex items-center gap-3">
                  <div className="flex-1 h-px bg-slate-200 dark:bg-blue-400/20" />
                  <span className="text-[11px] font-medium text-slate-400 dark:text-blue-200/70">or cloud workspace</span>
                  <div className="flex-1 h-px bg-slate-200 dark:bg-blue-400/20" />
                </div>

                {onOpenCloudWorkspace ? (
                  <button
                    type="button"
                    onClick={onOpenCloudWorkspace}
                    className="w-full py-2.5 px-4 rounded-full border border-slate-200 dark:border-white/40 bg-white hover:bg-blue-50 text-slate-900 font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-sm"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
                    <span className="truncate">Open Cloud Workspace ({cloudUserEmail})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => {
                      setErrorMsg('');
                      clearAuthError();
                      void signInWithGoogle();
                    }}
                    className="w-full py-2.5 px-4 rounded-full border border-slate-200 dark:border-white/40 bg-white hover:bg-blue-50 text-slate-900 font-semibold text-xs transition-colors disabled:opacity-60 flex items-center justify-center gap-2 shadow-sm"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.23 1.18-3.24 0-5.99-2.19-6.97-5.14H1.03v3.14C3.05 21.18 7.21 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.03 14.03c-.25-.74-.39-1.53-.39-2.34s.14-1.6.39-2.34V6.21H1.03A11.98 11.98 0 0 0 0 11.69c0 1.94.46 3.77 1.03 5.48l4-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.58c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.09 15.3 0 12 0 7.21 0 3.05 2.82 1.03 6.21l4 3.14C6.01 6.77 8.76 4.58 12 4.58Z"
                      />
                    </svg>
                    <span>{authBusy ? 'Connecting Google Account...' : 'Continue with Google (Cloud Firestore DB)'}</span>
                  </button>
                )}

                <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-blue-200/80">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                  <span>Secure access for MVA parents, students and staff</span>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Bottom Horizon Copyright & Excellence Strip */}
          <div className="mt-7 pt-4 border-t border-slate-200/80 dark:border-blue-400/20 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-blue-100/85">
            <span>© 2026 {schoolName.replace(/\s+Burhanpur$/i, '')}, Burhanpur</span>
            <span className="font-semibold text-[#0033B8] dark:text-[#FBBF24]">Learn · Lead · Succeed</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Trophy className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>25 Years of Excellence</span>
            </span>
          </div>

          {/* 4-Column KPI Strip in Cosmic Frosted Glass */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="mt-7 grid grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="rounded-2xl border border-slate-200/80 dark:border-blue-400/25 bg-white/88 dark:bg-[#06143B]/72 backdrop-blur-xl p-4">
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0033B8] dark:text-amber-300">
                {(settings?.totalStudents ?? 0).toLocaleString()} Students · 6 Portals
              </div>
              <div className="text-xs text-slate-600 dark:text-blue-100/75 mt-1">
                Admin, Wing Heads, Enrollment Staff, Fees Staff, Teacher &amp; Student workspaces
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-blue-400/25 bg-white/88 dark:bg-[#06143B]/72 backdrop-blur-xl p-4">
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                0% Fee
              </div>
              <div className="text-xs text-slate-600 dark:text-blue-100/75 mt-1">
                Direct PhonePe, Google Pay &amp; UPI QR fee checkout
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-blue-400/25 bg-white/88 dark:bg-[#06143B]/72 backdrop-blur-xl p-4">
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                Up to 3 GB
              </div>
              <div className="text-xs text-slate-600 dark:text-blue-100/75 mt-1">
                PDFs, Excel sheets, study notes &amp; HD activity videos
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-blue-400/25 bg-white/88 dark:bg-[#06143B]/72 backdrop-blur-xl p-4">
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                Real-Time
              </div>
              <div className="text-xs text-slate-600 dark:text-blue-100/75 mt-1">
                Attendance calendars, marks reports &amp; AI navigation
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Bento Grid: Connected Academic Ecosystem */}
      <section id="portals" className="py-14 max-w-[1400px] mx-auto px-4 sm:px-6 xl:px-8 w-full">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-9">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400">
              Connected Academic Ecosystem
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-balance text-slate-900 dark:text-white">
              One unified portal built for families, teachers, and students.
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-blue-100/80 max-w-md">
            Select your role below to jump straight to sign-in with your assigned School ID.
          </p>
        </div>

        <div id="academics" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 01. Student & Family Hub */}
          <motion.div
            whileHover={{ y: -2 }}
            transition={{ duration: 0.18 }}
            className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-blue-400/30 bg-slate-900 text-white min-h-[320px] flex flex-col justify-end group shadow-lg"
          >
            <img
              src="/src/assets/images/gallery_science_fair_1796037003790.jpg"
              alt="Students presenting STEM models at campus exhibition"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#030A22] via-[#041033]/65 to-[#041033]/20" />
            <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-lg">
                <div className="text-xs font-medium text-amber-300 flex items-center gap-2">
                  <span>01. Student &amp; Family Hub</span>
                  <span aria-hidden="true">·</span>
                  <span>Marks, Homework &amp; Activity Reels</span>
                </div>
                <h3 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight">
                  Track every milestone, grade, and classroom activity
                </h3>
                <p className="mt-2 text-sm text-blue-100/90 leading-relaxed">
                  Students and parents sign in with their Admission Number (e.g. 14772 or MVA15613) and current section name as password to view marks, attendance, homework, study notes, and fee payments.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  focusSignInWithHint(
                    'Students and families sign in using the Admission Number as Username and current Section Name as initial Password.'
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-400 text-slate-950 hover:bg-amber-300 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                <span>Open Student Sign In</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>

          {/* 02. Class Teacher & Faculty Workspace */}
          <motion.div
            whileHover={{ y: -2 }}
            transition={{ duration: 0.18 }}
            className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-blue-400/25 bg-white/90 dark:bg-[#06143B]/76 backdrop-blur-xl p-6 sm:p-8 flex flex-col justify-between shadow-sm"
          >
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#1E3A8A]/10 dark:bg-amber-400/15 text-[#1E3A8A] dark:text-amber-300 flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="mt-5 text-xs font-medium text-slate-500 dark:text-blue-200/75">
                02. Class Teacher &amp; Faculty Workspace
              </div>
              <h3 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Manage assigned classes with full student profiles
              </h3>
              <p className="mt-2.5 text-sm text-slate-600 dark:text-blue-100/80 leading-relaxed">
                Class teachers access only their admin-assigned sections to mark daily attendance, publish exam scores, share study notes, and upload up to 3 GB PDFs, Excel sheets, and activity videos per student.
              </p>
            </div>
            <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-blue-400/20 flex items-center justify-between gap-4">
              <span className="text-xs text-slate-500 dark:text-blue-200/75 flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  Attendance
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Video className="w-3.5 h-3.5 text-amber-500" />
                  Media Uploads
                </span>
              </span>
              <button
                type="button"
                onClick={() =>
                  focusSignInWithHint(
                    'Teachers sign in using their assigned faculty ID and password.'
                  )
                }
                className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
              >
                Faculty Sign In
              </button>
            </div>
          </motion.div>

          {/* 03. Smart Campus Search & AI Navigator */}
          <motion.div
            whileHover={{ y: -2 }}
            transition={{ duration: 0.18 }}
            className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-blue-400/25 bg-white/90 dark:bg-[#06143B]/76 backdrop-blur-xl p-6 sm:p-8 flex flex-col justify-between shadow-sm"
          >
            <div>
              <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="mt-5 text-xs font-medium text-slate-500 dark:text-blue-200/75">
                03. Smart Campus Search &amp; AI Navigator
              </div>
              <h3 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Instant page routing &amp; form assistance
              </h3>
              <p className="mt-2.5 text-sm text-slate-600 dark:text-blue-100/80 leading-relaxed">
                Search across student records in milliseconds or speak to the MVA Voice Assistant to jump directly to marks, attendance, fee checkout, or student enrollment.
              </p>
            </div>
            <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-blue-400/20 flex items-center justify-between gap-4">
              <span className="text-xs text-slate-500 dark:text-blue-200/75">
                {(settings?.totalStudents ?? 0).toLocaleString()} indexed student records · Voice enabled
              </span>
              <button
                type="button"
                onClick={() =>
                  focusSignInWithHint(
                    'Sign in with your portal account to unlock campus search and voice routing.'
                  )
                }
                className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
              >
                Get Started
              </button>
            </div>
          </motion.div>

          {/* 04. School Administration & Governance */}
          <motion.div
            whileHover={{ y: -2 }}
            transition={{ duration: 0.18 }}
            className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-blue-400/30 bg-slate-900 text-white min-h-[300px] flex flex-col justify-end group shadow-lg"
          >
            <img
              src="/src/assets/images/gallery_computer_lab_1796037004291.jpg"
              alt="Macro Vision Academy iMac and robotics technology laboratory"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#030A22] via-[#041033]/70 to-[#041033]/25" />
            <div className="relative z-10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-lg">
                <div className="text-xs font-medium text-amber-300">
                  04. School Administration &amp; Governance
                </div>
                <h3 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight">
                  Complete control over classes, faculty, fees &amp; branding
                </h3>
                <p className="mt-2 text-sm text-blue-100/90 leading-relaxed">
                  Enroll students across {settings?.totalClasses ?? 96} school sections, issue student portal credentials, issue class-wide fee invoices, monitor audit logs, and configure merchant UPI settings.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  focusSignInWithHint(
                    'Administrators sign in using their assigned Admin credentials.'
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-slate-950 hover:bg-blue-50 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                <span>Admin Sign In</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* School Student Roster & Admin-Issued Logins Section */}
      <section
        id="student-directory"
        className="py-12 border-t border-slate-200/70 dark:border-blue-400/20 bg-white/75 dark:bg-[#051238]/60 backdrop-blur-xl"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 xl:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E3A8A] dark:text-amber-300">
              <Users className="w-4 h-4" />
              <span>Student Directory &amp; Teacher / Enrollment Credentials</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance text-slate-900 dark:text-white">
              Add new students, browse the school roster, and manage student logins.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-blue-100/80 leading-relaxed max-w-2xl">
              Every student profile across Classes 1–12 is centrally indexed in the school directory. Enrollment Staff admit students and can set their portal username &amp; password on the spot, while Class Teachers manage login credentials for students in their assigned class.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-2xl border border-slate-200 dark:border-blue-400/25 bg-white/85 dark:bg-[#07184A]/72 p-4">
                <div className="text-xs text-slate-500 dark:text-blue-200/75">Indexed School Roster</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-300">
                  {(settings?.totalStudents ?? 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-blue-200/70 mt-0.5">
                  Across {settings?.totalClasses ?? 96} real school sections (Classes 1–12)
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-blue-400/25 bg-white/85 dark:bg-[#07184A]/72 p-4">
                <div className="text-xs text-slate-500 dark:text-blue-200/75">Student Registration</div>
                <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                  Instant Enrollment
                </div>
                <div className="text-[11px] text-slate-500 dark:text-blue-200/70 mt-0.5">
                  Auto-assigned Roll No. &amp; ID
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-blue-400/25 bg-white/85 dark:bg-[#07184A]/72 p-4">
                <div className="text-xs text-slate-500 dark:text-blue-200/75">Portal Access Control</div>
                <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                  Class Teacher &amp; Enrollment Issued
                </div>
                <div className="text-[11px] text-slate-500 dark:text-blue-200/70 mt-0.5">
                  Usernames &amp; passwords set per class
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-blue-400/30 bg-white/90 dark:bg-[#07184A]/80 backdrop-blur-xl p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#1E3A8A]/10 dark:bg-amber-400/15 text-[#1E3A8A] dark:text-amber-300 flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Student Enrollment Desk &amp; Login Access
                </h3>
                <p className="text-xs text-slate-500 dark:text-blue-200/80 mt-0.5">
                  Enrollment Staff add students and can set their initial login credentials, while each Class Teacher manages student logins for their assigned section.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onAdminRouteIntent?.(undefined);
                  focusSignInWithHint(
                    'Enrollment Staff sign in using their assigned Staff ID and password.'
                  );
                }}
                className="flex-1 py-2.5 px-4 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] hover:from-[#1D4ED8] hover:to-[#0284C7] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <UserCheck className="w-4 h-4" />
                <span>Enrollment Staff Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAdminRouteIntent?.('student-directory');
                  focusSignInWithHint(
                    'Sign in with an Administrator account to manage staff and school records.'
                  );
                }}
                className="py-2.5 px-4 rounded-full border border-slate-300 dark:border-blue-400/35 bg-white dark:bg-[#040E30]/70 hover:bg-slate-100 dark:hover:bg-blue-900/50 text-slate-800 dark:text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Admin Panel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAdminRouteIntent?.(undefined);
                  focusSignInWithHint(
                    'Students sign in with the login username and password provided by their Class Teacher or Enrollment Staff.',
                    ''
                  );
                }}
                className="py-2.5 px-4 rounded-full border border-slate-300 dark:border-blue-400/35 bg-white dark:bg-[#040E30]/70 hover:bg-slate-100 dark:hover:bg-blue-900/50 text-slate-800 dark:text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Student Sign In</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Verified School Fee Checkout Section */}
      <section
        id="online-fees"
        className="py-12 bg-[#041033]/80 backdrop-blur-xl text-white border-y border-blue-400/25"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 xl:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-300">
              <ShieldCheck className="w-4 h-4" />
              <span>Verified School Fee Checkout</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Pay school fees securely via PhonePe, Google Pay, Paytm, or UPI QR.
            </h2>
            <p className="text-sm sm:text-base text-blue-100/85 leading-relaxed max-w-2xl">
              Families sign in with their child’s Student School ID to review exact term fee breakdowns with pre-filled student details, server-locked invoice amounts, unique UTR verification, and downloadable official digital receipts.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-2xl border border-blue-400/25 bg-[#030B24]/70 p-4">
                <div className="flex items-center justify-between text-xs text-blue-200/75">
                  <span>Server-Verified Amount</span>
                  <span className="font-mono text-emerald-400">HMAC Signed</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  Fee amounts are locked server-side per invoice.
                </p>
              </div>
              <div className="rounded-2xl border border-blue-400/25 bg-[#030B24]/70 p-4">
                <div className="flex items-center justify-between text-xs text-blue-200/75">
                  <span>Duplicate Protection</span>
                  <span className="font-mono text-amber-300">Unique UTR</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  Atomic ledger lock prevents double payments.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-3xl border border-blue-400/30 bg-[#051440]/82 p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400/15 text-amber-300 flex items-center justify-center">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">Ready to check or pay term fees?</h3>
                <p className="text-xs text-blue-100/80 mt-0.5">
                  Sign in with your Student School ID to open the Fee Status portal.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-blue-100/80 pt-1">
              <span>PhonePe</span>
              <span aria-hidden="true">·</span>
              <span>Google Pay</span>
              <span aria-hidden="true">·</span>
              <span>Paytm</span>
              <span aria-hidden="true">·</span>
              <span>BHIM UPI QR</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() =>
                  focusSignInWithHint('Sign in with your Admission Number and current Section Name password to open PhonePe / GPay / UPI QR Fee Checkout.')
                }
                className="flex-1 py-2.5 px-4 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <span>Pay Fees</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  focusSignInWithHint(
                    'Fees Management Staff sign in using their assigned Staff ID and password.'
                  )
                }
                className="py-2.5 px-4 rounded-full border border-blue-400/35 bg-[#040E30]/75 hover:bg-blue-900/50 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                <span>Fees Staff Sign In</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Official MVA Campus Guide, CBSE Disclosure & 2027-28 Admissions */}
      <section
        id="cbse-disclosure"
        className="py-12 bg-white/70 dark:bg-[#040F32]/65 backdrop-blur-xl border-t border-slate-200/70 dark:border-blue-400/20"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 xl:px-8">
          <MvaCampusGuideView settings={settings} />
        </div>
      </section>

      {/* Quiet Institutional Footer */}
      <footer className="mt-auto bg-white/85 dark:bg-[#030C27]/85 backdrop-blur-xl border-t border-slate-200/80 dark:border-blue-400/20 py-7">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 xl:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-600 dark:text-blue-200/80">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
            <span>
              <strong className="text-slate-800 dark:text-white">{schoolName}</strong> · CBSE Aff. {settings?.cbseAffiliationNo || '1030178'} · Renuka Mata Road, Hatnur, Burhanpur (M.P.)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span>{settings?.schoolPhone || '+91 93025 11111'} / +91 93001 10033</span>
            <span aria-hidden="true">·</span>
            <span>{settings?.schoolEmail || 'contactus@mvaburhanpur.com'}</span>
            <span aria-hidden="true">·</span>
            <span>Academic Year {settings?.currentAcademicYear || '2026-2027'}</span>
          </div>
        </div>
      </footer>

      {/* Forgot Password Modal */}
      <AnimatePresence>
        {forgotOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-cyan-400/35 bg-white dark:bg-[#07184A]/95 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-5 h-5 text-[#1E3A8A] dark:text-amber-400" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Reset Account Password</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-blue-100 mb-1">
                    Username / School ID
                  </label>
                  <input
                    type="text"
                    required
                    value={forgotId}
                    onChange={(e) => setForgotId(e.target.value)}
                    placeholder="Enter your Username or School ID"
                    className="w-full rounded-xl border border-slate-300 dark:border-blue-400/30 bg-white dark:bg-[#040E30] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-blue-100 mb-1">
                    Registered Phone or Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={forgotNote}
                    onChange={(e) => setForgotNote(e.target.value)}
                    placeholder="e.g. +91 98265 43210"
                    className="w-full rounded-xl border border-slate-300 dark:border-blue-400/30 bg-white dark:bg-[#040E30] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                {forgotStatus && (
                  <p className="text-xs rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 p-3">
                    {forgotStatus}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="px-4 py-2 rounded-full border border-slate-300 dark:border-blue-400/30 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white text-xs font-semibold"
                  >
                    Submit Request
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
