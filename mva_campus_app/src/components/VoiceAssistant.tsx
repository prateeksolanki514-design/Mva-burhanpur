import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowUpRight,
  Copy,
  Check,
  ExternalLink,
  Globe,
  GripVertical,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AuthUser } from '../types';
import { apiFetch } from '../lib/api';
import { LiveRobotAvatar, RobotMood } from './LiveRobotAvatar';

interface VoiceAssistantProps {
  user: AuthUser | null;
  workspaceMode?: 'GUEST' | 'CLOUD' | 'PORTAL';
  onNavigateTab?: (tab: string, searchTerm?: string) => void;
}

interface Point {
  x: number;
  y: number;
}

interface WebsiteSourceLink {
  title: string;
  url: string;
}

interface AssistantMessage {
  role: 'user' | 'assistant';
  text: string;
  actionTab?: string | null;
  actionTabLabel?: string | null;
  searchTerm?: string | null;
  websiteSources?: WebsiteSourceLink[];
  isError?: boolean;
}

const STORAGE_KEY = 'mva_voice_robot_pos_v1';
const VIEWPORT_MARGIN = 12;

const INITIAL_GREETING: AssistantMessage = {
  role: 'assistant',
  text: 'Namaste! I am the MVA Live AI Assistant for both Macro Vision Academy Burhanpur (mvaburhanpur.com + live campus DB) AND every section of this entire app! New user? Ask me "Explain every section of this app", "How do I sign in?", or "Take me to 3D Campus Tour / Fees / Timetable / Wing Teachers" in any language & style!',
};

type VoiceLangOption = 'auto' | 'en' | 'hi' | 'mr' | 'hinglish';

function clampPoint(x: number, y: number, width: number, height: number, vw: number, vh: number): Point {
  const maxX = Math.max(VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN);
  const maxY = Math.max(VIEWPORT_MARGIN, vh - height - VIEWPORT_MARGIN);
  return {
    x: Math.round(Math.min(Math.max(VIEWPORT_MARGIN, x), maxX)),
    y: Math.round(Math.min(Math.max(VIEWPORT_MARGIN, y), maxY)),
  };
}

export const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ user, workspaceMode, onNavigateTab }) => {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [voiceLang, setVoiceLang] = useState<VoiceLangOption>('auto');
  const [isDragging, setIsDragging] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [messages, setMessages] = useState<AssistantMessage[]>([INITIAL_GREETING]);

  const launcherRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    hasMoved: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const [viewport, setViewport] = useState<{ vw: number; vh: number }>(() => {
    if (typeof window === 'undefined') return { vw: 1280, vh: 800 };
    return { vw: window.innerWidth, vh: window.innerHeight };
  });

  const [launcherSize, setLauncherSize] = useState<{ w: number; h: number }>({ w: 184, h: 64 });

  const getDefaultPoint = useCallback((w: number, h: number, vw: number, vh: number): Point => {
    return clampPoint(vw - w - 18, vh - h - 18, w, h, vw, vh);
  }, []);

  const [pos, setPos] = useState<Point>(() => {
    if (typeof window === 'undefined') return { x: 1080, y: 710 };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return clampPoint(parsed.x, parsed.y, 184, 64, vw, vh);
        }
      }
    } catch {
      // ignore storage errors
    }
    return clampPoint(vw - 184 - 18, vh - 64 - 18, 184, 64, vw, vh);
  });

  // Measure launcher size & keep position clamped on window resize
  useEffect(() => {
    const syncBounds = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ vw, vh });
      const el = launcherRef.current;
      const w = el ? el.offsetWidth : launcherSize.w;
      const h = el ? el.offsetHeight : launcherSize.h;
      if (el && (w !== launcherSize.w || h !== launcherSize.h)) {
        setLauncherSize({ w, h });
      }
      setPos((prev) => clampPoint(prev.x, prev.y, w, h, vw, vh));
    };

    syncBounds();
    window.addEventListener('resize', syncBounds);
    return () => window.removeEventListener('resize', syncBounds);
  }, [launcherSize.w, launcherSize.h, open, listening, loading, speaking]);

  // Auto-scroll chat history to newest reply
  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, open]);

  // Cancel speech synthesis cleanly on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const quickPrompts = useMemo(() => {
    if (!user && workspaceMode === 'CLOUD') {
      return [
        'Explain every section in Google Cloud Workspace',
        'How do I switch back to School ID Sign In?',
        'Open Cloud Fee Ledger',
        'Open School ID Sign In',
      ];
    }
    if (!user) {
      return [
        'I am a new user — explain all app sections & how to start',
        'Take me to Portal Sign In',
        'Start 3D Campus Tour',
        'Who is the Principal & what is Class 10 fee?',
      ];
    }
    if (user.role === 'ADMIN') {
      return [
        'Explain all 18 Admin sections in this portal',
        'How do I update School Branding & Merchant UPI?',
        'Open Activity Logs',
        'Open Wing Heads & Buildings',
      ];
    }
    if (user.role === 'WING_HEAD') {
      return [
        'Explain all 12 Wing Head editable sections',
        'How do I shift student sections & assign teacher logins?',
        'Open Wing Students',
        'Open Wing Timetable',
      ];
    }
    if (user.role === 'ENROLLMENT_STAFF') {
      return [
        'Explain all Enrollment Staff sections & CSV import',
        'How does student class shifting preserve data?',
        'Open Add & List Students',
        'Open Classes & Sections',
      ];
    }
    if (user.role === 'FEE_STAFF') {
      return [
        'Explain all Fee Staff sections & UTR approval',
        'Show 2027–28 official school & hostel fees',
        'Open Fee Ledger & UTR Desk',
      ];
    }
    if (user.role === 'TEACHER') {
      return [
        'Explain all 13 Teacher sections & dual shifted access',
        'How do I upload 3 GB PDF/XLSX in Homework & Notes?',
        'Open Student & Family Messages',
        'Open Chronosphere Lab',
      ];
    }
    return [
      'Explain all 15 Student & Family sections',
      'Show my class, marks, fees & Chronosphere summary',
      'How do I print my ID Card or pay fees via UPI QR?',
      'Open Fee Status & UPI Checkout',
    ];
  }, [user, workspaceMode]);

  const speakText = (txt: string) => {
    if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(txt);
    const hasDevanagari = /[\u0900-\u097F]/.test(txt);
    utter.lang = hasDevanagari ? (voiceLang === 'mr' ? 'mr-IN' : 'hi-IN') : 'en-IN';
    utter.rate = 1.02;
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const askAssistant = async (queryText: string) => {
    const q = queryText.trim();
    if (!q || loading) return;

    const historySnapshot = messages
      .filter((m, idx) => !(idx === 0 && m.role === 'assistant') && !m.isError)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setInput('');
    setLoading(true);
    try {
      const effectiveClientRole =
        user?.role || (workspaceMode === 'CLOUD' ? 'CLOUD_MEMBER' : 'GUEST');
      const res = await apiFetch('/api/assistant/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          role: effectiveClientRole,
          workspaceMode: workspaceMode || (user ? 'PORTAL' : 'GUEST'),
          language: voiceLang,
          history: historySnapshot,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg = data?.error || `Request failed (${res.status}). Please try again.`;
        setMessages((prev) => [...prev, { role: 'assistant', text: errMsg, isError: true }]);
        return;
      }

      const reply = data.reply || 'Here is what you requested.';
      const targetNav = data.suggestedTab || data.navigateTab || null;
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: reply,
          actionTab: data.actionTab || targetNav || null,
          actionTabLabel: data.actionTabLabel || null,
          searchTerm: data.searchTerm || null,
          websiteSources: Array.isArray(data.websiteSources) ? data.websiteSources : [],
        },
      ]);
      speakText(reply);
      if (targetNav && onNavigateTab) {
        onNavigateTab(targetNav, data.searchTerm || undefined);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Network error while contacting the MVA Assistant. Please check your connection and try again.',
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const toggleVoiceInput = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Voice recognition is not supported in this browser — type your question below.' },
      ]);
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = voiceLang === 'hi' ? 'hi-IN' : voiceLang === 'mr' ? 'mr-IN' : 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (transcript) askAssistant(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const persistPos = (next: Point) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const startDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-no-drag="true"]')) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }

    dragStateRef.current = {
      active: true,
      hasMoved: false,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pos.x,
      originY: pos.y,
    };
  };

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const ds = dragStateRef.current;
    if (!ds || !ds.active || ds.pointerId !== e.pointerId) return;

    const dx = e.clientX - ds.startClientX;
    const dy = e.clientY - ds.startClientY;

    if (!ds.hasMoved && Math.hypot(dx, dy) >= 5) {
      ds.hasMoved = true;
      setIsDragging(true);
    }

    if (ds.hasMoved) {
      const el = launcherRef.current;
      const w = el ? el.offsetWidth : launcherSize.w;
      const h = el ? el.offsetHeight : launcherSize.h;
      const clamped = clampPoint(ds.originX + dx, ds.originY + dy, w, h, window.innerWidth, window.innerHeight);
      setPos(clamped);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>, toggleOnTap: boolean) => {
    const ds = dragStateRef.current;
    if (!ds || !ds.active || ds.pointerId !== e.pointerId) return;

    dragStateRef.current = null;
    setIsDragging(false);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (ds.hasMoved) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
      const dx = e.clientX - ds.startClientX;
      const dy = e.clientY - ds.startClientY;
      const el = launcherRef.current;
      const w = el ? el.offsetWidth : launcherSize.w;
      const h = el ? el.offsetHeight : launcherSize.h;
      const finalPt = clampPoint(ds.originX + dx, ds.originY + dy, w, h, window.innerWidth, window.innerHeight);
      setPos(finalPt);
      persistPos(finalPt);
    } else if (toggleOnTap) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
      setOpen((o) => !o);
    }
  };

  const handleLauncherKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 36 : 14;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    e.preventDefault();
    const el = launcherRef.current;
    const w = el ? el.offsetWidth : launcherSize.w;
    const h = el ? el.offsetHeight : launcherSize.h;
    const next = clampPoint(pos.x + dx, pos.y + dy, w, h, window.innerWidth, window.innerHeight);
    setPos(next);
    persistPos(next);
  };

  const resetPosition = () => {
    const el = launcherRef.current;
    const w = el ? el.offsetWidth : launcherSize.w;
    const h = el ? el.offsetHeight : launcherSize.h;
    const def = getDefaultPoint(w, h, window.innerWidth, window.innerHeight);
    setPos(def);
    persistPos(def);
  };

  const copyMessage = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(idx);
      window.setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const mood: RobotMood = isDragging
    ? 'dragging'
    : listening
    ? 'listening'
    : loading
    ? 'thinking'
    : speaking
    ? 'speaking'
    : 'idle';

  const statusLabel =
    mood === 'dragging'
      ? 'Moving...'
      : mood === 'listening'
      ? 'Listening...'
      : mood === 'thinking'
      ? 'Thinking...'
      : mood === 'speaking'
      ? 'Speaking...'
      : 'How can I help you today?';

  // Compute smart viewport-clamped chat panel placement relative to current robot position
  const targetWidth = expanded ? 560 : 410;
  const panelWidth = Math.min(targetWidth, Math.max(280, viewport.vw - 24));
  const alignRight = pos.x + launcherSize.w / 2 > viewport.vw / 2;
  const rawPanelLeft = alignRight ? pos.x + launcherSize.w - panelWidth : pos.x;
  const panelLeft = Math.round(
    Math.min(Math.max(VIEWPORT_MARGIN, rawPanelLeft), Math.max(VIEWPORT_MARGIN, viewport.vw - panelWidth - VIEWPORT_MARGIN))
  );

  const spaceAbove = pos.y - VIEWPORT_MARGIN - 10;
  const spaceBelow = viewport.vh - (pos.y + launcherSize.h) - VIEWPORT_MARGIN - 10;
  const openAbove = spaceAbove >= 320 || spaceAbove >= spaceBelow;
  const maxAllowedHeight = expanded ? viewport.vh - 96 : 580;
  const panelMaxHeight = Math.round(
    Math.min(maxAllowedHeight, Math.max(240, openAbove ? spaceAbove : spaceBelow))
  );

  const panelPositionStyle: React.CSSProperties = openAbove
    ? {
        left: panelLeft,
        bottom: Math.max(VIEWPORT_MARGIN, viewport.vh - pos.y + 10),
        width: panelWidth,
        maxHeight: panelMaxHeight,
      }
    : {
        left: panelLeft,
        top: Math.max(VIEWPORT_MARGIN, pos.y + launcherSize.h + 10),
        width: panelWidth,
        maxHeight: panelMaxHeight,
      };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.section
            initial={{ opacity: 0, y: openAbove ? 12 : -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: openAbove ? 12 : -12, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            style={panelPositionStyle}
            aria-label="MVA Voice Assistant"
            className="fixed z-50 flex flex-col rounded-3xl border border-slate-200 dark:border-cyan-400/40 bg-white/95 dark:bg-[#06143D]/95 backdrop-blur-2xl shadow-2xl overflow-hidden"
          >
            {/* Header also acts as drag handle to move robot + chat together anywhere */}
            <div
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={(e) => endDrag(e, false)}
              onPointerCancel={(e) => endDrag(e, false)}
              title="Drag header to move assistant anywhere on the page"
              className="px-3.5 py-2.5 bg-gradient-to-r from-[#1D4ED8] to-[#0EA5E9] text-white flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing touch-none select-none"
            >
              <div className="flex items-center gap-2 min-w-0">
                <GripVertical className="w-4 h-4 text-blue-200/80 shrink-0" />
                <div className="w-9 h-9 rounded-xl bg-slate-950/35 border border-white/15 flex items-center justify-center shrink-0">
                  <LiveRobotAvatar mood={mood} size={34} trackCursor={false} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold truncate">MVA Voice Assistant</h2>
                  <div className="text-[11px] text-blue-100 truncate">
                    Live Campus Q&amp;A · Unlimited
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0" data-no-drag="true">
                <select
                  aria-label="Assistant language"
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as VoiceLangOption)}
                  className="h-7 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold px-1.5 border border-white/20 focus:outline-none cursor-pointer"
                >
                  <option value="auto" className="text-slate-900">Auto</option>
                  <option value="en" className="text-slate-900">EN</option>
                  <option value="hi" className="text-slate-900">हिन्दी</option>
                  <option value="hinglish" className="text-slate-900">Hinglish</option>
                  <option value="mr" className="text-slate-900">मराठी</option>
                </select>
                <button
                  type="button"
                  onClick={() => setExpanded((e) => !e)}
                  title={expanded ? 'Compact panel' : 'Expand panel'}
                  aria-label={expanded ? 'Compact assistant panel' : 'Expand assistant panel'}
                  className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                >
                  {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMessages([INITIAL_GREETING])}
                  title="Clear chat history"
                  aria-label="Clear chat history"
                  className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={resetPosition}
                  title="Reset robot position to bottom-right"
                  aria-label="Reset assistant position"
                  className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSpeakReplies((s) => {
                      if (s && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                        window.speechSynthesis.cancel();
                        setSpeaking(false);
                      }
                      return !s;
                    });
                  }}
                  aria-label={speakReplies ? 'Mute voice reply' : 'Enable voice reply'}
                  className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                >
                  {speakReplies ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close assistant"
                  className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-slate-50 dark:bg-slate-950/60">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                      m.role === 'user'
                        ? 'bg-[#1E3A8A] text-white'
                        : m.isError
                        ? 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div>{m.text}</div>
                    {m.role === 'assistant' && !m.isError && Array.isArray(m.websiteSources) && m.websiteSources.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {m.websiteSources.map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/80 text-[10px] font-medium text-blue-700 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-blue-900/70 transition-colors"
                          >
                            <Globe className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate max-w-[160px]">{src.title}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-75" />
                          </a>
                        ))}
                      </div>
                    )}
                    {m.role === 'assistant' && idx > 0 && !m.isError && (
                      <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        {m.actionTab && onNavigateTab ? (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(m.actionTab!, m.searchTerm || undefined)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                          >
                            <span>Open {m.actionTabLabel || m.actionTab}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => copyMessage(m.text, idx)}
                          aria-label="Copy answer"
                          className="inline-flex items-center gap-1 text-[10.5px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {copiedIndex === idx ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Thinking...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5 bg-white dark:bg-[#0F172A]">
              {quickPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => askAssistant(p)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors text-left"
                >
                  {p}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askAssistant(input);
              }}
              className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-[#0F172A]"
            >
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label="Voice input"
                className={`p-2 rounded-lg border transition-colors shrink-0 ${
                  listening
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask anything in any language & style (e.g. 'in bullets', 'हिंदी में')..."
                className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="p-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Movable Live Robot Floating Launcher */}
      <div
        ref={launcherRef}
        style={{ left: pos.x, top: pos.y }}
        className="fixed z-50 select-none"
      >
        <motion.button
          type="button"
          whileHover={isDragging ? undefined : { scale: 1.03 }}
          whileTap={isDragging ? undefined : { scale: 0.97 }}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={(e) => endDrag(e, true)}
          onPointerCancel={(e) => endDrag(e, false)}
          onClick={() => {
            if (suppressNextClickRef.current) return;
            setOpen((o) => !o);
          }}
          onKeyDown={handleLauncherKeyDown}
          aria-label="MVA Voice Assistant live robot. Click to open or drag anywhere on the page."
          aria-expanded={open}
          title="Click to chat · Drag anywhere on the page (or use arrow keys)"
          className={`group touch-none inline-flex items-center gap-2.5 pr-3.5 pl-1.5 py-1.5 rounded-2xl border backdrop-blur-xl shadow-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            isDragging
              ? 'cursor-grabbing scale-105 shadow-2xl border-amber-400 bg-[#1E3A8A] text-white dark:bg-[#07194E] dark:text-white'
              : 'cursor-grab border-slate-200/90 dark:border-cyan-400/35 bg-white/95 hover:bg-white dark:bg-[#061542]/82 dark:hover:bg-[#081C54]/92 text-slate-900 dark:text-white dark:shadow-[0_0_28px_rgba(14,165,233,0.3)]'
          }`}
        >
          <div className="shrink-0 flex items-center justify-center">
            <LiveRobotAvatar mood={mood} size={50} trackCursor={!isDragging} />
          </div>
          <div className="text-left leading-tight whitespace-nowrap shrink-0 pr-0.5 min-w-[116px]">
            <div className="text-xs font-bold tracking-tight flex items-center gap-1.5">
              <span>MVA Assistant</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] inline-block" aria-hidden="true" />
            </div>
            <div
              className={`text-[10.5px] font-medium mt-0.5 ${
                isDragging
                  ? 'text-amber-300'
                  : mood === 'listening'
                  ? 'text-rose-600 dark:text-rose-400'
                  : mood === 'speaking'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-blue-200/85'
              }`}
            >
              {statusLabel}
            </div>
          </div>
          <GripVertical
            className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
              isDragging
                ? 'text-amber-300 opacity-100'
                : 'text-slate-400 dark:text-blue-200/70 opacity-70 group-hover:opacity-100'
            }`}
          />
        </motion.button>
      </div>
    </>
  );
};
