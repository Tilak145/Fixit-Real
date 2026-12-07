// The few building blocks the property dashboard shares.
import Link from "next/link";
import { Inbox, Loader2 } from "lucide-react";

export const field =
  "mt-1 h-11 w-full rounded-lg border border-[#C3CDDD] bg-white px-3 text-[14px] font-normal text-[#0B1B33] outline-none transition-colors placeholder:text-[#7A869C] hover:border-[#9DABC4] focus:border-[#F26B1D] focus:ring-2 focus:ring-[#F26B1D]/30";

const buttonBase =
  "inline-flex items-center justify-center gap-1.5 rounded-lg font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#F26B1D] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

export const primaryButton = `${buttonBase} bg-[#D9560B] px-5 py-2.5 text-[14px] text-white shadow-sm hover:bg-[#C14B08]`;

export const quietButton = `${buttonBase} border border-[#C3CDDD] bg-white px-3 py-2 text-[13px] text-[#33466B] hover:border-[#9DABC4] hover:bg-[#F3F6FB]`;

/** The browser's "Choose file" button, dressed like the other buttons. */
export const fileInput =
  "mt-1 block w-full text-[13px] font-normal text-[#475569] file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-[#C3CDDD] file:bg-white file:px-3 file:py-2 file:text-[13px] file:font-bold file:text-[#33466B] hover:file:bg-[#F3F6FB]";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[28px] font-bold leading-tight">{title}</h1>
        <p className="mt-0.5 text-[14px] text-[#475569]">{subtitle}</p>
      </div>
      {children ? <div className="flex flex-wrap gap-2 print:hidden">{children}</div> : null}
    </div>
  );
}

export function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-2xl border border-[#E4E9F1] bg-white p-5 shadow-sm">
      <h2 className="mb-3 font-display text-[18px] font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center justify-center gap-2 p-8 text-[14px] text-[#475569]">
      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      {label}
    </p>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-[#F3B9B5] bg-[#FFF6F5] p-6 text-center">
      <p className="mb-3 text-[14px] text-[#B42318]">{message}</p>
      <button type="button" onClick={onRetry} className={quietButton}>Try again</button>
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="mb-4 rounded-2xl border border-[#E4E9F1] bg-white px-6 py-10 text-center shadow-sm">
      <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-[#EEF2F9] text-[#33466B]">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </span>
      <p className="font-display text-[17px] font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-[380px] text-[14px] text-[#475569]">{body}</p>
    </div>
  );
}

/** The FixIt mark for dark header bars. */
export function Logo() {
  return (
    <Link href="/" aria-label="FixIt home" className="flex items-center gap-2.5">
      <svg width="42" height="36" viewBox="0 0 46 40" aria-hidden="true">
        <path d="M23 1 1 20h6v19h32V20h6z" fill="#F26B1D" />
        <path d="M17 22h5v5h-5zm7 0h5v5h-5zm-7 7h5v5h-5zm7 0h5v5h-5z" fill="#fff" />
      </svg>
      <span className="leading-none">
        <span className="block font-display text-[25px] font-bold text-white">
          Fix<span className="text-[#F26B1D]">It</span>
        </span>
        <span className="block text-[10px] font-bold tracking-[0.14em] text-white">LOCAL SERVICES</span>
      </span>
    </Link>
  );
}
