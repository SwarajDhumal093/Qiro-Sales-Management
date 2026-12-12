BEGIN;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS contact_status VARCHAR(120) NOT NULL DEFAULT 'New';
-- Preserve existing engagement values and extend the history constraint.
ALTER TABLE public.lead_engagement_history DROP CONSTRAINT IF EXISTS lead_engagement_history_engagement_status_check;
ALTER TABLE public.lead_engagement_history ADD CONSTRAINT lead_engagement_history_engagement_status_check CHECK (engagement_status IN ('LEAD_PROGRESS','QUOTED','INTERESTED','LEAST_INTERESTED','NOT_INTERESTED'));
COMMIT;
