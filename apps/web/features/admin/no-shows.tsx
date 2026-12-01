"use client";

// Staff decide whether a reported missed visit counts.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/app/states";
import { decideNoShow, staffNoShowReports } from "@/lib/no-show-data";

const when = (value: string) =>
  new Date(value).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function NoShows() {
  const queryClient = useQueryClient();
  const reports = useQuery({ queryKey: ["admin-no-shows"], queryFn: staffNoShowReports });
  const decide = useMutation({
    mutationFn: (input: { id: string; confirm: boolean }) => decideNoShow(input.id, input.confirm),
    onSuccess: async (_data, input) => {
      toast.success(input.confirm ? "Confirmed. It counts in their record." : "Dismissed. It does not count.");
      await queryClient.invalidateQueries({ queryKey: ["admin-no-shows"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save that."),
  });

  if (reports.isPending) return <LoadingState title="Loading missed-visit reports…" />;
  if (reports.isError) return <ErrorState title="Could not load the reports" description={(reports.error as Error).message} actionLabel="Try again" onAction={() => void reports.refetch()} />;
  if (reports.data.length === 0) return <EmptyState title="No missed visits reported" description="A customer's report appears here for you to decide." />;

  return (
    <div className="grid gap-3">
      {reports.data.map((report) => (
        <Card key={report.id}>
          <CardContent className="space-y-1.5 p-4 text-sm">
            <strong className="block text-[15px]">{report.business_name}</strong>
            <p>Visit {when(report.visit_at)} · {report.customer_name}, {report.city}</p>
            <p className="text-muted-foreground">Customer: {report.note ?? "No note"}</p>
            <p className="text-muted-foreground">Pro: {report.pro_reply ?? "Has not replied yet"}</p>
            <p className="text-muted-foreground">Confirmed no-shows so far: {report.confirmed_before}</p>
            {report.status === "open" ? (
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: report.id, confirm: true })}>They did not show up</Button>
                <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: report.id, confirm: false })}>Dismiss</Button>
              </div>
            ) : (
              <p className="font-bold">{report.status === "confirmed" ? "Confirmed" : "Dismissed"}</p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
