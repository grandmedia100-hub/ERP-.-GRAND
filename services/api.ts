// API Service Layer for MediaHive ERP
// Supports both Direct Supabase Mode (Vercel / Remote Browsers) and Express Backend Mode (Local / LAN Server)
import {
    getSupabaseClient,
    isSupabaseDirectConfigured,
    checkSupabaseDirectHealth,
    BRANCH_SCOPED_TABLES
} from './supabaseClient.ts';

const getApiBaseUrl = () => {
    const hostname = window.location.hostname || 'localhost';
    const isRemoteHost = hostname !== 'localhost' && hostname !== '127.0.0.1';
    const savedUrl = localStorage.getItem('serverUrl');

    if (savedUrl) {
        const isSavedLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(savedUrl.trim());
        if (!(isRemoteHost && isSavedLocalhost)) {
            return savedUrl.replace(/\/+$/, '');
        }
    }

    return `http://${hostname}:4000`;
};

const TABLE_KNOWN_FIELDS: Record<string, string[]> = {
    products: ['id', 'name', 'category', 'unit', 'costPrice', 'salePrice', 'quantity', 'minQuantity', 'lowStockThreshold', 'productType', 'barcode', 'branchId', 'sku', 'warehouseId', 'warehouseName', 'customerId', 'customerName', 'operationsTemplate', 'paperSpecs', 'defaultOrderQuantity', 'prepressDetails'],
    customers: ['id', 'name', 'phone', 'address', 'openingBalance', 'creditLimit', 'creditPeriodDays', 'isCreditLocked', 'taxNumber', 'companyName', 'branchId'],
    suppliers: ['id', 'name', 'phone', 'address', 'openingBalance', 'taxNumber', 'companyName', 'branchId'],
    sales_invoices: ['id', 'customerId', 'customerName', 'companyName', 'date', 'paymentMethod', 'subTotal', 'discountValue', 'discountType', 'taxRate', 'taxAmount', 'total', 'invoiceType', 'status', 'notes', 'items', 'paymentSchedule', 'printOptions', 'isIntercompany', 'targetBranchId', 'branchId'],
    purchase_invoices: ['id', 'supplierId', 'supplierName', 'companyName', 'date', 'paymentMethod', 'treasuryAccount', 'subTotal', 'discountValue', 'discountType', 'taxRate', 'taxAmount', 'total', 'invoiceType', 'status', 'notes', 'items', 'isIntercompany', 'sourceBranchId', 'branchId'],
    customer_payments: ['id', 'customerId', 'customerName', 'amount', 'date', 'treasuryAccount', 'notes', 'status', 'isExpense', 'expenseCategory', 'branchId', 'fee', 'isIntercompany', 'targetBranchId', 'targetBranchName', 'sourceBranchId', 'sourceBranchName', 'targetCustomerId', 'targetCustomerName', 'mirrorPaymentId', 'receivedByOtherBranch'],
    supplier_payments: ['id', 'supplierId', 'supplierName', 'amount', 'date', 'treasuryAccount', 'paymentMethod', 'referenceId', 'notes', 'status', 'isExpense', 'expenseCategory', 'branchId', 'fee', 'isIntercompany', 'targetBranchId', 'targetBranchName', 'sourceBranchId', 'sourceBranchName', 'targetSupplierId', 'targetSupplierName', 'mirrorPaymentId', 'paidByOtherBranch'],
    treasury_transfers: ['id', 'date', 'fromAccount', 'toAccount', 'amount', 'fee', 'notes', 'status', 'branchId', 'isIntercompany', 'fromBranchId', 'fromBranchName', 'toBranchId', 'toBranchName', 'sourceBranchName', 'mirrorTransferId'],
    expenses: ['id', 'voucherNumber', 'category', 'description', 'amount', 'date', 'status', 'branchId'],
    journal_entries: ['id', 'date', 'description', 'referenceType', 'referenceId', 'lines', 'type', 'status', 'createdAt', 'branchId'],
    users: ['id', 'username', 'password', 'fullName', 'role', 'permissions'],
    logs: ['id', 'userId', 'userName', 'action', 'details', 'timestamp'],
    quotations: ['id', 'customerId', 'customerName', 'companyName', 'date', 'validUntil', 'expirationDate', 'total', 'status', 'notes', 'notesDetails', 'items', 'deliveryDuration', 'delegateName', 'showTotalInPrint', 'version', 'originalQuotationId', 'createdAt', 'updatedAt', 'branchId'],
    partners: ['id', 'name', 'sharePercentage', 'openingBalance', 'branchId'],
    partner_transactions: ['id', 'partnerId', 'partnerName', 'type', 'amount', 'date', 'description', 'status', 'branchId'],
    accounts: ['id', 'code', 'name', 'type', 'statementType', 'isGroup', 'parentId', 'isSystem', 'linkedWarehouseId', 'branchId']
};

const BOOLEAN_FIELDS = new Set([
    'isCreditLocked', 'isIntercompany', 'isExpense', 'receivedByOtherBranch',
    'paidByOtherBranch', 'showTotalInPrint', 'isGroup', 'isSystem'
]);

const NUMERIC_FIELDS = new Set([
    'costPrice', 'salePrice', 'quantity', 'minQuantity', 'lowStockThreshold',
    'defaultOrderQuantity', 'openingBalance', 'creditLimit', 'creditPeriodDays',
    'subTotal', 'discountValue', 'taxRate', 'taxAmount', 'total', 'amount', 'fee',
    'sharePercentage', 'version'
]);

const JSON_FIELDS = new Set([
    'items', 'lines', 'permissions', 'notesDetails', 'printOptions',
    'paymentSchedule', 'operationsTemplate', 'paperSpecs', 'prepressDetails'
]);

function sanitizeRowForSupabase(table: string, row: any) {
    const allowed = TABLE_KNOWN_FIELDS[table];
    if (!allowed) return row;
    const clean: Record<string, any> = {};
    for (const key of allowed) {
        if (row[key] === undefined) continue;
        let val = row[key];
        if (BOOLEAN_FIELDS.has(key)) {
            val = val === true || val === 1 || val === '1' || val === 'true';
        } else if (NUMERIC_FIELDS.has(key)) {
            if (val === null || val === '') {
                val = key === 'version' ? 1 : (key === 'creditPeriodDays' || key === 'defaultOrderQuantity' ? null : 0);
            } else {
                const n = Number(val);
                val = Number.isFinite(n) ? n : 0;
            }
        } else if (JSON_FIELDS.has(key)) {
            if (typeof val === 'string') {
                try { val = JSON.parse(val); } catch { val = key === 'notesDetails' || key === 'printOptions' ? null : []; }
            }
        }
        clean[key] = val;
    }
    if (BRANCH_SCOPED_TABLES.has(table) && !clean.branchId) {
        clean.branchId = 'main';
    }
    return clean;
}

class ApiService {
    baseUrl: string;

    constructor() {
        this.baseUrl = getApiBaseUrl();
    }

    setServerUrl(url: string) {
        const clean = (url || '').trim().replace(/\/+$/, '');
        this.baseUrl = clean;
        if (clean) localStorage.setItem('serverUrl', clean);
    }

    isDirectCloudMode(): boolean {
        return isSupabaseDirectConfigured();
    }

    private async handleDirectSupabaseRequest(endpoint: string, options: any = {}): Promise<any> {
        const client = getSupabaseClient();
        if (!client) throw new Error('Supabase client is not configured');

        const method = (options.method || 'GET').toUpperCase();
        const body = options.body ? (typeof options.body === 'string' ? JSON.parse(options.body) : options.body) : undefined;
        const [pathPart, queryPart] = endpoint.split('?');
        const params = new URLSearchParams(queryPart || '');
        const branch = params.get('branch');

        if (pathPart === '/api/health') {
            return await checkSupabaseDirectHealth();
        }

        if (pathPart.startsWith('/api/kv/')) {
            const key = decodeURIComponent(pathPart.slice('/api/kv/'.length));
            if (method === 'GET') {
                const { data, error } = await client.from('kv_store').select('value').eq('key', key).maybeSingle();
                if (error) throw new Error(error.message);
                return data?.value ?? [];
            }
            if (method === 'POST') {
                const { error } = await client.from('kv_store').upsert({ key, value: body, updatedAt: new Date().toISOString() }, { onConflict: 'key' });
                if (error) throw new Error(error.message);
                return { success: true };
            }
        }

        if (pathPart === '/api/kv-all') {
            const { data, error } = await client.from('kv_store').select('key, value');
            if (error) throw new Error(error.message);
            const result: Record<string, any> = {};
            (data || []).forEach((r: any) => { result[r.key] = r.value; });
            return result;
        }

        if (pathPart === '/api/sync' || pathPart === '/api/backup/full-export') {
            const allTables: Record<string, any[]> = {};
            const tableNames = Object.keys(TABLE_KNOWN_FIELDS);
            await Promise.all(
                tableNames.map(async (tbl) => {
                    let q = client.from(tbl).select('*');
                    if (pathPart === '/api/sync' && branch && branch !== 'all' && BRANCH_SCOPED_TABLES.has(tbl)) {
                        q = q.eq('branchId', branch);
                    }
                    const { data, error } = await q;
                    if (error) console.warn(`Supabase sync error (${tbl}):`, error.message);
                    allTables[tbl] = error ? [] : (data || []);
                })
            );
            if (pathPart === '/api/sync') return allTables;
            const kvData = await this.handleDirectSupabaseRequest('/api/kv-all', { method: 'GET' });
            return {
                meta: { exportedAt: new Date().toISOString(), version: 2, format: 'full-export', database: 'supabase' },
                tables: allTables,
                kvStore: kvData
            };
        }

        if (pathPart === '/api/clearAll' && method === 'POST') {
            for (const tbl of [...Object.keys(TABLE_KNOWN_FIELDS), 'kv_store']) {
                const pk = tbl === 'kv_store' ? 'key' : 'id';
                await client.from(tbl).delete().neq(pk, '__never_match__');
            }
            return { success: true };
        }

        // Batch Restore Endpoint (Fast & Idempotent)
        if (pathPart === '/api/backup/restore-full' && method === 'POST') {
            const { tables = {}, kvStore = {}, createSafetySnapshot = true, createdBy = 'المستخدم' } = body || {};
            if (createSafetySnapshot) {
                try {
                    await this.handleDirectSupabaseRequest('/api/backup/create-snapshot', {
                        method: 'POST',
                        body: { snapshotType: 'pre_restore', createdBy }
                    });
                } catch (e) { console.warn('Pre-restore snapshot skipped:', e); }
            }

            // Clear existing tables
            for (const tbl of [...Object.keys(TABLE_KNOWN_FIELDS), 'kv_store']) {
                const pk = tbl === 'kv_store' ? 'key' : 'id';
                await client.from(tbl).delete().neq(pk, '__never_match__');
            }

            let restoredRows = 0;
            let failedRows = 0;
            const errors: string[] = [];

            for (const [tableName, rows] of Object.entries(tables)) {
                if (!TABLE_KNOWN_FIELDS[tableName] || !Array.isArray(rows) || rows.length === 0) continue;
                const cleanRows = rows
                    .filter((r: any) => r && r.id)
                    .map((r: any) => sanitizeRowForSupabase(tableName, r));

                for (let i = 0; i < cleanRows.length; i += 50) {
                    const batch = cleanRows.slice(i, i + 50);
                    const { error } = await client.from(tableName).upsert(batch, { onConflict: 'id' });
                    if (error) {
                        // Fallback row-by-row if batch fails
                        for (const row of batch) {
                            const { error: rowErr } = await client.from(tableName).upsert(row, { onConflict: 'id' });
                            if (rowErr) {
                                failedRows++;
                                errors.push(`${tableName}[${row.id}]: ${rowErr.message}`);
                            } else {
                                restoredRows++;
                            }
                        }
                    } else {
                        restoredRows += batch.length;
                    }
                }
            }

            const kvEntries = Object.entries(kvStore || {}).filter(([k]) => Boolean(k));
            if (kvEntries.length > 0) {
                const kvRows = kvEntries.map(([key, value]) => ({
                    key,
                    value,
                    updatedAt: new Date().toISOString()
                }));
                const { error: kvErr } = await client.from('kv_store').upsert(kvRows, { onConflict: 'key' });
                if (kvErr) errors.push(`kv_store: ${kvErr.message}`);
            }

            return { success: true, restoredRows, failedRows, errors };
        }

        // Cloud Snapshots (Time Machine)
        if (pathPart === '/api/backup/list-snapshots' && method === 'GET') {
            const { data, error } = await client
                .from('backup_snapshots')
                .select('id, "createdAt", "snapshotType", "createdBy", "isPinned", "totalRecords", summary')
                .order('createdAt', { ascending: false })
                .limit(60);
            if (error) throw new Error(error.message);
            return { snapshots: data || [] };
        }

        if (pathPart === '/api/backup/create-snapshot' && method === 'POST') {
            const snapshotType = body?.snapshotType || 'manual';
            const createdBy = body?.createdBy || 'النظام';
            const maxKeep = Number(body?.maxKeep || 30);

            const exportData = await this.handleDirectSupabaseRequest('/api/backup/full-export', { method: 'GET' });
            const summary: Record<string, number> = {};
            let totalRecords = 0;
            for (const [tbl, rows] of Object.entries(exportData.tables || {})) {
                const count = Array.isArray(rows) ? rows.length : 0;
                summary[tbl] = count;
                totalRecords += count;
            }
            const kvCount = Object.keys(exportData.kvStore || {}).length;
            summary.kvKeys = kvCount;

            const id = `SNAP-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
            const snapshotRow = {
                id,
                createdAt: new Date().toISOString(),
                snapshotType,
                createdBy,
                isPinned: false,
                totalRecords,
                summary,
                data: exportData
            };
            const { error } = await client.from('backup_snapshots').insert(snapshotRow);
            if (error) throw new Error(error.message);

            // Auto-prune old unpinned auto snapshots
            if (snapshotType.startsWith('auto_')) {
                const { data: allSnaps } = await client
                    .from('backup_snapshots')
                    .select('id, "isPinned", "snapshotType", "createdAt"')
                    .eq('isPinned', false)
                    .like('snapshotType', 'auto_%')
                    .order('createdAt', { ascending: false });
                if (allSnaps && allSnaps.length > maxKeep) {
                    const toDelete = allSnaps.slice(maxKeep).map((s: any) => s.id);
                    if (toDelete.length > 0) {
                        await client.from('backup_snapshots').delete().in('id', toDelete);
                    }
                }
            }

            return { success: true, id, snapshot: id, totalRecords, summary, createdAt: snapshotRow.createdAt };
        }

        if (pathPart === '/api/backup/restore-snapshot' && method === 'POST') {
            const snapId = body?.id || body?.filename;
            if (!snapId) throw new Error('Snapshot ID required');
            const { data: snap, error } = await client
                .from('backup_snapshots')
                .select('id, data')
                .eq('id', snapId)
                .single();
            if (error || !snap?.data) throw new Error(error?.message || 'لم يتم العثور على نقطة الاستعادة');

            return await this.handleDirectSupabaseRequest('/api/backup/restore-full', {
                method: 'POST',
                body: {
                    tables: snap.data.tables || {},
                    kvStore: snap.data.kvStore || {},
                    createSafetySnapshot: true,
                    createdBy: body?.createdBy || 'استعادة زمنية'
                }
            });
        }

        if (pathPart === '/api/backup/toggle-pin' && method === 'POST') {
            const { id, isPinned } = body || {};
            const { error } = await client.from('backup_snapshots').update({ isPinned: Boolean(isPinned) }).eq('id', id);
            if (error) throw new Error(error.message);
            return { success: true };
        }

        if (pathPart.startsWith('/api/backup/snapshot/') && method === 'DELETE') {
            const snapId = decodeURIComponent(pathPart.slice('/api/backup/snapshot/'.length));
            const { error } = await client.from('backup_snapshots').delete().eq('id', snapId);
            if (error) throw new Error(error.message);
            return { success: true };
        }

        // Generic /api/:table or /api/:table/:id
        const parts = pathPart.replace(/^\/api\//, '').split('/');
        const table = parts[0];
        const rowId = parts[1] ? decodeURIComponent(parts[1]) : undefined;

        if (!TABLE_KNOWN_FIELDS[table]) {
            throw new Error(`Unsupported direct Supabase endpoint: ${endpoint}`);
        }

        if (method === 'GET') {
            let q = client.from(table).select('*');
            if (branch && branch !== 'all' && BRANCH_SCOPED_TABLES.has(table)) {
                q = q.eq('branchId', branch);
            }
            const { data, error } = await q;
            if (error) throw new Error(error.message);
            return data || [];
        }

        if (method === 'POST') {
            const payload = sanitizeRowForSupabase(table, { ...body, ...(branch && !body?.branchId ? { branchId: branch } : {}) });
            const { error } = await client.from(table).upsert(payload, { onConflict: 'id' });
            if (error) throw new Error(error.message);
            return { success: true, id: payload.id };
        }

        if (method === 'PUT') {
            const payload = sanitizeRowForSupabase(table, { ...body, id: body?.id || rowId, ...(branch && !body?.branchId ? { branchId: branch } : {}) });
            const { error } = await client.from(table).upsert(payload, { onConflict: 'id' });
            if (error) throw new Error(error.message);
            return { success: true, id: payload.id };
        }

        if (method === 'DELETE' && rowId) {
            const { error } = await client.from(table).delete().eq('id', rowId);
            if (error) throw new Error(error.message);
            return { success: true };
        }

        throw new Error(`Unsupported method ${method} for ${endpoint}`);
    }

    async request(endpoint: string, options: any = {}) {
        if (isSupabaseDirectConfigured()) {
            return await this.handleDirectSupabaseRequest(endpoint, options);
        }

        const base = this.baseUrl || getApiBaseUrl();
        const url = `${base}${endpoint}`;
        const config = {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers,
            },
            ...options,
        };

        try {
            const response = await fetch(url, config);
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                const err: any = new Error(data?.error || `HTTP error! status: ${response.status}`);
                err.payload = data;
                err.status = response.status;
                throw err;
            }
            return data;
        } catch (error) {
            console.error('API Error:', error);
            throw error;
        }
    }

    async checkHealth() {
        if (isSupabaseDirectConfigured()) {
            return await checkSupabaseDirectHealth();
        }
        if (typeof window !== 'undefined' && window.location.protocol === 'https:' && !localStorage.getItem('serverUrl')) {
            return {
                status: 'ERROR',
                connected: false,
                database: 'offline',
                databaseLabel: 'Supabase غير مفعّل في هذا البناء',
                latencyMs: null,
                rlsStatus: 'unknown',
                totalCloudRecords: 0,
                tableCounts: {},
                timestamp: new Date().toISOString(),
                error: 'متغيرات VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY غير مدمجة في بناء Vercel. تأكد من تفعيلها لبيئة Production وعمل Redeploy، أو أدخلها في الإعدادات ← إعدادات الخادم.'
            };
        }
        const base = this.baseUrl || getApiBaseUrl();
        const response = await fetch(`${base}/api/health`);
        return await response.json();
    }

    async syncGet() {
        return this.request('/api/sync');
    }

    async syncPost(data: any) {
        return this.request('/api/sync', {
            method: 'POST',
            body: JSON.stringify(data),
        });
    }

    // Batch/record-level idempotent upsert for safe migration
    async upsertRecordSafe(table: string, row: any): Promise<{ ok: boolean; error?: string; id?: string }> {
        try {
            const clean = sanitizeRowForSupabase(table, row);
            if (!clean.id) {
                return { ok: false, error: 'السجل لا يحتوي على معرف فريد (id)' };
            }
            const res = await this.request(`/api/${table}`, {
                method: 'POST',
                body: JSON.stringify(clean)
            });
            return { ok: true, id: res?.id || clean.id };
        } catch (err: any) {
            return { ok: false, error: err?.message || 'خطأ غير معروف' };
        }
    }

    async upsertKvSafe(kvKey: string, value: any): Promise<{ ok: boolean; error?: string }> {
        try {
            await this.request(`/api/kv/${encodeURIComponent(kvKey)}`, {
                method: 'POST',
                body: JSON.stringify(value)
            });
            return { ok: true };
        } catch (err: any) {
            return { ok: false, error: err?.message || 'خطأ غير معروف' };
        }
    }

    async getProducts() { return (await this.syncGet()).products || []; }
    async getCustomers() { return (await this.syncGet()).customers || []; }
    async getSuppliers() { return (await this.syncGet()).suppliers || []; }
    async getSalesInvoices() { return (await this.syncGet()).sales_invoices || []; }
    async getPurchaseInvoices() { return (await this.syncGet()).purchase_invoices || []; }
    async getCustomerPayments() { return (await this.syncGet()).customer_payments || []; }
    async getSupplierPayments() { return (await this.syncGet()).supplier_payments || []; }
    async getExpenses() { return (await this.syncGet()).expenses || []; }
    async getJournalEntries() { return (await this.syncGet()).journal_entries || []; }
    async getUsers() { return (await this.syncGet()).users || []; }
    async getLogs() { return (await this.syncGet()).logs || []; }
    async getQuotations() { return (await this.syncGet()).quotations || []; }
    async getPartners() { return (await this.syncGet()).partners || []; }
    async getPartnerTransactions() { return (await this.syncGet()).partner_transactions || []; }
    async getAccounts() { return (await this.syncGet()).accounts || []; }
}

export const apiService = new ApiService();
export default apiService;
