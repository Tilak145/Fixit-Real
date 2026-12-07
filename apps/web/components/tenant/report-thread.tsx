"use client";

// Photos and messages on one report, the same for the tenant and the landlord.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { reportFiles, reportMessages, sendReportMessage } from "@/components/tenant/reports-data";
import { field, quietButton } from "@/components/manage/ui";

const when = (value: string) =>
  new Date(value).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function ReportThread({ reportId, side }: { reportId: string; side: "tenant" | "landlord" }) {
  const queryClient = useQueryClient();
  const key = ["report", reportId, "messages"];
  const files = useQuery({ queryKey: ["report", reportId, "files"], queryFn: () => reportFiles(reportId), staleTime: 30 * 60_000 });
  const messages = useQuery({ queryKey: key, queryFn: () => reportMessages(reportId), refetchInterval: 5_000 });
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: () => sendReportMessage(reportId, body),
    onSuccess: async () => {
      setBody("");
      await queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const other = side === "tenant" ? "Landlord" : "Tenant";

  return (
    <div className="mt-3">
      {(files.data ?? []).length > 0 ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {files.data!.map((file) =>
            file.video ? (
              <video key={file.url} src={file.url} controls className="h-28 rounded-lg" />
            ) : (
              <a key={file.url} href={file.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={file.url} alt="Photo of the problem" className="h-28 w-28 rounded-lg object-cover" />
              </a>
            ),
          )}
        </div>
      ) : null}
      <ul className="mb-2 space-y-2">
        {(messages.data ?? []).map((message) => (
          <li key={message.id} className={`w-fit max-w-[88%] rounded-xl px-3 py-2 text-[13.5px] ${message.from_tenant === (side === "tenant") ? "ml-auto bg-[#E3EEFD]" : "bg-[#F3F6FB]"}`}>
            <strong>{message.from_tenant === (side === "tenant") ? "You" : other}</strong>
            <span className="ml-2 text-[12px] text-[#5B6880]">{when(message.created_at)}</span>
            <p className="whitespace-pre-wrap break-words">{message.body}</p>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (body.trim()) send.mutate();
        }}
      >
        <input aria-label={`Message to your ${other.toLowerCase()}`} placeholder={`Message your ${other.toLowerCase()}`} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} className={field.replace("mt-1 ", "")} />
        <button type="submit" disabled={send.isPending || !body.trim()} className={quietButton}>Send</button>
      </form>
      {send.error || messages.error ? <p role="alert" className="mt-1 text-[13px] text-[#B42318]">{((send.error ?? messages.error) as Error).message}</p> : null}
    </div>
  );
}
