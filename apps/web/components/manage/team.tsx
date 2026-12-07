"use client";

// Teammates and their roles, and joining a team with a code. The database
// decides what each role may do.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { readableError, type Organization, type Property } from "@/lib/manage-model";
import { listProperties } from "@/components/manage/data";
import { requireSupabase } from "@/lib/supabase";
import { cleanCode, showCode } from "@/lib/tenant-code";
import { Card, ErrorState, field, Loading, PageHeader, primaryButton, quietButton } from "@/components/manage/ui";

export const ROLES: Record<string, { label: string; can: string }> = {
  owner: { label: "Owner", can: "Everything, including the team." },
  administrator: { label: "Administrator", can: "Runs properties, repairs, tenants and money, and invites people." },
  property_manager: { label: "Property manager", can: "Runs properties, repairs and tenants, and accepts prices. Sees money." },
  coordinator: { label: "Maintenance coordinator", can: "Runs repairs and messages pros. Does not accept prices or see money." },
  accounting: { label: "Accounting", can: "Records costs and reports. Changes nothing else." },
  read_only: { label: "Read-only", can: "Looks, but changes nothing." },
};

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().rpc(name, args);
  if (error) throw new Error(readableError(error.message));
  return data as T;
}

export const myRole = (organizationId: string) => call<string | null>("org_role", { p_org: organizationId });

interface Member {
  user_id: string;
  name: string;
  email: string;
  role: string;
  all_properties: boolean;
  property_ids: string[];
}

interface Waiting {
  id: string;
  person_name: string;
  role: string;
  code: string | null;
}

async function waitingInvitations(organizationId: string): Promise<Waiting[]> {
  const { data, error } = await requireSupabase()
    .from("team_invitations")
    .select("id,person_name,role,code")
    .eq("organization_id", organizationId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw new Error(readableError(error.message));
  return (data ?? []) as Waiting[];
}

export function Team({ organization }: { organization: Organization }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const role = useQuery({ queryKey: ["manage", "role", organization.id], queryFn: () => myRole(organization.id) });
  const manages = role.data === "owner" || role.data === "administrator";
  const members = useQuery({ queryKey: ["manage", "team", organization.id], enabled: manages, queryFn: () => call<Member[]>("my_team", { p_org: organization.id }), refetchInterval: 15_000 });
  const waiting = useQuery({ queryKey: ["manage", "team-invites", organization.id], enabled: manages, queryFn: () => waitingInvitations(organization.id), refetchInterval: 15_000 });
  const properties = useQuery({ queryKey: ["manage", "properties", organization.id], enabled: manages, queryFn: () => listProperties(organization.id) });
  const [name, setName] = useState("");
  const [newRole, setNewRole] = useState("property_manager");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["manage"] });
  const invite = useMutation({
    mutationFn: () => call<string>("create_team_invitation", { p_org: organization.id, p_name: name, p_role: newRole }),
    onSuccess: async () => {
      setName("");
      await refresh();
    },
  });
  const change = useMutation({ mutationFn: (input: { fn: string; args: Record<string, unknown> }) => call<void>(input.fn, input.args), onSettled: refresh });

  if (role.isPending) return <Loading label="Loading your team…" />;
  if (role.isError) return <ErrorState message={(role.error as Error).message} onRetry={() => role.refetch()} />;
  if (!manages) {
    return (
      <Card title="Your role">
        <p className="text-[14px]">
          <strong>{ROLES[role.data ?? ""]?.label}</strong>. {ROLES[role.data ?? ""]?.can}
        </p>
      </Card>
    );
  }

  const offered = Object.entries(ROLES).filter(([key]) => key !== "owner" && (role.data === "owner" || key !== "administrator"));
  const failed = members.error ?? waiting.error ?? change.error;

  return (
    <>
      <PageHeader title="Team" subtitle="Invite the people you work with and choose what each one can do." />
      <Card title="Invite someone">
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            invite.mutate();
          }}
        >
          <label className="block text-[13px] font-bold">
            Their name
            <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={field} />
          </label>
          <label className="block text-[13px] font-bold">
            Role
            <select value={newRole} onChange={(e) => setNewRole(e.target.value)} className={field}>
              {offered.map(([key, info]) => <option key={key} value={key}>{info.label}</option>)}
            </select>
          </label>
          <p className="text-[13px] text-[#475569] sm:col-span-2">{ROLES[newRole]?.can}</p>
          {invite.isError ? <p role="alert" className="text-[13.5px] text-[#B42318] sm:col-span-2">{(invite.error as Error).message}</p> : null}
          <div className="sm:col-span-2">
            <button type="submit" disabled={invite.isPending} className={primaryButton}>{invite.isPending ? "Creating…" : "Create team code"}</button>
          </div>
        </form>
        <p className="mt-2 text-[12.5px] text-[#475569]">
          Give them the code. They sign up at <strong>{typeof window === "undefined" ? "" : window.location.host}/manage</strong> and enter it. It works once, for 14 days.
        </p>
      </Card>

      {failed ? <p role="alert" className="mb-3 text-[13.5px] text-[#B42318]">{(failed as Error).message}</p> : null}

      {(waiting.data ?? []).length > 0 ? (
        <Card title="Waiting to join">
          <ul className="divide-y divide-[#EDF1F7]">
            {waiting.data!.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span>
                  <strong className="block text-[14.5px]">{invitation.person_name} · {ROLES[invitation.role]?.label}</strong>
                  {invitation.code ? <span className="mt-1 block select-all font-mono text-[18px] font-bold tracking-[0.1em]">{showCode(invitation.code)}</span> : null}
                </span>
                <button type="button" disabled={change.isPending} className={quietButton} onClick={() => change.mutate({ fn: "cancel_team_invitation", args: { p_id: invitation.id } })}>
                  Cancel code
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card title="People">
        <ul className="divide-y divide-[#EDF1F7]">
          {(members.data ?? []).map((member) => {
            const locked = member.role === "owner" || member.user_id === user?.id || (role.data !== "owner" && member.role === "administrator");
            return (
              <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <strong className="block break-words text-[14.5px]">{member.name || member.email}</strong>
                  <span className="block break-words text-[13px] text-[#475569]">{member.email}</span>
                </span>
                {locked ? (
                  <span className="text-[13px] font-bold">{ROLES[member.role]?.label}</span>
                ) : (
                  <span className="flex flex-wrap gap-2">
                    <select
                      aria-label={`Role of ${member.name || member.email}`}
                      value={member.role}
                      disabled={change.isPending}
                      onChange={(e) => change.mutate({ fn: "set_member_role", args: { p_org: organization.id, p_user: member.user_id, p_role: e.target.value } })}
                      className={field.replace("mt-1 ", "").replace("w-full", "w-auto")}
                    >
                      {offered.map(([key, info]) => <option key={key} value={key}>{info.label}</option>)}
                    </select>
                    <button
                      type="button"
                      disabled={change.isPending}
                      className={quietButton}
                      onClick={() => {
                        if (window.confirm(`Remove ${member.name || member.email}? They lose access to this account.`)) {
                          change.mutate({ fn: "remove_member", args: { p_org: organization.id, p_user: member.user_id } });
                        }
                      }}
                    >
                      Remove
                    </button>
                  </span>
                )}
                {/* property_ids is absent until the database has the property limit. */}
                {!locked && member.role !== "administrator" && member.property_ids ? (
                  <MemberProperties
                    key={`${member.all_properties}-${member.property_ids.join()}`}
                    organizationId={organization.id}
                    member={member}
                    properties={properties.data ?? []}
                    onSaved={refresh}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>
      <p className="text-[12.5px] text-[#475569]">
        A new teammate sees every property until you choose otherwise. Owners and administrators always see all of them.
      </p>
    </>
  );
}

/** Which properties one teammate sees: all of them, or the ones ticked. */
function MemberProperties({
  organizationId,
  member,
  properties,
  onSaved,
}: {
  organizationId: string;
  member: Member;
  properties: Property[];
  onSaved: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(member.all_properties);
  const [chosen, setChosen] = useState<string[]>(member.property_ids);
  const save = useMutation({
    mutationFn: () => call<void>("set_member_properties", { p_org: organizationId, p_user: member.user_id, p_all: all, p_properties: all ? [] : chosen }),
    onSuccess: async () => {
      setOpen(false);
      await onSaved();
    },
  });
  const summary = member.all_properties
    ? "All properties"
    : `${member.property_ids.length} of ${properties.length} ${properties.length === 1 ? "property" : "properties"}`;

  if (!open) {
    return (
      <div className="flex w-full flex-wrap items-center gap-2 text-[13px] text-[#475569]">
        Sees: <strong>{summary}</strong>
        <button type="button" onClick={() => setOpen(true)} className="font-bold text-[#1457C0] hover:underline">Change</button>
      </div>
    );
  }

  return (
    <form
      className="w-full rounded-xl border border-[#E4E9F1] p-3 text-[13.5px]"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <fieldset className="grid gap-1.5">
        <legend className="mb-1 font-bold">Which properties can {member.name || member.email} see?</legend>
        <label className="flex items-center gap-2">
          <input type="radio" checked={all} onChange={() => setAll(true)} /> All properties
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={!all} onChange={() => setAll(false)} /> Only the ones I tick
        </label>
        {!all ? (
          <div className="ml-6 grid gap-1">
            {properties.map((property) => (
              <label key={property.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={chosen.includes(property.id)}
                  onChange={(event) => setChosen((current) => (event.target.checked ? [...current, property.id] : current.filter((id) => id !== property.id)))}
                />
                {property.name}
              </label>
            ))}
            {chosen.length === 0 ? <p className="text-[#8A4B00]">With nothing ticked, they see no properties.</p> : null}
          </div>
        ) : null}
      </fieldset>
      {save.isError ? <p role="alert" className="mt-2 text-[#B42318]">{(save.error as Error).message}</p> : null}
      <div className="mt-2 flex gap-2">
        <button type="submit" disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save"}</button>
        <button
          type="button"
          className={quietButton}
          onClick={() => {
            setAll(member.all_properties);
            setChosen(member.property_ids);
            setOpen(false);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

/** On the first screen after signing in: join someone's team instead of starting an account. */
export function JoinTeam() {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [code, setCode] = useState("");
  const preview = useQuery({
    queryKey: ["team-preview", code],
    enabled: !!code,
    retry: false,
    queryFn: async () => (await call<Array<{ account_name: string; person_name: string; role: string }>>("team_invitation_preview", { p_code: code }))[0] ?? null,
  });
  const join = useMutation({
    mutationFn: async () => {
      if (!(await call<boolean>("accept_team_invitation", { p_code: code }))) throw new Error("This code no longer works. Ask for a new one.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["manage"] }),
  });

  return (
    <div className="mb-4">
      <Card title="Joining someone's team?">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setCode(cleanCode(text));
          }}
        >
          <input aria-label="Team code" placeholder="XXXX-XXXX" maxLength={12} value={text} onChange={(e) => setText(e.target.value)} className={field.replace("mt-1 ", "") + " max-w-[180px] font-mono uppercase"} />
          <button type="submit" disabled={!cleanCode(text)} className={quietButton}>Check code</button>
        </form>
        {preview.isError ? <p role="alert" className="mt-2 text-[13.5px] text-[#B42318]">{(preview.error as Error).message}</p> : null}
        {preview.isSuccess && !preview.data ? <p className="mt-2 text-[13.5px] text-[#B42318]">This code does not work.</p> : null}
        {preview.data ? (
          <div className="mt-3 text-[14px]">
            <p className="mb-2">Join <strong>{preview.data.account_name}</strong> as {ROLES[preview.data.role]?.label}?</p>
            <button type="button" disabled={join.isPending} className={primaryButton} onClick={() => join.mutate()}>{join.isPending ? "Joining…" : "Join the team"}</button>
            {join.isError ? <p role="alert" className="mt-2 text-[13.5px] text-[#B42318]">{(join.error as Error).message}</p> : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
