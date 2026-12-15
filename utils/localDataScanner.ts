import apiService from '../services/api.ts';

export interface LocalTableSummary {
    table: string;
    label: string;
    rows: any[];
    unmigratedRows: any[];
}

export interface LocalKvSummary {
    kvKey: string;
    label: string;
    value: any;
    count: number;
}

export interface LocalScanResult {
    hasUnmigratedData: boolean;
    totalUnmigratedRecords: number;
    tables: LocalTableSummary[];
    kvEntries: LocalKvSummary[];
    indexedDbRecordsCount: number;
    scannedAt: string;
}

export interface MigrationFailure {
    source: string;
    id: string;
    reason: string;
}

export interface MigrationReport {
    totalAttempted: number;
    succeeded: number;
    failed: number;
    failures: MigrationFailure[];
    verifiedCloudCounts: Record<string, number>;
    totalCloudRecords: number;
}

const TABLE_LABELS: Record<string, string> = {
    quotations: 'عروض الأسعار',
    sales_invoices: 'فواتير المبيعات',
    purchase_invoices: 'فواتير المشتريات',
    products: 'الأصناف والمخزون',
    customers: 'العملاء',
    suppliers: 'الموردين',
    customer_payments: 'سندات القبض (العملاء)',
    supplier_payments: 'سندات الصرف (الموردين)',
    treasury_transfers: 'التحويلات المالية',
    expenses: 'المصروفات',
    journal_entries: 'قيود اليومية',
    accounts: 'شجرة الحسابات',
    partners: 'الشركاء',
    partner_transactions: 'حركات الشركاء',
    users: 'المستخدمين',
    logs: 'سجل النشاط'
};

const LS_TO_SQL_TABLE: Record<string, string> = {
    products: 'products',
    customers: 'customers',
    suppliers: 'suppliers',
    salesInvoices: 'sales_invoices',
    purchaseInvoices: 'purchase_invoices',
    customerPayments: 'customer_payments',
    supplierPayments: 'supplier_payments',
    accounts: 'accounts',
    journalEntries: 'journal_entries',
    treasuryTransfers: 'treasury_transfers',
    quotations: 'quotations',
    partners: 'partners',
    partnerTransactions: 'partner_transactions',
    expenses: 'expenses'
};

const MIGRATED_IDS_STORAGE_KEY = 'erp_cloud_migrated_ids_v1';

function getMigratedIdSet(): Set<string> {
    try {
        const raw = localStorage.getItem(MIGRATED_IDS_STORAGE_KEY);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return new Set(Array.isArray(arr) ? arr : []);
    } catch {
        return new Set();
    }
}

export function markIdsAsMigrated(keys: string[]) {
    if (!keys || keys.length === 0) return;
    try {
        const set = getMigratedIdSet();
        keys.forEach((k) => set.add(k));
        localStorage.setItem(MIGRATED_IDS_STORAGE_KEY, JSON.stringify(Array.from(set)));
    } catch {}
}

async function scanIndexedDb(): Promise<{ tables: Record<string, any[]>; totalCount: number }> {
    const result: Record<string, any[]> = {};
    let totalCount = 0;

    if (typeof window === 'undefined' || !('indexedDB' in window)) {
        return { tables: result, totalCount: 0 };
    }

    try {
        const dbs: Array<{ name?: string }> = typeof (indexedDB as any).databases === 'function'
            ? await (indexedDB as any).databases()
            : [];

        for (const dbInfo of dbs) {
            if (!dbInfo?.name) continue;
            await new Promise<void>((resolve) => {
                const req = indexedDB.open(dbInfo.name);
                req.onerror = () => resolve();
                req.onsuccess = () => {
                    const idb = req.result;
                    const storeNames = Array.from(idb.objectStoreNames || []);
                    if (storeNames.length === 0) {
                        idb.close();
                        return resolve();
                    }
                    let pending = storeNames.length;
                    storeNames.forEach((storeName) => {
                        try {
                            const tx = idb.transaction(storeName, 'readonly');
                            const store = tx.objectStore(storeName);
                            const getAllReq = store.getAll();
                            getAllReq.onsuccess = () => {
                                const rows = Array.isArray(getAllReq.result) ? getAllReq.result : [];
                                const sqlTable = LS_TO_SQL_TABLE[storeName] || (TABLE_LABELS[storeName] ? storeName : null);
                                if (sqlTable && rows.length > 0) {
                                    if (!result[sqlTable]) result[sqlTable] = [];
                                    rows.forEach((r: any) => {
                                        if (r && r.id) {
                                            result[sqlTable].push(r);
                                            totalCount++;
                                        }
                                    });
                                }
                                pending--;
                                if (pending === 0) { idb.close(); resolve(); }
                            };
                            getAllReq.onerror = () => {
                                pending--;
                                if (pending === 0) { idb.close(); resolve(); }
                            };
                        } catch {
                            pending--;
                            if (pending === 0) { idb.close(); resolve(); }
                        }
                    });
                };
            });
        }
    } catch {}

    return { tables: result, totalCount };
}

export async function scanBrowserLocalData(compareWithCloud = true): Promise<LocalScanResult> {
    const branchIds = new Set<string>(['main', 'factory', 'branch_1792042133332']);
    try {
        const savedBranches = localStorage.getItem('branches') || localStorage.getItem('kv_system_branches');
        if (savedBranches) {
            const parsed = JSON.parse(savedBranches);
            if (Array.isArray(parsed)) {
                parsed.forEach((b: any) => { if (b?.id) branchIds.add(b.id); });
            }
        }
    } catch {}

    const discoveredByTable: Record<string, Map<string, any>> = {};
    const addRow = (sqlTable: string, row: any, branchId?: string) => {
        if (!row || !row.id) return;
        if (!discoveredByTable[sqlTable]) discoveredByTable[sqlTable] = new Map();
        const normalized = branchId ? { ...row, branchId: row.branchId || branchId } : { ...row };
        discoveredByTable[sqlTable].set(`${normalized.id}::${normalized.branchId || 'global'}`, normalized);
    };

    // 1. Scan localStorage branch-scoped keys + backup_local_ keys
    for (const bId of Array.from(branchIds)) {
        const prefix = bId === 'main' ? '' : `${bId}_`;
        for (const [lsKey, sqlTable] of Object.entries(LS_TO_SQL_TABLE)) {
            for (const storageKey of [`backup_local_${prefix}${lsKey}`, `${prefix}${lsKey}`]) {
                try {
                    const raw = localStorage.getItem(storageKey);
                    if (!raw) continue;
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed)) {
                        parsed.forEach((r) => addRow(sqlTable, r, bId));
                    }
                } catch {}
            }
        }
    }

    // 2. Scan global tables in localStorage
    for (const globalTbl of ['users', 'logs']) {
        for (const storageKey of [`backup_local_${globalTbl}`, globalTbl]) {
            try {
                const raw = localStorage.getItem(storageKey);
                if (!raw) continue;
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    parsed.forEach((r) => addRow(globalTbl, r));
                }
            } catch {}
        }
    }

    // 3. Scan IndexedDB
    const idbRes = await scanIndexedDb();
    for (const [sqlTable, rows] of Object.entries(idbRes.tables)) {
        rows.forEach((r) => addRow(sqlTable, r, r.branchId || 'main'));
    }

    // 4. Scan KV Store keys in localStorage (kv_* and backup_local_kv_*)
    const kvMap = new Map<string, any>();
    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || (!k.startsWith('kv_') && !k.startsWith('backup_local_kv_'))) continue;
        const kvKey = k.startsWith('backup_local_kv_') ? k.slice('backup_local_kv_'.length) : k.slice(3);
        try {
            const raw = localStorage.getItem(k);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                const prev = kvMap.get(kvKey);
                if (Array.isArray(prev)) {
                    const merged = new Map(prev.map((x: any) => [x?.id || JSON.stringify(x), x]));
                    parsed.forEach((x: any) => merged.set(x?.id || JSON.stringify(x), x));
                    kvMap.set(kvKey, Array.from(merged.values()));
                } else {
                    kvMap.set(kvKey, parsed);
                }
            }
        } catch {}
    }

    // 5. Compare against Cloud (Supabase) to find unmigrated records
    let cloudTables: Record<string, any[]> = {};
    let cloudKv: Record<string, any> = {};
    if (compareWithCloud) {
        try {
            cloudTables = await apiService.request('/api/sync?branch=all');
        } catch {}
        try {
            cloudKv = await apiService.request('/api/kv-all');
        } catch {}
    }

    const migratedSet = getMigratedIdSet();
    const tablesSummary: LocalTableSummary[] = [];
    let totalUnmigratedRecords = 0;

    for (const [tbl, map] of Object.entries(discoveredByTable)) {
        const allRows = Array.from(map.values());
        const cloudRows = Array.isArray(cloudTables[tbl]) ? cloudTables[tbl] : [];
        const cloudIdSet = new Set(cloudRows.map((r: any) => r?.id));

        const unmigratedRows = allRows.filter((row) => {
            if (!row?.id) return false;
            if (cloudIdSet.has(row.id)) return false;
            if (migratedSet.has(`${tbl}::${row.id}`)) return false;
            return true;
        });

        if (unmigratedRows.length > 0) {
            totalUnmigratedRecords += unmigratedRows.length;
            tablesSummary.push({
                table: tbl,
                label: TABLE_LABELS[tbl] || tbl,
                rows: allRows,
                unmigratedRows
            });
        }
    }

    const kvEntries: LocalKvSummary[] = [];
    kvMap.forEach((val, kvKey) => {
        if (!Array.isArray(val) || val.length === 0) return;
        const cloudVal = Array.isArray(cloudKv[kvKey]) ? cloudKv[kvKey] : [];
        const cloudIds = new Set(cloudVal.map((x: any) => x?.id));
        const missing = val.filter((x: any) => x?.id && !cloudIds.has(x.id) && !migratedSet.has(`kv::${kvKey}::${x.id}`));
        if (missing.length > 0) {
            totalUnmigratedRecords += missing.length;
            kvEntries.push({
                kvKey,
                label: `مخزن البيانات (${kvKey})`,
                value: val,
                count: missing.length
            });
        }
    });

    return {
        hasUnmigratedData: totalUnmigratedRecords > 0,
        totalUnmigratedRecords,
        tables: tablesSummary,
        kvEntries,
        indexedDbRecordsCount: idbRes.totalCount,
        scannedAt: new Date().toISOString()
    };
}

export async function migrateDiscoveredDataToCloud(
    scan: LocalScanResult,
    onProgress?: (info: { processed: number; total: number; currentLabel: string }) => void
): Promise<MigrationReport> {
    const totalAttempted = scan.totalUnmigratedRecords;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    const failures: MigrationFailure[] = [];
    const newlyMigratedKeys: string[] = [];

    const BATCH_SIZE = 10;

    // 1. Upload SQL tables in safe batches with per-record error handling
    for (const tblInfo of scan.tables) {
        const rows = tblInfo.unmigratedRows;
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
            const batch = rows.slice(i, i + BATCH_SIZE);
            const results = await Promise.all(
                batch.map(async (row) => {
                    const res = await apiService.upsertRecordSafe(tblInfo.table, row);
                    return { row, res };
                })
            );

            for (const { row, res } of results) {
                processed++;
                if (res.ok) {
                    succeeded++;
                    newlyMigratedKeys.push(`${tblInfo.table}::${row.id}`);
                } else {
                    failed++;
                    failures.push({
                        source: tblInfo.label,
                        id: String(row.id || '-'),
                        reason: res.error || 'خطأ في الحفظ'
                    });
                }
            }

            if (onProgress) {
                onProgress({ processed, total: totalAttempted, currentLabel: tblInfo.label });
            }
        }
    }

    // 2. Merge and upload KV Store entries
    if (scan.kvEntries.length > 0) {
        let cloudKv: Record<string, any> = {};
        try {
            cloudKv = await apiService.request('/api/kv-all');
        } catch {}

        for (const kv of scan.kvEntries) {
            const existingArr = Array.isArray(cloudKv[kv.kvKey]) ? cloudKv[kv.kvKey] : [];
            const mergedMap = new Map(existingArr.map((x: any) => [x?.id || JSON.stringify(x), x]));
            (Array.isArray(kv.value) ? kv.value : []).forEach((x: any) => {
                mergedMap.set(x?.id || JSON.stringify(x), x);
            });
            const mergedArr = Array.from(mergedMap.values());
            const res = await apiService.upsertKvSafe(kv.kvKey, mergedArr);

            processed += kv.count;
            if (res.ok) {
                succeeded += kv.count;
                (Array.isArray(kv.value) ? kv.value : []).forEach((x: any) => {
                    if (x?.id) newlyMigratedKeys.push(`kv::${kv.kvKey}::${x.id}`);
                });
            } else {
                failed += kv.count;
                failures.push({
                    source: kv.label,
                    id: kv.kvKey,
                    reason: res.error || 'فشل حفظ KV'
                });
            }

            if (onProgress) {
                onProgress({ processed, total: totalAttempted, currentLabel: kv.label });
            }
        }
    }

    // Only mark as migrated AFTER confirmed success from Supabase
    if (newlyMigratedKeys.length > 0) {
        markIdsAsMigrated(newlyMigratedKeys);
    }

    // 3. Re-query Supabase to verify actual counts
    let verifiedCloudCounts: Record<string, number> = {};
    let totalCloudRecords = 0;
    try {
        const health = await apiService.checkHealth();
        if (health?.tableCounts) {
            verifiedCloudCounts = health.tableCounts;
            totalCloudRecords = health.totalCloudRecords || Object.values(health.tableCounts).reduce((s: number, n: any) => s + Number(n || 0), 0);
        }
    } catch {}

    return {
        totalAttempted,
        succeeded,
        failed,
        failures,
        verifiedCloudCounts,
        totalCloudRecords
    };
}
