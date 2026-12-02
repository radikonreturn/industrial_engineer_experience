import React from 'react';

/**
 * Clean monochrome industrial schematic visuals for Entry Screen industry cards.
 * Uses crisp vector linework matching the white industrial ERP design system.
 */
export default function IndustryVisual({ type, selected = false }) {
  const accent = selected ? '#18181b' : '#52525b';
  const muted = selected ? '#d4d4d8' : '#e4e4e7';
  const surface = selected ? '#f4f4f5' : '#fafafa';

  if (type === 'plastic') {
    return (
      <div
        className={`relative flex h-28 w-full items-center justify-center overflow-hidden rounded-md border transition-colors ${
          selected
            ? 'border-zinc-300 bg-zinc-50'
            : 'border-zinc-200/80 bg-zinc-50/60'
        }`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 320 112"
          className="h-full w-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Subtle technical blueprint grid */}
          <path
            d="M0 28H320M0 56H320M0 84H320M64 0V112M128 0V112M192 0V112M256 0V112"
            stroke="#f4f4f5"
            strokeWidth="1"
          />
          {/* Machine Base Bed */}
          <rect
            x="28"
            y="80"
            width="264"
            height="14"
            rx="2"
            fill={surface}
            stroke={accent}
            strokeWidth="1.5"
          />
          {/* Clamping Unit & Tie Bars */}
          <rect
            x="38"
            y="36"
            width="28"
            height="44"
            rx="2"
            fill="#ffffff"
            stroke={accent}
            strokeWidth="1.5"
          />
          <rect
            x="118"
            y="36"
            width="24"
            height="44"
            rx="2"
            fill="#ffffff"
            stroke={accent}
            strokeWidth="1.5"
          />
          <line x1="66" y1="45" x2="118" y2="45" stroke={accent} strokeWidth="1.5" />
          <line x1="66" y1="71" x2="118" y2="71" stroke={accent} strokeWidth="1.5" />
          {/* Mold Halves */}
          <rect
            x="76"
            y="40"
            width="16"
            height="36"
            rx="1.5"
            fill={muted}
            stroke={accent}
            strokeWidth="1.5"
          />
          <rect
            x="94"
            y="40"
            width="16"
            height="36"
            rx="1.5"
            fill="#ffffff"
            stroke={accent}
            strokeWidth="1.5"
          />
          {/* Injection Barrel & Nozzle */}
          <rect
            x="142"
            y="50"
            width="112"
            height="16"
            rx="2"
            fill="#ffffff"
            stroke={accent}
            strokeWidth="1.5"
          />
          {/* Heater Bands */}
          <line x1="164" y1="50" x2="164" y2="66" stroke={accent} strokeWidth="1.5" />
          <line x1="184" y1="50" x2="184" y2="66" stroke={accent} strokeWidth="1.5" />
          <line x1="204" y1="50" x2="204" y2="66" stroke={accent} strokeWidth="1.5" />
          {/* Resin Hopper */}
          <path
            d="M212 20H248L238 50H222L212 20Z"
            fill="#ffffff"
            stroke={accent}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <line x1="216" y1="30" x2="244" y2="30" stroke={muted} strokeWidth="1.5" />
          {/* Hydraulic Drive Block */}
          <rect
            x="254"
            y="44"
            width="28"
            height="36"
            rx="2"
            fill={surface}
            stroke={accent}
            strokeWidth="1.5"
          />
          <circle cx="268" cy="58" r="5" fill="#ffffff" stroke={accent} strokeWidth="1.5" />
        </svg>
      </div>
    );
  }

  if (type === 'textile') {
    return (
      <div
        className={`relative flex h-28 w-full items-center justify-center overflow-hidden rounded-md border transition-colors ${
          selected
            ? 'border-zinc-300 bg-zinc-50'
            : 'border-zinc-200/80 bg-zinc-50/60'
        }`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 320 112"
          className="h-full w-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Subtle technical blueprint grid */}
          <path
            d="M0 28H320M0 56H320M0 84H320M64 0V112M128 0V112M192 0V112M256 0V112"
            stroke="#f4f4f5"
            strokeWidth="1"
          />
          {/* Loom Frame Base */}
          <rect
            x="32"
            y="82"
            width="256"
            height="12"
            rx="2"
            fill={surface}
            stroke={accent}
            strokeWidth="1.5"
          />
          {/* Warp Yarn Beam (Left) */}
          <circle cx="64" cy="54" r="22" fill="#ffffff" stroke={accent} strokeWidth="1.5" />
          <circle cx="64" cy="54" r="10" fill={muted} stroke={accent} strokeWidth="1.5" />
          <circle cx="64" cy="54" r="3" fill={accent} />
          {/* Heddle / Shedding Frame (Center) */}
          <rect
            x="118"
            y="24"
            width="84"
            height="58"
            rx="2"
            fill="#ffffff"
            stroke={accent}
            strokeWidth="1.5"
          />
          {/* Warp & Weft Woven Mesh Detail */}
          <path
            d="M132 34V72M146 34V72M160 34V72M174 34V72M188 34V72"
            stroke={muted}
            strokeWidth="1.5"
          />
          <path
            d="M126 42H194M126 53H194M126 64H194"
            stroke={accent}
            strokeWidth="1.25"
          />
          {/* Thread Tension Guides */}
          <line x1="86" y1="42" x2="118" y2="42" stroke={accent} strokeWidth="1.5" />
          <line x1="86" y1="64" x2="118" y2="64" stroke={accent} strokeWidth="1.5" />
          {/* Finished Fabric Sheet flowing to Take-Up Roll */}
          <path
            d="M202 42H242M202 53H242M202 64H242"
            stroke={accent}
            strokeWidth="1.5"
          />
          {/* Finished Fabric Take-Up Roll (Right) */}
          <circle cx="256" cy="56" r="20" fill="#ffffff" stroke={accent} strokeWidth="1.5" />
          <circle cx="256" cy="56" r="11" fill={surface} stroke={accent} strokeWidth="1.25" />
          <circle cx="256" cy="56" r="3.5" fill={accent} />
        </svg>
      </div>
    );
  }

  // Generic industrial factory schematic fallback for future industries
  return (
    <div
      className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-md border border-zinc-200/80 bg-zinc-50/60"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 320 112"
        className="h-full w-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M48 88V48L104 68V48L160 68V48L216 68V34H272V88H48Z"
          fill="#ffffff"
          stroke={accent}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
