/**
 * Original tactical artwork (no game assets): radar rings + sweep, grid, crosshair ticks and
 * CT/T side lights. Pure SVG/CSS, aria-hidden, GPU-cheap, sweep disabled by prefers-reduced-motion.
 */
export function TacticalBackdrop({ intensity = 1 }: { intensity?: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="grid-backdrop absolute inset-0 opacity-70" />
      <div
        className="absolute -top-1/3 -left-1/4 h-[70%] w-[60%] rounded-full blur-3xl"
        style={{
          background: 'radial-gradient(closest-side, oklch(0.71 0.14 245 / 22%), transparent)',
          opacity: intensity,
        }}
      />
      <div
        className="absolute -right-1/4 -bottom-1/3 h-[70%] w-[60%] rounded-full blur-3xl"
        style={{
          background: 'radial-gradient(closest-side, oklch(0.83 0.14 92 / 16%), transparent)',
          opacity: intensity,
        }}
      />
      <svg
        viewBox="0 0 600 600"
        className="absolute top-1/2 right-[-8%] hidden h-[130%] -translate-y-1/2 opacity-60 md:block"
      >
        <defs>
          <radialGradient id="radar-fade" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="oklch(0.9 0.19 131)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="oklch(0.9 0.19 131)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="oklch(0.9 0.19 131)" stopOpacity="0" />
            <stop offset="100%" stopColor="oklch(0.9 0.19 131)" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <circle cx="300" cy="300" r="290" fill="url(#radar-fade)" />
        {[70, 140, 210, 280].map((r) => (
          <circle
            key={r}
            cx="300"
            cy="300"
            r={r}
            fill="none"
            stroke="oklch(0.9 0.19 131 / 0.18)"
            strokeWidth="1"
          />
        ))}
        <line x1="10" y1="300" x2="590" y2="300" stroke="oklch(0.9 0.19 131 / 0.12)" />
        <line x1="300" y1="10" x2="300" y2="590" stroke="oklch(0.9 0.19 131 / 0.12)" />
        {Array.from({ length: 36 }, (_, i) => (
          <line
            key={i}
            x1="300"
            y1="12"
            x2="300"
            y2={i % 3 === 0 ? 26 : 19}
            stroke="oklch(0.9 0.19 131 / 0.3)"
            transform={`rotate(${i * 10} 300 300)`}
          />
        ))}
        <g className="vgl-sweep">
          <path d="M300 300 L590 300 A290 290 0 0 0 505 95 Z" fill="url(#sweep)" />
        </g>
        <circle cx="402" cy="214" r="5" fill="oklch(0.71 0.14 245)" />
        <circle cx="218" cy="380" r="5" fill="oklch(0.83 0.14 92)" />
        <circle cx="352" cy="410" r="4" fill="oklch(0.9 0.19 131)" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink to-transparent" />
    </div>
  );
}

/** Crosshair glyph used as a section marker. */
export function Crosshair({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M12 2v6M12 16v6M2 12h6M16 12h6" strokeLinecap="round" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function HudLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="hud-label flex items-center gap-2 text-lime-brand">
      <Crosshair className="h-3 w-3" />
      {children}
    </p>
  );
}
