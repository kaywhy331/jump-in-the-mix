-- Keep all three version-1 stores in step with MARKETING_DEMO_MIXES.
-- Swap the checks together, then validate existing rows outside the exclusive lock.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "WaitlistEntry"
  DROP CONSTRAINT "WaitlistEntry_marketing_scenario_check",
  ADD CONSTRAINT "WaitlistEntry_marketing_scenario_check" CHECK (
    ("marketingScenario" IS NULL AND "marketingScenarioVersion" IS NULL) OR
    ("marketingScenarioVersion" = 1 AND "marketingScenario" IN (
      'real-estate', 'consulting', 'photography', 'painting', 'recruiting',
      'real-estate~not-ready', 'real-estate~open-house', 'real-estate~after-closing',
      'consulting~proposal-sent', 'consulting~milestone', 'consulting~handover', 'consulting~went-quiet',
      'photography~pricing-sent', 'photography~after-gallery', 'photography~vendor-thanks',
      'painting~estimate-sent', 'painting~deferred', 'painting~job-done',
      'recruiting~candidate-timing', 'recruiting~client-plans', 'recruiting~honest-update'
    ))
  ) NOT VALID;

ALTER TABLE "ReferralAccessInvite"
  DROP CONSTRAINT "ReferralAccessInvite_marketing_scenario_check",
  ADD CONSTRAINT "ReferralAccessInvite_marketing_scenario_check" CHECK (
    ("marketingScenario" IS NULL AND "marketingScenarioVersion" IS NULL) OR
    ("marketingScenarioVersion" = 1 AND "marketingScenario" IN (
      'real-estate', 'consulting', 'photography', 'painting', 'recruiting',
      'real-estate~not-ready', 'real-estate~open-house', 'real-estate~after-closing',
      'consulting~proposal-sent', 'consulting~milestone', 'consulting~handover', 'consulting~went-quiet',
      'photography~pricing-sent', 'photography~after-gallery', 'photography~vendor-thanks',
      'painting~estimate-sent', 'painting~deferred', 'painting~job-done',
      'recruiting~candidate-timing', 'recruiting~client-plans', 'recruiting~honest-update'
    ))
  ) NOT VALID;

ALTER TABLE "WorkspaceMarketingPreference"
  DROP CONSTRAINT "WorkspaceMarketingPreference_scenario_check",
  ADD CONSTRAINT "WorkspaceMarketingPreference_scenario_check" CHECK (
    "version" = 1 AND "scenario" IN (
      'real-estate', 'consulting', 'photography', 'painting', 'recruiting',
      'real-estate~not-ready', 'real-estate~open-house', 'real-estate~after-closing',
      'consulting~proposal-sent', 'consulting~milestone', 'consulting~handover', 'consulting~went-quiet',
      'photography~pricing-sent', 'photography~after-gallery', 'photography~vendor-thanks',
      'painting~estimate-sent', 'painting~deferred', 'painting~job-done',
      'recruiting~candidate-timing', 'recruiting~client-plans', 'recruiting~honest-update'
    )
  ) NOT VALID;

COMMIT;

ALTER TABLE "WaitlistEntry" VALIDATE CONSTRAINT "WaitlistEntry_marketing_scenario_check";
ALTER TABLE "ReferralAccessInvite" VALIDATE CONSTRAINT "ReferralAccessInvite_marketing_scenario_check";
ALTER TABLE "WorkspaceMarketingPreference" VALIDATE CONSTRAINT "WorkspaceMarketingPreference_scenario_check";
