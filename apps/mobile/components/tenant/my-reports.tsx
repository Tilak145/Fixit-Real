import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, ChevronUp, ClipboardList, MessageSquare, Plus, TriangleAlert } from 'lucide-react-native';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { ReportForm } from '@/components/tenant/report-form';
import { ReportThread } from '@/components/tenant/report-thread';
import { categoryName } from '@/lib/fixit';
import { confirmReport, myReports, withdrawReport, type MyReport, type Tenancy } from '@/lib/tenant';
import { REPORT_STEPS, reportState, reportStep } from '@/lib/tenant-report';
import { cn } from '@/lib/utils';

function when(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function day(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Where a report has got to, as four steps. */
function Progress({ step }: { step: number }) {
  return (
    <View accessibilityLabel={'Progress: ' + REPORT_STEPS[step - 1]} className="flex-row gap-1.5 pt-1">
      {REPORT_STEPS.map((name, index) => (
        <View key={name} className="flex-1 gap-1">
          <View className={cn('h-1.5 rounded-full', index < step ? (step === 4 ? 'bg-[#2F9E57]' : 'bg-accent') : 'bg-muted')} />
          <Text className={cn('text-[11px]', index < step ? 'font-bold' : 'text-muted-foreground')}>{name}</Text>
        </View>
      ))}
    </View>
  );
}

function ReportCard({ report, onChanged }: { report: MyReport; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const withdraw = useMutation({ mutationFn: () => withdrawReport(report.id), onSettled: onChanged });
  const confirm = useMutation({ mutationFn: (fixed: boolean) => confirmReport(report.id, fixed), onSettled: onChanged });
  const done = report.status === 'approved' && report.repair_status === 'completed';
  const step = reportStep(report);

  return (
    <Card className="gap-3 py-4">
      <CardContent className="gap-3 px-4">
        <View className="gap-1">
          <Text className="text-[15px] font-semibold leading-snug">{report.title}</Text>
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="text-muted-foreground text-[12.5px]">{categoryName(report.category_slug) + ' · Reported ' + day(report.created_at)}</Text>
            {report.urgent && !done ? <Text className="text-[12.5px] font-bold text-[#B42318]">Urgent</Text> : null}
          </View>
          <View className="flex-row pt-1">
            <Badge variant={done ? 'default' : 'secondary'}>
              <Text className="text-[11px]">{reportState(report)}</Text>
            </Badge>
          </View>
        </View>

        {step === null ? null : <Progress step={step} />}

        {report.status === 'declined' && report.decline_reason ? (
          <Text className="bg-muted rounded-lg p-2.5 text-[13px]">{'Reason: ' + report.decline_reason}</Text>
        ) : null}

        {report.visit_at && !done ? (
          <View className="flex-row items-start gap-2.5 rounded-lg bg-[#E0F4F4] p-3">
            <Icon as={CalendarDays} className="mt-0.5 size-4 text-[#0B4F52]" />
            <View className="flex-1">
              <Text className="text-[13.5px] font-bold text-[#0B4F52]">{'Visit: ' + when(report.visit_at)}</Text>
              {report.pro_name ? <Text className="text-[13px] text-[#0B4F52]">{report.pro_name}</Text> : null}
            </View>
          </View>
        ) : report.pro_name ? (
          <Text className="text-muted-foreground text-[13px]">{'Professional: ' + report.pro_name}</Text>
        ) : null}

        {done && report.confirmed_fixed === null ? (
          <View className="gap-2 rounded-lg border border-[#F0DCB6] bg-[#FFF7EC] p-3">
            <Text className="text-[14px] font-bold">Is it fixed?</Text>
            <View className="flex-row flex-wrap gap-2">
              <Button size="sm" disabled={confirm.isPending} onPress={() => confirm.mutate(true)}>
                <Text>Yes, it works</Text>
              </Button>
              <Button size="sm" variant="outline" disabled={confirm.isPending} onPress={() => confirm.mutate(false)}>
                <Text>No, still a problem</Text>
              </Button>
            </View>
          </View>
        ) : null}
        {done && report.confirmed_fixed !== null ? (
          <Text className="text-muted-foreground text-[13px]">
            {report.confirmed_fixed ? 'You confirmed it is fixed.' : 'You said it is still a problem. Send your landlord a message below.'}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Details and messages"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(value => !value)}
          className="border-border flex-row items-center justify-between border-t pt-3">
          <View className="flex-row items-center gap-1.5">
            <Icon as={MessageSquare} className="text-primary size-4" />
            <Text className="text-primary text-[13.5px] font-bold">Details and messages</Text>
          </View>
          <Icon as={open ? ChevronUp : ChevronDown} className="text-primary size-4" />
        </Pressable>
        {open ? (
          <View className="gap-2">
            <Text className="text-muted-foreground text-[13.5px] leading-5">{report.description}</Text>
            <ReportThread reportId={report.id} />
            {report.status === 'waiting' ? (
              <Button variant="outline" size="sm" className="self-start" disabled={withdraw.isPending} onPress={() => withdraw.mutate()}>
                <Text>Withdraw this report</Text>
              </Button>
            ) : null}
          </View>
        ) : null}
        {withdraw.error || confirm.error ? (
          <Text role="alert" className="text-destructive text-[13px]">{((withdraw.error ?? confirm.error) as Error).message}</Text>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** The tenant's side: report a problem and follow it. */
export function MyReports({ homes }: { homes: Tenancy[] }) {
  const queryClient = useQueryClient();
  const reports = useQuery({ queryKey: ['tenant', 'reports'], queryFn: myReports, refetchInterval: 15_000 });
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['tenant', 'reports'] });

  return (
    <View className="gap-4">
      {open ? (
        <ReportForm
          homes={homes}
          onCancel={() => setOpen(false)}
          onSent={async failed => {
            setOpen(false);
            setNote(failed ? `Sent, but ${failed} file(s) did not upload.` : 'Sent. Your landlord will answer here.');
            await refresh();
          }}
        />
      ) : (
        <Button className="h-14 justify-start gap-3 rounded-2xl" onPress={() => { setOpen(true); setNote(null); }}>
          <Icon as={Plus} className="text-primary-foreground size-6" />
          <View>
            <Text className="text-[16px] font-bold">Report a problem</Text>
            <Text className="text-primary-foreground/85 text-[12.5px] font-normal">A leak, no heat, a broken door and more</Text>
          </View>
        </Button>
      )}
      {note ? <Text role="status" className="rounded-xl border border-[#BFE3C9] bg-[#EFFAF2] px-4 py-3 text-center text-[13.5px] font-bold text-[#136C34]">{note}</Text> : null}

      <Text role="heading" className="pt-2 text-[17px] font-semibold">Your reports</Text>
      {reports.isPending ? (
        <View className="gap-3">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </View>
      ) : reports.isError ? (
        <Card className="py-5">
          <CardContent className="gap-3 px-5">
            <Text className="text-muted-foreground text-sm">We could not load your reports right now.</Text>
            <Button variant="outline" onPress={() => void reports.refetch()}><Text>Try again</Text></Button>
          </CardContent>
        </Card>
      ) : reports.data.length === 0 ? (
        <Empty className="py-6">
          <EmptyMedia><Icon as={ClipboardList} className="text-muted-foreground size-5" /></EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>Nothing reported yet</EmptyTitle>
            <EmptyDescription>When something breaks, press Report a problem and follow it here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <View className="gap-3">
          {reports.data.map(report => (
            <ReportCard key={report.id} report={report} onChanged={refresh} />
          ))}
        </View>
      )}

      <View className="flex-row items-start gap-2 rounded-xl border border-[#F3B9B5] bg-[#FFF6F5] p-3">
        <Icon as={TriangleAlert} className="mt-0.5 size-4 text-[#8F1D14]" />
        <Text className="flex-1 text-[13px] text-[#8F1D14]">Fire, a gas smell or anyone in danger? Leave and call 911 first, then call your landlord.</Text>
      </View>
    </View>
  );
}
