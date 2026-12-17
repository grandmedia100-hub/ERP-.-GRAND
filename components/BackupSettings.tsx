import React, { useState, useRef, useEffect, useMemo } from 'react';
import apiService from '../services/api.ts';
import { showNotification } from '../services/notificationService.ts';

interface CloudSnapshot {
    id: string;
    createdAt: string;
    snapshotType: string;
    createdBy?: string;
    isPinned?: boolean;
    totalRecords?: number;
    summary?: Record<string, number>;
    filename?: string;
    name?: string;
    mtime?: string;
    sizeMB?: string;
}

interface AutoBackupConfig {
    enabled: boolean;
    intervalHours: 1 | 6 | 24;
    maxKeep: number;
    lastRunAt?: string;
}

const AUTO_BACKUP_STORAGE_KEY = 'erp_auto_backup_config_v1';

const TABLE_KEY_MAP: Record<string, string> = {
    products: 'products',
    customers: 'customers',
    suppliers: 'suppliers',
    sales_invoices: 'salesInvoices',
    purchase_invoices: 'purchaseInvoices',
    customer_payments: 'customerPayments',
    supplier_payments: 'supplierPayments',
    expenses: 'expenses',
    journal_entries: 'journalEntries',
    users: 'users',
    logs: 'logs',
    quotations: 'quotations',
    partners: 'partners',
    partner_transactions: 'partnerTransactions',
    accounts: 'accounts',
    treasury_transfers: 'treasuryTransfers'
};

const REVERSE_TABLE_MAP: Record<string, string> = Object.fromEntries(
    Object.entries(TABLE_KEY_MAP).map(([sql, camel]) => [camel, sql])
);

const SETTINGS_KEYS = [
    'companyInfo',
    'themeSettings',
    'printSettings',
    'modulePostingSettings',
    'numberingSequences',
    'branches',
    'currentBranchId'
];

const BackupSettings: React.FC = () => {
    // --- State for Google Sheets Backup ---
    const [googleSheetId, setGoogleSheetId] = useState('');
    const [googleClientId, setGoogleClientId] = useState('');
    const [isBackupLoading, setIsBackupLoading] = useState(false);
    const [backupStatus, setBackupStatus] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    // --- State for Cloud Snapshots (Time Machine) ---
    const [snapshots, setSnapshots] = useState<CloudSnapshot[]>([]);
    const [isLoadingSnapshots, setIsLoadingSnapshots] = useState(false);
    const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false);
    const [isRestoring, setIsRestoring] = useState(false);
    const [snapshotMsg, setSnapshotMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [dateFilter, setDateFilter] = useState('');

    // --- State for Auto-Backup Settings ---
    const [autoConfig, setAutoConfig] = useState<AutoBackupConfig>(() => {
        try {
            const raw = localStorage.getItem(AUTO_BACKUP_STORAGE_KEY);
            if (raw) return JSON.parse(raw);
        } catch {}
        return { enabled: true, intervalHours: 6, maxKeep: 30 };
    });

    // --- State for Export Summary & Restore Preview Modal ---
    const [lastExportSummary, setLastExportSummary] = useState<Record<string, number> | null>(null);
    const [pendingRestore, setPendingRestore] = useState<{
        fileName: string;
        exportedAt?: string;
        version?: number;
        tables: Record<string, any[]>;
        kvStore: Record<string, any>;
        settings: Record<string, any>;
        summary: Record<string, number>;
    } | null>(null);

    useEffect(() => {
        const savedSheetId = localStorage.getItem('googleSheetId');
        const savedClientId = localStorage.getItem('googleClientId');
        if (savedSheetId) setGoogleSheetId(savedSheetId);
        if (savedClientId) setGoogleClientId(savedClientId);

        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        document.body.appendChild(script);

        fetchSnapshots();
    }, []);

    const saveAutoConfig = (next: AutoBackupConfig) => {
        setAutoConfig(next);
        localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent('erp:auto-backup-config-changed'));
    };

    const handleSaveConfig = () => {
        localStorage.setItem('googleSheetId', googleSheetId);
        localStorage.setItem('googleClientId', googleClientId);
        alert('تم حفظ إعدادات الربط بنجاح');
    };

    // --- Cloud Snapshots Handlers ---
    const fetchSnapshots = async () => {
        setIsLoadingSnapshots(true);
        try {
            const res = await apiService.request('/api/backup/list-snapshots');
            if (res && Array.isArray(res.snapshots)) {
                setSnapshots(res.snapshots);
            }
        } catch (err: any) {
            console.error('Error fetching snapshots:', err);
        } finally {
            setIsLoadingSnapshots(false);
        }
    };

    const handleCreateSnapshot = async () => {
        setIsCreatingSnapshot(true);
        setSnapshotMsg(null);
        try {
            const currentUserRaw = localStorage.getItem('currentUser');
            const currentUser = currentUserRaw ? JSON.parse(currentUserRaw) : null;
            const res = await apiService.request('/api/backup/create-snapshot', {
                method: 'POST',
                body: JSON.stringify({
                    snapshotType: 'manual',
                    createdBy: currentUser?.fullName || currentUser?.username || 'المسؤول',
                    maxKeep: autoConfig.maxKeep
                })
            });
            if (res && res.success) {
                const snapId = res.id || res.filename || res.snapshot;
                setSnapshotMsg({ type: 'success', text: `✅ تم حفظ نقطة استعادة سحابية بنجاح (${snapId}) - إجمالي ${res.totalRecords ?? ''} سجل` });
                showNotification({
                    type: 'success',
                    title: 'تم حفظ نقطة الاستعادة في السحابة',
                    message: `تم حفظ نسخة كاملة بتاريخ الآن (${res.totalRecords ?? 0} سجل)`,
                    sound: 'success',
                    category: 'system'
                });
                fetchSnapshots();
            } else {
                setSnapshotMsg({ type: 'error', text: res?.error || 'فشل إنشاء نقطة الاستعادة' });
            }
        } catch (err: any) {
            setSnapshotMsg({ type: 'error', text: err.message || 'حدث خطأ في الاتصال بالسحابة' });
        } finally {
            setIsCreatingSnapshot(false);
        }
    };

    const clearLocalTableCaches = () => {
        const keysToKeep = new Set([
            'currentUser', 'serverUrl', 'supabaseUrl', 'supabaseAnonKey',
            AUTO_BACKUP_STORAGE_KEY, 'erp_cloud_migrated_ids_v1', ...SETTINGS_KEYS
        ]);
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k) continue;
            if (!keysToKeep.has(k) && !k.startsWith('themeSettings')) {
                toRemove.push(k);
            }
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
    };

    const handleRestoreSnapshot = async (snap: CloudSnapshot) => {
        const snapId = snap.id || snap.filename || snap.name || '';
        const dateLabel = snap.createdAt ? new Date(snap.createdAt).toLocaleString('ar-EG') : snapId;
        const confirmed = window.confirm(
            `⚠️ تأكيد الاستعادة الزمنية:\nهل تريد الرجوع إلى النسخة المحفوظة بتاريخ:\n(${dateLabel})؟\n\nسيقوم النظام تلقائياً بحفظ نسخة أمان للحالة الحالية قبل الاستعادة مباشرة.`
        );
        if (!confirmed) return;

        setIsRestoring(true);
        try {
            const res = await apiService.request('/api/backup/restore-snapshot', {
                method: 'POST',
                body: JSON.stringify({ id: snap.id, filename: snap.filename })
            });
            if (res && res.success) {
                clearLocalTableCaches();
                alert(`✅ تمت الاستعادة الزمنية بنجاح (${res.restoredRows ?? ''} سجل)! سيتم تحديث الصفحة الآن.`);
                window.location.reload();
            } else {
                alert(`❌ فشل في الاستعادة: ${res?.error || 'حدث خطأ'}`);
            }
        } catch (err: any) {
            alert(`❌ خطأ أثناء الاستعادة: ${err.message}`);
        } finally {
            setIsRestoring(false);
        }
    };

    const handleTogglePin = async (snap: CloudSnapshot) => {
        try {
            await apiService.request('/api/backup/toggle-pin', {
                method: 'POST',
                body: JSON.stringify({ id: snap.id, isPinned: !snap.isPinned })
            });
            fetchSnapshots();
        } catch {}
    };

    const handleDeleteSnapshot = async (snap: CloudSnapshot) => {
        if (!window.confirm('هل تريد حذف نقطة الاستعادة هذه؟')) return;
        try {
            await apiService.request(`/api/backup/snapshot/${encodeURIComponent(snap.id)}`, { method: 'DELETE' });
            fetchSnapshots();
        } catch {}
    };

    // --- Method 1: Complete Local Backup (JSON v3) ---
    const handleLocalBackup = async () => {
        try {
            const serverData = await apiService.request('/api/backup/full-export');
            if (!serverData || !serverData.tables) {
                alert('❌ فشل في جلب البيانات من قاعدة البيانات');
                return;
            }

            const summary: Record<string, number> = {};
            let totalRecords = 0;

            Object.entries(serverData.tables).forEach(([tbl, rows]: [string, any]) => {
                const len = Array.isArray(rows) ? rows.length : 0;
                summary[tbl] = len;
                totalRecords += len;
            });
            summary.kvKeys = Object.keys(serverData.kvStore || {}).length;

            const dataToBackup: Record<string, any> = {
                _meta: {
                    ...(serverData.meta || {}),
                    exportedAt: new Date().toISOString(),
                    version: 3,
                    format: 'full-export',
                    totalRecords,
                    summary
                }
            };

            Object.entries(serverData.tables).forEach(([tableName, rows]: [string, any]) => {
                const key = TABLE_KEY_MAP[tableName] || tableName;
                dataToBackup[key] = Array.isArray(rows) ? rows : [];
            });

            dataToBackup._kvStore = serverData.kvStore || {};

            // Include ALL system settings
            SETTINGS_KEYS.forEach((key) => {
                const item = localStorage.getItem(key);
                if (item) {
                    try { dataToBackup[key] = JSON.parse(item); }
                    catch { dataToBackup[key] = item; }
                }
            });

            setLastExportSummary(summary);

            const jsonStr = JSON.stringify(dataToBackup, null, 2);
            const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const now = new Date();
            const date = now.toISOString().split('T')[0];
            const time = now.toTimeString().slice(0, 5).replace(':', '-');
            a.setAttribute('href', url);
            a.setAttribute('download', `MediaHive_Full_Backup_${date}_${time}_v3.json`);
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);

            showNotification({
                type: 'success',
                title: 'تم تنزيل النسخة الاحتياطية الكاملة (v3)',
                message: `تشمل ${summary.quotations || 0} عرض سعر، ${summary.sales_invoices || 0} فاتورة مبيعات، ${summary.products || 0} صنف، وكل الوحدات`,
                sound: 'success',
                category: 'system'
            });
        } catch (err: any) {
            console.error('Error creating backup:', err);
            alert(`❌ خطأ في إنشاء النسخة الاحتياطية: ${err.message}`);
        }
    };

    // --- Restore Parsing & Preview (Supports v1, v2, v3) ---
    const handleRestoreClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const jsonData = JSON.parse(event.target?.result as string);
                if (!jsonData || typeof jsonData !== 'object') {
                    throw new Error('تنسيق الملف غير صالح');
                }

                const tablesPayload: Record<string, any[]> = {};
                const settingsPayload: Record<string, any> = {};

                // Support nested jsonData.tables (raw server export) OR top-level camelCase/snake_case keys
                const sourceTables = (jsonData.tables && typeof jsonData.tables === 'object') ? jsonData.tables : jsonData;

                Object.entries(sourceTables).forEach(([key, value]) => {
                    if (key === '_meta' || key === '_kvStore' || key === 'kvStore') return;

                    if (SETTINGS_KEYS.includes(key)) {
                        settingsPayload[key] = value;
                        return;
                    }

                    const sqlTable = REVERSE_TABLE_MAP[key] || (TABLE_KEY_MAP[key] ? key : null);
                    if (sqlTable && Array.isArray(value)) {
                        tablesPayload[sqlTable] = value;
                    }
                });

                // Also pick settings from top-level if jsonData.tables was used
                SETTINGS_KEYS.forEach((sKey) => {
                    if (jsonData[sKey] !== undefined && settingsPayload[sKey] === undefined) {
                        settingsPayload[sKey] = jsonData[sKey];
                    }
                });

                const kvData = jsonData._kvStore || jsonData.kvStore || {};
                const summary: Record<string, number> = {};
                let totalCount = 0;
                Object.entries(tablesPayload).forEach(([tbl, rows]) => {
                    summary[tbl] = rows.length;
                    totalCount += rows.length;
                });
                summary.total = totalCount;
                summary.kvKeys = Object.keys(kvData).length;

                if (totalCount === 0 && summary.kvKeys === 0) {
                    alert('⚠️ الملف المختار فارغ ولا يحتوي على سجلات صالحة للاستعادة.');
                    return;
                }

                setPendingRestore({
                    fileName: file.name,
                    exportedAt: jsonData._meta?.exportedAt,
                    version: jsonData._meta?.version || 1,
                    tables: tablesPayload,
                    kvStore: kvData,
                    settings: settingsPayload,
                    summary
                });
            } catch (error: any) {
                alert(`❌ تعذر قراءة ملف النسخة الاحتياطية: ${error?.message || 'تأكد أن الملف بصيغة JSON سليمة'}`);
            }
        };
        reader.readAsText(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleConfirmRestoreFromFile = async () => {
        if (!pendingRestore) return;
        setIsRestoring(true);
        try {
            const currentUserRaw = localStorage.getItem('currentUser');
            const currentUser = currentUserRaw ? JSON.parse(currentUserRaw) : null;

            const res = await apiService.request('/api/backup/restore-full', {
                method: 'POST',
                body: JSON.stringify({
                    tables: pendingRestore.tables,
                    kvStore: pendingRestore.kvStore,
                    createSafetySnapshot: true,
                    createdBy: currentUser?.fullName || currentUser?.username || 'استعادة من ملف'
                })
            });

            // Restore settings into localStorage
            Object.entries(pendingRestore.settings).forEach(([key, value]) => {
                const storedValue = (typeof value === 'object' && value !== null) ? JSON.stringify(value) : String(value);
                localStorage.setItem(key, storedValue);
            });

            clearLocalTableCaches();
            setPendingRestore(null);

            const errNote = res?.failedRows > 0 ? `\n⚠️ تعذر استعادة ${res.failedRows} سجل: ${(res.errors || []).slice(0, 3).join(' | ')}` : '';
            alert(`✅ تمت استعادة النسخة الاحتياطية بنجاح!\nتم استعادة ${res?.restoredRows ?? pendingRestore.summary.total} سجل.${errNote}\n\nسيتم تحديث الصفحة الآن.`);
            window.location.reload();
        } catch (err: any) {
            alert(`❌ فشل استعادة النسخة الاحتياطية: ${err?.message || 'تحقق من اتصال السحابة'}`);
        } finally {
            setIsRestoring(false);
        }
    };

    // --- Method 2: Google Sheets Backup ---
    const transformToRows = (data: any[], headers: string[]) => {
        const rows = data.map(item => headers.map(header => {
            const val = item[header];
            if (typeof val === 'object' && val !== null) return JSON.stringify(val);
            return val !== undefined && val !== null ? String(val) : '';
        }));
        return [headers, ...rows];
    };

    const sendToSheet = async (accessToken: string, sheetTitle: string, data: any[], headers: string[]) => {
        if (!googleSheetId) throw new Error('معرف المستند (Sheet ID) غير موجود');
        const values = transformToRows(data, headers);
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${googleSheetId}/values/${sheetTitle}!A1:append?valueInputOption=USER_ENTERED`;
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
            body: JSON.stringify({ values })
        });
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.error?.message || 'فشل في رفع البيانات');
        }
    };

    const executeBackupLogic = async (accessToken: string) => {
        setIsBackupLoading(true);
        setBackupStatus('جاري رفع النسخة الاحتياطية إلى Google Sheets...');
        try {
            const fullData = await apiService.request('/api/backup/full-export');
            const tables = fullData?.tables || {};
            const backupPlan = [
                { data: tables.products || [], title: 'المنتجات', headers: ['id', 'name', 'sku', 'category', 'salePrice', 'costPrice', 'quantity', 'unit'] },
                { data: tables.customers || [], title: 'العملاء', headers: ['id', 'name', 'companyName', 'phone', 'address', 'openingBalance'] },
                { data: tables.quotations || [], title: 'عروض الأسعار', headers: ['id', 'customerName', 'date', 'total', 'status'] },
                { data: tables.sales_invoices || [], title: 'فواتير المبيعات', headers: ['id', 'customerName', 'date', 'total', 'status'] },
            ];
            for (const plan of backupPlan) {
                if (plan.data.length > 0) {
                    await sendToSheet(accessToken, plan.title, plan.data, plan.headers);
                }
            }
            setBackupStatus('✅ تمت عملية النسخ الاحتياطي إلى Google Sheets بنجاح');
        } catch (error: any) {
            setBackupStatus(`❌ خطأ: ${error.message}`);
        } finally {
            setIsBackupLoading(false);
        }
    };

    const handleGoogleBackup = () => {
        if (!googleSheetId || !googleClientId) {
            setBackupStatus('يرجى حفظ إعدادات الربط أولاً.');
            return;
        }
        // @ts-ignore
        if (typeof google === 'undefined' || !google.accounts) {
            setBackupStatus('خطأ: مكتبة Google لم يتم تحميلها بعد.');
            return;
        }
        // @ts-ignore
        const tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: googleClientId,
            scope: 'https://www.googleapis.com/auth/spreadsheets',
            callback: (tokenResponse: any) => {
                if (tokenResponse && tokenResponse.access_token) executeBackupLogic(tokenResponse.access_token);
                else setBackupStatus('تم إلغاء العملية أو حدث خطأ في المصادقة.');
            }
        });
        tokenClient.requestAccessToken();
    };

    const filteredSnapshots = useMemo(() => {
        if (!dateFilter) return snapshots;
        return snapshots.filter((s) => (s.createdAt || '').startsWith(dateFilter));
    }, [snapshots, dateFilter]);

    const getSnapshotTypeBadge = (type?: string) => {
        if (type === 'manual') return { label: 'يدوي', cls: 'bg-blue-100 text-blue-800 border-blue-200' };
        if (type === 'pre_restore') return { label: 'أمان قبل الاستعادة', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
        return { label: 'حفظ تلقائي', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    };

    return (
        <div className="space-y-8 max-w-5xl mx-auto">
            <h1 className="text-3xl font-bold text-gray-800">النسخ الاحتياطي والذاكرة الزمنية (Cloud Time-Machine)</h1>

            {/* 1. JSON v3 Full Export & Fast Restore */}
            <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-100">
                    <div>
                        <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                            <span>📦</span>
                            <span>1. النسخ الاحتياطي والاستعادة الكاملة (صيغة JSON v3 الموثوقة)</span>
                        </h2>
                        <p className="text-xs text-gray-500 mt-1">
                            تشمل جميع الجداول (عروض الأسعار، المبيعات، المشتريات، الأصناف، العملاء، الموردين، القيود، أوامر التشغيل، المخزون، والإعدادات).
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <button
                        onClick={handleLocalBackup}
                        className="bg-emerald-600 text-white font-bold py-3.5 px-6 rounded-xl hover:bg-emerald-700 flex items-center justify-center gap-2 shadow-sm transition-colors"
                    >
                        <span>⬇️</span>
                        <span>تنزيل نسخة احتياطية كاملة (JSON v3)</span>
                    </button>

                    <div>
                        <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".json" className="hidden" />
                        <button
                            onClick={handleRestoreClick}
                            disabled={isRestoring}
                            className="w-full bg-indigo-600 text-white font-bold py-3.5 px-6 rounded-xl hover:bg-indigo-700 flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50"
                        >
                            <span>⬆️</span>
                            <span>{isRestoring ? 'جاري الاستعادة...' : 'استعادة من ملف (مع معاينة قبل التنفيذ)'}</span>
                        </button>
                    </div>
                </div>

                {lastExportSummary && (
                    <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
                        <div className="font-bold mb-1">✅ ملخص آخر نسخة تم تنزيلها:</div>
                        <div className="flex flex-wrap gap-3 font-semibold">
                            <span>عروض الأسعار: {lastExportSummary.quotations || 0}</span>
                            <span>• المبيعات: {lastExportSummary.sales_invoices || 0}</span>
                            <span>• المشتريات: {lastExportSummary.purchase_invoices || 0}</span>
                            <span>• الأصناف: {lastExportSummary.products || 0}</span>
                            <span>• العملاء: {lastExportSummary.customers || 0}</span>
                            <span>• الموردين: {lastExportSummary.suppliers || 0}</span>
                            <span>• القيود: {lastExportSummary.journal_entries || 0}</span>
                            <span>• مخازن KV: {lastExportSummary.kvKeys || 0}</span>
                        </div>
                    </div>
                )}
            </div>

            {/* 2. Auto-Backup & Cloud Time-Machine */}
            <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-200 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
                    <div>
                        <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                            <span>🕰️</span>
                            <span>2. الحفظ التلقائي والذاكرة الزمنية على السحابة (Supabase)</span>
                        </h2>
                        <p className="text-xs text-gray-500 mt-1">
                            احتفظ بلقطات تلقائية ويدوية بتواريخها وأوقاتها الدقيقة للرجوع إلى أي لحظة زمنية بضغطة واحدة.
                        </p>
                    </div>
                    <button
                        onClick={handleCreateSnapshot}
                        disabled={isCreatingSnapshot}
                        className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-2.5 px-5 rounded-xl text-xs flex items-center gap-2 shadow-sm"
                    >
                        <span>{isCreatingSnapshot ? '⏳' : '📸'}</span>
                        <span>{isCreatingSnapshot ? 'جاري حفظ اللقطة...' : 'حفظ نقطة استعادة الآن'}</span>
                    </button>
                </div>

                {/* Auto-Backup Config Bar */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={autoConfig.enabled}
                            onChange={(e) => saveAutoConfig({ ...autoConfig, enabled: e.target.checked })}
                            className="w-4 h-4 text-emerald-600 rounded"
                        />
                        <span className="text-sm font-bold text-slate-800">تفعيل الحفظ التلقائي في السحابة</span>
                    </label>

                    <div className="flex flex-wrap items-center gap-3 text-xs">
                        <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-600">التكرار:</span>
                            <select
                                value={autoConfig.intervalHours}
                                onChange={(e) => saveAutoConfig({ ...autoConfig, intervalHours: Number(e.target.value) as 1 | 6 | 24 })}
                                className="p-1.5 border border-slate-300 rounded-lg bg-white font-bold"
                            >
                                <option value={1}>كل ساعة</option>
                                <option value={6}>كل 6 ساعات</option>
                                <option value={24}>يومياً</option>
                            </select>
                        </div>

                        <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-600">الاحتفاظ بآخر:</span>
                            <select
                                value={autoConfig.maxKeep}
                                onChange={(e) => saveAutoConfig({ ...autoConfig, maxKeep: Number(e.target.value) })}
                                className="p-1.5 border border-slate-300 rounded-lg bg-white font-bold"
                            >
                                <option value={15}>15 نسخة</option>
                                <option value={30}>30 نسخة</option>
                                <option value={60}>60 نسخة</option>
                            </select>
                        </div>

                        {autoConfig.lastRunAt && (
                            <span className="text-slate-500">
                                آخر حفظ تلقائي: {new Date(autoConfig.lastRunAt).toLocaleString('ar-EG')}
                            </span>
                        )}
                    </div>
                </div>

                {snapshotMsg && (
                    <div className={`p-3 rounded-xl text-xs font-bold border ${
                        snapshotMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}>
                        {snapshotMsg.text}
                    </div>
                )}

                {/* Timeline Filter */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-600">تصفية بالتاريخ:</label>
                        <input
                            type="date"
                            value={dateFilter}
                            onChange={(e) => setDateFilter(e.target.value)}
                            className="p-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                        {dateFilter && (
                            <button onClick={() => setDateFilter('')} className="text-xs text-blue-600 hover:underline font-bold">
                                عرض الكل
                            </button>
                        )}
                    </div>
                    <button onClick={fetchSnapshots} className="text-xs font-bold text-slate-600 hover:text-blue-600">
                        🔄 تحديث القائمة ({filteredSnapshots.length})
                    </button>
                </div>

                {/* Snapshots Timeline Table */}
                {isLoadingSnapshots ? (
                    <div className="text-center py-8 text-sm text-gray-500">جاري تحميل الذاكرة الزمنية...</div>
                ) : filteredSnapshots.length === 0 ? (
                    <div className="text-center py-8 text-sm text-gray-400 border border-dashed rounded-xl">
                        لا توجد نقاط استعادة محفوظة حالياً. اضغط «حفظ نقطة استعادة الآن» لإنشاء أول نقطة.
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
                        {filteredSnapshots.map((snap) => {
                            const badge = getSnapshotTypeBadge(snap.snapshotType);
                            const sum = snap.summary || {};
                            return (
                                <div key={snap.id || snap.name} className="p-4 hover:bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-bold text-sm text-slate-800">
                                                {snap.createdAt ? new Date(snap.createdAt).toLocaleString('ar-EG') : (snap.name || snap.id)}
                                            </span>
                                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${badge.cls}`}>
                                                {badge.label}
                                            </span>
                                            {snap.isPinned && (
                                                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                                                    📌 مثبتة
                                                </span>
                                            )}
                                            {snap.createdBy && (
                                                <span className="text-[11px] text-slate-500">بواسطة: {snap.createdBy}</span>
                                            )}
                                        </div>
                                        <div className="text-[11px] text-slate-600 flex flex-wrap gap-3">
                                            <span>الإجمالي: <strong>{snap.totalRecords ?? 0}</strong></span>
                                            {sum.quotations !== undefined && <span>عروض أسعار: {sum.quotations}</span>}
                                            {sum.sales_invoices !== undefined && <span>مبيعات: {sum.sales_invoices}</span>}
                                            {sum.purchase_invoices !== undefined && <span>مشتريات: {sum.purchase_invoices}</span>}
                                            {sum.products !== undefined && <span>أصناف: {sum.products}</span>}
                                            {sum.customers !== undefined && <span>عملاء: {sum.customers}</span>}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        {snap.id && (
                                            <button
                                                type="button"
                                                onClick={() => handleTogglePin(snap)}
                                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                                                    snap.isPinned ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                                }`}
                                                title="تثبيت النسخة لمنع حذفها تلقائياً"
                                            >
                                                📌
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => handleRestoreSnapshot(snap)}
                                            disabled={isRestoring}
                                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs disabled:opacity-50"
                                        >
                                            ⏪ استعادة لهذه النقطة
                                        </button>
                                        {snap.id && !snap.isPinned && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteSnapshot(snap)}
                                                className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200"
                                                title="حذف"
                                            >
                                                🗑️
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* 3. Google Sheets Backup */}
            <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-200">
                <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <span>📊</span>
                    <span>3. النسخ الاحتياطي السحابي (Google Sheets)</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                    <input
                        type="text"
                        value={googleSheetId}
                        onChange={(e) => setGoogleSheetId(e.target.value)}
                        placeholder="معرف جدول البيانات (Sheet ID)"
                        className="p-2.5 border border-gray-300 rounded-lg text-sm"
                    />
                    <input
                        type="text"
                        value={googleClientId}
                        onChange={(e) => setGoogleClientId(e.target.value)}
                        placeholder="معرف العميل (Google Client ID)"
                        className="p-2.5 border border-gray-300 rounded-lg text-sm"
                    />
                </div>
                <div className="flex flex-wrap gap-3">
                    <button onClick={handleSaveConfig} className="bg-gray-800 text-white font-bold py-2 px-4 rounded-lg text-sm hover:bg-gray-900">
                        حفظ الإعدادات
                    </button>
                    <button
                        onClick={handleGoogleBackup}
                        disabled={isBackupLoading}
                        className="bg-blue-600 text-white font-bold py-2 px-5 rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50"
                    >
                        {isBackupLoading ? 'جاري الرفع...' : 'رفع نسخة إلى Google Sheets'}
                    </button>
                </div>
                {backupStatus && <p className="mt-3 text-xs font-bold text-blue-800">{backupStatus}</p>}
            </div>

            {/* Pre-Restore Preview & Confirmation Modal */}
            {pendingRestore && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[100] flex items-center justify-center p-4" dir="rtl">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
                        <div className="bg-indigo-900 text-white px-6 py-4 flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-bold">معاينة النسخة الاحتياطية قبل الاستعادة</h3>
                                <p className="text-xs text-indigo-200">{pendingRestore.fileName}</p>
                            </div>
                            <button onClick={() => setPendingRestore(null)} className="text-xl font-bold px-2">✕</button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                                🛡️ سيقوم النظام تلقائياً بحفظ نسخة أمان للحالة الحالية على السحابة قبل تطبيق هذه النسخة.
                            </div>
                            {pendingRestore.exportedAt && (
                                <p className="text-xs text-slate-600">
                                    تاريخ النسخة: <strong>{new Date(pendingRestore.exportedAt).toLocaleString('ar-EG')}</strong> (الإصدار v{pendingRestore.version})
                                </p>
                            )}
                            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                                <div>عروض الأسعار: <strong>{pendingRestore.summary.quotations || 0}</strong></div>
                                <div>فواتير المبيعات: <strong>{pendingRestore.summary.sales_invoices || 0}</strong></div>
                                <div>فواتير المشتريات: <strong>{pendingRestore.summary.purchase_invoices || 0}</strong></div>
                                <div>الأصناف: <strong>{pendingRestore.summary.products || 0}</strong></div>
                                <div>العملاء: <strong>{pendingRestore.summary.customers || 0}</strong></div>
                                <div>الموردين: <strong>{pendingRestore.summary.suppliers || 0}</strong></div>
                                <div>قيود اليومية: <strong>{pendingRestore.summary.journal_entries || 0}</strong></div>
                                <div>مخازن KV: <strong>{pendingRestore.summary.kvKeys || 0}</strong></div>
                            </div>
                            <div className="text-sm font-bold text-slate-800">
                                إجمالي السجلات بالملف: <span className="text-indigo-700">{pendingRestore.summary.total}</span> سجل
                            </div>
                        </div>
                        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
                            <button
                                onClick={() => setPendingRestore(null)}
                                disabled={isRestoring}
                                className="px-4 py-2 rounded-xl text-sm font-bold bg-slate-200 hover:bg-slate-300 text-slate-700"
                            >
                                إلغاء
                            </button>
                            <button
                                onClick={handleConfirmRestoreFromFile}
                                disabled={isRestoring}
                                className="px-5 py-2 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md disabled:opacity-50"
                            >
                                {isRestoring ? '⏳ جاري الاستعادة...' : '✅ تأكيد واستعادة البيانات الآن'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BackupSettings;
