-- ============================================================================
-- MediaHive ERP - Supabase (PostgreSQL) Complete Database Setup Schema
-- ============================================================================
-- This file collects ALL database tables used across MediaHive ERP:
--   1. Core SQL tables (from server/server.js)
--   2. Structured tables for KV-stored modules (from App.tsx & types.ts)
--   3. System, Branches, Settings & Key-Value Store tables
--   4. Performance Indexes & Initial Seed Data
--
-- Notes:
--   - Mixed-case identifiers are quoted ("branchId", "costPrice", etc.) so
--     Supabase PostgREST returns JSON keys matching TypeScript interfaces 1:1.
--   - Script is idempotent (safe to re-run with IF NOT EXISTS / ON CONFLICT).
-- ============================================================================

-- ============================================================================
-- 1. SYSTEM, BRANCHES, AUTHENTICATION, AUDIT & SETTINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS branches (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    "fullName" TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS logs (
    id TEXT PRIMARY KEY,
    "userId" TEXT,
    "userName" TEXT,
    action TEXT,
    details TEXT,
    timestamp TEXT
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    "branchId" TEXT NOT NULL DEFAULT 'main',
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kv_store (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '[]'::jsonb,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS backup_snapshots (
    id TEXT PRIMARY KEY,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "snapshotType" TEXT NOT NULL DEFAULT 'manual', -- 'auto_hourly' | 'auto_6h' | 'auto_daily' | 'manual' | 'pre_restore'
    "createdBy" TEXT,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "totalRecords" INTEGER NOT NULL DEFAULT 0,
    summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    data JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- ============================================================================
-- 2. MASTER DATA (ACCOUNTS, WAREHOUSES, PRODUCTS, CUSTOMERS, SUPPLIERS, PARTNERS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    code TEXT,
    name TEXT NOT NULL,
    type TEXT, -- 'مدين' | 'دائن'
    "statementType" TEXT, -- 'balance_sheet' | 'income_statement'
    "isGroup" BOOLEAN DEFAULT false,
    "parentId" TEXT,
    "isSystem" BOOLEAN DEFAULT false,
    "linkedWarehouseId" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS warehouses (
    id TEXT PRIMARY KEY,
    code TEXT,
    name TEXT NOT NULL,
    location TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT,
    unit TEXT,
    "costPrice" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "salePrice" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "minQuantity" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "lowStockThreshold" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "productType" TEXT,
    barcode TEXT,
    sku TEXT,
    "warehouseId" TEXT,
    "warehouseName" TEXT,
    "customerId" TEXT,
    "customerName" TEXT,
    "operationsTemplate" JSONB DEFAULT '[]'::jsonb,
    "paperSpecs" JSONB,
    "defaultOrderQuantity" NUMERIC(18, 4),
    "prepressDetails" JSONB,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    "companyName" TEXT,
    phone TEXT,
    address TEXT,
    "openingBalance" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "creditLimit" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "creditPeriodDays" INTEGER,
    "isCreditLocked" BOOLEAN DEFAULT false,
    "taxNumber" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    "companyName" TEXT,
    phone TEXT,
    address TEXT,
    "openingBalance" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "taxNumber" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS partners (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    "sharePercentage" NUMERIC(8, 4) NOT NULL DEFAULT 0,
    "openingBalance" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

-- ============================================================================
-- 3. SALES, QUOTATIONS & CUSTOMER RECEIPTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS quotations (
    id TEXT PRIMARY KEY,
    "customerId" TEXT,
    "customerName" TEXT,
    "companyName" TEXT,
    date TEXT,
    "validUntil" TEXT,
    "expirationDate" TEXT,
    total NUMERIC(18, 2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted' | 'rejected'
    notes TEXT,
    "notesDetails" JSONB,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    "deliveryDuration" TEXT,
    "delegateName" TEXT,
    "showTotalInPrint" BOOLEAN NOT NULL DEFAULT true,
    version INTEGER NOT NULL DEFAULT 1,
    "originalQuotationId" TEXT,
    "createdAt" TEXT,
    "updatedAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS sales_invoices (
    id TEXT PRIMARY KEY,
    "customerId" TEXT,
    "customerName" TEXT,
    "companyName" TEXT,
    date TEXT,
    "paymentMethod" TEXT, -- 'نقدي' | 'اجل' | 'شيك'
    "subTotal" NUMERIC(18, 2),
    "discountValue" NUMERIC(18, 2) DEFAULT 0,
    "discountType" TEXT,
    "taxRate" NUMERIC(8, 4) DEFAULT 0,
    "taxAmount" NUMERIC(18, 2) DEFAULT 0,
    total NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "invoiceType" TEXT NOT NULL DEFAULT 'sale', -- 'sale' | 'return'
    status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'voided'
    notes TEXT,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    "paymentSchedule" JSONB DEFAULT '[]'::jsonb,
    "printOptions" JSONB,
    "isIntercompany" BOOLEAN DEFAULT false,
    "targetBranchId" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS customer_payments (
    id TEXT PRIMARY KEY,
    "customerId" TEXT,
    "customerName" TEXT,
    amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    date TEXT,
    "treasuryAccount" TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'voided'
    "isExpense" BOOLEAN DEFAULT false,
    "expenseCategory" TEXT,
    fee NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "isIntercompany" BOOLEAN NOT NULL DEFAULT false,
    "targetBranchId" TEXT,
    "targetBranchName" TEXT,
    "sourceBranchId" TEXT,
    "sourceBranchName" TEXT,
    "targetCustomerId" TEXT,
    "targetCustomerName" TEXT,
    "mirrorPaymentId" TEXT,
    "receivedByOtherBranch" BOOLEAN NOT NULL DEFAULT false,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

-- ============================================================================
-- 4. PROCUREMENT, PURCHASES & SUPPLIER PAYMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_requests (
    id TEXT PRIMARY KEY,
    date TEXT,
    department TEXT,
    "requesterName" TEXT,
    priority TEXT NOT NULL DEFAULT 'normal', -- 'normal' | 'urgent' | 'critical'
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    "totalEstimatedAmount" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'rejected' | 'converted'
    "approvedBy" TEXT,
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id TEXT PRIMARY KEY,
    date TEXT,
    "expectedDeliveryDate" TEXT,
    "supplierId" TEXT,
    "supplierName" TEXT,
    "companyName" TEXT,
    "requestId" TEXT,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    "subTotal" NUMERIC(18, 2),
    "discountValue" NUMERIC(18, 2) DEFAULT 0,
    "discountType" TEXT,
    "taxRate" NUMERIC(8, 4) DEFAULT 0,
    "taxAmount" NUMERIC(18, 2) DEFAULT 0,
    total NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "paymentTerms" TEXT,
    "deliveryLocation" TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'sent' | 'partially_received' | 'completed' | 'cancelled'
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS purchase_invoices (
    id TEXT PRIMARY KEY,
    "supplierId" TEXT,
    "supplierName" TEXT,
    "companyName" TEXT,
    date TEXT,
    "paymentMethod" TEXT, -- 'نقدي' | 'اجل' | 'شيك'
    "treasuryAccount" TEXT,
    "subTotal" NUMERIC(18, 2),
    "discountValue" NUMERIC(18, 2) DEFAULT 0,
    "discountType" TEXT,
    "taxRate" NUMERIC(8, 4) DEFAULT 0,
    "taxAmount" NUMERIC(18, 2) DEFAULT 0,
    total NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "invoiceType" TEXT NOT NULL DEFAULT 'purchase', -- 'purchase' | 'return'
    status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'voided'
    notes TEXT,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    "isIntercompany" BOOLEAN DEFAULT false,
    "sourceBranchId" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS supplier_payments (
    id TEXT PRIMARY KEY,
    "supplierId" TEXT,
    "supplierName" TEXT,
    amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    date TEXT,
    "treasuryAccount" TEXT,
    "paymentMethod" TEXT,
    "referenceId" TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'voided'
    "isExpense" BOOLEAN NOT NULL DEFAULT false,
    "expenseCategory" TEXT,
    fee NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "isIntercompany" BOOLEAN NOT NULL DEFAULT false,
    "targetBranchId" TEXT,
    "targetBranchName" TEXT,
    "sourceBranchId" TEXT,
    "sourceBranchName" TEXT,
    "targetSupplierId" TEXT,
    "targetSupplierName" TEXT,
    "mirrorPaymentId" TEXT,
    "paidByOtherBranch" BOOLEAN NOT NULL DEFAULT false,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

-- ============================================================================
-- 5. TREASURY, ACCOUNTING, PARTNERS & FIXED ASSETS
-- ============================================================================

CREATE TABLE IF NOT EXISTS treasury_transfers (
    id TEXT PRIMARY KEY,
    date TEXT,
    "fromAccount" TEXT,
    "toAccount" TEXT,
    amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    fee NUMERIC(18, 2) NOT NULL DEFAULT 0,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'voided'
    "isIntercompany" BOOLEAN NOT NULL DEFAULT false,
    "fromBranchId" TEXT,
    "fromBranchName" TEXT,
    "toBranchId" TEXT,
    "toBranchName" TEXT,
    "sourceBranchName" TEXT,
    "mirrorTransferId" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    "voucherNumber" TEXT,
    category TEXT,
    description TEXT,
    amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    date TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS journal_entries (
    id TEXT PRIMARY KEY,
    date TEXT,
    description TEXT,
    "referenceType" TEXT,
    "referenceId" TEXT,
    lines JSONB NOT NULL DEFAULT '[]'::jsonb,
    type TEXT,
    status TEXT NOT NULL DEFAULT 'posted',
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS partner_transactions (
    id TEXT PRIMARY KEY,
    "partnerId" TEXT,
    "partnerName" TEXT,
    type TEXT, -- 'إيداع' | 'سحب'
    amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    date TEXT,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS fixed_assets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT,
    "purchaseDate" TEXT,
    "purchaseCost" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "usefulLifeYears" NUMERIC(8, 2) NOT NULL DEFAULT 1,
    "salvageValue" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "depreciationMethod" TEXT, -- 'straight_line' | 'declining_balance'
    "accumulatedDepreciation" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'disposed' | 'fully_depreciated'
    notes TEXT,
    "createdAt" TEXT,
    "depreciationExpenseAccount" TEXT,
    "accumulatedDepreciationAccount" TEXT,
    "cashAccount" TEXT,
    "tax1Name" TEXT,
    "tax1Amount" NUMERIC(18, 2) DEFAULT 0,
    "tax2Name" TEXT,
    "tax2Amount" NUMERIC(18, 2) DEFAULT 0,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS depreciation_entries (
    id TEXT PRIMARY KEY,
    "assetId" TEXT,
    date TEXT,
    amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "journalEntryId" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

-- ============================================================================
-- 6. INVENTORY MOVEMENTS (PERPETUAL INVENTORY LEDGER)
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_transactions (
    id TEXT PRIMARY KEY,
    date TEXT,
    "productId" TEXT,
    "productName" TEXT,
    type TEXT NOT NULL,
    "quantityIn" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "quantityOut" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "unitCost" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "totalCost" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "balanceAfter" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "referenceId" TEXT,
    "referenceType" TEXT,
    notes TEXT,
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

-- ============================================================================
-- 7. MANUFACTURING & CORRUGATED CARTON PRODUCTION
-- ============================================================================

CREATE TABLE IF NOT EXISTS bills_of_materials (
    id TEXT PRIMARY KEY,
    code TEXT,
    name TEXT NOT NULL,
    "outputProductId" TEXT,
    "outputProductName" TEXT,
    "outputQuantity" NUMERIC(18, 4) NOT NULL DEFAULT 1,
    "outputUnit" TEXT,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    "totalCost" NUMERIC(18, 2) DEFAULT 0,
    "isDefault" BOOLEAN DEFAULT false,
    status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'inactive'
    notes TEXT,
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS production_plans (
    id TEXT PRIMARY KEY,
    code TEXT,
    name TEXT NOT NULL,
    description TEXT,
    date TEXT,
    "fromDate" TEXT,
    "toDate" TEXT,
    "customerId" TEXT,
    "customerName" TEXT,
    "employeeIds" JSONB DEFAULT '[]'::jsonb,
    "sourceType" TEXT,
    "sourceRef" TEXT,
    "warehouseId" TEXT,
    "costAccountId" TEXT,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'in_progress' | 'completed' | 'cancelled'
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS production_orders (
    id TEXT PRIMARY KEY,
    code TEXT,
    name TEXT NOT NULL,
    "bomId" TEXT,
    "bomName" TEXT,
    date TEXT,
    "fromDate" TEXT,
    "toDate" TEXT,
    "customerId" TEXT,
    "customerName" TEXT,
    "employeeIds" JSONB DEFAULT '[]'::jsonb,
    "accountId" TEXT,
    "accountName" TEXT,
    "planId" TEXT,
    "plannedQuantity" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "producedQuantity" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "wasteQuantity" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'in_progress' | 'completed' | 'cancelled'
    "bomItems" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "rawMaterialCost" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    expenses JSONB NOT NULL DEFAULT '[]'::jsonb,
    "expensesTotalCost" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    operations JSONB NOT NULL DEFAULT '[]'::jsonb,
    "operationsTotalCost" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    scraps JSONB NOT NULL DEFAULT '[]'::jsonb,
    "scrapTotalCost" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "unitCost" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "totalCost" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "outputProductId" TEXT,
    "outputProductName" TEXT,
    "outputWarehouseId" TEXT,
    "journalEntryId" TEXT,
    notes TEXT,
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

-- ============================================================================
-- 8. PRINTING JOB ORDERS & SUBCONTRACTING
-- ============================================================================

CREATE TABLE IF NOT EXISTS printing_job_orders (
    id TEXT PRIMARY KEY,
    code TEXT,
    date TEXT,
    "deliveryDate" TEXT,
    "customerId" TEXT,
    "customerName" TEXT,
    "companyName" TEXT,
    "productTitle" TEXT,
    "productCategory" TEXT,
    quantity NUMERIC(18, 4) NOT NULL DEFAULT 0,
    unit TEXT,
    "jobType" TEXT, -- 'commercial_printing' | 'offset_carton'
    "cartonSpecs" JSONB,
    "paperSpecs" JSONB,
    "unitPrice" NUMERIC(18, 4),
    "deliveredQuantity" NUMERIC(18, 4),
    "deliveryNoteNumber" TEXT,
    "clientSalePrice" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "prepressDetails" JSONB,
    "taxRate" NUMERIC(8, 4),
    "taxAmount" NUMERIC(18, 2),
    "totalWithTax" NUMERIC(18, 2),
    operations JSONB NOT NULL DEFAULT '[]'::jsonb,
    "currentStageIndex" INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'in_progress' | 'completed' | 'delivered' | 'cancelled'
    "totalActualCost" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "grossProfit" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "profitMarginPercent" NUMERIC(8, 4) NOT NULL DEFAULT 0,
    "salesInvoiceId" TEXT,
    "cogsJournalEntryId" TEXT,
    notes TEXT,
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS consolidated_vendor_invoices (
    id TEXT PRIMARY KEY,
    "invoiceNumber" TEXT,
    date TEXT,
    "supplierId" TEXT,
    "supplierName" TEXT,
    "totalAmount" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "paymentMethod" TEXT, -- 'نقدي' | 'اجل'
    lines JSONB NOT NULL DEFAULT '[]'::jsonb,
    "journalEntryId" TEXT,
    "purchaseInvoiceId" TEXT,
    "createdAt" TEXT,
    notes TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS tooling_assets (
    id TEXT PRIMARY KEY,
    code TEXT,
    type TEXT NOT NULL, -- 'die' | 'plates'
    name TEXT NOT NULL,
    "customerId" TEXT,
    "customerName" TEXT,
    dimensions TEXT,
    "rackLocation" TEXT,
    ownership TEXT NOT NULL DEFAULT 'customer', -- 'company' | 'customer'
    status TEXT NOT NULL DEFAULT 'available', -- 'available' | 'in_use' | 'damaged' | 'fully_amortized'
    "totalCost" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "amortizationRuns" INTEGER NOT NULL DEFAULT 1,
    "runsUsed" INTEGER NOT NULL DEFAULT 0,
    "lastUsedDate" TEXT,
    "linkedJobOrderIds" JSONB DEFAULT '[]'::jsonb,
    notes TEXT,
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

CREATE TABLE IF NOT EXISTS customer_paper_transactions (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "customerName" TEXT,
    type TEXT NOT NULL, -- 'receive' | 'issue' | 'return' | 'adjustment'
    "materialName" TEXT NOT NULL,
    dimensions TEXT,
    grammage NUMERIC(10, 2),
    "quantitySheets" NUMERIC(18, 2) NOT NULL DEFAULT 0,
    "weightKg" NUMERIC(18, 4) NOT NULL DEFAULT 0,
    "jobOrderId" TEXT,
    "jobOrderCode" TEXT,
    "deliveryNoteNumber" TEXT,
    notes TEXT,
    "createdAt" TEXT,
    "branchId" TEXT NOT NULL DEFAULT 'main'
);

-- ============================================================================
-- 9. PERFORMANCE INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_accounts_branch ON accounts ("branchId");
CREATE INDEX IF NOT EXISTS idx_accounts_code ON accounts (code);
CREATE INDEX IF NOT EXISTS idx_warehouses_branch ON warehouses ("branchId");
CREATE INDEX IF NOT EXISTS idx_products_branch ON products ("branchId");
CREATE INDEX IF NOT EXISTS idx_products_sku ON products (sku);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products (barcode);
CREATE INDEX IF NOT EXISTS idx_customers_branch ON customers ("branchId");
CREATE INDEX IF NOT EXISTS idx_suppliers_branch ON suppliers ("branchId");
CREATE INDEX IF NOT EXISTS idx_quotations_branch_date ON quotations ("branchId", date);
CREATE INDEX IF NOT EXISTS idx_quotations_customer ON quotations ("customerId");
CREATE INDEX IF NOT EXISTS idx_sales_invoices_branch_date ON sales_invoices ("branchId", date);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_customer ON sales_invoices ("customerId");
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_branch_date ON purchase_invoices ("branchId", date);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_supplier ON purchase_invoices ("supplierId");
CREATE INDEX IF NOT EXISTS idx_customer_payments_branch_date ON customer_payments ("branchId", date);
CREATE INDEX IF NOT EXISTS idx_customer_payments_customer ON customer_payments ("customerId");
CREATE INDEX IF NOT EXISTS idx_supplier_payments_branch_date ON supplier_payments ("branchId", date);
CREATE INDEX IF NOT EXISTS idx_supplier_payments_supplier ON supplier_payments ("supplierId");
CREATE INDEX IF NOT EXISTS idx_treasury_transfers_branch_date ON treasury_transfers ("branchId", date);
CREATE INDEX IF NOT EXISTS idx_expenses_branch_date ON expenses ("branchId", date);
CREATE INDEX IF NOT EXISTS idx_journal_entries_branch_date ON journal_entries ("branchId", date);
CREATE INDEX IF NOT EXISTS idx_journal_entries_ref ON journal_entries ("referenceId");
CREATE INDEX IF NOT EXISTS idx_partner_transactions_partner ON partner_transactions ("partnerId");
CREATE INDEX IF NOT EXISTS idx_stock_transactions_branch_product ON stock_transactions ("branchId", "productId");
CREATE INDEX IF NOT EXISTS idx_fixed_assets_branch ON fixed_assets ("branchId");
CREATE INDEX IF NOT EXISTS idx_depreciation_entries_asset ON depreciation_entries ("assetId");
CREATE INDEX IF NOT EXISTS idx_boms_branch ON bills_of_materials ("branchId");
CREATE INDEX IF NOT EXISTS idx_production_plans_branch ON production_plans ("branchId");
CREATE INDEX IF NOT EXISTS idx_production_orders_branch ON production_orders ("branchId");
CREATE INDEX IF NOT EXISTS idx_purchase_requests_branch ON purchase_requests ("branchId");
CREATE INDEX IF NOT EXISTS idx_purchase_orders_branch ON purchase_orders ("branchId");
CREATE INDEX IF NOT EXISTS idx_printing_jobs_branch_date ON printing_job_orders ("branchId", date);
CREATE INDEX IF NOT EXISTS idx_consolidated_invoices_branch ON consolidated_vendor_invoices ("branchId");
CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON logs (timestamp);

-- ============================================================================
-- 10. INITIAL SEED DATA (BRANCHES & INTER-COMPANY ACCOUNTS)
-- ============================================================================

INSERT INTO branches (id, name, "isActive") VALUES
    ('main', 'جراند ميديا', true),
    ('factory', 'المصنع', true),
    ('branch_1792042133332', 'برو باك', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO accounts (id, code, name, type, "parentId", "isSystem", "branchId") VALUES
    ('acc_2102_main', '2102', 'جاري الشركات الشقيقة (الأطراف ذات العلاقة)', 'دائن', '21', true, 'main'),
    ('acc_2102_branch_1792042133332', '2102', 'جاري الشركات الشقيقة (الأطراف ذات العلاقة)', 'دائن', '21', true, 'branch_1792042133332'),
    ('acc_2102_factory', '2102', 'جاري الشركات الشقيقة (الأطراف ذات العلاقة)', 'دائن', '21', true, 'factory')
ON CONFLICT (id) DO NOTHING;
