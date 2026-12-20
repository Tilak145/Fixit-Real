import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { House, MapPin } from 'lucide-react-native';
import { Screen } from '@/components/screen';
import { MyReports } from '@/components/tenant/my-reports';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { AccountGate, useAuth } from '@/features/auth';
import { requireSupabase } from '@/lib/supabase';
import { acceptInvitation, myTenancies, previewInvitation, recalledInvite, rememberInvite, type Home } from '@/lib/tenant';
import { cleanCode, showCode } from '@/lib/tenant-code';

const homeName = (home: Home) => home.property_name + (home.unit_label ? ', ' + home.unit_label : '');

/** Where a tenant types the code their landlord gave them. */
function CodeForm({ onCode }: { onCode: (code: string) => void }) {
  const [text, setText] = useState('');
  const code = cleanCode(text);
  return (
    <View className="gap-2">
      <Text className="text-foreground/70 text-xs font-bold">Code from your landlord</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="XXXX-XXXX"
        accessibilityLabel="Code from your landlord"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect={false}
        maxLength={12}
        className="border-input text-foreground h-14 w-full rounded-2xl border px-4 text-center text-xl font-bold tracking-widest"
        placeholderTextColorClassName="accent-muted-foreground"
        onSubmitEditing={() => code && onCode(code)}
      />
      <Button disabled={!code} onPress={() => code && onCode(code)}>
        <Text className="text-base">Continue</Text>
      </Button>
    </View>
  );
}

/** The tenant's own home, at the top of their page. */
function HomeHero({ home }: { home: Home & { id: string } }) {
  return (
    <View className="bg-primary gap-3 rounded-3xl p-5">
      <View className="flex-row items-start gap-3.5">
        <View className="bg-accent size-12 items-center justify-center rounded-xl">
          <Icon as={House} className="text-accent-foreground size-6" />
        </View>
        <View className="flex-1 gap-1">
          <Text className="text-[12px] font-bold uppercase tracking-wide text-white/70">Your home</Text>
          <Text role="heading" className="text-[21px] font-bold leading-snug text-white">{homeName(home)}</Text>
          <View className="flex-row items-start gap-1.5">
            <Icon as={MapPin} className="mt-0.5 size-4 text-white/85" />
            <Text className="flex-1 text-[13.5px] text-white/85">{home.address + ', ' + home.city}</Text>
          </View>
        </View>
      </View>
      <Text className="border-t border-white/15 pt-3 text-[13.5px] text-white/85">{'Managed by ' + home.landlord_name}</Text>
    </View>
  );
}

/** What a signed-in tenant sees: an invitation to accept, their home, and their reports. */
function TenantHome({ invite, onInvite }: { invite: string | null; onInvite: (code: string | null) => void }) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const preview = useQuery({ queryKey: ['tenant', 'invite', invite, userId], enabled: !!invite, queryFn: () => previewInvitation(invite!) });
  const homes = useQuery({ queryKey: ['tenant', 'homes', userId], queryFn: myTenancies });
  const join = useMutation({
    mutationFn: () => acceptInvitation(invite!),
    onSuccess: async () => {
      onInvite(null);
      await queryClient.invalidateQueries({ queryKey: ['tenant'] });
    },
  });
  const [leaving, setLeaving] = useState(false);
  async function leave() {
    setLeaving(true);
    try {
      await requireSupabase().auth.signOut();
      queryClient.removeQueries({ queryKey: ['tenant'] });
    } finally {
      setLeaving(false);
    }
  }

  return (
    <View className="gap-5">
      {invite ? (
        <Card className="gap-3 py-5">
          <CardContent className="gap-3 px-5">
            <Text role="heading" className="text-[17px] font-semibold">Your invitation</Text>
            {preview.isPending ? <Skeleton className="h-16 w-full rounded-xl" /> : null}
            {preview.isError ? <Text role="alert" className="text-destructive text-sm">{(preview.error as Error).message}</Text> : null}
            {preview.isSuccess && !preview.data ? (
              <>
                <Text className="text-[14px]">This code does not work. Check it, or ask your landlord for a new one.</Text>
                <Button variant="outline" className="self-start" onPress={() => onInvite(null)}><Text>Close</Text></Button>
              </>
            ) : null}
            {preview.data ? (
              <>
                <Text className="text-[14px]">{'Is this your home, ' + preview.data.tenant_name + '?'}</Text>
                <View className="gap-1">
                  <Text className="text-[16px] font-bold">{homeName(preview.data)}</Text>
                  <Text className="text-muted-foreground text-[13.5px]">{preview.data.address + ', ' + preview.data.city}</Text>
                  <Text className="text-muted-foreground text-[13.5px]">{'Managed by ' + preview.data.landlord_name}</Text>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  <Button disabled={join.isPending} onPress={() => join.mutate()}>
                    <Text>{join.isPending ? 'Joining…' : 'Yes, join this home'}</Text>
                  </Button>
                  <Button variant="outline" disabled={join.isPending} onPress={() => onInvite(null)}><Text>Not mine</Text></Button>
                </View>
                {join.isError ? <Text role="alert" className="text-destructive text-[13.5px]">{(join.error as Error).message}</Text> : null}
              </>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {homes.isPending ? <Skeleton className="h-28 w-full rounded-3xl" /> : null}
      {homes.isError ? (
        <Card className="py-5">
          <CardContent className="gap-3 px-5">
            <Text className="text-muted-foreground text-sm">We could not load your home right now.</Text>
            <Button variant="outline" onPress={() => void homes.refetch()}><Text>Try again</Text></Button>
          </CardContent>
        </Card>
      ) : null}
      {(homes.data ?? []).map(home => <HomeHero key={home.id} home={home} />)}
      {homes.data && homes.data.length > 0 ? <MyReports homes={homes.data} /> : null}
      {homes.data && homes.data.length === 0 && !invite ? (
        <Card className="gap-3 py-5">
          <CardContent className="gap-3 px-5">
            <Text role="heading" className="text-[17px] font-semibold">Join your home</Text>
            <CodeForm onCode={code => { void rememberInvite(code); onInvite(code); }} />
          </CardContent>
        </Card>
      ) : null}

      <Button variant="ghost" disabled={leaving} onPress={() => void leave()}>
        <Text className="text-muted-foreground">{leaving ? 'Signing out…' : 'Sign out'}</Text>
      </Button>
    </View>
  );
}

/** The tenant portal: join a home with a code from your landlord, report problems and follow them. */
export default function TenantPage() {
  const { session, loading } = useAuth();
  const [invite, setInvite] = useState<string | null>(null);
  const [looked, setLooked] = useState(false);
  const [signIn, setSignIn] = useState(false);

  useEffect(() => {
    void recalledInvite().then(code => { setInvite(code); setLooked(true); });
  }, []);
  const change = (code: string | null) => { setInvite(code); void rememberInvite(code); };

  const waiting = loading || !looked;
  const needsCode = !session && !invite && !signIn;

  return (
    <Screen back title="Tenant portal">
      {waiting ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : needsCode ? (
        <Card className="gap-3 py-5">
          <CardContent className="gap-4 px-5">
            <View className="gap-1">
              <Text role="heading" className="text-[19px] font-semibold">For tenants</Text>
              <Text className="text-muted-foreground text-[14px] leading-5">
                Enter the code your landlord gave you to join your home, report problems and follow the repairs.
              </Text>
            </View>
            <CodeForm onCode={code => change(code)} />
            <View className="flex-row items-center justify-center">
              <Text className="text-muted-foreground text-sm">Already joined?</Text>
              <Button variant="link" size="sm" className="h-11 px-1.5" onPress={() => setSignIn(true)}>
                <Text className="text-foreground text-sm font-medium underline">Sign in</Text>
              </Button>
            </View>
          </CardContent>
        </Card>
      ) : (
        <>
          {!session && invite ? (
            <Text className="text-muted-foreground text-[14px] leading-5">
              {'Code ' + showCode(invite) + '. Create a free account or sign in to see your home.'}
            </Text>
          ) : null}
          <AccountGate initialMode={invite ? 'register' : 'login'}>
            <TenantHome invite={invite} onInvite={change} />
          </AccountGate>
        </>
      )}
    </Screen>
  );
}
