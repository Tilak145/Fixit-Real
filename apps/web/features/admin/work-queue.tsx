"use client";

// Everything waiting on the team, in one list: what it is, how many, and one
// button that opens the screen where it is dealt with.
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, Building2, CheckCircle2, ClipboardList, Crown, Flag, MapPinOff, RefreshCw, ShieldAlert, Siren, Timer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/app/states";
import { requireSupabase } from "@/lib/supabase";
import { loadProblems } from "./overview-queries";

interface Row {
  key: string;
  group: "Urgent" | "Approvals" | "Decisions" | "Coming up";
  icon: typeof Siren;
  count: number;
  title: string;
  detail: string;
  to: string;
  button: string;
}

async function pendingPropertyAccounts(): Promise<number> {
  const { data, error } = await requireSupabase().rpc("admin_property_accounts");
  // Staff who may not open Property accounts are refused; they simply see no row.
  if (error) return 0;
  return ((data ?? []) as Array<{ status: string }>).filter((account) => account.status === "pending").length;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const GROUPS: Row["group"][] = ["Urgent", "Approvals", "Decisions", "Coming up"];

export function AdminWorkQueue({ canOpen, onOpenScreen }: { canOpen: (key: string) => boolean; onOpenScreen: (key: string) => void }) {
  const queue = useQuery({
    queryKey: ["admin-work-queue"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const [problems, property] = await Promise.all([loadProblems(), pendingPropertyAccounts()]);
      return { problems, property };
    },
  });

  if (queue.isPending) return <LoadingState title="Checking what is waiting…" />;
  if (queue.isError) {
    return (
      <ErrorState
        title="Could not load the work queue"
        description={(queue.error as Error).message}
        actionLabel="Try again"
        onAction={() => void queue.refetch()}
      />
    );
  }

  const { problems: p, property } = queue.data;
  const all: Row[] = [
    { key: "stalled", group: "Urgent", icon: Siren, count: p.stalledEmergencies, title: plural(p.stalledEmergencies, "emergency has", "emergencies have") + " no crew after 2 hours", detail: "Find the nearest crew and send it.", to: "dispatch", button: "Open dispatch" },
    { key: "old", group: "Urgent", icon: Timer, count: p.oldUnclaimed, title: plural(p.oldUnclaimed, "request", "requests") + " unanswered for over a day", detail: "No professional has sent a price yet.", to: "quote_requests", button: "Open requests" },
    { key: "pros", group: "Approvals", icon: BadgeCheck, count: p.pendingPros, title: plural(p.pendingPros, "professional", "professionals") + " waiting for approval", detail: "Check their licence and insurance, then approve or decline.", to: "providers", button: "Review pros" },
    { key: "property", group: "Approvals", icon: Building2, count: property, title: plural(property, "property account", "property accounts") + " waiting for approval", detail: "Landlords and property managers cannot send jobs until you approve them.", to: "property_accounts", button: "Review accounts" },
    { key: "disputes", group: "Decisions", icon: ShieldAlert, count: p.openDisputes, title: plural(p.openDisputes, "lead dispute", "lead disputes") + " to decide", detail: "A pro says a lead was not worth their time.", to: "lead_integrity", button: "Open disputes" },
    { key: "noshows", group: "Decisions", icon: MapPinOff, count: p.openNoShows, title: plural(p.openNoShows, "missed-visit report", "missed-visit reports") + " to decide", detail: "A customer says a pro did not show up.", to: "lead_integrity", button: "Open reports" },
    { key: "flags", group: "Decisions", icon: Flag, count: p.flaggedLeads, title: plural(p.flaggedLeads, "request", "requests") + " held back as suspicious", detail: "Withheld from professionals until checked.", to: "lead_integrity", button: "Check requests" },
    { key: "jobs", group: "Decisions", icon: ClipboardList, count: p.unverifiedJobs, title: plural(p.unverifiedJobs, "finished job", "finished jobs") + " awaiting a value check", detail: "Confirm the job value the pro reported.", to: "subscriptions", button: "Open jobs" },
    { key: "trials", group: "Coming up", icon: Crown, count: p.trialEnding, title: plural(p.trialEnding, "free period ends", "free periods end") + " within 14 days", detail: "These pros need a reminder to choose a plan.", to: "trial_reminders", button: "Open reminders" },
  ];
  const rows = all.filter((row) => row.count > 0 && canOpen(row.to));
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <div className="space-y-5" data-testid="work-queue">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 p-5">
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${rows.length === 0 ? "bg-[#E7F6EC] text-[#1B7F3B]" : "bg-[#FFF3E0] text-[#B35C00]"}`}>
            {rows.length === 0 ? <CheckCircle2 className="h-6 w-6" aria-hidden="true" /> : <ClipboardList className="h-6 w-6" aria-hidden="true" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[19px] font-semibold">
              {rows.length === 0 ? "You are all caught up" : `${plural(rows.length, "thing needs", "things need")} you`}
            </h2>
            <p className="text-[13.5px] text-muted-foreground">
              {rows.length === 0 ? "Nothing is waiting on you right now." : `${total} item${total === 1 ? "" : "s"} across ${plural(rows.length, "area", "areas")}. Most urgent first.`}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void queue.refetch()} disabled={queue.isFetching}>
            <RefreshCw className={`h-4 w-4 ${queue.isFetching ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </Button>
        </CardContent>
      </Card>

      {GROUPS.map((group) => {
        const inGroup = rows.filter((row) => row.group === group);
        if (inGroup.length === 0) return null;
        return (
          <section key={group} aria-label={group}>
            <h3 className="mb-2 px-1 text-[11.5px] font-bold uppercase tracking-wider text-muted-foreground">{group}</h3>
            <Card>
              <CardContent className="gap-0 p-0">
                <ul className="divide-y divide-border">
                  {inGroup.map((row) => {
                    const Icon = row.icon;
                    return (
                      <li key={row.key} className="flex flex-wrap items-center gap-4 px-5 py-4">
                        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${group === "Urgent" ? "bg-[#FDECEC] text-[#B3261E]" : "bg-[#E9F1FB] text-[#1565C0]"}`}>
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="min-w-[220px] flex-1">
                          <span className="block text-[14.5px] font-semibold">{row.title}</span>
                          <span className="block text-[13px] text-muted-foreground">{row.detail}</span>
                        </span>
                        <span className="rounded-full bg-muted px-3 py-1 font-display text-[15px] font-semibold tabular-nums">{row.count}</span>
                        <Button size="sm" variant={group === "Urgent" ? "default" : "outline"} onClick={() => onOpenScreen(row.to)}>
                          {row.button} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          </section>
        );
      })}
    </div>
  );
}
