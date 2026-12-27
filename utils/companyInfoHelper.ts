import type { CompanyInfo, Product, Warehouse } from '../types.ts';
import apiService from '../services/api.ts';

export function getActiveBranchId(): string {
  try {
    const raw = localStorage.getItem('currentBranchId');
    if (!raw) return 'main';
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === 'string' && parsed.trim() ? parsed.trim() : 'main';
    } catch {
      return raw.trim() || 'main';
    }
  } catch {
    return 'main';
  }
}

export function getBranchCompanyInfoStorageKey(branchId?: string): string {
  const bid = (branchId || getActiveBranchId()).trim() || 'main';
  return `companyInfo_${bid}`;
}

export function getBranchCompanyInfoKvKey(branchId?: string): string {
  const bid = (branchId || getActiveBranchId()).trim() || 'main';
  return bid === 'main' ? 'companyInfo' : `${bid}_companyInfo`;
}

/**
 * Ensures legacy single-key `companyInfo` is preserved under `companyInfo_main`
 * before switching branches mirrors another branch into `companyInfo`.
 */
export function ensureMainCompanyInfoMigrated(): void {
  try {
    if (!localStorage.getItem('companyInfo_main')) {
      const legacy = localStorage.getItem('companyInfo');
      if (legacy) {
        localStorage.setItem('companyInfo_main', legacy);
      }
    }
  } catch {}
}

export function getActiveCompanyInfo(branchId?: string, fallbackBranchName?: string): CompanyInfo {
  ensureMainCompanyInfoMigrated();
  const bid = (branchId || getActiveBranchId()).trim() || 'main';
  const key = getBranchCompanyInfoStorageKey(bid);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
    if (bid === 'main') {
      const legacy = localStorage.getItem('companyInfo');
      if (legacy) return JSON.parse(legacy);
    }
  } catch {}
  return {
    name: fallbackBranchName || (bid === 'main' ? 'Company' : fallbackBranchName || 'فرع'),
    address: '',
    phone: '',
    logo: '',
  };
}

/**
 * Mirrors the active branch's CompanyInfo into `localStorage['companyInfo']`
 * so all printables, invoices, quotations, and reports immediately use
 * the selected branch's logo, name, address, and phone.
 */
export function syncActiveCompanyInfoMirror(branchId?: string, fallbackBranchName?: string): CompanyInfo {
  ensureMainCompanyInfoMigrated();
  const bid = (branchId || getActiveBranchId()).trim() || 'main';
  const info = getActiveCompanyInfo(bid, fallbackBranchName);
  try {
    localStorage.setItem('companyInfo', JSON.stringify(info));
  } catch {}
  return info;
}

export function saveBranchCompanyInfo(branchId: string, info: CompanyInfo, syncToCloud = true): void {
  ensureMainCompanyInfoMigrated();
  const bid = (branchId || 'main').trim() || 'main';
  const key = getBranchCompanyInfoStorageKey(bid);
  const serialized = JSON.stringify(info);
  try {
    localStorage.setItem(key, serialized);
    if (bid === getActiveBranchId()) {
      localStorage.setItem('companyInfo', serialized);
    }
    window.dispatchEvent(new CustomEvent('erp:company-info-updated', { detail: { branchId: bid } }));
  } catch {}

  if (syncToCloud) {
    const kvKey = getBranchCompanyInfoKvKey(bid);
    apiService.request('/api/kv/' + kvKey, {
      method: 'POST',
      body: serialized,
    }).catch((err) => {
      console.warn('Failed to sync branch companyInfo to cloud:', err?.message || err);
    });
  }
}

export function getActiveBranchWarehouses(products: Product[] = []): Array<{ id: string; name: string }> {
  const bid = getActiveBranchId();
  const kvStorageKey = bid === 'main' ? 'kv_warehouses' : `kv_${bid}_warehouses`;
  const map = new Map<string, string>();
  try {
    const raw = localStorage.getItem(kvStorageKey);
    if (raw) {
      const parsed: Warehouse[] = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((w) => {
          if (w?.id && w?.name) map.set(w.id, w.name);
        });
      }
    }
  } catch {}
  products.forEach((p) => {
    if (p?.warehouseId && !map.has(p.warehouseId)) {
      map.set(p.warehouseId, p.warehouseName || p.warehouseId);
    }
  });
  return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
}

export function filterProductsByWarehouse(
  products: Product[],
  warehouseId: string,
  warehouses: Array<{ id: string; name: string }> = []
): Product[] {
  if (!warehouseId) return products;
  const selWh = warehouses.find((w) => w.id === warehouseId);
  return products.filter((p) => {
    if (p.warehouseId && p.warehouseId === warehouseId) return true;
    if (selWh && p.warehouseName && p.warehouseName === selWh.name) return true;
    return false;
  });
}
