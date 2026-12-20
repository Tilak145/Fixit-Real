"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Organization } from "@/lib/manage-model";
import { TenantReports } from "@/components/manage/tenant-reports";
import { listProperties, listUnits } from "@/components/manage/data";
import { cancelInvitation, createInvitation, endTenancy, listInvitations, listTenancies, tenantLink, type NewInvitation } from "@/components/tenant/data";
import { Card, EmptyState, ErrorState, field, Loading, primaryButton, quietButton, PageHeader } from "@/components/manage/ui";

const day = (value: string) => new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function Tenants({ organization }: { organization: Organization }) {
  const queryClient = useQueryClient();
  const properties = useQuery({ queryKey: ["manage", "properties", organization.id], queryFn: () => listProperties(organization.id) });
  const units = useQuery({ queryKey: ["manage", "units", organization.id], queryFn: () => listUnits(organization.id) });
  const tenancies = useQuery({ queryKey: ["manage", "tenancies", organization.id], queryFn: () => listTenancies(organization.id), refetchInterval: 5_000 });
  const invitations = useQuery({ queryKey: ["manage", "invitations", organization.id], queryFn: () => listInvitations(organization.id), refetchInterval: 5_000 });

  const [propertyId, setPropertyId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [name, setName] = useState("");
  const [link, setLink] = useState<(NewInvitation & { name: string }) | null>(null);
  const [copied, setCopied] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["manage"] });
  const invite = useMutation({
    mutationFn: () => createInvitation(propertyId, unitId || null, name),
    onSuccess: async (invitation) => {
      setLink({ ...invitation, name: name.trim() });
      setCopied(false);
      setName("");
      await refresh();
    },
  });
  const cancel = useMutation({ mutationFn: cancelInvitation, onSettled: refresh });
  const end = useMutation({ mutationFn: endTenancy, onSettled: refresh });

  if (properties.isPending || units.isPending || tenancies.isPending || invitations.isPending) return <Loading label="Loading your tenants…" />;
  const failed = properties.error ?? units.error ?? tenancies.error ?? invitations.error;
  if (failed) return <ErrorState message={(failed as Error).message} onRetry={() => void refresh()} />;

  const active = (properties.data ?? []).filter((property) => !property.archived_at);
  const choices = (units.data ?? [])
    .filter((unit) => unit.property_id === propertyId && !unit.archived_at)
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const where = (row: { property_id: string; unit_id: string | null }) => {
    const property = (properties.data ?? []).find((p) => p.id === row.property_id)?.name ?? "Property";
    const unit = (units.data ?? []).find((u) => u.id === row.unit_id)?.label;
    return unit ? `${property}, ${unit}` : property;
  };

  return (
    <>
      <PageHeader title="Tenants" subtitle="Invite tenants and answer what they report." />

      <TenantReports
        organizationId={organization.id}
        who={(report) => {
          const tenant = (tenancies.data ?? []).find((row) => row.id === report.membership_id)?.tenant_name ?? "Former tenant";
          return `${tenant} • ${where(report)}`;
        }}
      />

      {active.length === 0 ? (
        <EmptyState title="Add a property first" body="Tenants are invited to a property or one of its units." />
      ) : (
        <Card title="Invite a tenant">
          <form
            className="grid gap-3 sm:grid-cols-3"
            onSubmit={(event) => {
              event.preventDefault();
              invite.mutate();
            }}
          >
            <label className="block text-[13px] font-bold">
              Property
              <select required value={propertyId} onChange={(e) => { setPropertyId(e.target.value); setUnitId(""); }} className={field}>
                <option value="" disabled>Choose a property</option>
                {active.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
              </select>
            </label>
            <label className="block text-[13px] font-bold">
              Unit (optional)
              <select value={unitId} onChange={(e) => setUnitId(e.target.value)} className={field}>
                <option value="">Whole property</option>
                {choices.map((unit) => <option key={unit.id} value={unit.id}>{unit.label}</option>)}
              </select>
            </label>
            <label className="block text-[13px] font-bold">
              Tenant name
              <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </label>
            <div className="sm:col-span-3">
              <button type="submit" disabled={invite.isPending} className={primaryButton}>
                {invite.isPending ? "Creating…" : "Create tenant code"}
              </button>
              {invite.isError ? <p role="alert" className="mt-2 text-[13.5px] text-[#B42318]">{(invite.error as Error).message}</p> : null}
            </div>
          </form>
          {link ? (
            <div className="mt-4 rounded-xl border border-[#F0DCB6] bg-[#FFF7EC] p-3">
              <p className="mb-1 text-[13.5px] font-bold">{link.name}&apos;s code. You can see it again below until they use it.</p>
              <p className="mb-2 select-all font-mono text-[30px] font-bold tracking-[0.12em]">{link.code}</p>
              <p className="mb-2 text-[13px]">
                They enter it at <span className="font-bold">{window.location.host}/tenant</span>, or open this link:
              </p>
              <input readOnly aria-label="Invitation link" value={link.link} onFocus={(e) => e.target.select()} className={field.replace("mt-1 ", "")} />
              <button
                type="button"
                className={quietButton + " mt-2"}
                onClick={() => void navigator.clipboard.writeText(link.link).then(() => setCopied(true), () => setCopied(false))}
              >
                {copied ? "Copied" : "Copy link"}
              </button>
              <p className="mt-2 text-[12.5px] text-[#6B4A10]">The code works once and runs out in 14 days. FixIt does not send it for you.</p>
            </div>
          ) : null}
        </Card>
      )}

      <Card title="Current tenants">
        {(tenancies.data ?? []).length === 0 ? <p className="text-[13.5px] text-[#475569]">No tenants have joined yet.</p> : null}
        <ul className="divide-y divide-[#EDF1F7]">
          {(tenancies.data ?? []).map((tenancy) => (
            <li key={tenancy.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <span>
                <strong className="block text-[14.5px]">{tenancy.tenant_name}</strong>
                <span className="block text-[13px] text-[#475569]">{where(tenancy)} • joined {day(tenancy.started_at)}</span>
              </span>
              <button
                type="button"
                disabled={end.isPending}
                className={quietButton}
                onClick={() => {
                  if (window.confirm(`Record that ${tenancy.tenant_name} moved out? They lose access to this home.`)) end.mutate(tenancy.id);
                }}
              >
                Moved out
              </button>
            </li>
          ))}
        </ul>
        {end.isError ? <p role="alert" className="mt-2 text-[13.5px] text-[#B42318]">{(end.error as Error).message}</p> : null}
      </Card>

      {(invitations.data ?? []).length > 0 ? (
        <Card title="Waiting to join">
          <ul className="divide-y divide-[#EDF1F7]">
            {(invitations.data ?? []).map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span>
                  <strong className="block text-[14.5px]">{invitation.tenant_name}</strong>
                  <span className="block text-[13px] text-[#475569]">{where(invitation)} • code runs out {day(invitation.expires_at)}</span>
                  {invitation.code ? (
                    <span className="mt-1 block select-all font-mono text-[18px] font-bold tracking-[0.1em]">{invitation.code}</span>
                  ) : (
                    <span className="mt-1 block text-[13px] text-[#8A4B00]">Old invitation. Cancel it and make a new code.</span>
                  )}
                </span>
                <span className="flex flex-wrap gap-2">
                  {invitation.code ? (
                    <button type="button" className={quietButton} onClick={() => void navigator.clipboard.writeText(tenantLink(invitation.code!))}>
                      Copy link
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={cancel.isPending}
                    className={quietButton}
                    onClick={() => {
                      // The big code box above must not keep showing a code that no longer works.
                      const plain = (text: string) => text.replace(/[^a-z0-9]/gi, "").toUpperCase();
                      if (link && invitation.code && plain(link.code) === plain(invitation.code)) setLink(null);
                      cancel.mutate(invitation.id);
                    }}
                  >
                    Cancel code
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {cancel.isError ? <p role="alert" className="mt-2 text-[13.5px] text-[#B42318]">{(cancel.error as Error).message}</p> : null}
        </Card>
      ) : null}
    </>
  );
}
