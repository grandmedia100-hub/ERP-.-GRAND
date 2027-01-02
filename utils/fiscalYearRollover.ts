import type {
  Account,
  BillOfMaterials,
  Customer,
  CustomerPayment,
  Product,
  PurchaseInvoice,
  SalesInvoice,
  Supplier,
  SupplierPayment,
  Warehouse,
} from '../types.ts';
import apiService from '../services/api.ts';
import { getActiveCompanyInfo, saveBranchCompanyInfo } from './companyInfoHelper.ts';

export interface FiscalYearRolloverParams {
  sourceBranchId: string;
  newBranchName: string;
  balanceMode: 'manual_zero' | 'carry_over';
  lockSourceYearDate?: string;
  customers: Customer[];
  suppliers: Supplier[];
  products: Product[];
  accounts: Account[];
  warehouses: Warehouse[];
  billsOfMaterials: BillOfMaterials[];
  salesInvoices: SalesInvoice[];
  purchaseInvoices: PurchaseInvoice[];
  customerPayments: CustomerPayment[];
  supplierPayments: SupplierPayment[];
}

export interface FiscalYearRolloverResult {
  newBranchId: string;
  newBranchName: string;
  counts: {
    customers: number;
    suppliers: number;
    products: number;
    accounts: number;
    warehouses: number;
    boms: number;
  };
}

function calcCustomerClosingBalance(
  customer: Customer,
  salesInvoices: SalesInvoice[],
  customerPayments: CustomerPayment[]
): number {
  let bal = Number(customer.openingBalance) || 0;
  for (const inv of salesInvoices) {
    if (inv.status === 'voided' || inv.customerId !== customer.id) continue;
    if (inv.invoiceType === 'return') bal -= Number(inv.total) || 0;
    else if (inv.paymentMethod !== 'نقدي') bal += Number(inv.total) || 0;
  }
  for (const pay of customerPayments) {
    if (pay.status === 'voided' || pay.customerId !== customer.id) continue;
    bal -= Number(pay.amount) || 0;
  }
  return Math.round((bal + Number.EPSILON) * 100) / 100;
}

function calcSupplierClosingBalance(
  supplier: Supplier,
  purchaseInvoices: PurchaseInvoice[],
  supplierPayments: SupplierPayment[]
): number {
  let bal = Number(supplier.openingBalance) || 0;
  for (const inv of purchaseInvoices) {
    if (inv.status === 'voided' || inv.supplierId !== supplier.id) continue;
    if (inv.invoiceType === 'return') bal -= Number(inv.total) || 0;
    else if (inv.paymentMethod !== 'نقدي') bal += Number(inv.total) || 0;
  }
  for (const pay of supplierPayments) {
    if (pay.status === 'voided' || pay.supplierId !== supplier.id) continue;
    bal -= Number(pay.amount) || 0;
  }
  return Math.round((bal + Number.EPSILON) * 100) / 100;
}

/**
 * Creates a brand-new Fiscal Year branch/ledger by cloning master data
 * (customers, suppliers, products, warehouses, BOMs, chart of accounts, company info)
 * with fresh unique IDs so 2026 records and Supabase rows remain 100% untouched.
 */
export async function createNewFiscalYearBranch(
  params: FiscalYearRolloverParams
): Promise<FiscalYearRolloverResult> {
  const suffix = `fy_${Date.now().toString(36)}`;
  const newBranchId = `fy_${Date.now()}`;
  const mapId = (oldId?: string) => (oldId ? `${suffix}_${oldId}` : undefined);

  // 1. Warehouses
  const whIdMap = new Map<string, string>();
  const clonedWarehouses: Warehouse[] = (params.warehouses || []).map((w) => {
    const nid = mapId(w.id)!;
    whIdMap.set(w.id, nid);
    return { ...w, id: nid };
  });

  // 2. Customers
  const custIdMap = new Map<string, string>();
  const clonedCustomers: any[] = (params.customers || []).map((c) => {
    const nid = mapId(c.id)!;
    custIdMap.set(c.id, nid);
    const openBal =
      params.balanceMode === 'carry_over'
        ? calcCustomerClosingBalance(c, params.salesInvoices, params.customerPayments)
        : 0;
    return {
      ...c,
      id: nid,
      openingBalance: openBal,
      branchId: newBranchId,
    };
  });

  // 3. Suppliers
  const clonedSuppliers: any[] = (params.suppliers || []).map((s) => {
    const nid = mapId(s.id)!;
    const openBal =
      params.balanceMode === 'carry_over'
        ? calcSupplierClosingBalance(s, params.purchaseInvoices, params.supplierPayments)
        : 0;
    return {
      ...s,
      id: nid,
      openingBalance: openBal,
      branchId: newBranchId,
    };
  });

  // 4. Products
  const prodIdMap = new Map<string, string>();
  const clonedProducts: any[] = (params.products || []).map((p) => {
    const nid = mapId(p.id)!;
    prodIdMap.set(p.id, nid);
    return {
      ...p,
      id: nid,
      warehouseId: p.warehouseId ? whIdMap.get(p.warehouseId) || p.warehouseId : '',
      customerId: p.customerId ? custIdMap.get(p.customerId) || p.customerId : undefined,
      quantity: params.balanceMode === 'carry_over' ? Number(p.quantity) || 0 : 0,
      branchId: newBranchId,
    };
  });

  // 5. Chart of Accounts (keep exact code & hierarchy, remap IDs + parentId + linkedWarehouseId)
  const accIdMap = new Map<string, string>();
  (params.accounts || []).forEach((a) => {
    accIdMap.set(a.id, mapId(a.id)!);
  });
  const clonedAccounts: any[] = (params.accounts || []).map((a) => ({
    ...a,
    id: accIdMap.get(a.id)!,
    parentId: a.parentId ? accIdMap.get(a.parentId) || null : null,
    linkedWarehouseId: a.linkedWarehouseId
      ? whIdMap.get(a.linkedWarehouseId) || a.linkedWarehouseId
      : undefined,
    branchId: newBranchId,
  }));

  // 6. Bills of Materials (BOMs)
  const clonedBOMs: BillOfMaterials[] = (params.billsOfMaterials || []).map((b) => ({
    ...b,
    id: mapId(b.id)!,
    outputProductId: prodIdMap.get(b.outputProductId) || b.outputProductId,
    items: (b.items || []).map((it) => ({
      ...it,
      productId: prodIdMap.get(it.productId) || it.productId,
    })),
  }));

  // 7. Save to localStorage for the new branch
  const setLocal = (key: string, val: unknown) => {
    try {
      window.localStorage.setItem(`${newBranchId}_${key}`, JSON.stringify(val));
    } catch {}
  };
  const setKvLocal = (key: string, val: unknown) => {
    try {
      window.localStorage.setItem(`kv_${newBranchId}_${key}`, JSON.stringify(val));
    } catch {}
  };

  setLocal('customers', clonedCustomers);
  setLocal('suppliers', clonedSuppliers);
  setLocal('products', clonedProducts);
  setLocal('accounts', clonedAccounts);
  setLocal('salesInvoices', []);
  setLocal('purchaseInvoices', []);
  setLocal('customerPayments', []);
  setLocal('supplierPayments', []);
  setLocal('journalEntries', []);
  setLocal('treasuryTransfers', []);
  setLocal('quotations', []);
  setLocal('partners', []);
  setLocal('partnerTransactions', []);
  setLocal('expenses', []);

  setKvLocal('warehouses', clonedWarehouses);
  setKvLocal('billsOfMaterials', clonedBOMs);
  setKvLocal('stockTransactions', []);
  setKvLocal('productionOrders', []);
  setKvLocal('productionPlans', []);
  setKvLocal('deliveryNotes', []);
  setKvLocal('purchaseRequests', []);
  setKvLocal('purchaseOrders', []);
  setKvLocal('printingJobOrders', []);

  // Copy CompanyInfo (name, logo, phone, address, printSettings) without lock date
  const srcCompany = getActiveCompanyInfo(params.sourceBranchId);
  saveBranchCompanyInfo(
    newBranchId,
    {
      ...srcCompany,
      financialYearLockDate: '',
    },
    true
  );

  // Optionally lock source year to protect historical data
  if (params.lockSourceYearDate) {
    saveBranchCompanyInfo(
      params.sourceBranchId,
      {
        ...srcCompany,
        financialYearLockDate: params.lockSourceYearDate,
      },
      true
    );
  }

  // 8. Sync cloned master data to Supabase in background-safe batches
  const pushRecords = async (table: string, rows: any[]) => {
    for (const row of rows) {
      await apiService.upsertRecordSafe(table, row);
    }
  };

  await Promise.all([
    pushRecords('customers', clonedCustomers),
    pushRecords('suppliers', clonedSuppliers),
    pushRecords('products', clonedProducts),
    pushRecords('accounts', clonedAccounts),
    apiService.upsertKvSafe(`${newBranchId}_warehouses`, clonedWarehouses),
    apiService.upsertKvSafe(`${newBranchId}_billsOfMaterials`, clonedBOMs),
  ]);

  return {
    newBranchId,
    newBranchName: params.newBranchName,
    counts: {
      customers: clonedCustomers.length,
      suppliers: clonedSuppliers.length,
      products: clonedProducts.length,
      accounts: clonedAccounts.length,
      warehouses: clonedWarehouses.length,
      boms: clonedBOMs.length,
    },
  };
}
