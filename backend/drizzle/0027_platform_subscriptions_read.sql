-- Lets platform admins count a plan's subscribers across cinemas. Read-only, and only for
-- transactions opened with DbService.withPlatform(); cinema requests never set app.platform.
CREATE POLICY platform_read ON subscriptions FOR SELECT
  USING (current_setting('app.platform', true) = 'true');
