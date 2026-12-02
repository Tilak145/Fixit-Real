import type { Metadata } from "next";
import { ProviderSignUpPage } from "@/components/fixit/provider-signup";
import { isBackendConfigured, resolveVisitorCity } from "@/lib/fixit-server";
import { placeName } from "@/lib/markets";
import { proJoinTitle } from "@/lib/page-titles";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ city?: string }> }): Promise<Metadata> {
  const { city } = await searchParams;
  const chosen = (await isBackendConfigured()) ? (await resolveVisitorCity(city)).chosenCity : null;
  return { title: proJoinTitle(placeName(chosen)) };
}

export default function Page() {
  return <ProviderSignUpPage />;
}