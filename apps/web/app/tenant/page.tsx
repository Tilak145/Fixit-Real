import { TenantApp } from "@/components/tenant/tenant-app";

// Reached from a private invitation link, so search engines have no use for it.
export const metadata = { title: "Your Home — FixIt", robots: { index: false, follow: false } };

export default function Page() {
  return <TenantApp />;
}
