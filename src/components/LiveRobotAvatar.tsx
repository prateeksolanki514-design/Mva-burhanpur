import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export type RobotMood = 'idle' | 'listening' | 'thinking' | 'speaking' | 'dragging';

interface LiveRobotAvatarProps {
  mood: RobotMood;
  size?: number;
  trackCursor?: boolean;
  className?: string;
}

export const LiveRobotAvatar: React.FC<LiveRobotAvatarProps> = ({
  mood,
  size = 56,
  trackCursor = true,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const prefersReducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [blinking, setBlinking] = useState(false);
  const [gaze, setGaze] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Natural eye blinking on idle / listening
  useEffect(() => {
    if (prefersReducedMotion) return;
    let blinkTimeout: number | undefined;
    let resetTimeout: number | undefined;

    const scheduleBlink = () => {
      const wait = 2600 + Math.random() * 2600;
      blinkTimeout = window.setTimeout(() => {
        setBlinking(true);
        resetTimeout = window.setTimeout(() => {
          setBlinking(false);
          scheduleBlink();
        }, 140);
      }, wait);
    };

    scheduleBlink();
    return () => {
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
      if (resetTimeout) window.clearTimeout(resetTimeout);
    };
  }, [prefersReducedMotion]);

  // Subtle pupil tracking toward the user's pointer across the page
  useEffect(() => {
    if (!trackCursor || prefersReducedMotion || mood === 'dragging') {
      setGaze({ x: 0, y: 0 });
      return;
    }

    let rafId = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const el = rootRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const maxOffset = 2.6;
        const factor = Math.min(1, dist / 240);
        setGaze({
          x: (dx / dist) * maxOffset * factor,
          y: (dy / dist) * maxOffset * factor,
        });
      });
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [trackCursor, prefersReducedMotion, mood]);

  const eyeColor =
    mood === 'listening'
      ? '#FB7185'
      : mood === 'speaking'
      ? '#34D399'
      : mood === 'thinking'
      ? '#FBBF24'
      : '#38BDF8';

  const antennaGlow =
    mood === 'listening'
      ? '#F43F5E'
      : mood === 'speaking'
      ? '#10B981'
      : '#F59E0B';

  const bodyBobAnimate = prefersReducedMotion
    ? {}
    : mood === 'dragging'
    ? { y: [0, -2, 0], rotate: [-3, 3, -3] }
    : mood === 'listening'
    ? { y: [0, -3.5, 0], scale: [1, 1.03, 1] }
    : mood === 'speaking'
    ? { y: [0, -2.5, 0], rotate: [0, -1.5, 1.5, 0] }
    : { y: [0, -3.5, 0] };

  const bodyBobTransition =
    mood === 'dragging'
      ? { duration: 0.45, repeat: Infinity, ease: 'easeInOut' as const }
      : mood === 'listening'
      ? { duration: 1.1, repeat: Infinity, ease: 'easeInOut' as const }
      : mood === 'speaking'
      ? { duration: 0.7, repeat: Infinity, ease: 'easeInOut' as const }
      : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' as const };

  return (
    <div
      ref={rootRef}
      style={{ width: size, height: size }}
      className={`relative select-none flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {/* Subtle acoustic / active aura ring when listening or speaking */}
      {!prefersReducedMotion && (mood === 'listening' || mood === 'speaking') && (
        <motion.span
          initial={{ scale: 0.85, opacity: 0.65 }}
          animate={{ scale: 1.35, opacity: 0 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeOut' }}
          className={`absolute inset-1 rounded-full border-2 pointer-events-none ${
            mood === 'listening' ? 'border-rose-400' : 'border-emerald-400'
          }`}
        />
      )}

      <motion.svg
        viewBox="0 0 80 84"
        width={size}
        height={size}
        className="overflow-visible drop-shadow-sm"
        animate={bodyBobAnimate}
        transition={bodyBobTransition}
      >
        <defs>
          <linearGradient id={`mvaRobotShell-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="55%" stopColor="#E2E8F0" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id={`mvaRobotNavy-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
          <linearGradient id={`mvaVisorGlass-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id={`mvaThruster-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Ground Shadow (shrinks slightly as robot hovers) */}
        <motion.ellipse
          cx="40"
          cy="79"
          rx="16"
          ry="3.2"
          fill="#0F172A"
          opacity={0.22}
          animate={
            prefersReducedMotion
              ? {}
              : { rx: [16, 13, 16], opacity: [0.24, 0.14, 0.24] }
          }
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Hover Thruster Flame (stronger when dragging or active) */}
        <motion.path
          d="M33 67 L40 77 L47 67 Z"
          fill={`url(#mvaThruster-${uid})`}
          animate={
            prefersReducedMotion
              ? {}
              : mood === 'dragging'
              ? { scaleY: [1, 1.45, 0.95], opacity: [0.95, 1, 0.85] }
              : { scaleY: [0.65, 1, 0.65], opacity: [0.55, 0.85, 0.55] }
          }
          style={{ transformOrigin: '40px 67px' }}
          transition={{ duration: mood === 'dragging' ? 0.25 : 1.1, repeat: Infinity }}
        />

        {/* Compact Rounded Robot Torso */}
        <rect
          x="24"
          y="48"
          width="32"
          height="20"
          rx="9"
          fill={`url(#mvaRobotNavy-${uid})`}
          stroke="#94A3B8"
          strokeWidth="1.5"
        />

        {/* Chest Core / Equalizer Badge */}
        <rect x="31" y="53" width="18" height="9" rx="4.5" fill="#0B1120" stroke="#334155" strokeWidth="1" />
        {mood === 'speaking' || mood === 'listening' ? (
          <g>
            {[0, 1, 2, 3].map((bar) => (
              <motion.rect
                key={bar}
                x={34 + bar * 3.5}
                y={55}
                width="2"
                height="5"
                rx="1"
                fill={eyeColor}
                animate={
                  prefersReducedMotion
                    ? {}
                    : { scaleY: [0.45, 1.2, 0.6, 1], opacity: [0.8, 1, 0.8] }
                }
                style={{ transformOrigin: `${35 + bar * 3.5}px 57.5px` }}
                transition={{
                  duration: 0.45,
                  repeat: Infinity,
                  delay: bar * 0.08,
                }}
              />
            ))}
          </g>
        ) : (
          <motion.circle
            cx="40"
            cy="57.5"
            r="2.6"
            fill="#FBBF24"
            animate={prefersReducedMotion ? {} : { opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 1.8, repeat: Infinity }}
          />
        )}

        {/* Articulated Left & Right Floating Arms */}
        <motion.g
          animate={
            prefersReducedMotion
              ? {}
              : mood === 'dragging'
              ? { rotate: [-18, -8, -18] }
              : { rotate: [0, -8, 0] }
          }
          style={{ transformOrigin: '22px 54px' }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="14" y="50" width="8" height="13" rx="4" fill={`url(#mvaRobotShell-${uid})`} stroke="#64748B" strokeWidth="1.2" />
        </motion.g>

        <motion.g
          animate={
            prefersReducedMotion
              ? {}
              : mood === 'listening' || mood === 'speaking'
              ? { rotate: [0, 26, 8, 24, 0] }
              : mood === 'dragging'
              ? { rotate: [18, 8, 18] }
              : { rotate: [0, 12, 0] }
          }
          style={{ transformOrigin: '58px 54px' }}
          transition={{ duration: mood === 'listening' ? 0.9 : 1.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="58" y="50" width="8" height="13" rx="4" fill={`url(#mvaRobotShell-${uid})`} stroke="#64748B" strokeWidth="1.2" />
        </motion.g>

        {/* Neck Connector */}
        <rect x="35" y="44" width="10" height="6" rx="2" fill="#475569" />

        {/* Antenna Stem + Live Signal Beacon */}
        <motion.g
          animate={
            prefersReducedMotion
              ? {}
              : { rotate: mood === 'dragging' ? [-8, 8, -8] : [-3, 3, -3] }
          }
          style={{ transformOrigin: '40px 14px' }}
          transition={{ duration: mood === 'dragging' ? 0.35 : 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <line x1="40" y1="15" x2="40" y2="7" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" />
          <motion.circle
            cx="40"
            cy="5.5"
            r="3.8"
            fill={antennaGlow}
            stroke="#FFFFFF"
            strokeWidth="1.2"
            animate={
              prefersReducedMotion
                ? {}
                : { scale: mood === 'listening' ? [1, 1.35, 1] : [1, 1.15, 1] }
            }
            style={{ transformOrigin: '40px 5.5px' }}
            transition={{ duration: mood === 'listening' ? 0.6 : 1.8, repeat: Infinity }}
          />
        </motion.g>

        {/* Side Audio Ear Pods */}
        <rect x="11" y="24" width="6" height="13" rx="3" fill="#F59E0B" stroke="#1E3A8A" strokeWidth="1.2" />
        <rect x="63" y="24" width="6" height="13" rx="3" fill="#F59E0B" stroke="#1E3A8A" strokeWidth="1.2" />

        {/* Robot Head Shell */}
        <rect
          x="16"
          y="14"
          width="48"
          height="32"
          rx="14"
          fill={`url(#mvaRobotShell-${uid})`}
          stroke="#1E3A8A"
          strokeWidth="2"
        />

        {/* Glass Visor */}
        <rect
          x="21"
          y="19"
          width="38"
          height="21"
          rx="9"
          fill={`url(#mvaVisorGlass-${uid})`}
          stroke="#334155"
          strokeWidth="1"
        />

        {/* Subtle Visor Glare */}
        <path
          d="M25 22.5 C31 20.5, 41 20.5, 49 22"
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="1.4"
          strokeLinecap="round"
          fill="none"
        />

        {/* Expressive Live Eyes (Blink + Gaze Tracking + Thinking Scan) */}
        <g transform={`translate(${gaze.x.toFixed(2)}, ${gaze.y.toFixed(2)})`}>
          {mood === 'thinking' ? (
            <motion.rect
              x="27"
              y="26.5"
              width="10"
              height="4"
              rx="2"
              fill={eyeColor}
              animate={prefersReducedMotion ? {} : { x: [26, 44, 26] }}
              transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
            />
          ) : blinking ? (
            <>
              <rect x="27" y="28" width="8" height="2.2" rx="1.1" fill={eyeColor} />
              <rect x="45" y="28" width="8" height="2.2" rx="1.1" fill={eyeColor} />
            </>
          ) : mood === 'listening' ? (
            <>
              <circle cx="31" cy="28.5" r="4.2" fill={eyeColor} />
              <circle cx="49" cy="28.5" r="4.2" fill={eyeColor} />
              <circle cx="32.2" cy="27.2" r="1.3" fill="#FFFFFF" />
              <circle cx="50.2" cy="27.2" r="1.3" fill="#FFFFFF" />
            </>
          ) : (
            <>
              <rect x="27" y="24.5" width="7.5" height="7.5" rx="3.4" fill={eyeColor} />
              <rect x="45.5" y="24.5" width="7.5" height="7.5" rx="3.4" fill={eyeColor} />
              <circle cx="29.4" cy="26.8" r="1.3" fill="#FFFFFF" />
              <circle cx="47.9" cy="26.8" r="1.3" fill="#FFFFFF" />
            </>
          )}
        </g>

        {/* Friendly Smile / Speaking Waveform Inside Lower Visor */}
        {mood === 'speaking' ? (
          <motion.path
            d="M33 35.5 Q40 38.5 47 35.5"
            stroke={eyeColor}
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
            animate={
              prefersReducedMotion
                ? {}
                : { d: ['M33 35.5 Q40 38.5 47 35.5', 'M33 35.5 Q40 33 47 35.5', 'M33 35.5 Q40 38.5 47 35.5'] }
            }
            transition={{ duration: 0.35, repeat: Infinity }}
          />
        ) : mood === 'dragging' ? (
          <circle cx="40" cy="35.5" r="2.1" fill={eyeColor} />
        ) : (
          <path
            d="M34.5 35 Q40 37.8 45.5 35"
            stroke={eyeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
        )}
      </motion.svg>
    </div>
  );
};
