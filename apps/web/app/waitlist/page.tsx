import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/fixit/site-chrome";
import { MarketWaitlist } from "@/components/fixit/market-waitlist";

export const metadata: Metadata = {
  title: "Not in your area yet? Join the waiting list — FixIt",
  description: "FixIt is opening city by city. Tell us where you are and whether you need a pro or are one, and we will write when we open there.",
};

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; state?: string; city?: string }>;
}) {
  const query = await searchParams;
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[640px] flex-1 px-6 py-12">
        <MarketWaitlist
          initialKind={query.kind === "contractor" ? "contractor" : "customer"}
          initialState={(query.state ?? "").toUpperCase().slice(0, 2)}
          initialCity={(query.city ?? "").slice(0, 80)}
        />
      </main>
      <SiteFooter />
    </div>
  );
}