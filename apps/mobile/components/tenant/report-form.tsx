import { useState } from 'react';
import { Image, Pressable, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Camera, Film, TriangleAlert, X } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { listCategories } from '@/lib/fixit';
import { reportProblem, type Tenancy } from '@/lib/tenant';
import { REPORT_FILES_MAX, reportFileProblem } from '@/lib/tenant-report';

interface Chosen {
  id: string;
  uri: string;
  fileName: string;
  mimeType: string | null;
  video: boolean;
}

const homeName = (home: Tenancy) => home.property_name + (home.unit_label ? ', ' + home.unit_label : '');

/** Where a tenant describes a problem and sends it, with photos, to the landlord. */
export function ReportForm({ homes, onCancel, onSent }: { homes: Tenancy[]; onCancel: () => void; onSent: (failed: number) => void }) {
  const categories = useQuery({ queryKey: ['tenant', 'categories'], queryFn: listCategories, staleTime: 5 * 60_000 });
  const [membershipId, setMembershipId] = useState(homes[0].id);
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [availability, setAvailability] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [files, setFiles] = useState<Chosen[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: () =>
      reportProblem(
        { membershipId, category, title: title.trim(), description: description.trim(), urgent, availability: availability.trim() },
        files.map(file => ({ uri: file.uri, fileName: file.fileName, mimeType: file.mimeType })),
      ),
    onSuccess: result => onSent(result.failed),
  });
  const ready = category !== '' && title.trim().length >= 3 && description.trim().length >= 5;

  function add(result: ImagePicker.ImagePickerResult) {
    if (result.canceled || !result.assets) return;
    let working = files;
    let note: string | null = null;
    for (const asset of result.assets) {
      const video = (asset.type ?? '') === 'video' || (asset.mimeType ?? '').startsWith('video/');
      const mimeType = asset.mimeType ?? (video ? 'video/mp4' : 'image/jpeg');
      const fileName = asset.fileName ?? (video ? 'clip.mp4' : 'photo.jpg');
      const trouble = reportFileProblem({ type: mimeType, size: asset.fileSize ?? null, name: fileName });
      if (trouble) { note = trouble; continue; }
      if (working.length >= REPORT_FILES_MAX) { note = `That is ${REPORT_FILES_MAX} files already — plenty for one report.`; break; }
      working = [...working, { id: Date.now() + '-' + Math.random().toString(36).slice(2, 8), uri: asset.uri, fileName, mimeType, video }];
    }
    setFiles(working);
    setProblem(note);
  }

  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) { setProblem('FixIt needs camera access to take a photo. You can allow it in your phone settings.'); return; }
    add(await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 0.7, videoMaxDuration: 30 }));
  }

  async function fromLibrary() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setProblem('FixIt needs access to your photos to attach one. You can allow it in your phone settings.'); return; }
    add(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.7, allowsMultipleSelection: true, selectionLimit: Math.max(1, REPORT_FILES_MAX - files.length) }));
  }

  const chip = (on: boolean) => 'rounded-full border px-3 py-1.5 ' + (on ? 'border-primary bg-primary' : 'border-border bg-card');
  const chipText = (on: boolean) => 'text-[13px] font-semibold ' + (on ? 'text-primary-foreground' : 'text-foreground');

  return (
    <Card className="gap-4 py-5">
      <CardContent className="gap-4 px-5">
        <Text role="heading" className="text-[17px] font-semibold">Report a problem</Text>

        {homes.length > 1 ? (
          <View className="gap-1.5">
            <Text className="text-foreground/70 text-xs font-bold">Which home</Text>
            <View className="flex-row flex-wrap gap-2">
              {homes.map(home => (
                <Pressable key={home.id} accessibilityRole="button" onPress={() => setMembershipId(home.id)} className={chip(membershipId === home.id)}>
                  <Text className={chipText(membershipId === home.id)}>{homeName(home)}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <View className="gap-1.5">
          <Text className="text-foreground/70 text-xs font-bold">What kind of problem</Text>
          <View className="flex-row flex-wrap gap-2">
            {(categories.data ?? []).map(item => (
              <Pressable key={item.slug} accessibilityRole="button" onPress={() => setCategory(item.slug)} className={chip(category === item.slug)}>
                <Text className={chipText(category === item.slug)}>{item.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View className="gap-1.5">
          <Text className="text-foreground/70 text-xs font-bold">Short title</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            maxLength={150}
            placeholder="For example: Kitchen sink is leaking"
            accessibilityLabel="Short title"
            className="border-input text-foreground h-12 w-full rounded-full border px-4 text-base"
            placeholderTextColorClassName="accent-muted-foreground"
          />
        </View>

        <View className="gap-1.5">
          <Text className="text-foreground/70 text-xs font-bold">What is wrong</Text>
          <Textarea value={description} onChangeText={setDescription} maxLength={5000} numberOfLines={4} accessibilityLabel="What is wrong" />
        </View>

        <View className="gap-1.5">
          <Text className="text-foreground/70 text-xs font-bold">When someone is home (optional)</Text>
          <TextInput
            value={availability}
            onChangeText={setAvailability}
            maxLength={500}
            placeholder="For example: weekdays after 3pm"
            accessibilityLabel="When someone is home"
            className="border-input text-foreground h-12 w-full rounded-full border px-4 text-base"
            placeholderTextColorClassName="accent-muted-foreground"
          />
        </View>

        <View className="flex-row items-start gap-3">
          <Switch checked={urgent} onCheckedChange={setUrgent} accessibilityLabel="Urgent" />
          <View className="flex-1">
            <Text className="text-[14px] font-semibold">Urgent</Text>
            <Text className="text-muted-foreground text-[12.5px]">For example a flood, no heat or no power.</Text>
          </View>
        </View>
        {urgent ? (
          <View className="flex-row items-start gap-2 rounded-lg bg-[#FFF6F5] p-2.5">
            <Icon as={TriangleAlert} className="mt-0.5 size-4 text-[#B42318]" />
            <Text className="flex-1 text-[13px] text-[#B42318]">If anyone is in danger, there is a fire or you smell gas, leave and call 911 first. Then call your landlord.</Text>
          </View>
        ) : null}

        <View className="gap-2.5">
          <Text className="text-foreground/70 text-xs font-bold">
            Photos or a short video <Text className="text-muted-foreground text-xs font-normal">{'(optional, up to ' + REPORT_FILES_MAX + ')'}</Text>
          </Text>
          <View className="flex-row gap-2.5">
            <Button variant="outline" className="h-12 flex-1" accessibilityLabel="Take a photo" onPress={() => void takePhoto()}>
              <Icon as={Camera} className="text-primary size-4" />
              <Text>Take a photo</Text>
            </Button>
            <Button variant="outline" className="h-12 flex-1" accessibilityLabel="Choose from my photos" onPress={() => void fromLibrary()}>
              <Icon as={Film} className="text-primary size-4" />
              <Text>Choose</Text>
            </Button>
          </View>
          {files.length > 0 ? (
            <View className="flex-row flex-wrap gap-2.5">
              {files.map(file => (
                <View key={file.id} className="border-border bg-muted relative overflow-hidden rounded-lg border">
                  {file.video ? (
                    <View className="size-24 items-center justify-center">
                      <Icon as={Film} className="text-foreground/40 size-6" />
                      <Text className="text-foreground/60 text-[11px] font-bold">Video</Text>
                    </View>
                  ) : (
                    <Image source={{ uri: file.uri }} alt={file.fileName} className="size-24" resizeMode="cover" />
                  )}
                  <Pressable
                    accessibilityLabel={'Remove ' + file.fileName}
                    onPress={() => setFiles(files.filter(item => item.id !== file.id))}
                    className="bg-foreground/70 absolute right-1 top-1 size-7 items-center justify-center rounded-full">
                    <Icon as={X} className="text-background size-3.5" />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {problem || send.isError ? <Text role="alert" className="text-destructive text-[13px]">{problem ?? (send.error as Error).message}</Text> : null}
        <View className="flex-row gap-2">
          <Button className="flex-1" disabled={send.isPending || !ready} onPress={() => send.mutate()}>
            <Text>{send.isPending ? 'Sending…' : 'Send to my landlord'}</Text>
          </Button>
          <Button variant="outline" disabled={send.isPending} onPress={onCancel}>
            <Text>Cancel</Text>
          </Button>
        </View>
      </CardContent>
    </Card>
  );
}
