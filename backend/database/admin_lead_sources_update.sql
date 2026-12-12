-- Run once in the existing Supabase SQL editor. Safe to repeat.
BEGIN;
ALTER TABLE lead_sources ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
INSERT INTO lead_sources (name, description)
SELECT v.name, v.description FROM (VALUES
 ('Google', 'Google search enquiries'), ('Google Ads', 'Google advertising'),
 ('Instagram', 'Instagram organic enquiries'), ('Instagram Ads', 'Instagram advertising'),
 ('Facebook', 'Facebook enquiries'), ('Facebook Ads', 'Facebook advertising'),
 ('LinkedIn', 'LinkedIn enquiries'), ('Website', 'Website enquiries'),
 ('Referral', 'Customer referrals'), ('Middleman', 'Channel partners'),
 ('Phone Call', 'Phone enquiries'), ('WhatsApp', 'WhatsApp enquiries'),
 ('Email', 'Email enquiries'), ('Exhibition', 'Events'), ('Other', 'Other sources')
) AS v(name, description)
WHERE NOT EXISTS (SELECT 1 FROM lead_sources s WHERE LOWER(s.name) = LOWER(v.name))
ON CONFLICT (name) DO NOTHING;
COMMIT;
