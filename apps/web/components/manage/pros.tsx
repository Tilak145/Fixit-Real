"use client";

// Everyone who has quoted or worked for this account, with the ones worth keeping.
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import type { Organization } from "@/lib/manage-model";
import { money } from "@/lib/repair-model";
import { listOrgPros, setProSaved } from "@/components/manage/planning-data";
import { EmptyState, ErrorState, Loading, quietButton } from "@/components/manage/ui";

export const orgProsQuery = (organizationId: string) => ({
  queryKey: ["manage", "pros", organizationId],
  queryFn: () => listOrgPros(organizationId),
});

export function Pros({ organization }: { organization: Organization }) {
  const queryClient = useQueryClient();
  const pros = useQuery(orgProsQuery(organization.id));
  const save = useMutation({
    mutationFn: (input: { id: string; saved: boolean }) => setProSaved(organization.id, input.id, input.saved),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["manage", "pros"] }),
  });

  if (pros.isPending) return <Loading label="Loading your pros…" />;
  if (pros.isError) return <ErrorState message={(pros.error as Error).message} onRetry={() => pros.refetch()} />;

  return (
    <>
      <h1 className="mb-1 font-display text-[28px] font-bold">Your pros</h1>
      <p className="mb-4 text-[13.5px] text-[#475569]">
        Professionals who have quoted or worked for you. Saved ones are marked when they send a price.
      </p>
      {save.error ? <p role="alert" className="mb-2 text-[13.5px] text-[#B42318]">{(save.error as Error).message}</p> : null}
      {pros.data.length === 0 ? (
        <EmptyState title="No pros yet" body="Once a professional sends you a price, they appear here." />
      ) : (
        <ul className="grid gap-3">
          {pros.data.map((pro) => (
            <li key={pro.provider_id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4E9F1] bg-white p-4 shadow-sm">
              <span className="min-w-0">
                <strong className="flex items-center gap-1.5 text-[15.5px]">
                  {pro.saved ? <Star className="h-4 w-4 flex-none fill-[#F5A623] text-[#F5A623]" aria-label="Saved" /> : null}
                  {pro.listed ? <Link href={`/pros/${pro.provider_id}`} className="hover:underline">{pro.business_name}</Link> : pro.business_name}
                </strong>
                <span className="block text-[13px] text-[#475569]">
                  {pro.prices} {pro.prices === 1 ? "price" : "prices"} · {pro.completed} of {pro.jobs} {pro.jobs === 1 ? "job" : "jobs"} finished · {money(pro.spent_cents)} on finished work
                  {pro.last_at ? ` · last ${new Date(pro.last_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}
                </span>
              </span>
              <button type="button" disabled={save.isPending} className={quietButton} onClick={() => save.mutate({ id: pro.provider_id, saved: !pro.saved })}>
                {pro.saved ? "Remove from saved" : "Save pro"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
