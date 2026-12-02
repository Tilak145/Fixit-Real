"use client";

// Who has asked for FixIt in a place that is not open: customers and contractors,
// by state and city, with a download for the owner.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BellRing, Download, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState } from "@/components/app/states";
import { requireSupabase } from "@/lib/supabase";

interface Row {
  id: string;
  kind: "customer" | "contractor";
  state: string;
  city: string | null;
  zip: string | null;
  email: string;
  name: string | null;
  phone: string | null;
  business_name: string | null;
  trade: string | null;
  note: string | null;
  created_at: string;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const cell = (value: string | null) => `"${(value ?? "").replace(/"/g, '""')}"`;

export function AdminMarketWaitlist({ isOwner }: { isOwner: boolean }) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<"all" | "customer" | "contractor">("all");
  const [term, setTerm] = useState("");
  const rows = useQuery({
    queryKey: ["admin-market-waitlist"],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from("market_waitlist").select("*").order("created_at", { ascending: false }).limit(1000);
      if (error) throw new Error(error.message);
      return (data ?? []) as Row[];
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from("market_waitlist").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await Promise.all(["admin-market-waitlist", "admin-market-demand"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      toast.success("Removed.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const shown = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return (rows.data ?? []).filter(
      (row) =>
        (kind === "all" || row.kind === kind) &&
        (!needle || [row.email, row.name, row.city, row.state, row.zip, row.business_name].some((value) => (value ?? "").toLowerCase().includes(needle))),
    );
  }, [rows.data, kind, term]);

  const download = () => {
    const header = ["Joined", "Who", "State", "City", "ZIP", "Email", "Name", "Business", "Trade", "Phone", "Note"];
    const lines = shown.map((row) => [row.created_at.slice(0, 10), row.kind, row.state, row.city, row.zip, row.email, row.name, row.business_name, row.trade, row.phone, row.note].map((value) => cell(value ?? null)).join(","));
    const blob = new Blob(["\uFEFF" + [header.map((value) => cell(value)).join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "fixit-market-waiting-lists.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <Card>
      <CardHeader className="space-y-0 border-b p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="text-base">Market waiting lists</CardTitle>
              <p className="pt-1 text-[12.5px] text-muted-foreground">Customers and contractors asking for places FixIt has not opened.</p>
            </div>
          </div>
          <Button variant="outline" size="sm" disabled={shown.length === 0} onClick={download}>
            <Download className="h-4 w-4" aria-hidden="true" /> Download
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Search email, city, state or ZIP" aria-label="Search the waiting lists" className="h-9 w-72" />
          {(["all", "customer", "contractor"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)} className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold ${kind === value ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>
              {value === "all" ? "Everyone" : value === "customer" ? "Customers" : "Contractors"}
            </button>
          ))}
        </div>
        {rows.isPending ? (
          <LoadingState title="Loading…" />
        ) : rows.error ? (
          <ErrorState title="Could not load the lists" description={(rows.error as Error).message} actionLabel="Try again" onAction={() => void rows.refetch()} />
        ) : shown.length === 0 ? (
          <EmptyState title="Nobody yet" description="People who ask for a place that is not open appear here." />
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/40 text-left text-[11.5px] font-bold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Joined</th>
                  <th className="px-3 py-2">Who</th>
                  <th className="px-3 py-2">Where</th>
                  <th className="px-3 py-2">Contact</th>
                  <th className="px-3 py-2">Wants</th>
                  <th className="w-[1%] px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.id} className="border-t align-top">
                    <td className="whitespace-nowrap px-3 py-2">{day(row.created_at)}</td>
                    <td className="px-3 py-2">{row.kind === "customer" ? "Customer" : "Contractor"}{row.business_name ? <span className="block text-muted-foreground">{row.business_name}</span> : null}</td>
                    <td className="px-3 py-2">{[row.city, row.state].filter(Boolean).join(", ")}{row.zip ? <span className="block text-muted-foreground">{row.zip}</span> : null}</td>
                    <td className="px-3 py-2">{row.email}{row.name ? <span className="block text-muted-foreground">{row.name}</span> : null}</td>
                    <td className="px-3 py-2">{row.trade ?? "Any"}{row.note ? <span className="block max-w-[18rem] truncate text-muted-foreground" title={row.note}>{row.note}</span> : null}</td>
                    <td className="px-3 py-2">
                      {isOwner ? (
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label={`Remove ${row.email}`} disabled={remove.isPending} onClick={() => { if (window.confirm(`Remove ${row.email} from the list?`)) remove.mutate(row.id); }}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}