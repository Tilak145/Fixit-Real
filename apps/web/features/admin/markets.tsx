"use client";

// Markets: every US state with Active, Coming soon or Inactive, the demand
// behind each, and the cities inside it. Only the owner can change a status, and
// nothing opens by itself.
import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, Globe2, Search } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ErrorState, LoadingState } from "@/components/app/states";
import { requireSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { MARKET_STATUSES, statusLabel, type MarketState, type MarketStatus } from "@/lib/markets";
import { AdminCities } from "./cities";

export interface Demand {
  state: string;
  city: string | null;
  status: MarketStatus;
  customers: number;
  contractors: number;
  providers_listed: number;
  providers_approved: number;
  requests_open: number;
  requests_total: number;
}

const tone: Record<MarketStatus, string> = {
  active: "bg-[#E3F4E8] text-[#17743C]",
  coming_soon: "bg-[#FFF3D6] text-[#8A4B00]",
  inactive: "bg-muted text-muted-foreground",
};

async function loadStates(): Promise<MarketState[]> {
  const { data, error } = await requireSupabase().from("service_states").select("code,name,status").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as MarketState[];
}

async function loadDemand(): Promise<Demand[]> {
  const { data, error } = await requireSupabase().rpc("market_demand");
  if (error) throw new Error(error.message);
  return (data ?? []) as Demand[];
}

export function AdminMarkets() {
  const queryClient = useQueryClient();
  const states = useQuery({ queryKey: ["admin-states"], queryFn: loadStates });
  const demand = useQuery({ queryKey: ["admin-market-demand"], queryFn: loadDemand });
  const [term, setTerm] = useState("");
  const [only, setOnly] = useState<MarketStatus | "all" | "interest">("all");
  const [openCode, setOpenCode] = useState<string | null>(null);

  const stateDemand = useMemo(() => new Map((demand.data ?? []).filter((row) => row.city === null).map((row) => [row.state, row])), [demand.data]);

  const change = useMutation({
    mutationFn: async (input: { code: string; status: MarketStatus }) => {
      const { error } = await requireSupabase().from("service_states").update({ status: input.status }).eq("code", input.code);
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_data, input) => {
      await Promise.all(["admin-states", "admin-market-demand", "admin-rows", "service-cities", "service-states", "admin-activity"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      toast.success(`${input.code} is now ${statusLabel(input.status)}.`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = (states.data ?? []).filter((state) => {
    const needle = term.trim().toLowerCase();
    if (needle && !state.name.toLowerCase().includes(needle) && !state.code.toLowerCase().includes(needle)) return false;
    if (only === "interest") {
      const d = stateDemand.get(state.code);
      return (d?.customers ?? 0) + (d?.contractors ?? 0) > 0;
    }
    return only === "all" || state.status === only;
  });
  const counts = (status: MarketStatus) => (states.data ?? []).filter((state) => state.status === status).length;

  return (
    <Card>
      <CardHeader className="space-y-0 border-b p-5">
        <div className="flex items-center gap-2">
          <Globe2 className="h-5 w-5 text-primary" aria-hidden="true" />
          <div>
            <CardTitle className="text-base">Markets</CardTitle>
            <p className="pt-1 text-[12.5px] text-muted-foreground">
              {states.data
                ? `${counts("active")} active · ${counts("coming_soon")} coming soon · ${counts("inactive")} inactive. Nothing opens until you set it.`
                : "Loading…"}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Search states" aria-label="Search states" className="h-9 w-56 pl-8" />
          </div>
          {(["all", "active", "coming_soon", "inactive", "interest"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setOnly(value)}
              aria-pressed={only === value}
              className={cn("rounded-full border px-3 py-1 text-[12.5px] font-semibold", only === value ? "border-primary bg-primary/10 text-primary" : "border-border")}
            >
              {value === "all" ? "All" : value === "interest" ? "With people waiting" : statusLabel(value)}
            </button>
          ))}
        </div>

        {states.isPending ? (
          <LoadingState title="Loading the states…" />
        ) : states.error ? (
          <ErrorState title="Could not load the states" description={(states.error as Error).message} actionLabel="Try again" onAction={() => void states.refetch()} />
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/40 text-left text-[11.5px] font-bold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">State</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Customers waiting</th>
                  <th className="px-3 py-2 text-right">Contractors waiting</th>
                  <th className="px-3 py-2 text-right">Pros listed</th>
                  <th className="px-3 py-2 text-right">Requests</th>
                  <th className="w-[1%] px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((state) => {
                  const d = stateDemand.get(state.code);
                  const open = openCode === state.code;
                  return (
                    <Fragment key={state.code}>
                      <tr className="border-t">
                        <td className="px-3 py-2 font-semibold">{state.name} <span className="font-normal text-muted-foreground">{state.code}</span></td>
                        <td className="px-3 py-2">
                          <select
                            value={state.status}
                            disabled={change.isPending}
                            aria-label={`Status of ${state.name}`}
                            onChange={(event) => {
                              const next = event.target.value as MarketStatus;
                              const message =
                                next === "active"
                                  ? `Set ${state.name} to Active? Cities in it that are Active will open to the public.`
                                  : state.status === "active"
                                    ? `Set ${state.name} to ${statusLabel(next)}? Its cities will close to the public. Nothing is deleted.`
                                    : null;
                              if (message && !window.confirm(message)) return;
                              change.mutate({ code: state.code, status: next });
                            }}
                            className={cn("h-8 rounded-md border-0 px-2 text-[12.5px] font-bold", tone[state.status])}
                          >
                            {MARKET_STATUSES.map((item) => (
                              <option key={item.value} value={item.value}>{item.label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{d?.customers ?? 0}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{d?.contractors ?? 0}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{d ? `${d.providers_approved} of ${d.providers_listed}` : "0"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{d ? `${d.requests_open} open · ${d.requests_total}` : "0"}</td>
                        <td className="px-3 py-2">
                          <button type="button" aria-expanded={open} aria-label={`Cities in ${state.name}`} onClick={() => setOpenCode(open ? null : state.code)} className="rounded p-1 hover:bg-muted">
                            <ChevronDown className={cn("h-4 w-4 transition", open && "rotate-180")} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                      {open ? (
                        <tr className="border-t bg-muted/20">
                          <td colSpan={7} className="p-4">
                            <AdminCities onlyState={state.code} states={states.data ?? []} />
                            <CityDemand rows={(demand.data ?? []).filter((row) => row.state === state.code && row.city !== null)} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
                {rows.length === 0 ? (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">No states match.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** The people waiting and the pros listed, city by city, inside one state. */
function CityDemand({ rows }: { rows: Demand[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="mt-4 overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-[12.5px]">
        <thead className="bg-muted/40 text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">City</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2 text-right">Customers waiting</th>
            <th className="px-3 py-2 text-right">Contractors waiting</th>
            <th className="px-3 py-2 text-right">Pros listed</th>
            <th className="px-3 py-2 text-right">Requests</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.city} className="border-t">
              <td className="px-3 py-1.5 font-semibold">{row.city}</td>
              <td className="px-3 py-1.5">{statusLabel(row.status)}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{row.customers}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{row.contractors}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{row.providers_approved} of {row.providers_listed}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{row.requests_open} open · {row.requests_total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}