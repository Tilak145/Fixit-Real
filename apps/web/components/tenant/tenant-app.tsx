"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { House, MapPin } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { acceptInvitation, myTenancies, previewInvitation, type Home } from "@/components/tenant/data";
import { cleanCode, showCode } from "@/lib/tenant-code";
import { MyReports } from "@/components/tenant/my-reports";
import { Card, ErrorState, Loading, Logo, primaryButton, quietButton } from "@/components/manage/ui";

// The invitation is remembered on this device while the tenant signs up.
const KEY = "fixit-tenant-invite";

function remember(token: string | null) {
  try {
    if (token) window.localStorage.setItem(KEY, token);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Private windows can refuse storage; the link can simply be opened again.
  }
}

function readInvite(): string | null {
  const fromLink = cleanCode(/[#&]invite=([A-Za-z0-9-]{8,12})/u.exec(window.location.hash)?.[1] ?? "");
  if (fromLink) {
    remember(fromLink);
    // Keep the secret out of the address bar and the history.
    window.history.replaceState(null, "", window.location.pathname);
    return fromLink;
  }
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function Page({ children, onSignOut }: { children: React.ReactNode; onSignOut?: () => void }) {
  return (
    <div className="min-h-screen bg-[#F3F6FB] text-[#0B1B33]">
      <header className="flex items-center justify-between gap-3 bg-[#0F2447] px-4 py-3 text-white">
        <Logo />
        {onSignOut ? (
          <button type="button" onClick={onSignOut} className="flex-none text-[14px] text-white/80 hover:text-white">Sign out</button>
        ) : null}
      </header>
      <main className="mx-auto max-w-[560px] px-4 py-6">{children}</main>
    </div>
  );
}

/** The tenant's own home, at the top of their page. */
export function HomeHero({ home }: { home: Home }) {
  return (
    <section className="mb-4 rounded-2xl bg-gradient-to-br from-[#0F2447] to-[#1D3F75] p-5 text-white shadow-sm">
      <div className="flex items-start gap-3.5">
        <span className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-[#F26B1D]">
          <House className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[12px] font-bold uppercase tracking-wide text-white/70">Your home</p>
          <h1 className="break-words font-display text-[21px] font-bold leading-snug">
            {home.property_name}{home.unit_label ? `, ${home.unit_label}` : ""}
          </h1>
          <p className="mt-1 flex items-start gap-1.5 text-[13.5px] text-white/85">
            <MapPin className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" /> {home.address}, {home.city}
          </p>
        </div>
      </div>
      <p className="mt-4 border-t border-white/15 pt-3 text-[13.5px] text-white/85">
        Managed by <strong className="text-white">{home.landlord_name}</strong>
      </p>
    </section>
  );
}
export function HomeDetails({ home }: { home: Home }) {
  return (
    <div className="text-[14px]">
      <strong className="block text-[16px]">{home.property_name}{home.unit_label ? `, ${home.unit_label}` : ""}</strong>
      <span className="mt-1 flex items-center gap-1.5 text-[#475569]">
        <MapPin className="h-4 w-4 flex-none" aria-hidden="true" /> {home.address}, {home.city}
      </span>
      <span className="mt-1 block text-[#475569]">Managed by {home.landlord_name}</span>
    </div>
  );
}

/** Where a tenant types the code their landlord gave them. */
function CodeForm({ onCode }: { onCode: (code: string) => void }) {
  const [text, setText] = useState("");
  const code = cleanCode(text);
  return (
    <form
      className="mb-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (code) onCode(code);
      }}
    >
      <label className="block text-[13px] font-bold">
        Code from your landlord
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="XXXX-XXXX"
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={12}
          className="mt-1 h-12 w-full rounded-lg border border-[#C3CDDD] bg-white px-3 text-center font-mono text-[20px] uppercase tracking-[0.12em]"
        />
      </label>
      <button type="submit" disabled={!code} className={primaryButton + " mt-2 w-full justify-center"}>
        Continue
      </button>
    </form>
  );
}

/** The tenant's page at /tenant: join a home with a code, then see it. */
export function TenantApp() {
  const { status, user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [invite, setInvite] = useState<string | null>(null);
  const [looked, setLooked] = useState(false);

  useEffect(() => {
    setInvite(readInvite());
    setLooked(true);
  }, []);

  const signedIn = status === "authenticated" && !!user;
  const preview = useQuery({
    queryKey: ["tenant", "invite", invite, user?.id],
    enabled: signedIn && !!invite,
    queryFn: () => previewInvitation(invite!),
  });
  const homes = useQuery({ queryKey: ["tenant", "homes", user?.id], enabled: signedIn, queryFn: myTenancies });
  const forget = () => {
    remember(null);
    setInvite(null);
  };
  const use = (code: string) => {
    remember(code);
    setInvite(code);
  };
  const join = useMutation({
    mutationFn: () => acceptInvitation(invite!),
    onSuccess: async () => {
      forget();
      await queryClient.invalidateQueries({ queryKey: ["tenant"] });
    },
  });

  if (status === "loading" || !looked) return <Page><Loading label="Loading…" /></Page>;

  if (!signedIn) {
    return (
      <Page>
        <Card title="For tenants">
          <p className="mb-4 text-[14px] leading-relaxed text-[#475569]">
            {invite
              ? `Code ${showCode(invite)}. Create a free account or log in to see your home.`
              : "Enter the code your landlord gave you. Already joined? Just log in."}
          </p>
          {invite ? null : <CodeForm onCode={use} />}
          <div className="flex flex-col gap-2">
            <Link href="/login?next=/tenant" className={primaryButton}>Log in</Link>
            {invite ? (
              <Link href="/register?next=/tenant" className="text-center text-[14px] font-bold text-[#1457C0] hover:underline">
                Create a free account
              </Link>
            ) : null}
          </div>
        </Card>
      </Page>
    );
  }

  const leave = () => void signOut().then(() => queryClient.removeQueries({ queryKey: ["tenant"] }));

  return (
    <Page onSignOut={leave}>
      {invite ? (
        <Card title="Your invitation">
          {preview.isPending ? <Loading label="Checking your invitation…" /> : null}
          {preview.isError ? <ErrorState message={(preview.error as Error).message} onRetry={() => preview.refetch()} /> : null}
          {preview.isSuccess && !preview.data ? (
            <>
              <p className="mb-3 text-[14px]">This code does not work. Check it, or ask your landlord for a new one.</p>
              <button type="button" className={quietButton} onClick={forget}>Close</button>
            </>
          ) : null}
          {preview.data ? (
            <>
              <p className="mb-3 text-[14px]">Is this your home, {preview.data.tenant_name}?</p>
              <HomeDetails home={preview.data} />
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" disabled={join.isPending} className={primaryButton} onClick={() => join.mutate()}>
                  {join.isPending ? "Joining…" : "Yes, join this home"}
                </button>
                <button type="button" className={quietButton} onClick={forget}>Not mine</button>
              </div>
              {join.isError ? <p role="alert" className="mt-2 text-[13.5px] text-[#B42318]">{(join.error as Error).message}</p> : null}
            </>
          ) : null}
        </Card>
      ) : null}

      {homes.isPending ? <Loading label="Loading your home…" /> : null}
      {homes.isError ? <ErrorState message={(homes.error as Error).message} onRetry={() => homes.refetch()} /> : null}
      {(homes.data ?? []).map((home) => (
        <HomeHero key={home.id} home={home} />
      ))}
      {homes.data && homes.data.length > 0 ? <MyReports homes={homes.data} /> : null}
      {homes.data && homes.data.length === 0 && !invite ? (
        <Card title="Join your home">
          <CodeForm onCode={use} />
        </Card>
      ) : null}
    </Page>
  );
}
