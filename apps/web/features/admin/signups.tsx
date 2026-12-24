"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, ErrorState, LoadingState } from "@/components/app/states";
import { requireSupabase } from "@/lib/supabase";
import { withPrivate } from "@/lib/provider-private";
import { cn } from "@/lib/utils";
import { StatusPill } from "./ui";
import { dialable, isNew, matchesFilter, newestFirst, type Filter, type Signup, type SignupKind } from "@/lib/admin-signups";

const KIND_LABEL: Record<SignupKind, string> = {
  customer: "Customer",
  pro: "Pro",
  landlord: "Landlord",
  company: "Property company",
};

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Everyone" },
  { key: "customer", label: "Customers" },
  { key: "pro", label: "Pros" },
  { key: "property", label: "Landlords" },
];

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

async function loadSignups(): Promise<Signup[]> {
  const supabase = requireSupabase();
  const [customers, pros, property] = await Promise.all([
    supabase.from("customer_profiles").select("user_id, full_name, phone, created_at"),
    supabase.from("providers").select("id, auth_user_id, business_name, status, created_at"),
    supabase.rpc("admin_property_accounts"),
  ]);
  if (customers.error) throw new Error(customers.error.message);
  if (pros.error) throw new Error(pros.error.message);
  if (property.error) throw new Error(property.error.message);

  const proRows = await withPrivate(supabase, pros.data ?? [], ["contact_name", "phone", "email"]);
  const proUsers = new Set(proRows.map((row) => row.auth_user_id).filter(Boolean));

  const rows: Signup[] = [];
  for (const row of customers.data ?? []) {
    // Every account gets a customer record, pros included; they are listed as pros.
    if (proUsers.has(row.user_id)) continue;
    rows.push({
      key: `c-${row.user_id}`,
      kind: "customer",
      name: row.full_name?.trim() || "No name given",
      contact: null,
      phone: row.phone,
      email: null,
      status: null,
      joined: row.created_at,
    });
  }
  for (const row of proRows) {
    rows.push({
      key: `p-${row.id}`,
      kind: "pro",
      name: row.business_name,
      contact: row.contact_name,
      phone: row.phone,
      email: row.email,
      status: row.status,
      joined: row.created_at,
    });
  }
  for (const row of (property.data ?? []) as Array<{
    id: string; name: string; kind: "landlord" | "company"; status: string;
    phone: string | null; owner_email: string | null; created_at: string;
  }>) {
    rows.push({
      key: `o-${row.id}`,
      kind: row.kind,
      name: row.name,
      contact: null,
      phone: row.phone,
      email: row.owner_email,
      status: row.status,
      joined: row.created_at,
    });
  }
  return newestFirst(rows);
}

/**
 * Sign-ups: everyone who has joined, newest first, with a phone number to call.
 * The list refreshes itself, so a new sign-up appears within half a minute of
 * happening without anyone reloading the page.
 */
export function AdminSignups() {
  const [filter, setFilter] = useState<Filter>("all");
  const list = useQuery({
    queryKey: ["admin-signups"],
    queryFn: loadSignups,
    refetchInterval: 30_000,
  });

  const all = list.data ?? [];
  const rows = all.filter((row) => matchesFilter(row, filter));
  const fresh = all.filter((row) => isNew(row)).length;
  const count = (key: Filter) => all.filter((row) => matchesFilter(row, key)).length;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <div>
          <CardTitle>Sign-ups</CardTitle>
          <p className="pt-1 text-sm text-muted-foreground">
            {list.data
              ? `${all.length} in all${fresh ? `, ${fresh} joined in the last 24 hours` : ""}. Updates by itself.`
              : "Everyone who has joined FixIt, newest first."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
          {FILTERS.map((item) => (
            <Button
              key={item.key}
              type="button"
              size="sm"
              variant={filter === item.key ? "default" : "outline"}
              aria-pressed={filter === item.key}
              onClick={() => setFilter(item.key)}
            >
              {item.label}{list.data ? ` (${count(item.key)})` : ""}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {list.isPending ? (
          <LoadingState title="Loading sign-ups…" />
        ) : list.error ? (
          <ErrorState
            title="Could not load sign-ups"
            description={(list.error as Error).message}
            actionLabel="Try again"
            onAction={() => void list.refetch()}
          />
        ) : rows.length === 0 ? (
          <EmptyState title="Nobody yet" description="No one in this group has signed up yet." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Who</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Joined</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="max-w-[16rem]">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{row.name}</span>
                        {isNew(row) ? (
                          <span className="rounded-full bg-[#FFF3E0] px-2 py-0.5 text-[11px] font-bold text-[#B35C00]">NEW</span>
                        ) : null}
                      </div>
                      {row.contact && row.contact !== row.name ? (
                        <div className="truncate text-[12.5px] text-muted-foreground">{row.contact}</div>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("text-sm", row.kind === "pro" && "font-semibold")}>{KIND_LABEL[row.kind]}</span>
                        {row.status && row.kind !== "customer" ? <StatusPill value={row.status} /> : null}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {row.phone ? (
                        <a href={`tel:${dialable(row.phone)}`} className="font-medium text-primary hover:underline">
                          {row.phone}
                        </a>
                      ) : (
                        <span className="text-muted-foreground">No number</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[16rem] truncate">{row.email ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{when(row.joined)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {list.data ? (
          <p className="pt-4 text-xs text-muted-foreground">
            Customers sign up with a name and phone only, so their email is not shown here.
            A pro stays hidden from the public until you approve them.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
