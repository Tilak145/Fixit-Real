"use client";

// What a pro must show in each state or city, and the official sites to check it
// on. Set here, read by the sign-up and the review screens, no code change.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, ShieldCheck, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, LoadingState } from "@/components/app/states";
import { requireSupabase } from "@/lib/supabase";
import { CORE_CATEGORIES } from "@/components/fixit/service-icons";
import { US_STATES } from "@/lib/city-label";
import { KIND_LABELS, patternWorks, safeUrl, type VerificationKind, type VerificationLink, type VerificationRule } from "@/lib/verification";

const select = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";
const KINDS = Object.keys(KIND_LABELS) as VerificationKind[];

export function AdminVerification() {
  const queryClient = useQueryClient();
  const [state, setState] = useState("OH");
  const data = useQuery({
    queryKey: ["admin-verification", state],
    queryFn: async () => {
      const supabase = requireSupabase();
      const [links, rules] = await Promise.all([
        supabase.from("verification_links").select("*").eq("state", state).order("sort_order").order("created_at"),
        supabase.from("verification_requirements").select("*").eq("state", state).order("sort_order").order("created_at"),
      ]);
      if (links.error) throw new Error(links.error.message);
      if (rules.error) throw new Error(rules.error.message);
      return { links: (links.data ?? []) as VerificationLink[], rules: (rules.data ?? []) as VerificationRule[] };
    },
  });
  const refresh = async () => {
    await Promise.all(["admin-verification", "verification-rules", "admin-activity"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
  };
  const links = data.data?.links ?? [];
  const rules = data.data?.rules ?? [];

  const save = useMutation({
    mutationFn: async (input: { table: "verification_links" | "verification_requirements"; id?: string; values: Record<string, unknown> }) => {
      const query = requireSupabase().from(input.table);
      const { error } = input.id ? await query.update(input.values).eq("id", input.id) : await query.insert(input.values);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Saved.");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: async (input: { table: "verification_links" | "verification_requirements"; id: string }) => {
      const { error } = await requireSupabase().from(input.table).delete().eq("id", input.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Removed.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="grid gap-5">
      <Card>
        <CardHeader className="space-y-0 border-b p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="text-base">Verification rules</CardTitle>
              <p className="pt-1 text-[12.5px] text-muted-foreground">
                What pros must show where they work, and the official sites you check it on. A state&apos;s rules apply across the state; a city can add its own.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2 p-5 sm:max-w-xs">
          <Label htmlFor="verification-state">State</Label>
          <select id="verification-state" value={state} onChange={(event) => setState(event.target.value)} className={select}>
            {US_STATES.map(([code, name]) => (
              <option key={code} value={code}>{name}</option>
            ))}
          </select>
        </CardContent>
      </Card>

      {data.isPending ? (
        <LoadingState title="Loading…" />
      ) : data.error ? (
        <ErrorState title="Could not load the rules" description={(data.error as Error).message} actionLabel="Try again" onAction={() => void data.refetch()} />
      ) : (
        <>
          <LinksCard state={state} links={links} save={(values, id) => save.mutate({ table: "verification_links", id, values })} remove={(id) => remove.mutate({ table: "verification_links", id })} busy={save.isPending || remove.isPending} />
          <RulesCard state={state} rules={rules} links={links} save={(values, id) => save.mutate({ table: "verification_requirements", id, values })} remove={(id) => remove.mutate({ table: "verification_requirements", id })} busy={save.isPending || remove.isPending} />
        </>
      )}
    </div>
  );
}

function LinksCard({ state, links, save, remove, busy }: { state: string; links: VerificationLink[]; save: (values: Record<string, unknown>, id?: string) => void; remove: (id: string) => void; busy: boolean }) {
  const [kind, setKind] = useState<VerificationKind>("license");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [city, setCity] = useState("");
  const urlOk = url.trim() === "" || safeUrl(url.trim()) !== null;
  return (
    <Card>
      <CardHeader className="border-b p-5">
        <CardTitle className="text-base">Official links</CardTitle>
        <p className="pt-1 text-[12.5px] text-muted-foreground">The sites where you look a licence or registration up. Only https addresses are accepted.</p>
      </CardHeader>
      <CardContent className="grid gap-4 p-5">
        <form
          className="grid gap-3 sm:grid-cols-[140px_1fr_1.4fr_150px_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            const clean = safeUrl(url.trim());
            if (!clean || !label.trim()) return;
            save({ state, kind, label: label.trim(), url: clean, city: city.trim() || null, sort_order: links.length + 1 });
            setLabel("");
            setUrl("");
            setCity("");
          }}
        >
          <div className="grid gap-1.5"><Label>Kind</Label><select value={kind} onChange={(event) => setKind(event.target.value as VerificationKind)} className={select}>{KINDS.map((value) => <option key={value} value={value}>{KIND_LABELS[value]}</option>)}</select></div>
          <div className="grid gap-1.5"><Label>Name</Label><Input value={label} maxLength={120} onChange={(event) => setLabel(event.target.value)} placeholder="Texas contractor search" /></div>
          <div className="grid gap-1.5"><Label>Address</Label><Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" aria-invalid={!urlOk} />{!urlOk ? <span className="text-[12px] text-destructive">It must start with https://</span> : null}</div>
          <div className="grid gap-1.5"><Label>City (optional)</Label><Input value={city} maxLength={80} onChange={(event) => setCity(event.target.value)} placeholder="Whole state" /></div>
          <Button type="submit" disabled={busy || !label.trim() || !url.trim() || !urlOk}>Add link</Button>
        </form>
        {links.length === 0 ? <p className="text-[13px] text-muted-foreground">No links for this state yet.</p> : (
          <ul className="divide-y rounded-lg border">
            {links.map((link) => (
              <li key={link.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
                <div className="min-w-[220px] flex-1">
                  <strong>{link.label}</strong> <span className="text-muted-foreground">· {KIND_LABELS[link.kind]}{link.city ? ` · ${link.city}` : ""}</span>
                  <a href={safeUrl(link.url) ?? "#"} target="_blank" rel="noreferrer" className="flex items-center gap-1 break-all text-primary hover:underline">{link.url} <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" /></a>
                </div>
                <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={link.active} disabled={busy} onChange={(event) => save({ active: event.target.checked }, link.id)} /> In use</label>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label={`Remove ${link.label}`} disabled={busy} onClick={() => { if (window.confirm(`Remove ${link.label}?`)) remove(link.id); }}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function RulesCard({ state, rules, links, save, remove, busy }: { state: string; rules: VerificationRule[]; links: VerificationLink[]; save: (values: Record<string, unknown>, id?: string) => void; remove: (id: string) => void; busy: boolean }) {
  const [kind, setKind] = useState<VerificationKind>("license");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [required, setRequired] = useState(false);
  const [trade, setTrade] = useState("");
  const [city, setCity] = useState("");
  const [pattern, setPattern] = useState("");
  const [example, setExample] = useState("");
  const [linkId, setLinkId] = useState("");
  const patternOk = pattern.trim() === "" || patternWorks(pattern.trim());
  return (
    <Card>
      <CardHeader className="border-b p-5">
        <CardTitle className="text-base">What a pro must show</CardTitle>
        <p className="pt-1 text-[12.5px] text-muted-foreground">
          Shown at sign-up. A required item must be filled in. A number pattern (for example ^[0-9]&#123;6&#125;$) makes the sign-up check the number&apos;s shape; leave it empty to accept 4 to 24 letters or digits.
        </p>
      </CardHeader>
      <CardContent className="grid gap-4 p-5">
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!title.trim() || !patternOk) return;
            save({
              state, kind, title: title.trim(), description: description.trim() || null, required,
              category_slug: trade || null, city: city.trim() || null, number_pattern: pattern.trim() || null,
              number_example: example.trim() || null, link_id: linkId || null, sort_order: rules.length + 1,
            });
            setTitle(""); setDescription(""); setRequired(false); setTrade(""); setCity(""); setPattern(""); setExample(""); setLinkId("");
          }}
        >
          <div className="grid gap-1.5"><Label>Kind</Label><select value={kind} onChange={(event) => setKind(event.target.value as VerificationKind)} className={select}>{KINDS.map((value) => <option key={value} value={value}>{KIND_LABELS[value]}</option>)}</select></div>
          <div className="grid gap-1.5"><Label>Title</Label><Input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="Texas contractor licence" /></div>
          <div className="grid gap-1.5 sm:col-span-2"><Label>Help text (optional)</Label><Input value={description} maxLength={600} onChange={(event) => setDescription(event.target.value)} /></div>
          <div className="grid gap-1.5"><Label>Applies to</Label><select value={trade} onChange={(event) => setTrade(event.target.value)} className={select}><option value="">Every trade</option>{CORE_CATEGORIES.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select></div>
          <div className="grid gap-1.5"><Label>City (optional)</Label><Input value={city} maxLength={80} onChange={(event) => setCity(event.target.value)} placeholder="Whole state" /></div>
          <div className="grid gap-1.5"><Label>Number pattern (optional)</Label><Input value={pattern} maxLength={200} onChange={(event) => setPattern(event.target.value)} aria-invalid={!patternOk} />{!patternOk ? <span className="text-[12px] text-destructive">That pattern does not work.</span> : null}</div>
          <div className="grid gap-1.5"><Label>Example (optional)</Label><Input value={example} maxLength={60} onChange={(event) => setExample(event.target.value)} placeholder="123456" /></div>
          <div className="grid gap-1.5"><Label>Where it is checked</Label><select value={linkId} onChange={(event) => setLinkId(event.target.value)} className={select}><option value="">No link</option>{links.map((link) => <option key={link.id} value={link.id}>{link.label}</option>)}</select></div>
          <label className="flex items-center gap-2 self-end pb-2 text-[13px] font-semibold"><input type="checkbox" checked={required} onChange={(event) => setRequired(event.target.checked)} /> Required</label>
          <div className="sm:col-span-2"><Button type="submit" disabled={busy || !title.trim() || !patternOk}>Add requirement</Button></div>
        </form>
        {rules.length === 0 ? <p className="text-[13px] text-muted-foreground">No requirements for this state yet. Pros there will not be asked for any until you add some.</p> : (
          <ul className="divide-y rounded-lg border">
            {rules.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
                <div className="min-w-[220px] flex-1">
                  <strong>{rule.title}</strong>{" "}
                  <span className="text-muted-foreground">
                    · {KIND_LABELS[rule.kind]}{rule.city ? ` · ${rule.city}` : ""}{rule.category_slug ? ` · ${rule.category_slug}` : ""}{rule.number_pattern ? ` · pattern ${rule.number_pattern}` : ""}
                  </span>
                  {rule.description ? <p className="text-muted-foreground">{rule.description}</p> : null}
                </div>
                <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={rule.required} disabled={busy} onChange={(event) => save({ required: event.target.checked }, rule.id)} /> Required</label>
                <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={rule.active} disabled={busy} onChange={(event) => save({ active: event.target.checked }, rule.id)} /> In use</label>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label={`Remove ${rule.title}`} disabled={busy} onClick={() => { if (window.confirm(`Remove ${rule.title}?`)) remove(rule.id); }}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}