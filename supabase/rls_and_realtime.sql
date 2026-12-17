-- ============================================================================
-- MediaHive ERP - Supabase Grants, RLS Policies & Realtime Configuration
-- ============================================================================
-- Run this in Supabase SQL Editor or via apply-rls.cjs to allow PostgREST
-- (anon / authenticated) and Realtime subscriptions across all ERP tables.
-- ============================================================================

-- 1. Schema & Table Privileges for Supabase API roles
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated, service_role;

-- 2. Enable Row Level Security (RLS) + Idempotent Access Policies
DO $$
DECLARE
    tbl TEXT;
    erp_tables TEXT[] := ARRAY[
        'branches', 'users', 'logs', 'app_settings', 'kv_store',
        'accounts', 'warehouses', 'products', 'customers', 'suppliers', 'partners',
        'quotations', 'sales_invoices', 'customer_payments',
        'purchase_requests', 'purchase_orders', 'purchase_invoices', 'supplier_payments',
        'treasury_transfers', 'expenses', 'journal_entries', 'partner_transactions',
        'fixed_assets', 'depreciation_entries', 'stock_transactions',
        'bills_of_materials', 'production_plans', 'production_orders',
        'printing_job_orders', 'consolidated_vendor_invoices', 'backup_snapshots', 'tooling_assets', 'customer_paper_transactions'
    ];
BEGIN
    FOREACH tbl IN ARRAY erp_tables LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

        -- Drop old policy if exists to keep script idempotent
        EXECUTE format('DROP POLICY IF EXISTS "erp_full_access_%s" ON public.%I;', tbl, tbl);

        -- Allow SELECT / INSERT / UPDATE / DELETE for anon, authenticated, service_role
        -- (App-level authentication is managed via ERP users & permissions)
        EXECUTE format(
            'CREATE POLICY "erp_full_access_%s" ON public.%I FOR ALL TO anon, authenticated, service_role USING (true) WITH CHECK (true);',
            tbl, tbl
        );
    END LOOP;
END $$;

-- 3. Enable Supabase Realtime on core ERP tables
DO $$
DECLARE
    tbl TEXT;
    rt_tables TEXT[] := ARRAY[
        'branches', 'users', 'logs', 'kv_store',
        'accounts', 'products', 'customers', 'suppliers', 'partners',
        'quotations', 'sales_invoices', 'customer_payments',
        'purchase_invoices', 'supplier_payments',
        'treasury_transfers', 'expenses', 'journal_entries', 'partner_transactions'
    ];
BEGIN
    FOREACH tbl IN ARRAY rt_tables LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = tbl
        ) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
        END IF;
    END LOOP;
END $$;
