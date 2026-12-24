-- Custom SQL migration file, put your code below! --
-- RLS for the staff activity log. Helpers from 0001_rls_foundation.

-- Per mode: practice sales in test mode must never mix with the live audit trail.
SELECT enable_tenant_mode_rls('activity_logs');
