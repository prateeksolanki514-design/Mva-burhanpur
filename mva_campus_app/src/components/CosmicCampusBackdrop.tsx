import React from 'react';

interface CosmicCampusBackdropProps {
  darkMode?: boolean;
}

export const CosmicCampusBackdrop: React.FC<CosmicCampusBackdropProps> = ({ darkMode = true }) => {
  if (!darkMode) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-gradient-to-b from-[#DCEBFF] via-[#EEF5FF] to-[#F8FBFF]"
      >
        <div
          className="mva-bg-nebula-a absolute -left-24 top-[14%] w-[740px] h-[560px] rounded-full opacity-60 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(37, 99, 235, 0.24) 0%, rgba(14, 165, 233, 0.1) 55%, transparent 75%)',
          }}
        />
        <div
          className="mva-bg-nebula-b absolute right-[-120px] top-[18%] w-[620px] h-[620px] rounded-full opacity-55 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(59, 130, 246, 0.22) 0%, rgba(251, 191, 36, 0.12) 52%, transparent 75%)',
          }}
        />

        <svg
          className="mva-bg-orbit-cw absolute inset-0 w-full h-full opacity-60"
          viewBox="0 0 1600 900"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
        >
          <defs>
            <linearGradient id="lightOrbitBlue" x1="0" y1="200" x2="1400" y2="750" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.12" />
              <stop offset="50%" stopColor="#0EA5E9" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.12" />
            </linearGradient>
            <path
              id="lightBluePath"
              d="M -140 510 A 760 275 -11 1 0 1380 510 A 760 275 -11 1 0 -140 510"
            />
          </defs>
          <ellipse
            cx="620"
            cy="510"
            rx="760"
            ry="275"
            transform="rotate(-11 620 510)"
            stroke="url(#lightOrbitBlue)"
            strokeWidth="1.8"
          />
          <circle r="5" fill="#0EA5E9" opacity="0.75">
            <animateMotion dur="18s" repeatCount="indefinite" path="M -130 655 A 760 275 -11 1 0 1370 365 A 760 275 -11 1 0 -130 655" />
          </circle>
        </svg>

        <svg
          className="mva-bg-orbit-ccw absolute inset-0 w-full h-full opacity-55"
          viewBox="0 0 1600 900"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
        >
          <defs>
            <linearGradient id="lightOrbitGold" x1="100" y1="300" x2="1450" y2="700" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.08" />
              <stop offset="48%" stopColor="#F59E0B" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0.12" />
            </linearGradient>
          </defs>
          <ellipse
            cx="660"
            cy="525"
            rx="840"
            ry="320"
            transform="rotate(-7 660 525)"
            stroke="url(#lightOrbitGold)"
            strokeWidth="1.4"
          />
          <circle r="4.5" fill="#F59E0B" opacity="0.75">
            <animateMotion dur="22s" repeatCount="indefinite" path="M 1495 422 A 840 320 -7 1 0 -175 628 A 840 320 -7 1 0 1495 422" />
          </circle>
        </svg>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#02081B]"
      style={{
        backgroundImage:
          'linear-gradient(160deg, #02081B 0%, #04133D 46%, #030B24 100%)',
      }}
    >
      {/* Continuously Drifting Ambient Nebula Blooms */}
      <div
        className="mva-bg-nebula-a absolute -left-28 top-[16%] w-[920px] h-[680px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(14, 116, 255, 0.36) 0%, rgba(14, 65, 190, 0.2) 45%, transparent 74%)',
        }}
      />
      <div
        className="mva-bg-nebula-b absolute right-[-140px] top-[12%] w-[820px] h-[720px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(37, 99, 235, 0.32) 0%, rgba(14, 165, 233, 0.16) 46%, transparent 74%)',
        }}
      />
      <div
        className="mva-bg-nebula-a absolute left-[28%] bottom-[-180px] w-[860px] h-[420px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(56, 189, 248, 0.24) 0%, rgba(251, 191, 36, 0.08) 52%, transparent 76%)',
        }}
      />

      {/* Layer 1: Slowly Rotating Cyan Orbital Rings + Travelling Light Pulse */}
      <svg
        className="mva-bg-orbit-cw absolute inset-[-8%] w-[116%] h-[116%]"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="mvaOrbitCyan" x1="40" y1="220" x2="1520" y2="760" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.08" />
            <stop offset="30%" stopColor="#38BDF8" stopOpacity="0.62" />
            <stop offset="65%" stopColor="#60A5FA" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.72" />
          </linearGradient>
          <radialGradient id="cometCyan" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="1" />
            <stop offset="45%" stopColor="#38BDF8" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse
          cx="760"
          cy="470"
          rx="790"
          ry="285"
          transform="rotate(-11 760 470)"
          stroke="url(#mvaOrbitCyan)"
          strokeWidth="2"
        />
        <ellipse
          cx="790"
          cy="475"
          rx="940"
          ry="390"
          transform="rotate(9 790 475)"
          stroke="url(#mvaOrbitCyan)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <circle r="11" fill="url(#cometCyan)">
          <animateMotion
            dur="16s"
            repeatCount="indefinite"
            path="M -15 620 A 790 285 -11 1 0 1535 320 A 790 285 -11 1 0 -15 620"
          />
        </circle>
      </svg>

      {/* Layer 2: Counter-Rotating Gold Orbital Track + Gold Light Pulse */}
      <svg
        className="mva-bg-orbit-ccw absolute inset-[-8%] w-[116%] h-[116%]"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="mvaOrbitGold" x1="0" y1="540" x2="1360" y2="260" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.12" />
            <stop offset="35%" stopColor="#F59E0B" stopOpacity="0.72" />
            <stop offset="72%" stopColor="#FDE68A" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.08" />
          </linearGradient>
          <radialGradient id="cometGold" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FEF3C7" stopOpacity="1" />
            <stop offset="45%" stopColor="#FBBF24" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse
          cx="780"
          cy="480"
          rx="860"
          ry="330"
          transform="rotate(-7 780 480)"
          stroke="url(#mvaOrbitGold)"
          strokeWidth="1.7"
        />
        <circle r="10" fill="url(#cometGold)">
          <animateMotion
            dur="21s"
            repeatCount="indefinite"
            path="M 1634 375 A 860 330 -7 1 0 -74 585 A 860 330 -7 1 0 1634 375"
          />
        </circle>
      </svg>

      {/* Layer 3: Sweeping Horizon Energy Beam + Floating Parallax Sapphire Orbs & Twinkling Stars */}
      <svg
        className="mva-bg-horizon absolute inset-0 w-full h-full"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="mvaFloorBeam" x1="0" y1="840" x2="1600" y2="840" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.06" />
            <stop offset="28%" stopColor="#38BDF8" stopOpacity="0.75" />
            <stop offset="50%" stopColor="#93C5FD" stopOpacity="0.98" />
            <stop offset="75%" stopColor="#38BDF8" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.06" />
          </linearGradient>
        </defs>
        <path d="M-120 858 Q 780 790 1720 858" stroke="url(#mvaFloorBeam)" strokeWidth="2.8" />
        <path d="M-120 864 Q 780 806 1720 864" stroke="#38BDF8" strokeOpacity="0.25" strokeWidth="7" />
      </svg>

      {/* Drifting Glossy Cobalt Spheres */}
      <svg className="mva-bg-orb-a absolute inset-0 w-full h-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" fill="none">
        <defs>
          <radialGradient id="orbGradA" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#93C5FD" />
            <stop offset="45%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#040D2A" />
          </radialGradient>
        </defs>
        <circle cx="1340" cy="140" r="11" fill="url(#orbGradA)" opacity="0.9" />
        <circle cx="144" cy="398" r="7" fill="url(#orbGradA)" opacity="0.75" />
        <circle cx="860" cy="735" r="2.2" fill="#7DD3FC" opacity="0.75" />
        <circle cx="290" cy="190" r="1.8" fill="#E0F2FE" opacity="0.85" />
        <circle cx="1115" cy="95" r="1.8" fill="#E0F2FE" opacity="0.75" />
      </svg>

      <svg className="mva-bg-orb-b absolute inset-0 w-full h-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" fill="none">
        <defs>
          <radialGradient id="orbGradB" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="45%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#040D2A" />
          </radialGradient>
        </defs>
        <circle cx="988" cy="798" r="17" fill="url(#orbGradB)" opacity="0.88" />
        <circle cx="38" cy="790" r="9" fill="url(#orbGradB)" opacity="0.8" />
        <circle cx="678" cy="402" r="5" fill="#93C5FD" opacity="0.7" />
        <circle cx="885" cy="155" r="2" fill="#FDE68A" opacity="0.8" />
        <circle cx="480" cy="110" r="1.5" fill="#BAE6FD" opacity="0.7" />
        <circle cx="1495" cy="275" r="1.8" fill="#93C5FD" opacity="0.65" />
      </svg>
    </div>
  );
};
