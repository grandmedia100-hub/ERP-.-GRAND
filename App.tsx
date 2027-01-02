import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense, lazy } from 'react';
import type { Page, Product, Customer, Supplier, SalesInvoice, PurchaseInvoice, CustomerPayment, SupplierPayment, Account, User, JournalEntry, JournalEntryLine, LogEntry, ThemeSettings, Quotation, TreasuryTransfer, StockTransaction, Warehouse, FixedAsset, DepreciationEntry, BillOfMaterials, ProductionOrder, ProductionPlan, DeliveryNote, ModulePostingSettings, PurchaseRequest, PurchaseOrder, PrintingJobOrder, ConsolidatedVendorInvoice, ToolingAsset, CustomerPaperTransaction } from './types.ts';

// Core Eager Imports (Login, Layout, Dashboard)
import Sidebar from './components/Sidebar.tsx';
import Dashboard from './components/Dashboard.tsx';
import Login from './components/Login.tsx';
import ToastContainer from './components/ToastContainer.tsx';
import NotificationCenter from './components/NotificationCenter.tsx';
import { showNotification } from './services/notificationService.ts';

// Lazy-loaded Pages & Heavy Modals (Code Splitting for fast startup)
const Sales = lazy(() => import('./components/Sales.tsx'));
const Purchases = lazy(() => import('./components/Purchases.tsx'));
const PurchaseRequests = lazy(() => import('./components/PurchaseRequests.tsx'));
const PurchaseOrders = lazy(() => import('./components/PurchaseOrders.tsx'));
const Inventory = lazy(() => import('./components/Inventory.tsx'));
const WarehouseModule = lazy(() => import('./components/WarehouseModule.tsx'));
const JournalEntries = lazy(() => import('./components/JournalEntries.tsx'));
const Customers = lazy(() => import('./components/Customers.tsx'));
const Suppliers = lazy(() => import('./components/Suppliers.tsx'));
const Reports = lazy(() => import('./components/Reports.tsx'));
const Quotations = lazy(() => import('./components/Quotations.tsx'));
const Treasury = lazy(() => import('./components/Treasury.tsx'));
const Settings = lazy(() => import('./components/Settings.tsx'));
const BackupSettings = lazy(() => import('./components/BackupSettings.tsx'));
const ChartOfAccounts = lazy(() => import('./components/ChartOfAccounts.tsx'));
const UsersManagement = lazy(() => import('./components/UsersManagement.tsx'));
const AuditLog = lazy(() => import('./components/AuditLog.tsx'));
const FixedAssets = lazy(() => import('./components/FixedAssets.tsx'));
const Manufacturing = lazy(() => import('./components/Manufacturing.tsx'));
const DeliveryNotes = lazy(() => import('./components/DeliveryNotes.tsx'));
const PrintingJobOrders = lazy(() => import('./components/PrintingJobOrders.tsx'));
const AccountingSettingsPage = lazy(() => import('./components/AccountingSettingsPage.tsx'));
const CommandPalette = lazy(() => import('./components/CommandPalette.tsx'));
const AccountingAuditModal = lazy(() => import('./components/AccountingAuditModal.tsx'));
const CashFlowForecastModal = lazy(() => import('./components/CashFlowForecastModal.tsx'));
const VATDeclarationModal = lazy(() => import('./components/VATDeclarationModal.tsx'));

// Data Imports
import * as initialData from './data.ts';
import apiService from './services/api.ts';
import { subscribeToSupabaseRealtime } from './services/supabaseClient.ts';
import { scanBrowserLocalData, LocalScanResult } from './utils/localDataScanner.ts';
import LocalDataMigrationModal from './components/LocalDataMigrationModal.tsx';
import { PAGE_TITLES, getPageUrl, getInitialPageFromUrl } from './utils/navigation.ts';
import {
    getBranchCompanyInfoKvKey,
    getActiveCompanyInfo,
    syncActiveCompanyInfoMirror,
    saveBranchCompanyInfo,
} from './utils/companyInfoHelper.ts';
import { createNewFiscalYearBranch } from './utils/fiscalYearRollover.ts';
import { syncDocCreatorsFromCloud, backfillCreatorsFromLogs } from './utils/userStamp.ts';

// --- Utility Hooks (Outside Component) ---

function useDebouncedEffect(effect: () => void, deps: any[], delay: number) {
    useEffect(() => {
        const handler = setTimeout(() => effect(), delay);
        return () => clearTimeout(handler);
    }, [...(deps || []), delay]);
}

const useStickyState = <T,>(defaultValue: T, key: string, fallbackKeys: string[] = []): [T, React.Dispatch<React.SetStateAction<T>>] => {
    const readValue = (): T => {
        try {
            const stickyValue = window.localStorage.getItem(key);
            if (stickyValue !== null) return JSON.parse(stickyValue);
            for (const fb of fallbackKeys) {
                const fbVal = window.localStorage.getItem(fb);
                if (fbVal !== null) return JSON.parse(fbVal);
            }
            return defaultValue;
        } catch {
            return defaultValue;
        }
    };

    const [value, setValue] = useState<T>(readValue);

    useEffect(() => {
        setValue(readValue());
    }, [key]);

    useDebouncedEffect(() => {
        window.localStorage.setItem(key, JSON.stringify(value));
    }, [key, value], 500);

    return [value, setValue];
};

// --- Real-time Sync Hook ---
const useServerState = <T extends { id?: string; branchId?: string }>(
    defaultValue: T[],
    key: string,
    tableName: string,
    branchId: string = 'main'
): [T[], React.Dispatch<React.SetStateAction<T[]>>] => {
    const [data, setData] = useState<T[]>(() => {
        try {
            const cached = window.localStorage.getItem(key);
            return cached ? JSON.parse(cached) : defaultValue;
        } catch { return defaultValue; }
    });
    
    const dataRef = useRef(data);
    dataRef.current = data;
    const lastWriteAtRef = useRef(0);

    useEffect(() => {
        try {
            const cached = window.localStorage.getItem(key);
            setData(cached ? JSON.parse(cached) : defaultValue);
        } catch {
            setData(defaultValue);
        }
    }, [key]);

    useEffect(() => {
        let isSubscribed = true;
        let lastFetchAt = 0;
        const fetchServer = (force: boolean = false) => {
            const now = Date.now();
            if (now - lastWriteAtRef.current < 5000) return;
            if (!force && now - lastFetchAt < 15000) return;
            lastFetchAt = now;
            const branchQuery = branchId ? `?branch=${encodeURIComponent(branchId)}` : '';
            apiService.request('/api/' + tableName + branchQuery).then((serverData) => {
                if (!isSubscribed || !Array.isArray(serverData)) return;
                const localArr = Array.isArray(dataRef.current) ? dataRef.current : [];

                // Preserve any local-only records in backup_local_ before syncing from cloud
                if (localArr.length > 0) {
                    const serverIds = new Set(serverData.map((i: any) => i && i.id));
                    const localOnly = localArr.filter((i: any) => i && i.id && !serverIds.has(i.id));
                    if (localOnly.length > 0) {
                        try {
                            const existingBackupRaw = window.localStorage.getItem('backup_local_' + key);
                            const existingBackup = existingBackupRaw ? JSON.parse(existingBackupRaw) : [];
                            const mergedMap = new Map((Array.isArray(existingBackup) ? existingBackup : []).map((x: any) => [x.id, x]));
                            localOnly.forEach((x: any) => mergedMap.set(x.id, x));
                            window.localStorage.setItem('backup_local_' + key, JSON.stringify(Array.from(mergedMap.values())));
                        } catch {}
                    }
                    // Do not wipe non-empty local data when server table is empty
                    if (serverData.length === 0) {
                        return;
                    }
                }

                const localStr = JSON.stringify(localArr);
                const serverStr = JSON.stringify(serverData);
                if (localStr !== serverStr) {
                    setData(serverData);
                    window.localStorage.setItem(key, serverStr);
                }
            }).catch((err) => {
                console.warn(`Sync fetch error (${tableName}):`, err?.message || err);
            });
        };

        fetchServer(true);
        const interval = setInterval(() => fetchServer(true), 60000);
        const onForceRefresh = () => fetchServer(true);
        const onSoftRefresh = () => fetchServer(false);
        const onVisibility = () => { if (document.visibilityState === 'visible') fetchServer(false); };
        window.addEventListener('erp:cloud-refresh', onForceRefresh);
        window.addEventListener('focus', onSoftRefresh);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            isSubscribed = false;
            clearInterval(interval);
            window.removeEventListener('erp:cloud-refresh', onForceRefresh);
            window.removeEventListener('focus', onSoftRefresh);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [key, tableName, branchId]);

    const setServerData = useCallback((action: any) => {
        setData(prev => {
            const next = typeof action === 'function' ? action(prev) : action;
            window.localStorage.setItem(key, JSON.stringify(next));

            const prevMap = new Map(prev.filter((i: any) => i && i.id).map((i: any) => [i.id, i]));
            const nextMap = new Map(next.filter((i: any) => i && i.id).map((i: any) => [i.id, i]));
            const branchQuery = branchId ? `?branch=${encodeURIComponent(branchId)}` : '';

            lastWriteAtRef.current = Date.now();
            next.forEach((item: any) => {
                if (!item || !item.id) return;
                const oldItem = prevMap.get(item.id);
                const payload = { ...item, branchId: item.branchId || branchId };
                if (!oldItem) {
                    apiService.request('/api/' + tableName + branchQuery, { method: 'POST', body: JSON.stringify(payload) }).catch((err) => {
                        console.error(`Cloud POST failed (${tableName}):`, err);
                        showNotification(`تعذر حفظ التعديل في السحابة (${tableName}): ${err?.message || err}`, 'error');
                    });
                } else if (JSON.stringify(oldItem) !== JSON.stringify(item)) {
                    apiService.request('/api/' + tableName + '/' + item.id + branchQuery, { method: 'PUT', body: JSON.stringify(payload) }).catch((err) => {
                        console.error(`Cloud PUT failed (${tableName}):`, err);
                        showNotification(`تعذر تحديث السجل في السحابة (${tableName}): ${err?.message || err}`, 'error');
                    });
                }
            });

            prev.forEach((item: any) => {
                if (item && item.id && !nextMap.has(item.id)) {
                    apiService.request('/api/' + tableName + '/' + item.id + branchQuery, { method: 'DELETE' }).catch((err) => {
                        console.error(`Cloud DELETE failed (${tableName}):`, err);
                        showNotification(`تعذر حذف السجل من السحابة (${tableName}): ${err?.message || err}`, 'error');
                    });
                }
            });

            return next;
        });
    }, [key, tableName, branchId]);

    return [data, setServerData as React.Dispatch<React.SetStateAction<T[]>>];
};

// --- KV Server State Hook (for complex arrays stored as JSON blobs) ---
const useKVServerState = <T,>(defaultValue: T[], kvKey: string): [T[], React.Dispatch<React.SetStateAction<T[]>>] => {
    const [data, setData] = useState<T[]>(() => {
        try {
            const cached = window.localStorage.getItem('kv_' + kvKey);
            return cached ? JSON.parse(cached) : defaultValue;
        } catch { return defaultValue; }
    });

    const dataRef = useRef(data);
    dataRef.current = data;

    useEffect(() => {
        try {
            const cached = window.localStorage.getItem('kv_' + kvKey);
            setData(cached ? JSON.parse(cached) : defaultValue);
        } catch {
            setData(defaultValue);
        }
    }, [kvKey]);

    useEffect(() => {
        let isSubscribed = true;
        let lastFetchAt = 0;
        const fetchServer = (force: boolean = false) => {
            const now = Date.now();
            if (!force && now - lastFetchAt < 15000) return;
            lastFetchAt = now;
            apiService.request('/api/kv/' + kvKey).then((serverData: any) => {
                if (!isSubscribed) return;
                const localArr = Array.isArray(dataRef.current) ? dataRef.current : [];
                if (localArr.length > 0 && (!Array.isArray(serverData) || serverData.length === 0)) {
                    try {
                        window.localStorage.setItem('backup_local_kv_' + kvKey, JSON.stringify(localArr));
                    } catch {}
                    return;
                }
                const arr = (Array.isArray(serverData) && (serverData.length > 0 || defaultValue.length === 0)) ? serverData : defaultValue;
                const localStr = JSON.stringify(localArr);
                const serverStr = JSON.stringify(arr);
                if (localStr !== serverStr) {
                    setData(arr);
                    window.localStorage.setItem('kv_' + kvKey, serverStr);
                }
            }).catch(() => {});
        };
        fetchServer(true);
        const interval = setInterval(() => fetchServer(true), 60000);
        const onForceRefresh = () => fetchServer(true);
        const onSoftRefresh = () => fetchServer(false);
        const onVisibility = () => { if (document.visibilityState === 'visible') fetchServer(false); };
        window.addEventListener('erp:cloud-refresh', onForceRefresh);
        window.addEventListener('focus', onSoftRefresh);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            isSubscribed = false;
            clearInterval(interval);
            window.removeEventListener('erp:cloud-refresh', onForceRefresh);
            window.removeEventListener('focus', onSoftRefresh);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [kvKey]);

    const setKVData = useCallback((action: any) => {
        setData(prev => {
            const next = typeof action === 'function' ? action(prev) : action;
            window.localStorage.setItem('kv_' + kvKey, JSON.stringify(next));
            apiService.request('/api/kv/' + kvKey, {
                method: 'POST',
                body: JSON.stringify(next)
            }).catch(console.error);
            return next;
        });
    }, [kvKey]);

    return [data, setKVData as React.Dispatch<React.SetStateAction<T[]>>];
};

// --- Helpers ---
function checkAndFixDuplicates(invoices: any[]): any[] {
    if (!Array.isArray(invoices)) return [];
    const groups = new Map<string, any[]>();
    invoices.forEach(inv => {
        if (!inv || !inv.id) return;
        if (!groups.has(inv.id)) groups.set(inv.id, []);
        groups.get(inv.id)!.push(inv);
    });

    let hasDuplicates = false;
    const fixedInvoices: any[] = [];
    groups.forEach((group, id) => {
        if (group.length > 1) {
            hasDuplicates = true;
            const existingIds = new Set(invoices.map(inv => inv.id));
            group.forEach((inv, idx) => {
                if (idx === 0) {
                    fixedInvoices.push(inv);
                } else {
                    let newId = id + '_dup' + idx;
                    while (existingIds.has(newId)) newId += '_';
                    existingIds.add(newId);
                    fixedInvoices.push({ ...inv, id: newId });
                }
            });
        } else {
            fixedInvoices.push(group[0]);
        }
    });

    if (hasDuplicates) {
        console.warn('⚠️ تم اكتشاف وتصحيح فواتير مكررة.');
    }
    return fixedInvoices;
}

// --- Main Component ---
const App: React.FC = () => {
    // 1. All State Definitions (Route aware - URL search param, hash or default)
    const [activePage, setActivePage] = useState<Page>(getInitialPageFromUrl);

    useEffect(() => {
        const pageTitle = PAGE_TITLES[activePage] || 'MediaHive ERP';
        document.title = `${pageTitle} | MediaHive ERP`;
        try {
            const url = new URL(window.location.href);
            url.searchParams.set('page', activePage);
            url.hash = '';
            window.history.replaceState({}, '', url.toString());
        } catch (e) {}
    }, [activePage]);

    useEffect(() => {
        const handleNavigation = () => {
            const page = getInitialPageFromUrl();
            setActivePage(page);
        };
        window.addEventListener('popstate', handleNavigation);
        window.addEventListener('hashchange', handleNavigation);
        return () => {
            window.removeEventListener('popstate', handleNavigation);
            window.removeEventListener('hashchange', handleNavigation);
        };
    }, []);

    // Multi-Branch State (Synced via Cloud KV)
    const [branches, setBranches] = useKVServerState<{id: string, name: string}>([
        { id: 'main', name: 'جراند ميديا' },
        { id: 'factory', name: 'المصنع' }
    ], 'system_branches');
    const [currentBranchId, setCurrentBranchId] = useStickyState<string>('main', 'currentBranchId');

    // Auto-normalize branches (e.g. rename 'الفرع الرئيسي' to 'جراند ميديا', add 'المصنع' if missing)
    useEffect(() => {
        let hasChanges = false;
        let updatedBranches = branches.map(b => {
            if (b.id === 'main' && b.name === 'الفرع الرئيسي') {
                hasChanges = true;
                return { ...b, name: 'جراند ميديا' };
            }
            return b;
        });
        if (!updatedBranches.some(b => b.id === 'factory')) {
            updatedBranches.push({ id: 'factory', name: 'المصنع' });
            hasChanges = true;
        }
        if (hasChanges) {
            setBranches(updatedBranches);
        }
    }, []);

    // Helper for branch-specific keys
    const branchKey = (key: string) => currentBranchId === 'main' ? key : `${currentBranchId}_${key}`;

    // Data States (Branch Specific)
    const [products, setProducts] = useServerState<any>(initialData.products || [], branchKey('products'), 'products', currentBranchId);
    const [customers, setCustomers] = useServerState<any>(initialData.customers || [], branchKey('customers'), 'customers', currentBranchId);
    const [suppliers, setSuppliers] = useServerState<any>(initialData.suppliers || [], branchKey('suppliers'), 'suppliers', currentBranchId);
    const [salesInvoices, setSalesInvoices] = useServerState<any>(initialData.salesInvoices || [], branchKey('salesInvoices'), 'sales_invoices', currentBranchId);
    const [purchaseInvoices, setPurchaseInvoices] = useServerState<any>(initialData.purchaseInvoices || [], branchKey('purchaseInvoices'), 'purchase_invoices', currentBranchId);
    const [customerPayments, setCustomerPayments] = useServerState<any>(initialData.customerPayments || [], branchKey('customerPayments'), 'customer_payments', currentBranchId);
    const [supplierPayments, setSupplierPayments] = useServerState<any>(initialData.supplierPayments || [], branchKey('supplierPayments'), 'supplier_payments', currentBranchId);
    const [accounts, setAccounts] = useServerState<any>(initialData.accounts || [], branchKey('accounts'), 'accounts', currentBranchId);
    const [journalEntries, setJournalEntries] = useServerState<any>(initialData.journalEntries || [], branchKey('journalEntries'), 'journal_entries', currentBranchId);
    const [treasuryTransfers, setTreasuryTransfers] = useServerState<TreasuryTransfer>(initialData.treasuryTransfers || [], branchKey('treasuryTransfers'), 'treasury_transfers', currentBranchId);
    const [quotations, setQuotations] = useServerState<any>(initialData.quotations || [], branchKey('quotations'), 'quotations', currentBranchId);
    const [stockTransactions, setStockTransactions] = useKVServerState<StockTransaction>([], branchKey('stockTransactions'));
    const [warehouses, setWarehouses] = useKVServerState<Warehouse>(initialData.warehouses || [], branchKey('warehouses'));
    const [fixedAssets, setFixedAssets] = useKVServerState<FixedAsset>([], branchKey('fixedAssets'));
    const [depreciationEntries, setDepreciationEntries] = useKVServerState<DepreciationEntry>([], branchKey('depreciationEntries'));
    const [billsOfMaterials, setBillsOfMaterials] = useKVServerState<BillOfMaterials>([], branchKey('billsOfMaterials'));
    const [productionOrders, setProductionOrders] = useKVServerState<ProductionOrder>([], branchKey('productionOrders'));
    const [productionPlans, setProductionPlans] = useKVServerState<ProductionPlan>([], branchKey('productionPlans'));
    const [deliveryNotes, setDeliveryNotes] = useKVServerState<DeliveryNote>([], branchKey('deliveryNotes'));
    const [purchaseRequests, setPurchaseRequests] = useKVServerState<PurchaseRequest>([], branchKey('purchaseRequests'));
    const [purchaseOrders, setPurchaseOrders] = useKVServerState<PurchaseOrder>([], branchKey('purchaseOrders'));
    const [printingJobOrders, setPrintingJobOrders] = useKVServerState<PrintingJobOrder>([], branchKey('printingJobOrders'));
    const [toolingAssets, setToolingAssets] = useKVServerState<ToolingAsset>([], branchKey('toolingAssets'));
    const [customerPaperTransactions, setCustomerPaperTransactions] = useKVServerState<CustomerPaperTransaction>([], branchKey('customerPaperTransactions'));
    const [consolidatedInvoices, setConsolidatedInvoices] = useKVServerState<ConsolidatedVendorInvoice>([], branchKey('consolidatedInvoices'));
    const [partners, setPartners] = useServerState<any>(initialData.partners || [], branchKey('partners'), 'partners', currentBranchId);
    const [partnerTransactions, setPartnerTransactions] = useServerState<any>(initialData.partnerTransactions || [], branchKey('partnerTransactions'), 'partner_transactions', currentBranchId);
    const [expenses, setExpenses] = useServerState<any>(initialData.expenses || [], branchKey('expenses'), 'expenses', currentBranchId);

    // Auto-seed accounts for new branch if empty, and ensure Cash/Banks/Wallets are grouped under 1100
    useEffect(() => {
        if (accounts.length === 0 && initialData.accounts && initialData.accounts.length > 0) {
            if (currentBranchId === 'main') {
                setAccounts(initialData.accounts.map(a => ({ ...a, branchId: currentBranchId })));
            } else {
                setAccounts(initialData.accounts.map(a => ({
                    ...a,
                    id: `${currentBranchId}_${a.id}`,
                    parentId: a.parentId ? `${currentBranchId}_${a.parentId}` : null,
                    branchId: currentBranchId,
                })));
            }
            return;
        }
        if (accounts.length > 0) {
            const cashBankIds = new Set(['1101', '1102', '1105', '1106', '1107']);
            const hasGroup1100 = accounts.some((a: any) => a.id === '1100' || a.code === '1100');
            const needsReparent = accounts.some((a: any) => cashBankIds.has(a.id) && a.parentId === '11');
            if (!hasGroup1100 || needsReparent) {
                setAccounts((prev: any[]) => {
                    const exists1100 = prev.some(a => a.id === '1100' || a.code === '1100');
                    const updated = prev.map(a =>
                        cashBankIds.has(a.id) && a.parentId === '11' ? { ...a, parentId: '1100' } : a
                    );
                    if (!exists1100) {
                        updated.push({
                            id: '1100',
                            code: '1100',
                            name: 'النقدية والبنوك والمحافظ',
                            type: 'مدين',
                            statementType: 'balance_sheet',
                            isGroup: true,
                            parentId: '11',
                            isSystem: true,
                            branchId: currentBranchId,
                        });
                    }
                    return updated;
                });
            }
        }
    }, [currentBranchId, accounts.length]);

    // Sync active branch CompanyInfo (logo, name, address, phone) locally & from Supabase
    useEffect(() => {
        let active = true;
        const activeBranch = branches.find(b => b.id === currentBranchId);
        const localInfo = syncActiveCompanyInfoMirror(currentBranchId, activeBranch?.name);

        const syncBranchCompanyFromCloud = () => {
            const kvKey = getBranchCompanyInfoKvKey(currentBranchId);
            apiService.request('/api/kv/' + kvKey).then((cloudInfo: any) => {
                if (!active) return;
                if (cloudInfo && typeof cloudInfo === 'object' && !Array.isArray(cloudInfo) && cloudInfo.name) {
                    saveBranchCompanyInfo(currentBranchId, cloudInfo, false);
                } else if (localInfo && localInfo.name && localInfo.name !== 'Company' && localInfo.name !== 'فرع') {
                    // Seed cloud with existing local branch info if cloud has none yet
                    apiService.request('/api/kv/' + kvKey, {
                        method: 'POST',
                        body: JSON.stringify(localInfo),
                    }).catch(() => {});
                }
            }).catch(() => {});
        };

        syncBranchCompanyFromCloud();
        syncDocCreatorsFromCloud();
        const onRefreshAll = () => {
            syncBranchCompanyFromCloud();
            syncDocCreatorsFromCloud();
        };
        window.addEventListener('erp:cloud-refresh', onRefreshAll);
        return () => {
            active = false;
            window.removeEventListener('erp:cloud-refresh', onRefreshAll);
        };
    }, [currentBranchId, branches]);

    // Global States (Synced via Cloud)
    const [users, setUsers] = useServerState<User>(initialData.users || [], 'users', 'users');
    const [logs, setLogs] = useServerState<any>(initialData.logs || [], 'logs', 'logs');

    useEffect(() => {
        if (logs && logs.length > 0) {
            backfillCreatorsFromLogs(logs);
        }
    }, [logs]);

    // Auto-seed default users if cloud users table is empty
    useEffect(() => {
        if (users.length === 0 && initialData.users && initialData.users.length > 0) {
            setUsers(initialData.users);
        }
    }, [users.length]);

    // Auth State (Positioned before theme to ensure user & branch theme isolation)
    const SESSION_AUTH_VERSION = 'v2_2026_12_30_1';
    const [currentUser, setCurrentUser] = useState<User | null>(() => {
        try {
            const ver = window.localStorage.getItem('currentUserSessionVersion') || window.sessionStorage.getItem('currentUserSessionVersion');
            if (ver !== SESSION_AUTH_VERSION) {
                window.localStorage.removeItem('currentUser');
                window.sessionStorage.removeItem('currentUser');
                return null;
            }
            const saved = window.localStorage.getItem('currentUser') || window.sessionStorage.getItem('currentUser');
            return saved ? JSON.parse(saved) : null;
        } catch { return null; }
    });
    const [rememberSession, setRememberSession] = useState<boolean>(() => {
        return !!window.localStorage.getItem('currentUser');
    });

    // Theme key scoped uniquely to user and branch: e.g. themeSettings_USR-ADMIN_main
    const themeStorageKey = `themeSettings_${currentUser?.id || 'guest'}_${currentBranchId || 'main'}`;

    const [themeSettings, setThemeSettings] = useStickyState<ThemeSettings>({
        uiScale: 75,
        fontFamily: 'Cairo',
        iconSize: 'normal',
        theme: 'default',
        backgroundEnabled: true,
        backgroundOpacity: 90,
        backgroundBlur: 'sm',
        backgroundMode: 'per_page',
        defaultBackgroundUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&q=80&w=1920',
        pageBackgrounds: {
            dashboard: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&q=80&w=1920',
            sales: 'https://images.unsplash.com/photo-1556742049-0cfed4f7a07d?auto=format&fit=crop&q=80&w=1920',
            quotations: 'https://images.unsplash.com/photo-1450133064473-71024230f91b?auto=format&fit=crop&q=80&w=1920',
            purchases: 'https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&q=80&w=1920',
            purchaseReturns: 'https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&q=80&w=1920',
            purchaseRequests: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&q=80&w=1920',
            purchaseOrders: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&q=80&w=1920',
            manufacturing: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&q=80&w=1920',
            inventory: 'https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&q=80&w=1920',
            warehouse: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&q=80&w=1920',
            treasury: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&q=80&w=1920',
            reports: 'https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&q=80&w=1920',
            accountingSettings: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&q=80&w=1920',
        }
    }, themeStorageKey, [`themeSettings_${currentBranchId || 'main'}`, 'themeSettings']);

    // Module Accounting Posting Settings
    const [postingSettings, setPostingSettings] = useStickyState<ModulePostingSettings>({}, 'modulePostingSettings');

    const [salesInitialData, setSalesInitialData] = useState<Partial<SalesInvoice> | null>(null);
    const [manufacturingInitialOrder, setManufacturingInitialOrder] = useState<Partial<ProductionOrder> | null>(null);
    const [deliveryNoteInitialData, setDeliveryNoteInitialData] = useState<Partial<DeliveryNote> | null>(null);
    const [initialPurchaseOrderData, setInitialPurchaseOrderData] = useState<Partial<PurchaseOrder> | null>(null);
    const [initialPurchaseInvoiceData, setInitialPurchaseInvoiceData] = useState<Partial<PurchaseInvoice> | null>(null);

    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
    const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
    const [isCashFlowModalOpen, setIsCashFlowModalOpen] = useState(false);
    const [isVATModalOpen, setIsVATModalOpen] = useState(false);
    const [showNewBranchModal, setShowNewBranchModal] = useState(false);
    const [newBranchName, setNewBranchName] = useState('');

    // 📡 Live Database Response & Connectivity Sensor (مستشعر استجابة قاعدة البيانات)
    const [dbHealth, setDbHealth] = useState<{
        checking: boolean;
        status: 'OK' | 'PERMISSION_ERROR' | 'ERROR';
        connected: boolean;
        database: string;
        databaseLabel: string;
        latencyMs: number | null;
        rlsStatus: string;
        totalCloudRecords: number;
        tableCounts: Record<string, number>;
        lastChecked: string | null;
        error?: string;
    }>({
        checking: true,
        status: 'OK',
        connected: false,
        database: 'unknown',
        databaseLabel: 'جاري فحص الاتصال...',
        latencyMs: null,
        rlsStatus: 'unknown',
        totalCloudRecords: 0,
        tableCounts: {},
        lastChecked: null
    });

    // 🔄 Automatic Browser Local Data Scan & Consent Modal
    const [localScanResult, setLocalScanResult] = useState<LocalScanResult | null>(null);
    const [isMigrationModalOpen, setIsMigrationModalOpen] = useState(false);
    const hasScannedLocalRef = useRef(false);

    const checkDbHealth = useCallback(async () => {
        const t0 = performance.now();
        try {
            const res = await apiService.checkHealth();
            const roundTrip = Math.round(performance.now() - t0);
            const isConnected = res?.connected !== false && res?.status === 'OK';
            setDbHealth({
                checking: false,
                status: res?.status || (isConnected ? 'OK' : 'ERROR'),
                connected: isConnected,
                database: res?.database || 'unknown',
                databaseLabel: res?.databaseLabel || (res?.database === 'supabase' ? 'Supabase Cloud' : 'قاعدة البيانات'),
                latencyMs: typeof res?.latencyMs === 'number' ? res.latencyMs : roundTrip,
                rlsStatus: res?.rlsStatus || 'unknown',
                totalCloudRecords: Number(res?.totalCloudRecords || 0),
                tableCounts: res?.tableCounts || {},
                lastChecked: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                error: res?.error
            });
        } catch (err: any) {
            setDbHealth({
                checking: false,
                status: 'ERROR',
                connected: false,
                database: 'offline',
                databaseLabel: 'تعذر الاتصال بالخادم',
                latencyMs: null,
                rlsStatus: 'unknown',
                totalCloudRecords: 0,
                tableCounts: {},
                lastChecked: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                error: err?.message || 'فشل الاتصال'
            });
        }
    }, []);

    useEffect(() => {
        checkDbHealth();
        const interval = setInterval(checkDbHealth, 10000);
        const onOnline = () => {
            checkDbHealth();
            window.dispatchEvent(new CustomEvent('erp:cloud-refresh'));
        };
        window.addEventListener('online', onOnline);
        window.addEventListener('focus', checkDbHealth);
        const unsubscribeRealtime = subscribeToSupabaseRealtime(() => {
            window.dispatchEvent(new CustomEvent('erp:cloud-refresh'));
        });
        return () => {
            clearInterval(interval);
            window.removeEventListener('online', onOnline);
            window.removeEventListener('focus', checkDbHealth);
            unsubscribeRealtime();
        };
    }, [checkDbHealth]);

    // Scan localStorage & IndexedDB once cloud connection is verified
    useEffect(() => {
        if (!dbHealth.connected || hasScannedLocalRef.current) return;
        hasScannedLocalRef.current = true;
        scanBrowserLocalData(true)
            .then((scan) => {
                if (scan.hasUnmigratedData) {
                    setLocalScanResult(scan);
                    setIsMigrationModalOpen(true);
                }
            })
            .catch(() => {});
    }, [dbHealth.connected]);

    // 🕰️ Automatic Cloud Snapshot Scheduler (الحفظ التلقائي للنسخ الاحتياطية)
    useEffect(() => {
        if (!dbHealth.connected) return;
        let isRunning = false;

        const runAutoBackupIfDue = async () => {
            if (isRunning) return;
            try {
                const raw = localStorage.getItem('erp_auto_backup_config_v1');
                const cfg = raw ? JSON.parse(raw) : { enabled: true, intervalHours: 6, maxKeep: 30 };
                if (!cfg.enabled) return;

                const intervalMs = (Number(cfg.intervalHours) || 6) * 3600 * 1000;
                const lastRun = cfg.lastRunAt ? new Date(cfg.lastRunAt).getTime() : 0;
                if (Date.now() - lastRun < intervalMs) return;

                isRunning = true;
                const snapshotType = cfg.intervalHours === 1 ? 'auto_hourly' : cfg.intervalHours === 6 ? 'auto_6h' : 'auto_daily';
                const res = await apiService.request('/api/backup/create-snapshot', {
                    method: 'POST',
                    body: JSON.stringify({
                        snapshotType,
                        createdBy: currentUser?.fullName || currentUser?.username || 'حفظ تلقائي',
                        maxKeep: Number(cfg.maxKeep) || 30
                    })
                });
                if (res?.success) {
                    localStorage.setItem('erp_auto_backup_config_v1', JSON.stringify({
                        ...cfg,
                        lastRunAt: new Date().toISOString()
                    }));
                }
            } catch {
                // Silent background retry on next tick
            } finally {
                isRunning = false;
            }
        };

        const initialTimer = setTimeout(runAutoBackupIfDue, 8000);
        const periodicTimer = setInterval(runAutoBackupIfDue, 5 * 60 * 1000);
        return () => {
            clearTimeout(initialTimer);
            clearInterval(periodicTimer);
        };
    }, [dbHealth.connected, currentUser]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setIsCommandPaletteOpen(prev => !prev);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // Automatic Low Stock Alert Monitor
    useEffect(() => {
        if (!products || products.length === 0) return;
        const lowStockItems = products.filter(p => p.reorderPoint > 0 && p.quantity <= p.reorderPoint);
        if (lowStockItems.length > 0) {
            const todayKey = 'erp_low_stock_notified_' + new Date().toISOString().split('T')[0];
            const alreadyNotified = sessionStorage.getItem(todayKey);
            if (!alreadyNotified) {
                sessionStorage.setItem(todayKey, 'true');
                const sample = lowStockItems[0];
                showNotification({
                    type: 'warning',
                    title: 'تنبيه مخزون: يوجد ' + lowStockItems.length + ' صنف قارب على النفاد',
                    message: 'الصنف (' + sample.name + ') المتبقي منه: ' + sample.quantity + ' ' + (sample.unit || '') + ' (حد الأمان: ' + sample.reorderPoint + ')',
                    sound: 'warning',
                    category: 'inventory'
                });
            }
        }
    }, [products]);

    // 🛡️ Continuous Accounting Integrity Monitor (مراقب النزاهة والتوازن المحاسبي اللحظي)
    const auditHealth = useMemo(() => {
        let totalGeneralDebit = 0;
        let totalGeneralCredit = 0;
        (journalEntries || []).forEach((entry: any) => {
            (entry.lines || []).forEach((line: any) => {
                totalGeneralDebit += Number(line.debit || 0);
                totalGeneralCredit += Number(line.credit || 0);
            });
        });
        const trialBalanceDiff = Math.abs(totalGeneralDebit - totalGeneralCredit);

        // Customer Subledger Sum
        let customerSubledger = 0;
        (customers || []).forEach((c: any) => {
            const openBal = Number(c.openingBalance || 0);
            const sales = (salesInvoices || [])
                .filter((i: any) => i.customerId === c.id && i.status !== 'voided')
                .reduce((s: number, i: any) => s + (i.invoiceType === 'return' ? -Number(i.total || 0) : Number(i.total || 0)), 0);
            const pays = (customerPayments || [])
                .filter((p: any) => p.customerId === c.id && p.status !== 'voided')
                .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
            customerSubledger += (openBal + sales - pays);
        });

        let glArDebit = 0;
        let glArCredit = 0;
        (journalEntries || []).forEach((entry: any) => {
            (entry.lines || []).forEach((line: any) => {
                if (line.accountId === '1103' || line.accountId?.startsWith('1103') || line.accountName?.includes('العملاء')) {
                    glArDebit += Number(line.debit || 0);
                    glArCredit += Number(line.credit || 0);
                }
            });
        });
        const glArBalance = glArDebit - glArCredit;
        const arDiff = Math.abs(customerSubledger - glArBalance);

        // Supplier Subledger Sum
        let supplierSubledger = 0;
        (suppliers || []).forEach((s: any) => {
            const openBal = Number(s.openingBalance || 0);
            const purch = (purchaseInvoices || [])
                .filter((i: any) => i.supplierId === s.id && i.status !== 'voided')
                .reduce((sum: number, i: any) => sum + (i.invoiceType === 'return' ? -Number(i.total || 0) : Number(i.total || 0)), 0);
            const pays = (supplierPayments || [])
                .filter((p: any) => p.supplierId === s.id && p.status !== 'voided')
                .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
            supplierSubledger += (openBal + purch - pays);
        });

        let glApDebit = 0;
        let glApCredit = 0;
        (journalEntries || []).forEach((entry: any) => {
            (entry.lines || []).forEach((line: any) => {
                if (line.accountId === '2101' || line.accountId?.startsWith('2101') || line.accountName?.includes('المورد')) {
                    glApDebit += Number(line.debit || 0);
                    glApCredit += Number(line.credit || 0);
                }
            });
        });
        const glApBalance = glApCredit - glApDebit;
        const apDiff = Math.abs(supplierSubledger - glApBalance);

        const isHealthy = trialBalanceDiff < 1 && arDiff < 1 && apDiff < 1;
        const maxDiff = Math.max(trialBalanceDiff, arDiff, apDiff);
        return { isHealthy, trialBalanceDiff, arDiff, apDiff, maxDiff };
    }, [journalEntries, customers, suppliers, salesInvoices, purchaseInvoices, customerPayments, supplierPayments]);

    const prevAuditHealthyRef = useRef(true);
    useEffect(() => {
        if (!auditHealth.isHealthy && prevAuditHealthyRef.current && (journalEntries || []).length > 0) {
            showNotification(`⚠️ تنبيه تدقيق الحسابات: تم رصد فارق عدم تطابق في الدفاتر بقيمة ${auditHealth.maxDiff.toLocaleString()} ج.م! يرجى مراجعة شاشة تدقيق الدفاتر.`, 'warning');
        }
        prevAuditHealthyRef.current = auditHealth.isHealthy;
    }, [auditHealth.isHealthy, auditHealth.maxDiff, journalEntries]);

    const handleCreateBranch = () => {
        if (!newBranchName.trim()) return;
        const newBranch = { id: `branch_${Date.now()}`, name: newBranchName.trim() };
        setBranches([...branches, newBranch]);
        setCurrentBranchId(newBranch.id);
        setNewBranchName('');
        setShowNewBranchModal(false);
    };

    // Effects
    useEffect(() => {
        const scale = themeSettings.uiScale || 75;
        document.documentElement.style.fontSize = `${scale}%`;
        const font = themeSettings.fontFamily || 'Cairo';
        document.body.style.fontFamily = `'${font}', sans-serif`;
    }, [themeSettings.uiScale, themeSettings.fontFamily]);

    useEffect(() => {
        if (currentUser) {
            const serialized = JSON.stringify(currentUser);
            if (rememberSession) {
                window.localStorage.setItem('currentUser', serialized);
                window.localStorage.setItem('currentUserSessionVersion', SESSION_AUTH_VERSION);
                window.sessionStorage.removeItem('currentUser');
                window.sessionStorage.removeItem('currentUserSessionVersion');
            } else {
                window.sessionStorage.setItem('currentUser', serialized);
                window.sessionStorage.setItem('currentUserSessionVersion', SESSION_AUTH_VERSION);
                window.localStorage.removeItem('currentUser');
                window.localStorage.removeItem('currentUserSessionVersion');
            }
        } else {
            window.localStorage.removeItem('currentUser');
            window.sessionStorage.removeItem('currentUser');
            window.localStorage.removeItem('currentUserSessionVersion');
            window.sessionStorage.removeItem('currentUserSessionVersion');
        }
    }, [currentUser, rememberSession]);

    // SERVER SYNC LAYER
    useEffect(() => {
        const fixed = checkAndFixDuplicates(salesInvoices);
        const hasChanges = fixed.length !== salesInvoices.length || fixed.some((inv, i) => inv.id !== salesInvoices[i].id);
        if (hasChanges) {
            setSalesInvoices(fixed);
        }
    }, [currentBranchId]);

    // Actions
    const handleClearData = async () => {
        try {
            await apiService.request('/api/clearAll', { method: 'POST' });
        } catch (e) {
            console.error('Server clear error:', e);
        }
        window.localStorage.clear();
        window.location.reload();
    };

    const logAction = useCallback((action: string, details: string) => {
        const newLog: LogEntry = {
            id: `log_${Date.now()}`,
            timestamp: new Date().toISOString(),
            userId: currentUser?.id || 'system',
            userName: currentUser?.fullName || 'النظام',
            action,
            details,
        };
        setLogs(prev => [newLog, ...prev]);
    }, [currentUser, setLogs]);

    const createJournalEntry = useCallback((arg1: any, arg2?: any, arg3?: any, arg4?: any) => {
        let date = new Date().toISOString().split('T')[0];
        let description = '';
        let lines: JournalEntryLine[] = [];
        let referenceId: string | undefined = undefined;
        let type: any = 'manual';
        let branchId = currentBranchId;

        if (typeof arg1 === 'object' && arg1 !== null && ('lines' in arg1 || 'description' in arg1)) {
            date = arg1.date || date;
            description = arg1.description || '';
            lines = arg1.lines || [];
            referenceId = arg1.referenceId;
            type = arg1.type || arg1.referenceType || 'manual';
            if (arg1.branchId) branchId = arg1.branchId;
        } else {
            description = arg1 || '';
            lines = arg2 || [];
            referenceId = arg3;
            type = arg4 || 'manual';
        }

        // 🛡️ Integrity Shield 1: Sanitize & Validate Debit == Credit before posting
        const cleanLines = (lines || [])
            .map(l => ({
                ...l,
                debit: Number(l.debit) || 0,
                credit: Number(l.credit) || 0
            }))
            .filter(l => l.debit > 0 || l.credit > 0);

        if (cleanLines.length === 0) {
            console.warn('⚠️ تم تجاهل قيد يومية فارغ أو بمبالغ صفرية:', description);
            return undefined;
        }

        const totalDebit = cleanLines.reduce((s, l) => s + l.debit, 0);
        const totalCredit = cleanLines.reduce((s, l) => s + l.credit, 0);
        const balanceDiff = Math.abs(totalDebit - totalCredit);
        if (balanceDiff > 0.05) {
            console.error('⛔ خطأ محاسبي حرج: تم منع ترحيل قيد يومية غير متوازن!', { description, totalDebit, totalCredit, lines: cleanLines });
            showNotification(`تنبيه محاسبي حرج: تم رفض ترحيل القيد لعدم توازنه! (مدين: ${totalDebit.toLocaleString()} ج.م / دائن: ${totalCredit.toLocaleString()} ج.م)`, 'error');
            return undefined;
        }

        // 🛡️ Integrity Shield 2: Sanitize Reference ID against collisions
        const cleanRef = String(referenceId || '').trim();
        const safeRefId = (cleanRef && cleanRef !== '0' && cleanRef !== 'null' && cleanRef !== 'undefined') ? cleanRef : undefined;

        const entryId = `JE-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
        const refType = (typeof arg1 === 'object' && arg1 !== null && (arg1.referenceType || arg1.type)) 
            ? (arg1.referenceType || arg1.type) 
            : (type || 'Manual');
        const newEntry: JournalEntry = {
            id: entryId,
            date,
            description,
            lines: cleanLines,
            referenceId: safeRefId,
            type,
            referenceType: refType,
            status: 'posted',
            createdAt: new Date().toISOString(),
            branchId
        };
        setJournalEntries(prev => [...prev, newEntry]);
        return entryId;
    }, [currentBranchId, setJournalEntries, showNotification]);

    const deleteJournalEntryByReference = useCallback((referenceId: string) => {
        setJournalEntries(prev => prev.filter(e => e.referenceId !== referenceId));
    }, [setJournalEntries]);

    const getBackgroundImage = useCallback((page: Page) => {
        if (themeSettings.backgroundEnabled === false) return '';
        if (themeSettings.backgroundMode === 'unified' && themeSettings.defaultBackgroundUrl) {
            return themeSettings.defaultBackgroundUrl;
        }
        if (themeSettings.pageBackgrounds && themeSettings.pageBackgrounds[page]) {
            return themeSettings.pageBackgrounds[page];
        }
        const defaultMap: Record<string, string> = {
            dashboard: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&q=80&w=1920',
            sales: 'https://images.unsplash.com/photo-1556742049-0cfed4f7a07d?auto=format&fit=crop&q=80&w=1920',
            quotations: 'https://images.unsplash.com/photo-1450133064473-71024230f91b?auto=format&fit=crop&q=80&w=1920',
            purchases: 'https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&q=80&w=1920',
            purchaseReturns: 'https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&q=80&w=1920',
            purchaseRequests: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&q=80&w=1920',
            purchaseOrders: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&q=80&w=1920',
            manufacturing: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&q=80&w=1920',
            inventory: 'https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&q=80&w=1920',
            warehouse: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&q=80&w=1920',
            treasury: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&q=80&w=1920',
            reports: 'https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&q=80&w=1920',
            accountingSettings: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&q=80&w=1920',
        };
        return defaultMap[page] || themeSettings.defaultBackgroundUrl || 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&q=80&w=1920';
    }, [themeSettings]);

    const hasPermission = useCallback((permission: string) => {
        if (!currentUser) return false;
        if (currentUser.role === 'admin' || currentUser.role === 'developer') return true;
        return currentUser.permissions ? currentUser.permissions.includes(permission as any) : false;
    }, [currentUser]);

    const handleConvertQuote = (invoiceData: Partial<SalesInvoice>) => {
        setSalesInitialData(invoiceData);
        setActivePage('sales');
    };

    const handleConvertToWorkOrder = (quote: Quotation) => {
        const firstItem = quote.items?.[0];
        const matchedProd = firstItem
            ? products.find(p => (firstItem.productId && p.id === firstItem.productId) || p.name === firstItem.productName)
            : undefined;
        const unitPrices: Record<string, number> = {};
        (quote.items || []).forEach(it => {
            if (it.productId) unitPrices[it.productId] = Number(it.price) || 0;
            if (it.productName) unitPrices[it.productName] = Number(it.price) || 0;
        });

        const initialOrder: Partial<ProductionOrder> = {
            name: firstItem?.productName ? `تصنيع: ${firstItem.productName}` : `عن عرض سعر #${quote.id}`,
            customerId: quote.customerId,
            customerName: quote.customerName,
            outputProductId: matchedProd?.id || firstItem?.productId || '',
            outputProductName: matchedProd?.name || firstItem?.productName || '',
            plannedQuantity: Number(firstItem?.quantity) || 1,
            quotationId: quote.id,
            quotationUnitPrices: unitPrices,
            notes: `مُحول من عرض سعر رقم ${quote.id}${quote.notes ? ` — ${quote.notes}` : ''}`,
        };
        setManufacturingInitialOrder(initialOrder);
        setActivePage('manufacturing');
    };

    const handleCreateDeliveryNote = (prefill: Partial<DeliveryNote>) => {
        setDeliveryNoteInitialData(prefill);
        setActivePage('deliveryNotes');
    };

    const handleSetSalesInvoicesWithDeliveryLink: React.Dispatch<React.SetStateAction<SalesInvoice[]>> = (updater) => {
        setSalesInvoices(prev => {
            const next = typeof updater === 'function' ? updater(prev) : updater;
            // If a newly added invoice references a deliveryNoteId, mark that delivery note as invoiced
            const prevIds = new Set(prev.map(i => i.id));
            const addedWithDn = next.filter(i => !prevIds.has(i.id) && i.deliveryNoteId);
            if (addedWithDn.length > 0) {
                setDeliveryNotes(dnPrev =>
                    dnPrev.map(dn => {
                        const inv = addedWithDn.find(a => a.deliveryNoteId === dn.id);
                        return inv ? { ...dn, status: 'invoiced', salesInvoiceId: inv.id } : dn;
                    })
                );
            }
            return next;
        });
    };

    const handleConvertPurchaseRequest = (request: PurchaseRequest) => {
        const initialOrder: Partial<PurchaseOrder> = {
            requestId: request.id,
            date: new Date().toISOString().split('T')[0],
            items: request.items.map(item => ({
                productId: item.productId,
                productName: item.productName,
                productCode: item.productCode,
                quantity: item.quantity,
                price: item.estimatedUnitPrice || 0,
                total: (item.quantity || 1) * (item.estimatedUnitPrice || 0),
                unit: (item.unit as any) || 'عدد'
            })),
            notes: `مُحول من طلب شراء رقم ${request.id}${request.notes ? ` - ${request.notes}` : ''}`,
        };
        setPurchaseRequests(prev => prev.map(r => r.id === request.id ? { ...r, status: 'converted' } : r));
        setInitialPurchaseOrderData(initialOrder);
        setActivePage('purchaseOrders');
    };

    const handleConvertPurchaseOrder = (order: PurchaseOrder) => {
        const initialInvoice: Partial<PurchaseInvoice> = {
            supplierId: order.supplierId,
            supplierName: order.supplierName,
            companyName: order.companyName,
            date: new Date().toISOString().split('T')[0],
            items: order.items,
            subTotal: order.subTotal,
            discountValue: order.discountValue,
            discountType: order.discountType,
            total: order.total,
            paymentMethod: 'اجل',
            notes: `عن أمر شراء رقم ${order.id}${order.notes ? ` - ${order.notes}` : ''}`,
            invoiceType: 'purchase',
            status: 'active'
        };
        setPurchaseOrders(prev => prev.map(o => o.id === order.id ? { ...o, status: 'completed' } : o));
        setInitialPurchaseInvoiceData(initialInvoice);
        setActivePage('purchases');
    };

    // Render Logic
    if (!currentUser) {
        return (
            <Login
                users={users}
                onLogin={(user, remember = true) => {
                    setRememberSession(remember);
                    setCurrentUser(user);
                }}
            />
        );
    }

    const renderPageContent = () => {
        if (activePage === 'dashboard' && hasPermission('access_dashboard')) {
            return <Dashboard salesInvoices={salesInvoices} purchaseInvoices={purchaseInvoices} />;
        }
        if (activePage === 'sales' && hasPermission('access_sales')) {
            return <Sales
                invoices={salesInvoices} setInvoices={handleSetSalesInvoicesWithDeliveryLink}
                customers={customers} products={products} setProducts={setProducts}
                stockTransactions={stockTransactions} setStockTransactions={setStockTransactions}
                customerPayments={customerPayments}
                createJournalEntry={createJournalEntry} logAction={logAction}
                initialInvoiceData={salesInitialData} onClearInitialData={() => setSalesInitialData(null)}
                currentUser={currentUser}
                deleteJournalEntryByReference={deleteJournalEntryByReference}
                accounts={accounts}
                branches={branches}
                currentBranchId={currentBranchId}
                postingSettings={postingSettings}
            />;
        }
        if (activePage === 'deliveryNotes' && hasPermission('access_delivery_notes')) {
            return <DeliveryNotes
                deliveryNotes={deliveryNotes}
                setDeliveryNotes={setDeliveryNotes}
                customers={customers}
                products={products}
                productionOrders={productionOrders}
                quotations={quotations}
                onConvertToInvoice={handleConvertQuote}
                initialDeliveryNoteData={deliveryNoteInitialData}
                onClearInitialData={() => setDeliveryNoteInitialData(null)}
                currentBranchId={currentBranchId}
                currentUser={currentUser}
                logAction={logAction}
            />;
        }
        if (activePage === 'quotations' && hasPermission('access_quotations')) {
            return <Quotations
                quotations={quotations} setQuotations={setQuotations}
                customers={customers} products={products}
                onConvertToInvoice={handleConvertQuote}
                onConvertToWorkOrder={handleConvertToWorkOrder}
            />;
        }
        if (activePage === 'purchaseRequests' && hasPermission('access_purchase_requests')) {
            return <PurchaseRequests
                requests={purchaseRequests}
                setRequests={setPurchaseRequests}
                products={products}
                onConvertToOrder={handleConvertPurchaseRequest}
                onNavigate={(page) => setActivePage(page)}
                logAction={logAction}
            />;
        }
        if (activePage === 'purchaseOrders' && hasPermission('access_purchase_orders')) {
            return <PurchaseOrders
                orders={purchaseOrders}
                setOrders={setPurchaseOrders}
                suppliers={suppliers}
                products={products}
                onConvertToInvoice={handleConvertPurchaseOrder}
                onNavigate={(page) => setActivePage(page)}
                logAction={logAction}
                initialOrderData={initialPurchaseOrderData}
                onClearInitialOrder={() => setInitialPurchaseOrderData(null)}
            />;
        }
        if (activePage === 'purchases' && hasPermission('access_purchases')) {
            return <Purchases
                pageMode="invoices"
                invoices={purchaseInvoices} setInvoices={setPurchaseInvoices}
                suppliers={suppliers} products={products} setProducts={setProducts}
                stockTransactions={stockTransactions} setStockTransactions={setStockTransactions}
                supplierPayments={supplierPayments} setSupplierPayments={setSupplierPayments}
                createJournalEntry={createJournalEntry} logAction={logAction}
                currentUser={currentUser}
                deleteJournalEntryByReference={deleteJournalEntryByReference}
                accounts={accounts} setAccounts={setAccounts}
                currentBranchId={currentBranchId}
                postingSettings={postingSettings}
                initialInvoiceData={initialPurchaseInvoiceData}
                onClearInitialData={() => setInitialPurchaseInvoiceData(null)}
                onNavigate={(page) => setActivePage(page)}
            />;
        }
        if (activePage === 'purchaseReturns' && (hasPermission('access_purchase_returns') || hasPermission('access_purchases'))) {
            return <Purchases
                pageMode="returns"
                invoices={purchaseInvoices} setInvoices={setPurchaseInvoices}
                suppliers={suppliers} products={products} setProducts={setProducts}
                stockTransactions={stockTransactions} setStockTransactions={setStockTransactions}
                supplierPayments={supplierPayments} setSupplierPayments={setSupplierPayments}
                createJournalEntry={createJournalEntry} logAction={logAction}
                currentUser={currentUser}
                deleteJournalEntryByReference={deleteJournalEntryByReference}
                accounts={accounts} setAccounts={setAccounts}
                currentBranchId={currentBranchId}
                postingSettings={postingSettings}
                initialInvoiceData={initialPurchaseInvoiceData}
                onClearInitialData={() => setInitialPurchaseInvoiceData(null)}
                onNavigate={(page) => setActivePage(page)}
            />;
        }
        if (activePage === 'inventory' && hasPermission('access_inventory')) {
            return <Inventory
                products={products} setProducts={setProducts}
                stockTransactions={stockTransactions} setStockTransactions={setStockTransactions}
                logAction={logAction} currentUser={currentUser}
                warehouses={warehouses} setWarehouses={setWarehouses}
                accounts={accounts}
                customers={customers}
            />;
        }
        if (activePage === 'warehouse' && hasPermission('access_warehouse')) {
            return <WarehouseModule
                products={products} setProducts={setProducts}
                stockTransactions={stockTransactions} setStockTransactions={setStockTransactions}
                createJournalEntry={createJournalEntry} logAction={logAction}
                warehouses={warehouses} setWarehouses={setWarehouses}
                accounts={accounts}
                postingSettings={postingSettings}
            />;
        }
        if (activePage === 'journalEntries' && hasPermission('access_journal_entries')) {
            return <JournalEntries
                journalEntries={journalEntries} setJournalEntries={setJournalEntries}
                accounts={accounts}
                createJournalEntry={createJournalEntry} logAction={logAction}
                currentUser={currentUser}
            />;
        }
        if (activePage === 'fixedAssets' && hasPermission('access_fixed_assets')) {
            return <FixedAssets
                fixedAssets={fixedAssets} setFixedAssets={setFixedAssets}
                depreciationEntries={depreciationEntries} setDepreciationEntries={setDepreciationEntries}
                createJournalEntry={createJournalEntry} logAction={logAction}
                accounts={accounts}
            />;
        }
        if (activePage === 'manufacturing' && hasPermission('access_manufacturing')) {
            return <Manufacturing
                products={products} setProducts={setProducts}
                warehouses={warehouses}
                billsOfMaterials={billsOfMaterials} setBillsOfMaterials={setBillsOfMaterials}
                productionOrders={productionOrders} setProductionOrders={setProductionOrders}
                productionPlans={productionPlans} setProductionPlans={setProductionPlans}
                stockTransactions={stockTransactions} setStockTransactions={setStockTransactions}
                createJournalEntry={createJournalEntry} logAction={logAction}
                accounts={accounts} customers={customers}
                journalEntries={journalEntries}
                setJournalEntries={setJournalEntries}
                initialOrderData={manufacturingInitialOrder}
                onClearInitialData={() => setManufacturingInitialOrder(null)}
                postingSettings={postingSettings}
                currentUser={currentUser}
                deliveryNotes={deliveryNotes}
                quotations={quotations}
                onCreateDeliveryNote={handleCreateDeliveryNote}
            />;
        }
        if (activePage === 'printingJobs' && (hasPermission('access_printing_jobs') || hasPermission('access_manufacturing'))) {
            return <PrintingJobOrders
                jobOrders={printingJobOrders}
                setJobOrders={setPrintingJobOrders}
                products={products}
                setProducts={setProducts}
                stockTransactions={stockTransactions}
                setStockTransactions={setStockTransactions}
                consolidatedInvoices={consolidatedInvoices}
                setConsolidatedInvoices={setConsolidatedInvoices}
                salesInvoices={salesInvoices}
                setSalesInvoices={setSalesInvoices}
                purchaseInvoices={purchaseInvoices}
                setPurchaseInvoices={setPurchaseInvoices}
                deleteJournalEntryByReference={deleteJournalEntryByReference}
                journalEntries={journalEntries}
                setJournalEntries={setJournalEntries}
                customers={customers}
                suppliers={suppliers}
                accounts={accounts}
                currentUser={currentUser}
                createJournalEntry={createJournalEntry}
                logAction={logAction}
                postingSettings={postingSettings}
                currentBranchId={currentBranchId}
                toolingAssets={toolingAssets}
                setToolingAssets={setToolingAssets}
                customerPaperTransactions={customerPaperTransactions}
                setCustomerPaperTransactions={setCustomerPaperTransactions}
                onNavigate={(page) => setActivePage(page as any)}
            />;
        }
        if (activePage === 'customers' && hasPermission('access_customers')) {
            return <Customers customerList={customers} setCustomerList={setCustomers} salesInvoices={salesInvoices} customerPayments={customerPayments} currentUser={currentUser} />;
        }
        if (activePage === 'suppliers' && hasPermission('access_suppliers')) {
            return <Suppliers supplierList={suppliers} setSupplierList={setSuppliers} purchaseInvoices={purchaseInvoices} supplierPayments={supplierPayments} currentUser={currentUser} />;
        }
        if (activePage === 'reports' && hasPermission('access_reports')) {
            return <Reports
                currentUser={currentUser}
                salesInvoices={salesInvoices}
                purchaseInvoices={purchaseInvoices}
                customers={customers}
                suppliers={suppliers}
                customerPayments={customerPayments}
                supplierPayments={supplierPayments}
                products={products}
                journalEntries={journalEntries}
                logs={logs}
                accounts={accounts}
                partners={partners}
                partnerTransactions={partnerTransactions}
                expenses={expenses}
            />;
        }
        if (activePage === 'backup' && hasPermission('manage_backup')) {
            return <BackupSettings />;
        }
        if (activePage === 'treasury' && hasPermission('access_treasury')) {
            return <Treasury
                customerPayments={customerPayments} setCustomerPayments={setCustomerPayments}
                supplierPayments={supplierPayments} setSupplierPayments={setSupplierPayments}
                customers={customers} suppliers={suppliers}
                createJournalEntry={createJournalEntry as any}
                logAction={logAction}
                currentUser={currentUser}
                deleteJournalEntryByReference={deleteJournalEntryByReference}
                accounts={accounts} setAccounts={setAccounts}
                treasuryTransfers={treasuryTransfers} setTreasuryTransfers={setTreasuryTransfers}
                branches={branches}
                currentBranchId={currentBranchId}
                postingSettings={postingSettings}
            />;
        }
        if (activePage === 'settings' && hasPermission('access_settings')) {
            return <Settings
                onClearData={handleClearData}
                customers={customers} setCustomers={setCustomers}
                suppliers={suppliers} setSuppliers={setSuppliers}
                products={products} setProducts={setProducts}
                partners={partners} setPartners={setPartners}
                customerPayments={customerPayments} setCustomerPayments={setCustomerPayments}
                supplierPayments={supplierPayments} setSupplierPayments={setSupplierPayments}
                onManageUsers={() => setActivePage('users')}
                currentUser={currentUser}
                themeSettings={themeSettings} setThemeSettings={setThemeSettings}
                salesInvoices={salesInvoices} setSalesInvoices={setSalesInvoices}
                purchaseInvoices={purchaseInvoices} setPurchaseInvoices={setPurchaseInvoices}
                journalEntries={journalEntries} setJournalEntries={setJournalEntries}
                accounts={accounts} setAccounts={setAccounts}
                currentBranchId={currentBranchId}
                currentBranchName={branches.find(b => b.id === currentBranchId)?.name || (currentBranchId === 'main' ? 'جراند ميديا' : currentBranchId)}
                onStartNewFiscalYear={async ({ newBranchName, balanceMode, lockSourceYearDate }) => {
                    const res = await createNewFiscalYearBranch({
                        sourceBranchId: currentBranchId,
                        newBranchName,
                        balanceMode,
                        lockSourceYearDate,
                        customers,
                        suppliers,
                        products,
                        accounts,
                        warehouses,
                        billsOfMaterials,
                        salesInvoices,
                        purchaseInvoices,
                        customerPayments,
                        supplierPayments,
                    });
                    setBranches(prev => [...prev, { id: res.newBranchId, name: res.newBranchName }]);
                    setCurrentBranchId(res.newBranchId);
                    logAction(`بدء سنة مالية جديدة: ${res.newBranchName} (نسخ ${res.counts.customers} عميل، ${res.counts.suppliers} مورد، ${res.counts.products} صنف)`);
                    showNotification(`✅ تم إنشاء دفتر "${res.newBranchName}" والانتقال إليه بنجاح!`, 'success');
                    return res;
                }}
            />;
        }
        if (activePage === 'accountingSettings' && (hasPermission('access_settings') || hasPermission('manage_accounting_settings'))) {
            return <AccountingSettingsPage
                accounts={accounts}
                postingSettings={postingSettings}
                setPostingSettings={setPostingSettings}
                onNavigate={(page) => setActivePage(page)}
                onOpenAuditModal={() => setIsAuditModalOpen(true)}
                themeSettings={themeSettings}
                setThemeSettings={setThemeSettings}
                currentBranchName={branches.find(b => b.id === currentBranchId)?.name || (currentBranchId === 'main' ? 'جراند ميديا' : currentBranchId)}
                currentUserName={currentUser?.fullName || currentUser?.username || 'المسؤول'}
            />;
        }
        if (activePage === 'chartOfAccounts' && hasPermission('access_chart_of_accounts')) {
            return <ChartOfAccounts
                accounts={accounts}
                setAccounts={setAccounts}
                journalEntries={journalEntries}
                products={products}
                warehouses={warehouses}
                customers={customers}
                suppliers={suppliers}
            />;
        }
        if (activePage === 'users' && hasPermission('manage_users')) {
            return <UsersManagement users={users} setUsers={setUsers} />;
        }
        if (activePage === 'auditLog' && (hasPermission('access_audit_log') || hasPermission('manage_users'))) {
            return <AuditLog logs={logs} />;
        }

        return (
            <div className="flex flex-col items-center justify-center h-full text-gray-500">
                <svg className="w-16 h-16 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                <h2 className="text-xl font-bold">لا تملك صلاحية للوصول إلى هذه الصفحة</h2>
            </div>
        );
    };

    return (
        <div className={`flex h-screen max-h-screen w-full overflow-hidden font-sans relative theme-${themeSettings.theme || 'default'} bg-main text-main transition-colors duration-300`} style={{ fontFamily: `'${themeSettings.fontFamily || 'Cairo'}', sans-serif` }} dir="rtl">
            {themeSettings.backgroundEnabled !== false && getBackgroundImage(activePage) && (
                <div 
                    className="absolute inset-0 z-0 bg-cover bg-center transition-all duration-700 ease-in-out pointer-events-none" 
                    style={{ backgroundImage: `url('${getBackgroundImage(activePage)}')` }}
                >
                    <div 
                        className={`absolute inset-0 ${
                            themeSettings.backgroundBlur === 'none' ? '' :
                            themeSettings.backgroundBlur === 'md' ? 'backdrop-blur-md' :
                            themeSettings.backgroundBlur === 'lg' ? 'backdrop-blur-lg' :
                            'backdrop-blur-sm'
                        }`}
                        style={{
                            backgroundColor: 'var(--bg-main)',
                            opacity: (themeSettings.backgroundOpacity !== undefined ? themeSettings.backgroundOpacity : 90) / 100
                        }}
                    ></div>
                </div>
            )}

            <div className="z-10 flex h-full max-h-full w-full overflow-hidden">
                <Sidebar
                    activePage={activePage}
                    setActivePage={setActivePage}
                    currentUser={currentUser}
                    onLogout={() => setCurrentUser(null)}
                    isOpen={sidebarOpen}
                    onClose={() => setSidebarOpen(false)}
                />
                <main className="flex-1 min-h-0 h-full max-h-full p-4 md:p-8 overflow-y-auto relative flex flex-col">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                            <h1 className="text-xl font-bold text-gray-800">MediaHive ERP</h1>
                            <button
                                onClick={() => setIsCommandPaletteOpen(true)}
                                className="bg-white hover:bg-slate-50 text-gray-500 hover:text-gray-800 border border-gray-200 px-3 py-1.5 rounded-xl text-xs flex items-center gap-2 shadow-xs transition-all w-44 sm:w-64 justify-between cursor-pointer"
                                title="البحث السريع والتنقل في النظام (Ctrl + K)"
                            >
                                <div className="flex items-center gap-1.5 truncate">
                                    <span className="text-sm">🔍</span>
                                    <span className="truncate">بحث سريع أو إجراء...</span>
                                </div>
                                <kbd className="hidden sm:inline-block px-1.5 py-0.5 bg-gray-100 border border-gray-300 rounded text-[10px] font-mono text-gray-600">
                                    Ctrl + K
                                </kbd>
                            </button>
                            <a
                                href={getPageUrl(activePage)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="bg-white/90 hover:bg-white text-gray-700 hover:text-blue-700 border border-gray-200 px-2.5 py-1.5 rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 transition-all no-underline"
                                title="فتح هذه الشاشة في نافذة جديدة مستقلة للعمل على أكثر من شاشة في نفس الوقت"
                            >
                                <span className="text-sm">↗️</span>
                                <span className="hidden sm:inline">نافذة جديدة</span>
                            </a>
                            <button
                                onClick={() => setIsAuditModalOpen(true)}
                                className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-all ${
                                    auditHealth.isHealthy
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100'
                                        : 'bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100 animate-pulse'
                                }`}
                                title={auditHealth.isHealthy ? 'النزاهة المحاسبية متطابقة 100% بين الأستاذ العام والدفاتر الفرعية وميزان المراجعة' : `تنبيه: يوجد فارق محاسبي غير مطابق (${auditHealth.maxDiff.toLocaleString()} ج.م) - انقر للمعاينة والتدقيق`}
                            >
                                <span>{auditHealth.isHealthy ? '🛡️' : '🚨'}</span>
                                <span>{auditHealth.isHealthy ? 'الدفاتر متطابقة' : `فارق تدقيق: ${auditHealth.maxDiff.toLocaleString()} ج.م`}</span>
                                {auditHealth.isHealthy && (
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                                )}
                            </button>
                            <button
                                onClick={() => setIsCashFlowModalOpen(true)}
                                className="hidden lg:flex items-center gap-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-all"
                                title="مؤشر التدفقات النقدية والسيولة المتوقعة"
                            >
                                <span>📈</span>
                                <span>توقع السيولة</span>
                            </button>
                            <button
                                onClick={() => setIsVATModalOpen(true)}
                                className="hidden lg:flex items-center gap-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-all"
                                title="إقرار ضريبة القيمة المضافة ومساعد الفاتورة الضريبية"
                            >
                                <span>🏛️</span>
                                <span>إقرار الضريبة</span>
                            </button>
                        </div>
                        <div className="flex items-center gap-3">
                            {/* Database Response Sensor Pill */}
                            <button
                                type="button"
                                onClick={() => {
                                    checkDbHealth();
                                    if (!dbHealth.connected && dbHealth.error) {
                                        alert(`تفاصيل حالة الاتصال:\n${dbHealth.error}`);
                                    }
                                }}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border shadow-xs transition-all cursor-pointer ${
                                    dbHealth.checking
                                        ? 'bg-slate-50 text-slate-600 border-slate-200'
                                        : dbHealth.status === 'PERMISSION_ERROR' || dbHealth.rlsStatus === 'denied'
                                            ? 'bg-orange-50 text-orange-800 border-orange-300 hover:bg-orange-100 animate-pulse'
                                            : dbHealth.connected
                                                ? (dbHealth.latencyMs !== null && dbHealth.latencyMs >= 600)
                                                    ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                                    : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                                : 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100 animate-pulse'
                                }`}
                                title={
                                    dbHealth.connected
                                        ? `${dbHealth.databaseLabel}\nصلاحيات الجداول (RLS): ${dbHealth.rlsStatus === 'ok' ? 'مفعّلة ومسموحة ✅' : dbHealth.rlsStatus}\nإجمالي السجلات بالسحابة: ${dbHealth.totalCloudRecords}\n${Object.entries(dbHealth.tableCounts || {}).map(([k, v]) => `• ${k}: ${v}`).join('\n')}\nزمن الاستجابة: ${dbHealth.latencyMs} ms\nآخر فحص: ${dbHealth.lastChecked}\n(انقر لإعادة الفحص)`
                                        : dbHealth.status === 'PERMISSION_ERROR'
                                            ? `خطأ صلاحيات (RLS): ${dbHealth.error}\n(انقر لإعادة الفحص)`
                                            : `تعذر الاتصال بقاعدة البيانات: ${dbHealth.error || 'تحقق من تشغيل الخادم والإنترنت'}\nآخر فحص: ${dbHealth.lastChecked || '-'}\n(انقر لإعادة المحاولة)`
                                }
                            >
                                <span className={`w-2.5 h-2.5 rounded-full inline-block ${
                                    dbHealth.checking
                                        ? 'bg-slate-400 animate-pulse'
                                        : dbHealth.status === 'PERMISSION_ERROR' || dbHealth.rlsStatus === 'denied'
                                            ? 'bg-orange-500'
                                            : dbHealth.connected
                                                ? (dbHealth.latencyMs !== null && dbHealth.latencyMs >= 600)
                                                    ? 'bg-amber-500'
                                                    : 'bg-emerald-500'
                                                : 'bg-rose-500'
                                }`}></span>
                                <span>
                                    {dbHealth.checking
                                        ? 'جاري فحص القاعدة...'
                                        : dbHealth.status === 'PERMISSION_ERROR' || dbHealth.rlsStatus === 'denied'
                                            ? '🔒 خطأ صلاحيات RLS'
                                            : dbHealth.connected
                                                ? `${dbHealth.database === 'supabase' ? '☁️ متصل بالسحابة' : '💾 محلي'}${dbHealth.latencyMs !== null ? ` (${dbHealth.latencyMs} ms)` : ''}${dbHealth.totalCloudRecords > 0 ? ` • ${dbHealth.totalCloudRecords} سجل` : ''}`
                                                : '⚠️ تعذر الاتصال'}
                                </span>
                            </button>
                            <NotificationCenter onNavigatePage={(page) => setActivePage(page as Page)} />
                            <select 
                                value={currentBranchId}
                                onChange={(e) => {
                                    if (e.target.value === 'ADD_NEW') {
                                        setShowNewBranchModal(true);
                                    } else {
                                        setCurrentBranchId(e.target.value);
                                    }
                                }}
                                className="bg-white border rounded-lg p-2 text-sm shadow-sm"
                            >
                                {branches.map(b => (
                                    <option key={b.id} value={b.id}>{b.name}</option>
                                ))}
                                <option value="ADD_NEW" className="font-bold text-blue-600">+ إضافة فرع جديد</option>
                            </select>
                            <button onClick={() => setSidebarOpen(true)} className="md:hidden p-2 bg-white rounded-lg shadow text-blue-600">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                            </button>
                        </div>
                    </div>
                    <Suspense fallback={<div className="flex items-center justify-center p-12 text-gray-500 font-semibold">جاري تحميل القسم...</div>}>
                        {renderPageContent()}
                    </Suspense>
                </main>
            </div>
            
            {showNewBranchModal && (
                <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4">
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-sm p-6 text-gray-800">
                        <h2 className="text-xl font-bold mb-4">إضافة فرع جديد</h2>
                        <input 
                            type="text" 
                            placeholder="اسم الفرع الجديد" 
                            value={newBranchName}
                            onChange={(e) => setNewBranchName(e.target.value)}
                            className="w-full p-2 border rounded-md mb-4 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            autoFocus
                        />
                        <div className="flex justify-end gap-2">
                            <button onClick={() => setShowNewBranchModal(false)} className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-md transition-colors">إلغاء</button>
                            <button onClick={handleCreateBranch} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors shadow-md">حفظ وانتقال</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Global Command Palette (Ctrl + K) */}
            {isCommandPaletteOpen && (
                <Suspense fallback={null}>
                    <CommandPalette
                        isOpen={isCommandPaletteOpen}
                        onClose={() => setIsCommandPaletteOpen(false)}
                        onNavigate={(page) => setActivePage(page as Page)}
                        customers={customers}
                        suppliers={suppliers}
                        products={products}
                        salesInvoices={salesInvoices}
                        purchaseInvoices={purchaseInvoices}
                        currentUser={currentUser || undefined}
                        onOpenAccountingAudit={() => setIsAuditModalOpen(true)}
                        onOpenCashFlowForecast={() => setIsCashFlowModalOpen(true)}
                        onOpenVATDeclaration={() => setIsVATModalOpen(true)}
                    />
                </Suspense>
            )}

            {/* Accounting Audit Modal */}
            {isAuditModalOpen && (
                <Suspense fallback={null}>
                    <AccountingAuditModal
                        isOpen={isAuditModalOpen}
                        onClose={() => setIsAuditModalOpen(false)}
                        accounts={accounts}
                        journalEntries={journalEntries}
                        customers={customers}
                        suppliers={suppliers}
                        products={products}
                        salesInvoices={salesInvoices}
                        purchaseInvoices={purchaseInvoices}
                        customerPayments={customerPayments}
                        supplierPayments={supplierPayments}
                        currentBranchId={currentBranchId}
                        onOpenJournalEntry={(id) => {
                            setActivePage('journalEntries');
                            setIsAuditModalOpen(false);
                        }}
                    />
                </Suspense>
            )}

            {/* Cash Flow Forecast Modal */}
            {isCashFlowModalOpen && (
                <Suspense fallback={null}>
                    <CashFlowForecastModal
                        isOpen={isCashFlowModalOpen}
                        onClose={() => setIsCashFlowModalOpen(false)}
                        salesInvoices={salesInvoices}
                        purchaseInvoices={purchaseInvoices}
                        customerPayments={customerPayments}
                        supplierPayments={supplierPayments}
                        expenses={expenses}
                        accounts={accounts}
                    />
                </Suspense>
            )}

            {/* VAT Declaration Modal */}
            {isVATModalOpen && (
                <Suspense fallback={null}>
                    <VATDeclarationModal
                        isOpen={isVATModalOpen}
                        onClose={() => setIsVATModalOpen(false)}
                        salesInvoices={salesInvoices}
                        purchaseInvoices={purchaseInvoices}
                        customers={customers}
                        suppliers={suppliers}
                    />
                </Suspense>
            )}

            {/* Global Toast Notifications & Audio Feedback */}
            <ToastContainer />

            {/* Local Browser Data Migration Consent Modal */}
            <LocalDataMigrationModal
                isOpen={isMigrationModalOpen}
                scanResult={localScanResult}
                onClose={() => {
                    setIsMigrationModalOpen(false);
                    checkDbHealth();
                    window.dispatchEvent(new CustomEvent('erp:cloud-refresh'));
                }}
                onMigrationComplete={() => {
                    checkDbHealth();
                    window.dispatchEvent(new CustomEvent('erp:cloud-refresh'));
                }}
            />
        </div>
    );
};

export default App;
