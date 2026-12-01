-- These two views are for reading. They run with their owner's rights, which
-- skip the row rules, and had been left with the default write permissions: so
-- anyone holding the public key could change or add businesses through them.

revoke insert, update, delete, truncate, references, trigger
  on public.provider_trust_evidence, public.provider_placement
  from anon, authenticated;
