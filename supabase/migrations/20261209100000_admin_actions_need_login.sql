-- Admin and staff actions can only be called by someone signed in. Each one
-- already checks that the caller is the owner or staff; this also stops a
-- visitor who is not signed in from reaching them at all.
do $$
declare f text;
begin
  for f in
    select p.oid::regprocedure::text
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'add_team_member', 'set_team_role', 'remove_team_member', 'set_staff_permissions',
        'set_mail_settings', 'mail_status', 'staff_access', 'admin_team_roles', 'admin_search_accounts',
        'trial_reminders', 'mark_trial_reminder_sent', 'dismiss_my_trial_reminder', 'service_demand',
        'pro_by_number', 'customer_activity', 'request_customer_numbers', 'check_provider_license',
        'verify_business_registration', 'verify_provider_evidence', 'emergency_dispatch'
      )
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
