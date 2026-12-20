"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/app/states";
import { requireSupabase } from "@/lib/supabase";

interface Account {
  id: string;
  name: string;
  kind: "landlord" | "company";
  status: "pending" | "approved" | "rejected";
  phone: string | null;
  owner_email: string | null;
  created_at: string;
  properties: number;
  units: number;
  requests: number;
  open_requests: number;
}

const STATUS = {
  pending: { label: "Waiting for you", className: "bg-[#FFF4E5] text-[#8A4B00]" },
  approved: { label: "Approved", className: "bg-[#E6F4EA] text-[#136C34]" },
  rejected: { label: "Locked out", className: "bg-[#FDE7E7] text-[#B42318]" },
};

async function accounts(): Promise<Account[]> {
  const { data, error } = await requireSupabase().rpc("admin_property_accounts");
  if (error) throw new Error(error.message);
  return (data ?? []) as Account[];
}

const SECTION: Record<string, string> = { tenants: "Tenants", calendar: "Calendar", pros: "Your pros", money: "Money", team: "Team" };

async function planByAccount(): Promise<Record<string, string>> {
  const { data, error } = await requireSupabase().rpc("admin_property_plans");
  if (error) throw new Error(error.message);
  return Object.fromEntries(((data ?? []) as Array<{ organization_id: string; plan: string }>).map((row) => [row.organization_id, row.plan]));
}

async function freeSections(): Promise<Array<{ feature: string; free: boolean }>> {
  const { data, error } = await requireSupabase().rpc("admin_property_features");
  if (error) throw new Error(error.message);
  return (data ?? []) as Array<{ feature: string; free: boolean }>;
}

/**
 * Landlords and property managers: how many there are, how busy, and the
 * owner's decision on which may use property management and send jobs to
 * professionals. Companies wait for that decision; landlords may start at once
 * and can be locked out here, which closes their whole dashboard.
 */
export function AdminPropertyAccounts() {
  const queryClient = useQueryClient();
  const plans = useQuery({ queryKey: ["admin-property-plans"], queryFn: planByAccount });
  const features = useQuery({ queryKey: ["admin-property-features"], queryFn: freeSections });
  const change = useMutation({
    mutationFn: async (input: { rpc: "set_property_plan" | "set_property_feature"; args: Record<string, unknown> }) => {
      const { error } = await requireSupabase().rpc(input.rpc, input.args);
      if (error) throw new Error(error.message);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-property-plans"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-property-features"] }),
      ]),
  });
  const list = useQuery({ queryKey: ["admin-property-accounts"], queryFn: accounts, refetchInterval: 60_000 });
  const decide = useMutation({
    mutationFn: async (input: { id: string; status: Account["status"] }) => {
      const { error } = await requireSupabase().rpc("decide_organization", { p_org: input.id, p_status: input.status });
      if (error) throw new Error(error.message);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin-property-accounts"] }),
  });

  if (list.isPending) return <LoadingState title="Loading property accounts…" />;
  if (list.isError) {
    return <ErrorState title="Could not load property accounts" description={(list.error as Error).message} />;
  }
  const rows = list.data;
  const sum = (key: "properties" | "units" | "requests" | "open_requests") => rows.reduce((total, row) => total + row[key], 0);
  const counts = [
    { label: "Landlords", value: rows.filter((row) => row.kind === "landlord").length },
    { label: "Property managers", value: rows.filter((row) => row.kind === "company").length },
    { label: "Waiting for approval", value: rows.filter((row) => row.status === "pending").length },
    { label: "Properties", value: sum("properties") },
    { label: "Units", value: sum("units") },
    { label: "Repair requests", value: sum("requests") },
    { label: "Open now", value: sum("open_requests") },
  ];

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {counts.map((count) => (
          <Card key={count.label}>
            <CardContent className="p-4">
              <div className="font-display text-2xl font-semibold tabular-nums">{count.value}</div>
              <div className="text-[12.5px] text-muted-foreground">{count.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {decide.isError || change.isError ? (
        <p role="alert" className="text-sm text-destructive">{((decide.error ?? change.error) as Error).message}</p>
      ) : null}

      <Card>
        <CardContent className="p-4">
          <h2 className="font-display text-[16px] font-semibold">What free accounts can use</h2>
          <p className="mb-3 text-[13px] text-muted-foreground">
            Overview, Properties and Maintenance are always free. Tick a section to give it to free accounts too. Paid accounts get everything.
          </p>
          <div className="flex flex-wrap gap-4">
            {(features.data ?? []).map((section) => (
              <label key={section.feature} className="flex items-center gap-2 text-[14px] font-semibold">
                <input
                  type="checkbox"
                  checked={section.free}
                  disabled={change.isPending}
                  onChange={(event) => change.mutate({ rpc: "set_property_feature", args: { p_feature: section.feature, p_free: event.target.checked } })}
                />
                {SECTION[section.feature] ?? section.feature}
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      {rows.length === 0 ? (
        <EmptyState title="No property accounts yet" description="Landlords and property managers appear here after they set up an account." />
      ) : (
        <ul className="grid gap-3">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <strong className="break-words font-display text-[16px]">{row.name}</strong>
                  <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${STATUS[row.status].className}`}>{STATUS[row.status].label}</span>
                </p>
                <p className="break-words text-[13px] text-muted-foreground">
                  {row.kind === "company" ? "Property manager" : "Landlord"} • {row.owner_email ?? "no email"}
                  {row.phone ? ` • ${row.phone}` : ""} • joined {new Date(row.created_at).toLocaleDateString("en-US")}
                </p>
                <p className="text-[13px] text-muted-foreground">
                  {row.properties} properties • {row.units} units • {row.requests} requests ({row.open_requests} open)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] font-bold">{plans.data?.[row.id] === "paid" ? "Paid plan" : "Free plan"}</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={change.isPending || !plans.data}
                  onClick={() => change.mutate({ rpc: "set_property_plan", args: { p_org: row.id, p_plan: plans.data?.[row.id] === "paid" ? "free" : "paid" } })}
                >
                  {plans.data?.[row.id] === "paid" ? "Make free" : "Make paid"}
                </Button>
                {row.status !== "approved" ? (
                  <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: row.id, status: "approved" })}>
                    Approve
                  </Button>
                ) : null}
                {row.status !== "rejected" ? (
                  <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: row.id, status: "rejected" })}>
                    {row.status === "pending" ? "Decline" : "Lock out"}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[12.5px] text-muted-foreground">
        Locking out or declining an account stops the whole property dashboard: its owner sees a &quot;not approved&quot; page until you approve it again. It does not recall jobs it has already sent. The account owner is emailed when you decide. Making an account paid charges nothing: collect any payment yourself.
      </p>
    </div>
  );
}
