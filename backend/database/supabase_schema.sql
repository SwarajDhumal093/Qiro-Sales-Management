-- Qiro CRM — Complete Supabase (PostgreSQL) Schema
-- Run this in Supabase SQL Editor, or let the backend auto-initialize it on startup.

CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(40) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO roles (name, description) VALUES
    ('ADMIN', 'System administrator with full access'),
    ('SALES_PERSON', 'Sales executive managing assigned leads and revenue'),
    ('SALES_MANAGER', 'Sales manager overseeing team pipeline'),
    ('CUSTOMER', 'Customer portal account')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    email VARCHAR(255) UNIQUE,
    username VARCHAR(32),
    phone VARCHAR(32),
    password_hash TEXT NOT NULL,
    role_id INTEGER NOT NULL REFERENCES roles(id),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    token_version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique_idx
    ON users (LOWER(username))
    WHERE username IS NOT NULL AND username <> '';

CREATE TABLE IF NOT EXISTS lead_sources (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO lead_sources (name, description) VALUES
    ('Website', 'Inbound enquiries from company website'),
    ('Instagram Ads', 'Meta / Instagram lead generation ads'),
    ('LinkedIn', 'LinkedIn Lead Gen forms'),
    ('Referral', 'Referred by existing customer or partner'),
    ('Middleman', 'Introduced through a channel partner or middleman'),
    ('Phone Call', 'Direct inbound phone enquiry'),
    ('WhatsApp', 'WhatsApp business enquiry'),
    ('Exhibition', 'Trade show and event leads')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS leads (
    id SERIAL PRIMARY KEY,
    first_name VARCHAR(120) NOT NULL,
    last_name VARCHAR(120),
    email VARCHAR(255),
    phone VARCHAR(50),
    whatsapp VARCHAR(50),
    company VARCHAR(255),
    website TEXT,
    designation VARCHAR(160),
    amount NUMERIC(15, 2),
    source_id INTEGER REFERENCES lead_sources(id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'NEW',
    engagement_status VARCHAR(20) NOT NULL DEFAULT 'LEAD_PROGRESS',
    temperature VARCHAR(10),
    score INTEGER,
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT,
    first_call_notes TEXT,
    middleman_name VARCHAR(255),
    meta_leadgen_id VARCHAR(120),
    external_lead_id VARCHAR(120),
    converted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS contacts (
    id SERIAL PRIMARY KEY,
    first_name VARCHAR(120) NOT NULL,
    last_name VARCHAR(120),
    email VARCHAR(255),
    phone VARCHAR(50),
    company VARCHAR(255),
    designation VARCHAR(160),
    address TEXT,
    city VARCHAR(120),
    state VARCHAR(120),
    country VARCHAR(120),
    notes TEXT,
    owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS deals (
    id SERIAL PRIMARY KEY,
    lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
    contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    stage VARCHAR(32) NOT NULL DEFAULT 'QUALIFIED',
    status VARCHAR(20) DEFAULT 'OPEN',
    probability INTEGER NOT NULL DEFAULT 10,
    expected_close_date DATE,
    actual_close_date DATE,
    lost_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
    contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
    deal_id INTEGER REFERENCES deals(id) ON DELETE SET NULL,
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    customer_code VARCHAR(60) NOT NULL UNIQUE,
    customer_type VARCHAR(30) NOT NULL DEFAULT 'BUSINESS',
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    converted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS follow_up_outcomes (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO follow_up_outcomes (name, description) VALUES
    ('Interested', 'Client expressed strong interest'),
    ('Call Back Later', 'Client requested a follow-up call later'),
    ('Proposal Requested', 'Client asked for a quotation or proposal'),
    ('Not Interested', 'Client declined the offering'),
    ('Converted', 'Client confirmed and moved to deal closure')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS follow_ups (
    id SERIAL PRIMARY KEY,
    lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
    contact_id INTEGER REFERENCES contacts(id) ON DELETE CASCADE,
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    follow_up_type VARCHAR(20) NOT NULL DEFAULT 'CALL',
    scheduled_at TIMESTAMPTZ NOT NULL,
    notes TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    outcome_id INTEGER REFERENCES follow_up_outcomes(id) ON DELETE SET NULL,
    outcome TEXT,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS activities (
    id SERIAL PRIMARY KEY,
    lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
    contact_id INTEGER REFERENCES contacts(id) ON DELETE CASCADE,
    performed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    activity_type VARCHAR(40) NOT NULL,
    subject VARCHAR(255),
    description TEXT,
    activity_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quotations (
    id SERIAL PRIMARY KEY,
    quotation_number VARCHAR(60) NOT NULL UNIQUE,
    lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
    deal_id INTEGER REFERENCES deals(id) ON DELETE SET NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    customer_name VARCHAR(255),
    customer_email VARCHAR(255),
    whatsapp_number VARCHAR(50),
    product_service VARCHAR(255),
    description TEXT,
    quantity NUMERIC(10, 2) DEFAULT 1,
    unit_price NUMERIC(14, 2) DEFAULT 0,
    discount NUMERIC(14, 2) DEFAULT 0,
    tax NUMERIC(14, 2) DEFAULT 0,
    subtotal NUMERIC(14, 2) DEFAULT 0,
    total_amount NUMERIC(14, 2) DEFAULT 0,
    valid_until DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
    terms_conditions TEXT,
    quotation_type VARCHAR(120),
    subject VARCHAR(255),
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    scope_sections JSONB NOT NULL DEFAULT '[]'::jsonb,
    timeline_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    inclusions JSONB NOT NULL DEFAULT '[]'::jsonb,
    client_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    pricing_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
    gst_mode VARCHAR(10) NOT NULL DEFAULT 'EXCLUSIVE',
    is_invoice BOOLEAN NOT NULL DEFAULT FALSE,
    invoice_number VARCHAR(50),
    invoice_date TIMESTAMPTZ,
    accepted_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    email_sent BOOLEAN NOT NULL DEFAULT FALSE,
    email_sent_at TIMESTAMPTZ,
    converted_sale_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sales (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    deal_id INTEGER REFERENCES deals(id) ON DELETE SET NULL,
    quotation_id INTEGER,
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    invoice_number VARCHAR(60) NOT NULL UNIQUE,
    product_service VARCHAR(255) NOT NULL,
    description TEXT,
    sale_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    discount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    tax NUMERIC(14, 2) NOT NULL DEFAULT 0,
    final_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    gst_mode VARCHAR(10) NOT NULL DEFAULT 'EXCLUSIVE',
    gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18,
    cgst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    sgst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
    amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
    balance_due NUMERIC(12, 2) NOT NULL DEFAULT 0,
    payment_method VARCHAR(30),
    sale_date DATE,
    notes TEXT,
    signature_image TEXT,
    stamp_image TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS proforma_invoices (
    id SERIAL PRIMARY KEY,
    proforma_number VARCHAR(60) NOT NULL UNIQUE,
    quotation_id INTEGER REFERENCES quotations(id) ON DELETE SET NULL,
    lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
    customer_name VARCHAR(255) NOT NULL,
    customer_company VARCHAR(255),
    customer_email VARCHAR(255),
    customer_phone VARCHAR(60),
    billing_city VARCHAR(160),
    project_title VARCHAR(255),
    gst_mode VARCHAR(15) NOT NULL DEFAULT 'EXCLUSIVE',
    gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18,
    billing_percent NUMERIC(5, 2) NOT NULL DEFAULT 100,
    subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
    discount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    payable_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    payment_terms TEXT,
    notes TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    due_date DATE,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(60) NOT NULL,
    related_id INTEGER,
    related_type VARCHAR(60),
    scheduled_at TIMESTAMPTZ,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_device_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    platform VARCHAR(30) NOT NULL DEFAULT 'android',
    device_name VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_user_device_tokens_user_id ON user_device_tokens(user_id);

CREATE TABLE IF NOT EXISTS salary_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    basic_salary NUMERIC(12, 2) NOT NULL DEFAULT 0,
    allowances NUMERIC(12, 2) NOT NULL DEFAULT 0,
    deductions NUMERIC(12, 2) NOT NULL DEFAULT 0,
    bonus NUMERIC(12, 2) NOT NULL DEFAULT 0,
    incentive NUMERIC(12, 2) NOT NULL DEFAULT 0,
    incentive_percent NUMERIC(5, 2) NOT NULL DEFAULT 5,
    working_days INTEGER NOT NULL DEFAULT 26,
    present_days INTEGER NOT NULL DEFAULT 26,
    paid_leave INTEGER NOT NULL DEFAULT 0,
    target_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    target_period VARCHAR(10) NOT NULL DEFAULT 'MONTHLY',
    target_month INTEGER NOT NULL DEFAULT 1,
    target_year INTEGER NOT NULL DEFAULT 2026,
    target_week_start DATE,
    target_start_date DATE,
    target_end_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS salary_records (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    month INTEGER NOT NULL,
    year INTEGER NOT NULL,
    net_salary NUMERIC(12, 2) NOT NULL DEFAULT 0,
    achieved_sales NUMERIC(12, 2) NOT NULL DEFAULT 0,
    target_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    target_bonus NUMERIC(12, 2) NOT NULL DEFAULT 0,
    working_days INTEGER NOT NULL DEFAULT 26,
    present_days INTEGER NOT NULL DEFAULT 26,
    paid_leave INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Processed', 'Paid')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, month, year)
);

CREATE TABLE IF NOT EXISTS employee_leaves (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    leave_type VARCHAR(10) NOT NULL CHECK (leave_type IN ('PAID', 'UNPAID')),
    days NUMERIC(5, 2) NOT NULL CHECK (days > 0),
    reason TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS company_holidays (
    id SERIAL PRIMARY KEY,
    holiday_date DATE NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    description TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS staff_registration_requests (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(160) NOT NULL,
    phone VARCHAR(32) NOT NULL,
    normalized_phone VARCHAR(15) NOT NULL,
    email VARCHAR(255),
    password_hash TEXT,
    role VARCHAR(20) NOT NULL DEFAULT 'SALES_PERSON' CHECK (role IN ('SALES_PERSON', 'ADMIN')),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS lead_engagement_history (
    id SERIAL PRIMARY KEY,
    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    engagement_status VARCHAR(20) NOT NULL
        CHECK (engagement_status IN ('LEAD_PROGRESS', 'QUOTED', 'INTERESTED', 'NOT_INTERESTED')),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS lead_engagement_history_owner_time_idx
    ON lead_engagement_history (assigned_to, changed_at);

CREATE OR REPLACE FUNCTION public.record_lead_engagement_change()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF OLD.engagement_status IS NOT DISTINCT FROM NEW.engagement_status
            AND OLD.assigned_to IS NOT DISTINCT FROM NEW.assigned_to THEN
            RETURN NEW;
        END IF;
    END IF;
    INSERT INTO lead_engagement_history (lead_id, assigned_to, engagement_status, changed_at)
    VALUES (NEW.id, NEW.assigned_to, UPPER(NEW.engagement_status), CURRENT_TIMESTAMP);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS leads_record_engagement_change ON leads;
CREATE TRIGGER leads_record_engagement_change
    AFTER INSERT OR UPDATE ON leads
    FOR EACH ROW EXECUTE FUNCTION public.record_lead_engagement_change();

-- Secure backend-only SQL execution helper for Qiro CRM Express API
CREATE OR REPLACE FUNCTION public.qiro_exec_sql(sql_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    trimmed TEXT;
    upper_sql TEXT;
    rows_json JSONB;
    affected INTEGER := 0;
BEGIN
    trimmed := regexp_replace(btrim(sql_text), ';+\s*$', '');
    upper_sql := upper(trimmed);

    IF upper_sql ~ '^(SELECT|WITH|SHOW|VALUES)(\s|\(|$)' THEN
        EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(_q)), ''[]''::jsonb) FROM (%s) _q', trimmed)
            INTO rows_json;
        RETURN jsonb_build_object(
            'rows', COALESCE(rows_json, '[]'::jsonb),
            'rowCount', COALESCE(jsonb_array_length(rows_json), 0)
        );
    ELSIF upper_sql ~ '\mRETURNING\M' THEN
        EXECUTE format('WITH _res AS (%s) SELECT COALESCE(jsonb_agg(to_jsonb(_res)), ''[]''::jsonb) FROM _res', trimmed)
            INTO rows_json;
        RETURN jsonb_build_object(
            'rows', COALESCE(rows_json, '[]'::jsonb),
            'rowCount', COALESCE(jsonb_array_length(rows_json), 0)
        );
    ELSE
        EXECUTE trimmed;
        GET DIAGNOSTICS affected = ROW_COUNT;
        RETURN jsonb_build_object(
            'rows', '[]'::jsonb,
            'rowCount', affected
        );
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.qiro_exec_sql(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qiro_exec_sql(TEXT) TO service_role;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
