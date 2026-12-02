"use client";

// What people have written to FixIt from the website. Read them here, answer by
// email, and mark them done.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Inbox, Mail, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/app/states";
import { requireSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type Status = "new" | "answered" | "closed";

interface Message {
  id: string;
  name: string | null;
  email: string;
  topic: string;
  message: string;
  status: Status;
  created_at: string;
  provider_id: string | null;
}

const TOPIC: Record<string, string> = { review: "Business in review", account: "Account or details", billing: "Plans or payments", other: "Something else" };
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function AdminSupportMessages({ isOwner }: { isOwner: boolean }) {
  const queryClient = useQueryClient();
  const [show, setShow] = useState<Status | "all">("new");
  const messages = useQuery({
    queryKey: ["admin-support-messages"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from("support_messages").select("*").order("created_at", { ascending: false }).limit(200);
      if (error) throw new Error(error.message);
      return (data ?? []) as Message[];
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-support-messages"] });
  const setStatus = useMutation({
    mutationFn: async (input: { id: string; status: Status }) => {
      const { error } = await requireSupabase().from("support_messages").update({ status: input.status }).eq("id", input.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from("support_messages").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Deleted.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const all = messages.data ?? [];
  const waiting = all.filter((item) => item.status === "new").length;
  const shown = all.filter((item) => show === "all" || item.status === show);

  return (
    <Card>
      <CardHeader className="space-y-0 border-b p-5">
        <div className="flex items-center gap-2">
          <Inbox className="h-5 w-5 text-primary" aria-hidden="true" />
          <div>
            <CardTitle className="text-base">Support messages</CardTitle>
            <p className="pt-1 text-[12.5px] text-muted-foreground">
              {messages.data ? `${waiting} waiting for an answer.` : "Loading…"} Answer by email, then mark it answered.
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 p-5">
        <div className="flex flex-wrap gap-2">
          {(["new", "answered", "closed", "all"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={show === value} onClick={() => setShow(value)} className={cn("rounded-full border px-3 py-1 text-[12.5px] font-semibold capitalize", show === value ? "border-primary bg-primary/10 text-primary" : "border-border")}>
              {value === "new" ? `Waiting (${waiting})` : value}
            </button>
          ))}
        </div>
        {messages.isPending ? (
          <LoadingState title="Loading…" />
        ) : messages.error ? (
          <ErrorState title="Could not load the messages" description={(messages.error as Error).message} actionLabel="Try again" onAction={() => void messages.refetch()} />
        ) : shown.length === 0 ? (
          <EmptyState title="Nothing here" description={show === "new" ? "No message is waiting for an answer." : "No messages in this list."} />
        ) : (
          <ul className="grid gap-3">
            {shown.map((item) => (
              <li key={item.id} className="rounded-lg border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13.5px]">
                    <strong>{item.name || item.email}</strong>
                    <span className="text-muted-foreground"> · {TOPIC[item.topic] ?? item.topic} · {when(item.created_at)}</span>
                  </p>
                  <select value={item.status} aria-label="Status" disabled={setStatus.isPending} onChange={(event) => setStatus.mutate({ id: item.id, status: event.target.value as Status })} className="h-8 rounded-md border border-input bg-background px-2 text-[12.5px] font-semibold">
                    <option value="new">Waiting</option>
                    <option value="answered">Answered</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-[13.5px]">{item.message}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <a
                    href={`mailto:${item.email}?subject=${encodeURIComponent("Re: your message to FixIt")}`}
                    onClick={() => item.status === "new" && setStatus.mutate({ id: item.id, status: "answered" })}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-[12.5px] font-bold text-primary hover:bg-muted"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Reply to {item.email}
                  </a>
                  {isOwner ? (
                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={remove.isPending} onClick={() => { if (window.confirm("Delete this message?")) remove.mutate(item.id); }}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}