import { Suspense } from "react";
import { RequestQuotePage } from "@/components/fixit/request-quote";

export const metadata = { title: "Free Home Repair Quotes in Akron, Ohio — FixIt" };

export default function Page() {
  return (
    <Suspense>
      <RequestQuotePage />
    </Suspense>
  );
}
