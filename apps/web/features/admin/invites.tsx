"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ErrorState, LoadingState } from "@/components/app/states";
import { createSpecialInviteCode, getAdminInvites, revokeInvite } from "@/lib/fixit";
import { normalizeInviteCode } from "@/lib/invites";

function day(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
}

/**
 * Pro invites for FixIt's team: special codes to hand out, who invited whom,
 * and the free months still to be credited by hand (a pro on a paid plan).
 */
export function AdminInvites() {
  const queryClient = useQueryClient();
  const invites = useQuery({ queryKey: ["admin-invites"], queryFn: getAdminInvites });
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");

  const create = useMutation({
    mutationFn: () => createSpecialInviteCode(code, label),
    onSuccess: async () => {
      toast.success("Code created");
      setCode("");
      setLabel("");
      await queryClient.invalidateQueries({ queryKey: ["admin-invites"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => revokeInvite(id),
    onSuccess: async () => {
      toast.success("Invite cancelled");
      await queryClient.invalidateQueries({ queryKey: ["admin-invites"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (invites.isLoading) return <LoadingState />;
  if (invites.isError || !invites.data) return <ErrorState title="Invites could not be loaded" description="Try again in a moment." />;
  const data = invites.data;

  return (
    <div className="space-y-5" data-testid="admin-invites">
      <Card>
        <CardContent className="p-5">
          <h2 className="font-display text-base font-semibold">Make a special code</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            For a partner or an event. It records where a pro came from. It never earns anyone a free month. Every pro
            already has their own code on their dashboard.
          </p>
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-foreground/70">Code</span>
              <Input
                value={code}
                onChange={(event) => setCode(normalizeInviteCode(event.target.value))}
                placeholder="AKRON-LAUNCH"
                data-testid="special-code"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-foreground/70">What it is for</span>
              <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Trade show, May" />
            </label>
            <Button type="submit" disabled={create.isPending || code.length < 4}>
              {create.isPending ? "Saving…" : "Create code"}
            </Button>
          </form>
          {data.special_codes.length > 0 ? (
            <ul className="mt-4 divide-y divide-border text-[13px]">
              {data.special_codes.map((c) => (
                <li key={c.code} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <strong className="font-mono">{c.code}</strong>
                    {c.label ? <span className="text-muted-foreground"> · {c.label}</span> : null}
                  </span>
                  <span className="text-muted-foreground">{c.used} used</span>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      {data.to_credit.length > 0 ? (
        <Card>
          <CardContent className="p-5">
            <h2 className="font-display text-base font-semibold">Free months to credit by hand</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              These pros earned a free month but are on a paid plan, so it was not added automatically.
            </p>
            <ul className="mt-3 divide-y divide-border text-[13px]">
              {data.to_credit.map((row) => (
                <li key={row.business} className="flex justify-between py-2">
                  <strong>{row.business}</strong>
                  <span>{row.months} free {row.months === 1 ? "month" : "months"}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="p-5">
          <h2 className="font-display text-base font-semibold">Who invited whom</h2>
          {data.invites.length === 0 ? (
            <p className="mt-2 text-[13px] text-muted-foreground">No pro has joined with a code yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border text-[13px]">
              {data.invites.map((invite) => (
                <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span>
                    <strong>{invite.invited}</strong>
                    <span className="text-muted-foreground">
                      {" "}
                      joined {day(invite.joined_at)} with {invite.code}
                      {invite.inviter ? ` (from ${invite.inviter})` : " (special code)"}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span
                      className={
                        "rounded-full px-2.5 py-1 text-[11px] font-bold " +
                        (invite.revoked_at
                          ? "bg-muted text-muted-foreground"
                          : invite.qualified_at
                            ? "bg-[#E6F4EA] text-[#2E9E4F]"
                            : "bg-[#FFF4E5] text-[#B26A00]")
                      }
                    >
                      {invite.revoked_at
                        ? "Cancelled"
                        : invite.qualified_at
                          ? `Counted ${day(invite.qualified_at)}`
                          : "Waiting for a finished job"}
                    </span>
                    {!invite.revoked_at ? (
                      <Button size="sm" variant="outline" disabled={revoke.isPending} onClick={() => revoke.mutate(invite.id)}>
                        Cancel invite
                      </Button>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[12px] text-muted-foreground">
            Cancelling an invite stops it counting. Free months already given are not taken back: that is your call.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
