import { Suspense } from "react";
import type { Metadata } from "next";
import { RequestQuotePage } from "@/components/fixit/request-quote";
import { isBackendConfigured, resolveVisitorCity } from "@/lib/fixit-server";
import { placeName } from "@/lib/markets";
import { requestTitle } from "@/lib/page-titles";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ city?: string }> }): Promise<Metadata> {
  const { city } = await searchParams;
  const chosen = (await isBackendConfigured()) ? (await resolveVisitorCity(city)).chosenCity : null;
  return { title: requestTitle(placeName(chosen)) };
}

export default function Page() {
  return (
    <Suspense>
      <RequestQuotePage />
    </Suspense>
  );
}