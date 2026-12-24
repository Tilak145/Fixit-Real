import Link from "next/link";

/**
 * The FixIt mark: a line-drawn house (orange roof, navy walls, or white on a dark
 * background) with an orange wrench inside. Drawn in code so it stays sharp at any size.
 */
export function LogoMark({ dark = false, width = 36, height = 32 }: { dark?: boolean; width?: number; height?: number }) {
  return (
    <svg width={width} height={height} viewBox="0 0 100 90" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 43.9 50 3.5 96.8 43.9" stroke="#FF8120" strokeWidth="7" />
      <path d="M16.3 36V86.2H84.4V36" stroke={dark ? "#FFFFFF" : "#10294A"} strokeWidth="8.2" />
      <path d="M65.2 49A8.2 8.2 0 1 1 57 40.8" stroke="#FF8120" strokeWidth="7.4" />
      <path d="M51.3 54.9 34.2 72.8" stroke="#FF8120" strokeWidth="7.4" />
    </svg>
  );
}

export function FixItLogo({ dark = false }: { dark?: boolean }) {
  return (
    <Link href="/" className="inline-flex flex-none items-center gap-2 whitespace-nowrap">
      <LogoMark dark={dark} />
      <span>
        <span
          className={`block font-display font-bold text-[22px] leading-none ${dark ? "text-white" : "text-secondary"}`}
        >
          Fix<span className="text-accent">It</span>
        </span>
        <span
          className={`block text-[8px] font-bold tracking-[0.2em] ${dark ? "text-[#4D8FE0]" : "text-primary"}`}
        >
          LOCAL SERVICES
        </span>
      </span>
    </Link>
  );
}
