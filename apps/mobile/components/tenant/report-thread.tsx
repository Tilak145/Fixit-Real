import { useState } from 'react';
import { Image, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Film, Send } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { reportFiles, reportMessages, sendReportMessage } from '@/lib/tenant';
import { cn } from '@/lib/utils';

function stamp(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** The photos on a report and the conversation with the landlord about it. */
export function ReportThread({ reportId }: { reportId: string }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const files = useQuery({ queryKey: ['tenant', 'files', reportId], queryFn: () => reportFiles(reportId), staleTime: 30 * 60_000 });
  const messages = useQuery({ queryKey: ['tenant', 'messages', reportId], queryFn: () => reportMessages(reportId), refetchInterval: 10_000 });
  const send = useMutation({
    mutationFn: (body: string) => sendReportMessage(reportId, body),
    onSuccess: async () => {
      setDraft('');
      await queryClient.invalidateQueries({ queryKey: ['tenant', 'messages', reportId] });
    },
  });

  return (
    <View className="gap-3 pt-2">
      {(files.data ?? []).length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {files.data!.map(file =>
            file.video ? (
              <View key={file.url} className="border-border bg-muted size-24 items-center justify-center rounded-lg border">
                <Icon as={Film} className="text-foreground/40 size-6" />
                <Text className="text-foreground/60 text-[11px] font-bold">Video</Text>
              </View>
            ) : (
              <Image key={file.url} source={{ uri: file.url }} alt="Photo of the problem" className="border-border size-24 rounded-lg border" resizeMode="cover" />
            ),
          )}
        </View>
      ) : null}

      {messages.isPending ? (
        <Skeleton className="h-12 w-full rounded-xl" />
      ) : messages.isError ? (
        <Text role="alert" className="text-destructive text-sm">We could not load the messages. Try again.</Text>
      ) : messages.data.length === 0 ? (
        <Text className="text-muted-foreground text-sm">No messages yet. Write to your landlord here.</Text>
      ) : (
        <View className="gap-2.5">
          {messages.data.map(message => (
            <View
              key={message.id}
              className={cn('max-w-[85%] gap-1 rounded-xl px-3.5 py-2.5', message.from_tenant ? 'bg-primary self-end' : 'bg-muted self-start')}>
              <Text className={cn('text-[11px] font-bold', message.from_tenant ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                {(message.from_tenant ? 'You' : 'Landlord') + ' · ' + stamp(message.created_at)}
              </Text>
              <Text className={cn('text-[13px] leading-5', message.from_tenant && 'text-primary-foreground')}>{message.body}</Text>
            </View>
          ))}
        </View>
      )}

      <Textarea
        value={draft}
        onChangeText={setDraft}
        placeholder="Message your landlord…"
        accessibilityLabel="Message your landlord"
        maxLength={2000}
        numberOfLines={3}
        editable={!send.isPending}
      />
      <Button onPress={() => draft.trim() && send.mutate(draft)} disabled={send.isPending || draft.trim() === ''}>
        <Icon as={Send} className="size-4" />
        <Text>{send.isPending ? 'Sending…' : 'Send'}</Text>
      </Button>
      {send.isError ? <Text role="alert" className="text-destructive text-sm">{(send.error as Error).message}</Text> : null}
    </View>
  );
}
