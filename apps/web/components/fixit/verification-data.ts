"use client";

import { useQuery } from "@tanstack/react-query";
import { requireSupabase } from "@/lib/supabase";
import type { VerificationLink, VerificationRule } from "@/lib/verification";

/**
 * What pros must show, and the official sites to check it, as the owner has set
 * them. Read by anyone, so a pro sees them at sign-up. If they cannot be read the
 * screens fall back to the Ohio defaults built into the site.
 */
export function useVerificationRules(): { rules: VerificationRule[]; links: VerificationLink[]; isLoading: boolean; failed: boolean } {
  const query = useQuery({
    queryKey: ["verification-rules"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const supabase = requireSupabase();
      const [rules, links] = await Promise.all([
        supabase.from("verification_requirements").select("*").eq("active", true).order("sort_order"),
        supabase.from("verification_links").select("*").eq("active", true).order("sort_order"),
      ]);
      if (rules.error) throw new Error(rules.error.message);
      if (links.error) throw new Error(links.error.message);
      return { rules: (rules.data ?? []) as VerificationRule[], links: (links.data ?? []) as VerificationLink[] };
    },
  });
  return { rules: query.data?.rules ?? [], links: query.data?.links ?? [], isLoading: query.isLoading, failed: query.isError };
}