"use client";

// Professionals book the times, so a landlord asks them for a new one. The ask
// goes into the job's messages, which the professional already sees.
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sendMessage } from "@/lib/fixit";
import { field, primaryButton, quietButton } from "@/components/manage/ui";

export function AskNewTime({ jobId, visitAt }: { jobId: string; visitAt: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState("");
  const send = useMutation({
    mutationFn: () => {
      const old = new Date(visitAt).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      return sendMessage({ requestId: jobId, role: "customer", body: `Can we move the visit booked for ${old}? A better time: ${when.trim()}` });
    },
    onSuccess: async () => {
      setOpen(false);
      setWhen("");
      await queryClient.invalidateQueries();
    },
  });

  if (!open) {
    return (
      <span className="mt-1 flex flex-wrap items-center gap-2">
        <button type="button" className={quietButton} onClick={() => setOpen(true)}>Ask for a new time</button>
        {send.isSuccess ? <span className="text-[13px] text-[#2E7D32]">Asked. Their answer comes in the messages.</span> : null}
      </span>
    );
  }
  return (
    <form
      className="mt-2 flex flex-wrap gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (when.trim()) send.mutate();
      }}
    >
      <input aria-label="A better time" placeholder="For example: Friday after 2pm" maxLength={200} value={when} onChange={(e) => setWhen(e.target.value)} className={field.replace("mt-1 ", "") + " max-w-[260px]"} />
      <button type="submit" disabled={send.isPending || !when.trim()} className={primaryButton}>{send.isPending ? "Sending…" : "Send"}</button>
      <button type="button" className={quietButton} onClick={() => setOpen(false)}>Cancel</button>
      {send.isError ? <p role="alert" className="w-full text-[13px] text-[#B42318]">{(send.error as Error).message}</p> : null}
    </form>
  );
}
