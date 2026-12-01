"use client";

// "Send to pros": for when a customer calls to say nobody has been in touch.
// The team picks the pros; the database checks who may receive it.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { requireSupabase } from "@/lib/supabase";

type Option = {
  provider_id: string;
  business_name: string;
  phone: string | null;
  in_city: boolean;
  blocked: string | null;
  takes_emergency: boolean;
  sent_at: string | null;
  alert: "pending" | "sent" | "failed" | null;
};

const at = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export function SendToPros({ requestId, city }: { requestId: string; city: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Send className="h-4 w-4" aria-hidden="true" /> Send to pros
      </Button>
      {open ? <Picker requestId={requestId} city={city} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function Picker({ requestId, city, onClose }: { requestId: string; city: string | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<string[]>([]);
  const options = useQuery({
    queryKey: ["admin-send-options", requestId],
    queryFn: () => call<Option[]>("send_options", { p_request: requestId }),
    refetchInterval: 15_000,
  });
  const send = useMutation({
    mutationFn: () => call<number>("send_request_to_pros", { p_request: requestId, p_providers: chosen }),
    onSuccess: async () => {
      setChosen([]);
      await queryClient.invalidateQueries({ queryKey: ["admin-send-options", requestId] });
    },
  });
  const toggle = (id: string) => {
    send.reset();
    setChosen((now) => (now.includes(id) ? now.filter((other) => other !== id) : [...now, id]));
  };

  return (
    <Dialog open onOpenChange={(next) => (next ? null : onClose())}>
      <DialogContent className="max-h-[85vh] overflow-y-auto text-left">
        <DialogHeader>
          <DialogTitle>Send this request to pros</DialogTitle>
          <DialogDescription>
            Each pro you tick gets an email and app alert, and can then send the customer a price.
          </DialogDescription>
        </DialogHeader>

        {options.isPending ? <p role="status" className="text-[13.5px] text-muted-foreground">Finding pros…</p> : null}
        {options.isError ? <p role="alert" className="text-[13.5px] text-destructive">{(options.error as Error).message}</p> : null}
        {options.data?.length === 0 ? (
          <p className="rounded-lg border border-border bg-muted/40 p-3 text-[13.5px]">
            No approved pro does this kind of work yet. Call a local business and ask them to join, then approve them under Professionals.
          </p>
        ) : null}

        <ul className="grid gap-2">
          {options.data?.map((pro) => (
            <li key={pro.provider_id}>
              <label className={`flex gap-3 rounded-lg border border-border p-3 ${pro.blocked ? "opacity-60" : "cursor-pointer hover:border-primary"}`}>
                <input type="checkbox" className="mt-1" disabled={!!pro.blocked} checked={chosen.includes(pro.provider_id)} onChange={() => toggle(pro.provider_id)} />
                <span className="min-w-0 text-[13.5px]">
                  <strong className="block">{pro.business_name}</strong>
                  {pro.phone ? <span className="block text-muted-foreground">{pro.phone}</span> : null}
                  {pro.blocked ? <span className="block font-semibold text-destructive">{pro.blocked}</span> : null}
                  {!pro.in_city ? <span className="block font-semibold text-[#8A4B00]">Has not listed {city || "this city"}. Check they will travel.</span> : null}
                  {!pro.takes_emergency ? <span className="block font-semibold text-[#8A4B00]">Does not take emergencies.</span> : null}
                  {pro.sent_at ? (
                    <span className="block text-muted-foreground">
                      Sent by your team {at(pro.sent_at)}
                      {pro.alert === "pending" ? " · alert going out" : pro.alert === "failed" ? " · alert failed, please phone them" : ""}
                    </span>
                  ) : pro.alert === "sent" ? (
                    <span className="block text-muted-foreground">Already alerted automatically</span>
                  ) : null}
                </span>
              </label>
            </li>
          ))}
        </ul>

        {send.isError ? <p role="alert" className="text-[13.5px] text-destructive">{(send.error as Error).message}</p> : null}
        {send.isSuccess ? (
          <p role="status" className="text-[13.5px] font-semibold">
            {send.data === 0 ? "Already sent in the last 10 minutes." : `Sent to ${send.data} ${send.data === 1 ? "pro" : "pros"}. Alerts go out within a minute or two.`}
          </p>
        ) : null}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          <Button type="button" disabled={chosen.length === 0 || send.isPending} onClick={() => send.mutate()}>
            {send.isPending ? "Sending…" : `Send to ${chosen.length || ""} ${chosen.length === 1 ? "pro" : "pros"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
