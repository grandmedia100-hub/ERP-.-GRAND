import { createClient, SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseConfig() {
  const envUrl = (import.meta as any).env?.VITE_SUPABASE_URL || '';
  const envAnon = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
  const lsUrl = typeof window !== 'undefined' ? (localStorage.getItem('supabaseUrl') || '') : '';
  const lsAnon = typeof window !== 'undefined' ? (localStorage.getItem('supabaseAnonKey') || '') : '';

  const url = (envUrl || lsUrl || '').trim();
  const anonKey = (envAnon || lsAnon || '').trim();
  return { url, anonKey };
}

export function isSupabaseDirectConfigured(): boolean {
  const { url, anonKey } = getSupabaseConfig();
  return Boolean(
    url &&
    anonKey &&
    !anonKey.includes('your-supabase-anon-key') &&
    url.startsWith('https://')
  );
}

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey || anonKey.includes('your-supabase-anon-key')) {
    return null;
  }
  const cacheSignature = `${url}::${anonKey}`;
  if (!cachedClient || cachedKey !== cacheSignature) {
    cachedClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    cachedKey = cacheSignature;
  }
  return cachedClient;
}

export const CORE_CLOUD_TABLES = [
  'products',
  'customers',
  'suppliers',
  'quotations',
  'sales_invoices',
  'purchase_invoices',
  'customer_payments',
  'supplier_payments',
  'treasury_transfers',
  'expenses',
  'journal_entries',
  'accounts',
  'partners',
  'partner_transactions',
  'users',
  'logs'
] as const;

export const BRANCH_SCOPED_TABLES = new Set([
  'products', 'customers', 'suppliers', 'sales_invoices', 'purchase_invoices',
  'customer_payments', 'supplier_payments', 'expenses', 'journal_entries',
  'quotations', 'partners', 'partner_transactions', 'accounts', 'treasury_transfers'
]);

export interface CloudHealthResult {
  status: 'OK' | 'PERMISSION_ERROR' | 'ERROR';
  connected: boolean;
  database: 'supabase' | 'sqlite' | 'offline';
  databaseLabel: string;
  latencyMs: number | null;
  rlsStatus: 'ok' | 'denied' | 'unknown';
  totalCloudRecords: number;
  tableCounts: Record<string, number>;
  timestamp: string;
  error?: string;
}

export async function checkSupabaseDirectHealth(): Promise<CloudHealthResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      status: 'ERROR',
      connected: false,
      database: 'offline',
      databaseLabel: 'Supabase Direct غير مُعد',
      latencyMs: null,
      rlsStatus: 'unknown',
      totalCloudRecords: 0,
      tableCounts: {},
      timestamp: new Date().toISOString(),
      error: 'متغيرات VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY غير مضبوطة'
    };
  }

  const start = performance.now();
  const tableCounts: Record<string, number> = {};
  let totalCloudRecords = 0;

  try {
    const checkTables = ['products', 'customers', 'suppliers', 'quotations', 'sales_invoices', 'purchase_invoices', 'accounts', 'journal_entries'];
    const results = await Promise.all(
      checkTables.map(async (tbl) => {
        const { count, error } = await client
          .from(tbl)
          .select('*', { count: 'exact', head: true });
        return { tbl, count, error };
      })
    );

    for (const { tbl, count, error } of results) {
      if (error) {
        const isPerm = error.code === '42501' || /permission|policy|rls|jwt|unauthorized/i.test(error.message || '');
        return {
          status: isPerm ? 'PERMISSION_ERROR' : 'ERROR',
          connected: false,
          database: 'supabase',
          databaseLabel: 'Supabase Cloud (Direct)',
          latencyMs: Math.round(performance.now() - start),
          rlsStatus: isPerm ? 'denied' : 'unknown',
          totalCloudRecords: 0,
          tableCounts: {},
          timestamp: new Date().toISOString(),
          error: `${tbl}: ${error.message}`
        };
      }
      const c = count || 0;
      tableCounts[tbl] = c;
      totalCloudRecords += c;
    }

    return {
      status: 'OK',
      connected: true,
      database: 'supabase',
      databaseLabel: 'Supabase Cloud (Direct)',
      latencyMs: Math.round(performance.now() - start),
      rlsStatus: 'ok',
      totalCloudRecords,
      tableCounts,
      timestamp: new Date().toISOString()
    };
  } catch (err: any) {
    return {
      status: 'ERROR',
      connected: false,
      database: 'supabase',
      databaseLabel: 'Supabase Cloud (Direct)',
      latencyMs: Math.round(performance.now() - start),
      rlsStatus: 'unknown',
      totalCloudRecords: 0,
      tableCounts: {},
      timestamp: new Date().toISOString(),
      error: err?.message || 'فشل الاتصال بـ Supabase'
    };
  }
}

export function subscribeToSupabaseRealtime(onChange: (payload: any) => void): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};

  const channel: RealtimeChannel = client
    .channel('erp-public-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public' },
      (payload) => {
        onChange(payload);
      }
    )
    .subscribe();

  return () => {
    try {
      client.removeChannel(channel);
    } catch {}
  };
}
