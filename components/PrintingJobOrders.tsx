import React, { useState, useMemo } from 'react';
import type {
  PrintingJobOrder, JobOperationItem, PrintingOperationId, PrintingOperationDefinition,
  ConsolidatedVendorInvoice, ConsolidatedVendorInvoiceLine, Customer, Supplier, Account,
  JournalEntry, ModulePostingSettings, Permission, SalesInvoice, PurchaseInvoice,
  OperationBillingStatus, CartonBoxSpecs, Product, StockTransaction, ToolingAsset, CustomerPaperTransaction
} from '../types.ts';
import { showNotification } from '../services/notificationService.ts';
import { generateNextSequence } from '../utils/sequenceManager.ts';
import ToolingRegistryTab from './ToolingRegistryTab.tsx';
import CustomerPaperTab from './CustomerPaperTab.tsx';

// ==================== 21 Standard Printing & Carton Operations Catalog ====================
export const STANDARD_PRINTING_OPERATIONS: PrintingOperationDefinition[] = [
  { id: 'paper_supply', name: 'توريد ورق خام / بكر وشيتات', category: 'prepress', icon: '📜', defaultUnit: 'طن / رزمة / كجم', defaultExecutionType: 'external' },
  { id: 'paper_cutting', name: 'قص ورق', category: 'prepress', icon: '✂️', defaultUnit: 'رزمة / فرخ', defaultExecutionType: 'internal' },
  { id: 'ctp_plates', name: 'ذنكات (CTP)', category: 'prepress', icon: '💿', defaultUnit: 'عدد زنكات', defaultExecutionType: 'external' },
  { id: 'laser_die', name: 'فورمة تكسير', category: 'prepress', icon: '📐', defaultUnit: 'فورمة', defaultExecutionType: 'external' },
  { id: 'printing', name: 'طباعة (سحب)', category: 'press', icon: '🖨️', defaultUnit: 'سحبة / ضربة', defaultExecutionType: 'internal' },
  { id: 'lamination', name: 'سلوفان (مط/لامع)', category: 'coating', icon: '✨', defaultUnit: 'فرخ / متر', defaultExecutionType: 'external' },
  { id: 'spot_uv', name: 'سبوت UV', category: 'coating', icon: '💧', defaultUnit: 'فرخ', defaultExecutionType: 'internal' },
  { id: 'flood_uv', name: 'UV كامل (ورنيش)', category: 'coating', icon: '☀️', defaultUnit: 'فرخ', defaultExecutionType: 'internal' },
  { id: 'pvc_window', name: 'شباك PVC شفاف', category: 'converting', icon: '🪟', defaultUnit: 'علبة', defaultExecutionType: 'internal' },
  { id: 'gold_metalized', name: 'متلايز ذهبي', category: 'press', icon: '🌟', defaultUnit: 'فرخ', defaultExecutionType: 'internal' },
  { id: 'silver_metalized', name: 'متلايز فضي', category: 'press', icon: '🪙', defaultUnit: 'فرخ', defaultExecutionType: 'internal' },
  { id: 'hot_foil', name: 'بصمة (Hot Foil)', category: 'coating', icon: '🏷️', defaultUnit: 'ضربة', defaultExecutionType: 'internal' },
  { id: 'embossing', name: 'كوفراج (بارز/غائر)', category: 'coating', icon: '🖼️', defaultUnit: 'ضربة', defaultExecutionType: 'internal' },
  { id: 'corrugated_flute', name: 'شيتات كرتون مضلع سينجل فيس', category: 'converting', icon: '📦', defaultUnit: 'لوح / شيت', defaultExecutionType: 'external' },
  { id: 'flute_lamination', name: 'كستوة / لصف / تبطين (Lamination)', category: 'converting', icon: '🥞', defaultUnit: 'فرخ', defaultExecutionType: 'internal' },
  { id: 'die_cutting', name: 'تكسير وريجة', category: 'converting', icon: '⚙️', defaultUnit: 'فرخ', defaultExecutionType: 'internal' },
  { id: 'gluing', name: 'لزق وتجميع', category: 'converting', icon: '🧴', defaultUnit: 'علبة', defaultExecutionType: 'internal' },
  { id: 'staple_binding', name: 'دبوس (تجليد)', category: 'binding', icon: '📎', defaultUnit: 'نسخة', defaultExecutionType: 'internal' },
  { id: 'spiral_binding', name: 'سلك لولبي', category: 'binding', icon: '🌀', defaultUnit: 'نسخة', defaultExecutionType: 'internal' },
  { id: 'packaging', name: 'تغليف وشرنكة', category: 'logistics', icon: '📦', defaultUnit: 'طرد', defaultExecutionType: 'internal' },
  { id: 'shipping', name: 'شحن ونقل', category: 'logistics', icon: '🚚', defaultUnit: 'نقلة', defaultExecutionType: 'internal' },
];

export const OPERATIONS_STORAGE_KEY = 'mediahive_printing_operations_v2';

export const getInitialPrintingOperations = (): PrintingOperationDefinition[] => {
  try {
    const saved = localStorage.getItem(OPERATIONS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return STANDARD_PRINTING_OPERATIONS;
};

export const OP_CATEGORIES: { id: string; label: string; badgeColor: string }[] = [
  { id: 'prepress', label: 'ما قبل الطباعة', badgeColor: 'bg-purple-100 text-purple-800 border-purple-200' },
  { id: 'press', label: 'طباعة وسحب', badgeColor: 'bg-blue-100 text-blue-800 border-blue-200' },
  { id: 'coating', label: 'تشطيب وسلوفان', badgeColor: 'bg-amber-100 text-amber-800 border-amber-200' },
  { id: 'converting', label: 'تشكيل وتجميع كرتون', badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { id: 'binding', label: 'تجليد وتثبيت', badgeColor: 'bg-rose-100 text-rose-800 border-rose-200' },
  { id: 'logistics', label: 'شحن وتغليف', badgeColor: 'bg-slate-100 text-slate-800 border-slate-200' },
  { id: 'custom', label: 'مراحل مخصصة', badgeColor: 'bg-teal-100 text-teal-800 border-teal-200' }
];

export const QUICK_EMOJIS = ['📜', '✂️', '💿', '📐', '🖨️', '✨', '💧', '☀️', '🪟', '🌟', '🪙', '🏷️', '🖼️', '📦', '🥞', '⚙️', '🧴', '📎', '🌀', '🚚', '🎨', '🔧', '🖌️', '📏', '📌', '🏷️'];

export const PRINTING_TEMPLATES: { name: string; icon: string; desc: string; operations: PrintingOperationId[] }[] = [
  {
    name: 'علب كرتون مضلع مبطن أوفست (Litho-Laminated)',
    icon: '📦',
    desc: 'توريد ورق + زنكات + طباعة + سلوفان + شيتات سينجل فيس + كستوة/تبطين + فورمة + تكسير + لزق وتقفيل + تغليف',
    operations: ['paper_supply', 'paper_cutting', 'ctp_plates', 'printing', 'lamination', 'corrugated_flute', 'flute_lamination', 'laser_die', 'die_cutting', 'gluing', 'packaging', 'shipping']
  },
  {
    name: 'علب كرتون وتغليف فاخر (دوبلكس مصمت)',
    icon: '🎁',
    desc: 'توريد ورق + زنكات + فورمة + طباعة + متلايز + سلوفان + سبوت UV + بصمة + كوفراج + تكسير + شباك + لزق + تغليف',
    operations: ['paper_supply', 'paper_cutting', 'ctp_plates', 'laser_die', 'printing', 'gold_metalized', 'lamination', 'spot_uv', 'hot_foil', 'embossing', 'die_cutting', 'pvc_window', 'gluing', 'packaging', 'shipping']
  },
  {
    name: 'بروشور وفلاير تجاري',
    icon: '📄',
    desc: 'توريد ورق + قص + زنكات + طباعة + سلوفان + تكسير وريجة + تغليف + شحن',
    operations: ['paper_supply', 'paper_cutting', 'ctp_plates', 'printing', 'lamination', 'die_cutting', 'packaging', 'shipping']
  },
  {
    name: 'كتالوج / مجلة / مفكرة',
    icon: '📖',
    desc: 'قص ورق + زنكات + طباعة + سلوفان + دبوس أو سلك لولبي + تغليف',
    operations: ['paper_cutting', 'ctp_plates', 'printing', 'lamination', 'staple_binding', 'spiral_binding', 'packaging', 'shipping']
  },
  {
    name: 'استيكر وملصقات مخصصة',
    icon: '🏷️',
    desc: 'قص ورق + زنكات + طباعة + سلوفان + تكسير + تغليف',
    operations: ['paper_cutting', 'ctp_plates', 'printing', 'lamination', 'die_cutting', 'packaging']
  }
];

interface PrintingJobOrdersProps {
  jobOrders: PrintingJobOrder[];
  setJobOrders: React.Dispatch<React.SetStateAction<PrintingJobOrder[]>>;
  products?: Product[];
  setProducts?: React.Dispatch<React.SetStateAction<Product[]>>;
  stockTransactions?: StockTransaction[];
  setStockTransactions?: React.Dispatch<React.SetStateAction<StockTransaction[]>>;
  consolidatedInvoices: ConsolidatedVendorInvoice[];
  setConsolidatedInvoices: React.Dispatch<React.SetStateAction<ConsolidatedVendorInvoice[]>>;
  salesInvoices?: SalesInvoice[];
  setSalesInvoices?: React.Dispatch<React.SetStateAction<SalesInvoice[]>>;
  purchaseInvoices?: PurchaseInvoice[];
  setPurchaseInvoices?: React.Dispatch<React.SetStateAction<PurchaseInvoice[]>>;
  deleteJournalEntryByReference?: (refId: string) => void;
  journalEntries?: JournalEntry[];
  setJournalEntries?: React.Dispatch<React.SetStateAction<JournalEntry[]>>;
  customers: Customer[];
  suppliers: Supplier[];
  accounts: Account[];
  currentUser?: any;
  createJournalEntry: (params: { description: string; lines: any[]; referenceType?: any; referenceId?: string; date?: string; branchId?: string }) => string;
  logAction: (action: string) => void;
  postingSettings?: ModulePostingSettings;
  currentBranchId?: string;
  toolingAssets?: ToolingAsset[];
  setToolingAssets?: React.Dispatch<React.SetStateAction<ToolingAsset[]>>;
  customerPaperTransactions?: CustomerPaperTransaction[];
  setCustomerPaperTransactions?: React.Dispatch<React.SetStateAction<CustomerPaperTransaction[]>>;
  onNavigate?: (page: string) => void;
}

// ==================== Customer Product Recipes & Presets (سوابق وقوالب منتجات العميل) ====================
export interface CustomerProductPreset {
  id: string;
  source: 'order' | 'product';
  productTitle: string;
  productCategory?: string;
  unit?: string;
  quantity?: number;
  unitPrice?: number;
  clientSalePrice?: number;
  paperSheetLength?: number;
  paperSheetWidth?: number;
  paperGrammage?: number;
  paperSheetsCount?: number;
  paperPricePerTon?: number;
  selectedOps: PrintingOperationId[];
  prepressDetails?: PrintingJobPrepressDetails;
  cartonSpecs?: CartonBoxSpecs;
  notes?: string;
  lastUsedDate?: string;
  orderCode?: string;
}

const PrintingJobOrders: React.FC<PrintingJobOrdersProps> = ({
  jobOrders = [],
  setJobOrders,
  products = [],
  setProducts,
  stockTransactions = [],
  setStockTransactions,
  consolidatedInvoices = [],
  setConsolidatedInvoices,
  salesInvoices = [],
  setSalesInvoices,
  purchaseInvoices = [],
  setPurchaseInvoices,
  deleteJournalEntryByReference,
  journalEntries = [],
  setJournalEntries,
  customers = [],
  suppliers = [],
  accounts = [],
  currentUser,
  createJournalEntry,
  logAction,
  postingSettings,
  currentBranchId = 'main',
  toolingAssets = [],
  setToolingAssets,
  customerPaperTransactions = [],
  setCustomerPaperTransactions,
  onNavigate
}) => {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'orders' | 'consolidated' | 'kiosk' | 'tooling' | 'customerPaper'>('orders');

  // Shop Floor Kiosk State (صالة الإنتاج والماكينات)
  const [kioskStation, setKioskStation] = useState<PrintingOperationId>('paper_cutting');
  const [kioskConfirmModal, setKioskConfirmModal] = useState<{
    orderId: string;
    opIndex: number;
    orderCode: string;
    opName: string;
    targetQty: number;
    goodQty: number;
    scrapQty: number;
    notes: string;
  } | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<PrintingJobOrder | null>(null);
  const [viewingJob, setViewingJob] = useState<PrintingJobOrder | null>(null);
  const [isConsolidatedModalOpen, setIsConsolidatedModalOpen] = useState(false);

  // Operations Catalog Customization & Settings State (إدارة وتخصيص مراحل التشغيل)
  const [operationsCatalog, setOperationsCatalog] = useState<PrintingOperationDefinition[]>(getInitialPrintingOperations);
  const [isManageOperationsModalOpen, setIsManageOperationsModalOpen] = useState(false);
  const [opModalMode, setOpModalMode] = useState<'list' | 'add' | 'edit'>('list');
  const [opSearchQuery, setOpSearchQuery] = useState('');
  const [opCategoryFilter, setOpCategoryFilter] = useState('all');
  const [opFormData, setOpFormData] = useState<PrintingOperationDefinition>({
    id: '',
    name: '',
    category: 'converting',
    icon: '⚙️',
    defaultUnit: 'عدد',
    defaultExecutionType: 'internal'
  });

  // Material / Stage Physical Delivery Modal (تسجيل استلام الخامات أو المصنعيات المنفذة)
  const [receiveDeliveryModal, setReceiveDeliveryModal] = useState<{
    orderId: string;
    opIndex: number;
    orderCode: string;
    opName: string;
    supplierName: string;
    unit: string;
    isPaper: boolean;
    estimatedQty: number;
    actualQuantity: number;
    deliveryNoteNumber: string;
    notes: string;
  } | null>(null);

  // Supplier Invoice Reconciliation & Posting Modal (مطابقة واعتماد فاتورة المورد الرسمية)
  const [reconcileSupplierModal, setReconcileSupplierModal] = useState<{
    orderId: string;
    opIndex: number;
    orderCode: string;
    customerName: string;
    opName: string;
    supplierId: string;
    supplierName: string;
    unit: string;
    isPaper: boolean;
    // Estimated
    estimatedQty: number;
    estimatedRate: number;
    estimatedCost: number;
    // Received
    receivedQty: number;
    deliveryNoteNumber: string;
    // Actual Supplier Invoice inputs
    supplierInvoiceNumber: string;
    actualQuantity: number;
    actualRate: number;
    actualCost: number;
    invoiceDate: string;
    paymentMethod: 'نقدي' | 'اجل';
    notes: string;
  } | null>(null);

  // Smart Paper Weight & Cost Calculator Modal (الحساب التلقائي الذكي لوزن وتكلفة الورق)
  const [paperCalcModal, setPaperCalcModal] = useState<{
    orderId?: string;
    opIndex?: number;
    sheetLength: number; // سم
    sheetWidth: number;  // سم
    grammage: number;    // جم/م2
    sheetsCount: number; // عدد الأفرخ
    pricePerTon?: number; // سعر الطن التقديري ج.م
  } | null>(null);

  // Final Delivery & Sales Invoice Confirmation Modal (تسجيل الكمية النهائية المسلمة وإصدار الفاتورة)
  const [deliverModal, setDeliverModal] = useState<{
    order: PrintingJobOrder;
    deliveredQuantity: number;
    deliveryNoteNumber: string;
    notes: string;
    moldType: 'new' | 'existing';
    moldPrice: number;
    platesType: 'new' | 'existing';
    platesPrice: number;
    designFee: number;
    shippingFee: number;
    otherFees: number;
  } | null>(null);

  // Job Order Stage Cost Breakdown & 1-Page A4 Printable Audit Sheet (كشف تحليل وتفصيل تكلفة مراحل أمر الشغل)
  const [costBreakdownOrder, setCostBreakdownOrder] = useState<PrintingJobOrder | null>(null);

  

  // Permission helper
  const hasPerm = (perm: Permission) => {
    if (!currentUser) return false;
    if (currentUser.role === 'admin' || currentUser.role === 'developer') return true;
    return currentUser.permissions ? currentUser.permissions.includes(perm) : false;
  };

  // Helper: Get Accounts
  const wipAccountId = postingSettings?.mfgWipAccountId || '110402'; // WIP
  const wipAccountName = accounts.find(a => a.id === wipAccountId)?.name || 'إنتاج تحت التشغيل (مطبوعات WIP)';
  const payablesAccountId = postingSettings?.purchasePayablesAccountId || '2101'; // Suppliers
  const cogsAccountId = postingSettings?.salesCogsAccountId || '5101'; // COGS
  const cogsAccountName = accounts.find(a => a.id === cogsAccountId)?.name || 'تكلفة بضاعة مباعة (مطبوعات)';
  const revenueAccountId = postingSettings?.salesRevenueAccountId || '4101'; // Sales Revenue
  const revenueAccountName = accounts.find(a => a.id === revenueAccountId)?.name || 'إيرادات مبيعات المطبوعات';
  const receivablesAccountId = postingSettings?.salesReceivablesAccountId || '1103'; // Customers

  // ==================== KPI Calculations ====================
  const kpis = useMemo(() => {
    const totalOrders = jobOrders.length;
    const inProgress = jobOrders.filter(o => o.status === 'in_progress').length;
    const delivered = jobOrders.filter(o => o.status === 'delivered' || o.status === 'completed').length;
    const totalRevenue = jobOrders.reduce((sum, o) => sum + (Number(o.clientSalePrice) || 0), 0);
    const totalCost = jobOrders.reduce((sum, o) => sum + (Number(o.totalActualCost) || 0), 0);
    const totalProfit = totalRevenue - totalCost;
    const marginPercent = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

    return { totalOrders, inProgress, delivered, totalRevenue, totalCost, totalProfit, marginPercent };
  }, [jobOrders]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return jobOrders.filter(order => {
      const q = searchQuery.toLowerCase();
      const matchQuery = !q ||
        order.code.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.productTitle.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || order.status === statusFilter;
      const matchCustomer = customerFilter === 'all' || order.customerId === customerFilter;
      return matchQuery && matchStatus && matchCustomer;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [jobOrders, searchQuery, statusFilter, customerFilter]);

  // ==================== Order Creation & Duplicate (Feature 4) ====================
  const [formData, setFormData] = useState<{
    customerId: string;
    productTitle: string;
    productCategory: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    clientSalePrice: number;
    deliveryDate: string;
    notes: string;
    selectedOps: PrintingOperationId[];
    paperOwnership: 'company' | 'customer';
    paperSheetLength?: number;
    paperSheetWidth?: number;
    paperGrammage?: number;
    paperSheetsCount?: number;
    paperPricePerTon?: number;
    // Pre-press & Client Preparations
    moldType: 'new' | 'existing';
    moldPrice: number;
    moldAssetId: string;
    moldRackLocation: string;
    moldAmortizationRuns: number;
    platesType: 'new' | 'existing';
    platesPrice: number;
    platesAssetId: string;
    platesRackLocation: string;
    platesAmortizationRuns: number;
    designFee: number;
    shippingFee: number;
    otherFees: number;
    otherFeesDescription: string;
    saveAsCustomerPreset: boolean;
  }>({
    customerId: '',
    productTitle: '',
    productCategory: 'علب وتغليف كرتون',
    quantity: 0,
    unit: 'علبة',
    unitPrice: 0,
    clientSalePrice: 0,
    deliveryDate: '',
    notes: '',
    selectedOps: [],
    paperOwnership: 'company',
    paperSheetLength: 0,
    paperSheetWidth: 0,
    paperGrammage: 0,
    paperSheetsCount: 0,
    paperPricePerTon: 0,
    moldType: 'existing',
    moldPrice: 0,
    moldAssetId: '',
    moldRackLocation: '',
    moldAmortizationRuns: 1,
    platesType: 'existing',
    platesPrice: 0,
    platesAssetId: '',
    platesRackLocation: '',
    platesAmortizationRuns: 1,
    designFee: 0,
    shippingFee: 0,
    otherFees: 0,
    otherFeesDescription: '',
    saveAsCustomerPreset: true
  });

  // Unique Product Presets for selected customer (from orders history & coded products)
  const customerProductPresets = useMemo(() => {
    if (!formData.customerId) return [];

    const presetsMap = new Map<string, CustomerProductPreset>();

    // 1. Scan historical Job Orders for this customer
    jobOrders
      .filter(o => o.customerId === formData.customerId && o.productTitle)
      .sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime())
      .forEach(o => {
        const key = o.productTitle.trim().toLowerCase();
        if (!presetsMap.has(key)) {
          const paperOp = o.operations.find(op => op.operationId === 'paper_supply' || op.name.includes('ورق'));
          presetsMap.set(key, {
            id: `ord-${o.id}`,
            source: 'order',
            productTitle: o.productTitle,
            productCategory: o.productCategory,
            unit: o.unit,
            quantity: Number(o.quantity) || 0,
            unitPrice: o.unitPrice || (o.quantity > 0 ? o.clientSalePrice / o.quantity : undefined),
            clientSalePrice: o.clientSalePrice,
            paperSheetLength: paperOp?.paperSheetLength || o.paperSpecs?.sheetLength || 0,
            paperSheetWidth: paperOp?.paperSheetWidth || o.paperSpecs?.sheetWidth || 0,
            paperGrammage: paperOp?.paperGrammage || o.paperSpecs?.grammage || 0,
            paperSheetsCount: paperOp?.paperSheetsCount || o.paperSpecs?.sheetsCount || 0,
            paperPricePerTon: paperOp?.estimatedRate || o.paperSpecs?.pricePerTon || 0,
            selectedOps: o.operations.map(op => op.operationId),
            prepressDetails: o.prepressDetails,
            cartonSpecs: o.cartonSpecs,
            notes: o.notes,
            lastUsedDate: o.date,
            orderCode: o.code
          });
        }
      });

    // 2. Scan Products coded for this customer
    (products || [])
      .filter(p => p.customerId === formData.customerId && p.name)
      .forEach(p => {
        const key = p.name.trim().toLowerCase();
        if (!presetsMap.has(key)) {
          presetsMap.set(key, {
            id: `prod-${p.id}`,
            source: 'product',
            productTitle: p.name,
            productCategory: p.category || 'علب وتغليف كرتون',
            unit: p.unit || 'علبة',
            quantity: Number(p.defaultOrderQuantity) || 0,
            unitPrice: p.salePrice || 0,
            clientSalePrice: (p.defaultOrderQuantity && p.salePrice) ? (p.defaultOrderQuantity * p.salePrice) : undefined,
            paperSheetLength: p.paperSpecs?.sheetLength || 0,
            paperSheetWidth: p.paperSpecs?.sheetWidth || 0,
            paperGrammage: p.paperSpecs?.grammage || 0,
            paperSheetsCount: p.paperSpecs?.sheetsCount || 0,
            paperPricePerTon: p.paperSpecs?.pricePerTon || 0,
            selectedOps: (p.operationsTemplate as PrintingOperationId[]) || [],
            prepressDetails: p.prepressDetails,
            lastUsedDate: undefined
          });
        }
      });

    return Array.from(presetsMap.values());
  }, [formData.customerId, jobOrders, products]);

  // Apply selected customer product recipe
  const handleApplyCustomerPreset = (preset: CustomerProductPreset) => {
    const savedQty = Number(preset.quantity) || 0;
    const q = savedQty > 0 ? savedQty : (Number(formData.quantity) || 0);
    const uPrice = Number(preset.unitPrice) || Number(formData.unitPrice) || 0;
    const prep = preset.prepressDetails;
    const moldP = prep?.moldType === 'new' ? (prep.moldPrice || 0) : 0;
    const platP = prep?.platesType === 'new' ? (prep.platesPrice || 0) : 0;
    const desF = prep?.designFee || 0;
    const shipF = prep?.shippingFee || 0;
    const otherF = prep?.otherFees || 0;
    const prepTotal = moldP + platP + desF + shipF + otherF;
    const computedSalePrice = (q > 0 && uPrice > 0)
      ? Math.round(((q * uPrice) + prepTotal) * 100) / 100
      : (preset.clientSalePrice || 0);

    setFormData(prev => ({
      ...prev,
      productTitle: preset.productTitle,
      productCategory: preset.productCategory || prev.productCategory,
      quantity: q,
      unit: preset.unit || prev.unit,
      unitPrice: uPrice,
      clientSalePrice: computedSalePrice > 0 ? computedSalePrice : prev.clientSalePrice,
      paperSheetLength: preset.paperSheetLength || 0,
      paperSheetWidth: preset.paperSheetWidth || 0,
      paperGrammage: preset.paperGrammage || 0,
      paperPricePerTon: preset.paperPricePerTon || 0,
      paperSheetsCount: preset.paperSheetsCount || (q > 0 ? Math.ceil(q / 2) : 0),
      selectedOps: preset.selectedOps && preset.selectedOps.length > 0 ? preset.selectedOps : [],
      moldType: prep?.moldType || 'existing',
      moldPrice: moldP,
      platesType: prep?.platesType || 'existing',
      platesPrice: platP,
      designFee: desF,
      shippingFee: shipF,
      otherFees: otherF,
      otherFeesDescription: prep?.otherFeesDescription || '',
      notes: preset.notes || prev.notes
    }));

    showNotification(`تم استرجاع كامل مواصفات وكمية ومراحل (${preset.productTitle}) بنجاح 🚀`, 'success');
  };

  const handleOpenCreateModal = (orderToEdit?: PrintingJobOrder) => {
    if (orderToEdit) {
      setEditingJob(orderToEdit);
      const computedUnitPrice = orderToEdit.unitPrice || (orderToEdit.quantity > 0 ? (orderToEdit.clientSalePrice / orderToEdit.quantity) : 0);
      const paperOp = orderToEdit.operations.find(o => o.operationId === 'paper_supply' || o.name.includes('ورق'));
      const prep = orderToEdit.prepressDetails;
      setFormData({
        customerId: orderToEdit.customerId,
        productTitle: orderToEdit.productTitle,
        productCategory: orderToEdit.productCategory || 'علب وتغليف كرتون',
        quantity: orderToEdit.quantity,
        unit: orderToEdit.unit,
        unitPrice: Math.round(computedUnitPrice * 1000) / 1000,
        clientSalePrice: orderToEdit.clientSalePrice,
        deliveryDate: orderToEdit.deliveryDate || '',
        notes: orderToEdit.notes || '',
        selectedOps: orderToEdit.operations.map(o => o.operationId),
        paperSheetLength: paperOp?.paperSheetLength || orderToEdit.paperSpecs?.sheetLength || 0,
        paperSheetWidth: paperOp?.paperSheetWidth || orderToEdit.paperSpecs?.sheetWidth || 0,
        paperGrammage: paperOp?.paperGrammage || orderToEdit.paperSpecs?.grammage || 0,
        paperSheetsCount: paperOp?.paperSheetsCount || orderToEdit.paperSpecs?.sheetsCount || 0,
        paperPricePerTon: paperOp?.estimatedRate || orderToEdit.paperSpecs?.pricePerTon || 0,
        moldType: prep?.moldType || 'existing',
        moldPrice: prep?.moldPrice || 0,
        platesType: prep?.platesType || 'existing',
        platesPrice: prep?.platesPrice || 0,
        designFee: prep?.designFee || 0,
        shippingFee: prep?.shippingFee || 0,
        otherFees: prep?.otherFees || 0,
        otherFeesDescription: prep?.otherFeesDescription || '',
        saveAsCustomerPreset: true
      });
    } else {
      setEditingJob(null);
      setFormData({
        customerId: '',
        productTitle: '',
        productCategory: 'علب وتغليف كرتون',
        quantity: 0,
        unit: 'علبة',
        unitPrice: 0,
        clientSalePrice: 0,
        deliveryDate: '',
        notes: '',
        selectedOps: [],
        paperSheetLength: 0,
        paperSheetWidth: 0,
        paperGrammage: 0,
        paperSheetsCount: 0,
        paperPricePerTon: 0,
        moldType: 'existing',
        moldPrice: 0,
        platesType: 'existing',
        platesPrice: 0,
        designFee: 0,
        shippingFee: 0,
        otherFees: 0,
        otherFeesDescription: '',
        saveAsCustomerPreset: true
      });
    }
    setIsCreateModalOpen(true);
  };

  // ==================== Operation Catalog Management Handlers ====================
  const handleOpenAddOperation = () => {
    setOpFormData({
      id: '',
      name: '',
      category: 'converting',
      icon: '⚙️',
      defaultUnit: 'عدد',
      defaultExecutionType: 'internal'
    });
    setOpModalMode('add');
  };

  const handleOpenEditOperation = (op: PrintingOperationDefinition) => {
    setOpFormData({
      id: op.id,
      name: op.name,
      category: op.category || 'custom',
      icon: op.icon || '⚙️',
      defaultUnit: op.defaultUnit || 'عدد',
      defaultExecutionType: op.defaultExecutionType || 'internal',
      isCustom: op.isCustom
    });
    setOpModalMode('edit');
  };

  const handleSaveOperation = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = opFormData.name.trim();
    if (!cleanName) {
      showNotification('يرجى كتابة اسم العملية / المرحلة', 'error');
      return;
    }

    if (opModalMode === 'edit' && opFormData.id) {
      const updated = operationsCatalog.map(op => 
        op.id === opFormData.id ? { ...op, ...opFormData, name: cleanName } : op
      );
      setOperationsCatalog(updated);
      try {
        localStorage.setItem(OPERATIONS_STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      showNotification(`تم حفظ تعديلات مرحلة (${cleanName}) بنجاح ✅`, 'success');
      setOpModalMode('list');
    } else {
      const newId = `op_custom_${Date.now()}`;
      const newOp: PrintingOperationDefinition = {
        ...opFormData,
        id: newId,
        name: cleanName,
        isCustom: true
      };
      const updated = [...operationsCatalog, newOp];
      setOperationsCatalog(updated);
      try {
        localStorage.setItem(OPERATIONS_STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      // Automatically select the new operation for convenience
      setFormData(prev => ({
        ...prev,
        selectedOps: [...prev.selectedOps, newId]
      }));
      showNotification(`تمت إضافة مرحلة (${cleanName}) إلى العمليات بنجاح 🚀`, 'success');
      setOpModalMode('list');
    }
  };

  const handleDeleteOperation = (opId: string) => {
    const target = operationsCatalog.find(o => o.id === opId);
    if (!target) return;
    if (!window.confirm(`هل أنت متأكد من حذف مرحلة (${target.name})؟ سيتم إزالتها من قائمة الاختيار.`)) {
      return;
    }
    const updated = operationsCatalog.filter(o => o.id !== opId);
    setOperationsCatalog(updated);
    try {
      localStorage.setItem(OPERATIONS_STORAGE_KEY, JSON.stringify(updated));
    } catch {}
    setFormData(prev => ({
      ...prev,
      selectedOps: prev.selectedOps.filter(id => id !== opId)
    }));
    showNotification(`تم حذف مرحلة (${target.name}) بنجاح 🗑️`, 'info');
  };

  const handleResetOperations = () => {
    if (!window.confirm('هل تريد استعادة قائمة العمليات القياسية الافتراضية؟ سيتم إرجاع كافة المراحل الأصلية.')) {
      return;
    }
    setOperationsCatalog(STANDARD_PRINTING_OPERATIONS);
    try {
      localStorage.setItem(OPERATIONS_STORAGE_KEY, JSON.stringify(STANDARD_PRINTING_OPERATIONS));
    } catch {}
    showNotification('تمت استعادة العمليات القياسية بنجاح 🔄', 'success');
    setOpModalMode('list');
  };

  const toggleOperation = (opId: PrintingOperationId) => {
    setFormData(prev => {
      const exists = prev.selectedOps.includes(opId);
      if (exists) {
        return { ...prev, selectedOps: prev.selectedOps.filter(id => id !== opId) };
      } else {
        return { ...prev, selectedOps: [...prev.selectedOps, opId] };
      }
    });
  };

  const handleSaveJobOrder = () => {
    if (!formData.customerId) {
      showNotification('يرجى اختيار العميل أولاً', 'error');
      return;
    }
    if (!formData.productTitle) {
      showNotification('يرجى كتابة اسم أو وصف المطبوع', 'error');
      return;
    }
    if (!formData.quantity || formData.quantity <= 0) {
      showNotification('يرجى إدخال الكمية المطلوبة لأمر الشغل', 'error');
      return;
    }
    if (formData.selectedOps.length === 0) {
      showNotification('يرجى تحديد عملية واحدة على الأقل لأمر الشغل', 'error');
      return;
    }

    const customer = customers.find(c => c.id === formData.customerId);

    // Smart Paper Weight & Cost Calculation
    const paperL = Number(formData.paperSheetLength) || 0;
    const paperW = Number(formData.paperSheetWidth) || 0;
    const paperG = Number(formData.paperGrammage) || 0;
    const paperS = Number(formData.paperSheetsCount) || 0;
    const paperRate = Number(formData.paperPricePerTon) || 0;
    const calcWeightTon = (paperL > 0 && paperW > 0 && paperG > 0 && paperS > 0)
      ? Math.round(((paperL * paperW * paperG * paperS) / 10000000000) * 1000) / 1000
      : 0;
    const isCustomerPaper = formData.paperOwnership === 'customer';
    const calcPaperCost = (!isCustomerPaper && calcWeightTon > 0 && paperRate > 0)
      ? Math.round(calcWeightTon * paperRate * 100) / 100
      : 0;

    if (editingJob) {
      const updatedOrders = jobOrders.map(ord => {
        if (ord.id !== editingJob.id) return ord;

        const ops: JobOperationItem[] = formData.selectedOps.map(opId => {
          const existingOp = ord.operations.find(o => o.operationId === opId);
          if (existingOp) {
            if ((opId === 'paper_supply' || existingOp.name.includes('ورق')) && calcWeightTon > 0) {
              return {
                ...existingOp,
                estimatedQuantity: calcWeightTon,
                quantity: calcWeightTon,
                unit: 'طن',
                paperSheetLength: paperL,
                paperSheetWidth: paperW,
                paperGrammage: paperG,
                paperSheetsCount: paperS,
                estimatedRate: paperRate > 0 ? paperRate : existingOp.estimatedRate,
                cost: calcPaperCost > 0 ? calcPaperCost : existingOp.cost,
                estimatedCost: calcPaperCost > 0 ? calcPaperCost : existingOp.estimatedCost
              };
            }
            return existingOp;
          }
          const def = operationsCatalog.find(d => d.id === opId) || STANDARD_PRINTING_OPERATIONS.find(d => d.id === opId);
          const isPaper = opId === 'paper_supply' || def?.name.includes('ورق');
          return {
            id: `OP-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            operationId: opId,
            name: def?.name || opId,
            executionType: def?.defaultExecutionType || ((opId === 'paper_supply' || opId === 'corrugated_flute' || opId === 'ctp_plates' || opId === 'laser_die' || opId === 'lamination') ? 'external' : 'internal'),
            status: 'pending',
            billingStatus: 'provisional',
            cost: isPaper && calcPaperCost > 0 ? calcPaperCost : 0,
            estimatedCost: isPaper && calcPaperCost > 0 ? calcPaperCost : 0,
            estimatedRate: isPaper && paperRate > 0 ? paperRate : undefined,
            unit: isPaper ? 'طن' : (def?.defaultUnit || 'عدد'),
            estimatedQuantity: isPaper && calcWeightTon > 0 ? calcWeightTon : undefined,
            quantity: isPaper && calcWeightTon > 0 ? calcWeightTon : undefined,
            paperSheetLength: isPaper && paperL > 0 ? paperL : undefined,
            paperSheetWidth: isPaper && paperW > 0 ? paperW : undefined,
            paperGrammage: isPaper && paperG > 0 ? paperG : undefined,
            paperSheetsCount: isPaper && paperS > 0 ? paperS : undefined
          };
        });

        const totalCost = ops.reduce((sum, o) => sum + (Number(o.cost) || 0), 0);
        const grossProfit = Number(formData.clientSalePrice) - totalCost;
        const margin = formData.clientSalePrice > 0 ? (grossProfit / formData.clientSalePrice) * 100 : 0;

        return {
          ...ord,
          customerId: formData.customerId,
          customerName: customer?.name || ord.customerName,
          companyName: customer?.companyName || ord.companyName,
          productTitle: formData.productTitle,
          productCategory: formData.productCategory,
          quantity: Number(formData.quantity) || 1,
          unit: formData.unit,
          unitPrice: Number(formData.unitPrice) || (Number(formData.quantity) > 0 ? (Number(formData.clientSalePrice) / Number(formData.quantity)) : 0),
          clientSalePrice: Number(formData.clientSalePrice) || 0,
          deliveryDate: formData.deliveryDate,
          notes: formData.notes,
          operations: ops,
          totalActualCost: totalCost,
          grossProfit,
          profitMarginPercent: margin,
          paperSpecs: calcWeightTon > 0 ? {
            sheetLength: paperL,
            sheetWidth: paperW,
            grammage: paperG,
            sheetsCount: paperS,
            pricePerTon: paperRate,
            calculatedWeightTon: calcWeightTon,
            estimatedCost: calcPaperCost
          } : ord.paperSpecs,
          prepressDetails: {
            moldType: formData.moldType || 'existing',
            moldPrice: formData.moldType === 'new' ? (Number(formData.moldPrice) || 0) : 0,
            moldAssetId: formData.moldAssetId || undefined,
            platesType: formData.platesType || 'existing',
            platesPrice: formData.platesType === 'new' ? (Number(formData.platesPrice) || 0) : 0,
            platesAssetId: formData.platesAssetId || undefined,
            designFee: Number(formData.designFee) || 0,
            shippingFee: Number(formData.shippingFee) || 0,
            otherFees: Number(formData.otherFees) || 0,
            otherFeesDescription: formData.otherFeesDescription || ''
          }
        };
      });

      setJobOrders(updatedOrders);
      logAction(`تحديث أمر تشغيل: ${editingJob.code} للعميل ${customer?.name}`);
      showNotification('تم تحديث أمر الشغل بنجاح', 'success');
    } else {
      const orderCode = generateNextSequence('printingJobOrders', jobOrders);
      const newId = `JOB_${Date.now()}`;

      const ops: JobOperationItem[] = formData.selectedOps.map(opId => {
        const def = operationsCatalog.find(d => d.id === opId) || STANDARD_PRINTING_OPERATIONS.find(d => d.id === opId);
        const isPaper = opId === 'paper_supply' || def?.name.includes('ورق');
        return {
          id: `OP-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          operationId: opId,
          name: def?.name || opId,
          executionType: def?.defaultExecutionType || ((opId === 'paper_supply' || opId === 'corrugated_flute' || opId === 'ctp_plates' || opId === 'laser_die' || opId === 'lamination') ? 'external' : 'internal'),
          status: 'pending',
          billingStatus: 'provisional',
          cost: isPaper && calcPaperCost > 0 ? calcPaperCost : 0,
          estimatedCost: isPaper && calcPaperCost > 0 ? calcPaperCost : 0,
          estimatedRate: isPaper && paperRate > 0 ? paperRate : undefined,
          unit: isPaper ? 'طن' : (def?.defaultUnit || 'عدد'),
          estimatedQuantity: isPaper && calcWeightTon > 0 ? calcWeightTon : undefined,
          quantity: isPaper && calcWeightTon > 0 ? calcWeightTon : undefined,
          paperSheetLength: isPaper && paperL > 0 ? paperL : undefined,
          paperSheetWidth: isPaper && paperW > 0 ? paperW : undefined,
          paperGrammage: isPaper && paperG > 0 ? paperG : undefined,
          paperSheetsCount: isPaper && paperS > 0 ? paperS : undefined
        };
      });

      const totalCost = ops.reduce((sum, o) => sum + (Number(o.cost) || 0), 0);
      const grossProfit = Number(formData.clientSalePrice) - totalCost;
      const margin = formData.clientSalePrice > 0 ? (grossProfit / formData.clientSalePrice) * 100 : 0;

      const newOrder: PrintingJobOrder = {
        id: newId,
        code: orderCode,
        date: new Date().toISOString().split('T')[0],
        deliveryDate: formData.deliveryDate,
        customerId: formData.customerId,
        customerName: customer?.name || 'عميل نقدي',
        companyName: customer?.companyName,
        productTitle: formData.productTitle,
        productCategory: formData.productCategory,
        quantity: Number(formData.quantity) || 1,
        unit: formData.unit,
        unitPrice: Number(formData.unitPrice) || (Number(formData.quantity) > 0 ? (Number(formData.clientSalePrice) / Number(formData.quantity)) : 0),
        clientSalePrice: Number(formData.clientSalePrice) || 0,
        operations: ops,
        currentStageIndex: 0,
        status: 'in_progress',
        totalActualCost: 0,
        grossProfit: grossProfit,
        profitMarginPercent: margin,
        notes: formData.notes,
        createdAt: new Date().toISOString(),
        branchId: currentBranchId,
        paperSpecs: (calcWeightTon > 0 || isCustomerPaper) ? {
          paperOwnership: formData.paperOwnership || 'company',
          sheetLength: paperL,
          sheetWidth: paperW,
          grammage: paperG,
          sheetsCount: paperS,
          pricePerTon: isCustomerPaper ? 0 : paperRate,
          calculatedWeightTon: calcWeightTon,
          estimatedCost: calcPaperCost
        } : undefined,
        prepressDetails: {
          moldType: formData.moldType || 'existing',
          moldPrice: formData.moldType === 'new' ? (Number(formData.moldPrice) || 0) : 0,
          moldAssetId: formData.moldAssetId || undefined,
          platesType: formData.platesType || 'existing',
          platesPrice: formData.platesType === 'new' ? (Number(formData.platesPrice) || 0) : 0,
          platesAssetId: formData.platesAssetId || undefined,
          amortizedToolingCost: (() => {
            let cost = 0;
            if (formData.moldType === 'existing' && formData.moldAssetId) {
              const m = toolingAssets.find(a => a.id === formData.moldAssetId);
              if (m) cost += (Number(m.totalCost) || 0) / Math.max(1, Number(m.amortizationRuns) || 1);
            } else if (formData.moldType === 'new' && (Number(formData.moldPrice) || 0) > 0) {
              cost += (Number(formData.moldPrice) || 0) / Math.max(1, Number(formData.moldAmortizationRuns) || 1);
            }
            if (formData.platesType === 'existing' && formData.platesAssetId) {
              const p = toolingAssets.find(a => a.id === formData.platesAssetId);
              if (p) cost += (Number(p.totalCost) || 0) / Math.max(1, Number(p.amortizationRuns) || 1);
            } else if (formData.platesType === 'new' && (Number(formData.platesPrice) || 0) > 0) {
              cost += (Number(formData.platesPrice) || 0) / Math.max(1, Number(formData.platesAmortizationRuns) || 1);
            }
            return Math.round(cost * 100) / 100;
          })(),
          designFee: Number(formData.designFee) || 0,
          shippingFee: Number(formData.shippingFee) || 0,
          otherFees: Number(formData.otherFees) || 0,
          otherFeesDescription: formData.otherFeesDescription || ''
        }
      };

      // If customer-supplied paper, record quantitative deduction in Customer Paper Custody Ledger (0 financial COGS)
      if (isCustomerPaper && setCustomerPaperTransactions && (paperS > 0 || calcWeightTon > 0)) {
        const paperTx: CustomerPaperTransaction = {
          id: `CPAP-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
          date: new Date().toISOString().split('T')[0],
          customerId: formData.customerId || 'general',
          customerName: customer?.name || 'عميل',
          type: 'issue',
          materialName: formData.productTitle,
          dimensions: (paperW > 0 && paperL > 0) ? `${paperW}×${paperL}` : undefined,
          grammage: paperG || undefined,
          quantitySheets: paperS || 0,
          weightKg: Math.round(calcWeightTon * 1000 * 100) / 100,
          jobOrderId: newId,
          jobOrderCode: orderCode,
          notes: `صرف تلقائي من أمانة ورق العميل لأمر شغل ${orderCode}`,
          createdAt: new Date().toISOString(),
          branchId: currentBranchId
        };
        setCustomerPaperTransactions(prev => [paperTx, ...prev]);
      }

      // Update Tooling Custody Register (increment existing or register new)
      if (setToolingAssets) {
        const todayStr = new Date().toISOString().split('T')[0];
        setToolingAssets(prev => {
          let next = [...prev];
          const updateOrInsert = (assetId: string, type: 'die' | 'plates', isNew: boolean, price: number, rack: string, amortRuns: number) => {
            if (!isNew && assetId) {
              next = next.map(a => {
                if (a.id !== assetId) return a;
                const used = (Number(a.runsUsed) || 0) + 1;
                const target = Math.max(1, Number(a.amortizationRuns) || 1);
                return {
                  ...a,
                  runsUsed: used,
                  lastUsedDate: todayStr,
                  status: used >= target && a.totalCost > 0 ? 'fully_amortized' : a.status,
                  linkedJobOrderIds: [...(a.linkedJobOrderIds || []), orderCode]
                };
              });
            } else if (isNew && (price > 0 || rack.trim())) {
              const prefix = type === 'die' ? 'DIE' : 'CTP';
              const newAsset: ToolingAsset = {
                id: `TOOL-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
                code: `${prefix}-${new Date().getFullYear()}-${(next.length + 1).toString().padStart(3, '0')}`,
                type,
                name: `${type === 'die' ? 'فورمة' : 'زنكات'}: ${formData.productTitle}`,
                customerId: formData.customerId || undefined,
                customerName: customer?.name || '',
                rackLocation: rack.trim(),
                ownership: 'customer',
                status: 'in_use',
                totalCost: Number(price) || 0,
                amortizationRuns: Math.max(1, Number(amortRuns) || 1),
                runsUsed: 1,
                lastUsedDate: todayStr,
                linkedJobOrderIds: [orderCode],
                createdAt: new Date().toISOString(),
                branchId: currentBranchId
              };
              next = [newAsset, ...next];
            }
          };

          updateOrInsert(formData.moldAssetId, 'die', formData.moldType === 'new', formData.moldPrice, formData.moldRackLocation, formData.moldAmortizationRuns);
          updateOrInsert(formData.platesAssetId, 'plates', formData.platesType === 'new', formData.platesPrice, formData.platesRackLocation, formData.platesAmortizationRuns);
          return next;
        });
      }

      setJobOrders(prev => [newOrder, ...prev]);
      logAction(`إنشاء أمر شغل مطبوعات جديد: ${orderCode} للعميل ${customer?.name || 'عميل نقدي'}`);
      showNotification(`تم إنشاء أمر الشغل (${orderCode}) وبدء خط سير التشغيل بنجاح 🚀`, 'success');
    }

    // Save / Update Customer Product Preset in Inventory Products
    if (formData.saveAsCustomerPreset && setProducts && formData.customerId && formData.productTitle.trim()) {
      setProducts(prevProducts => {
        const titleTrimmed = formData.productTitle.trim();
        const existingIdx = prevProducts.findIndex(
          p => p.customerId === formData.customerId && p.name.trim().toLowerCase() === titleTrimmed.toLowerCase()
        );

        const paperSpecsData = (paperL > 0 || paperW > 0 || paperG > 0 || paperS > 0 || paperRate > 0) ? {
          sheetLength: paperL,
          sheetWidth: paperW,
          grammage: paperG,
          sheetsCount: paperS,
          pricePerTon: paperRate
        } : undefined;

        const calculatedUnitPrice = Number(formData.unitPrice) || (Number(formData.quantity) > 0 ? (Number(formData.clientSalePrice) / Number(formData.quantity)) : 0);
        const orderQty = Number(formData.quantity) || 0;

        const prepressData = {
          moldType: formData.moldType || 'existing',
          moldPrice: formData.moldType === 'new' ? (Number(formData.moldPrice) || 0) : 0,
          platesType: formData.platesType || 'existing',
          platesPrice: formData.platesType === 'new' ? (Number(formData.platesPrice) || 0) : 0,
          designFee: Number(formData.designFee) || 0,
          shippingFee: Number(formData.shippingFee) || 0,
          otherFees: Number(formData.otherFees) || 0,
          otherFeesDescription: formData.otherFeesDescription || ''
        };

        if (existingIdx >= 0) {
          const updated = [...prevProducts];
          updated[existingIdx] = {
            ...updated[existingIdx],
            salePrice: calculatedUnitPrice > 0 ? calculatedUnitPrice : updated[existingIdx].salePrice,
            unit: formData.unit || updated[existingIdx].unit,
            category: formData.productCategory || updated[existingIdx].category,
            operationsTemplate: formData.selectedOps,
            paperSpecs: paperSpecsData || updated[existingIdx].paperSpecs,
            defaultOrderQuantity: orderQty > 0 ? orderQty : updated[existingIdx].defaultOrderQuantity,
            prepressDetails: prepressData
          };
          return updated;
        } else {
          const newProd: Product = {
            id: `PROD-CUST-${Date.now()}`,
            name: titleTrimmed,
            sku: `CUST-${Date.now().toString().slice(-4)}`,
            category: formData.productCategory || 'علب وتغليف كرتون',
            unit: formData.unit || 'علبة',
            salePrice: calculatedUnitPrice,
            costPrice: calcPaperCost > 0 ? Math.round((calcPaperCost / (orderQty || 1)) * 100) / 100 : 0,
            quantity: 0,
            stock: 0,
            productType: 'منتج تام',
            lowStockThreshold: 10,
            customerId: formData.customerId,
            customerName: customer?.name || '',
            operationsTemplate: formData.selectedOps,
            paperSpecs: paperSpecsData,
            defaultOrderQuantity: orderQty,
            prepressDetails: prepressData
          };
          return [newProd, ...prevProducts];
        }
      });
    }

    setIsCreateModalOpen(false);
  };

  // Feature 4: Duplicate Job Order
  const handleDuplicateJob = (order: PrintingJobOrder) => {
    const newCode = generateNextSequence('printingJobOrders', jobOrders);
    const newId = `JOB_${Date.now()}`;

    // Reset status and cost journal IDs, keeping vendors and operational setup
    const duplicatedOps: JobOperationItem[] = order.operations.map(op => ({
      ...op,
      id: `OP-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      status: 'pending',
      journalEntryId: undefined,
      completedAt: undefined
    }));

    const totalCost = duplicatedOps.reduce((sum, o) => sum + (Number(o.cost) || 0), 0);
    const grossProfit = order.clientSalePrice - totalCost;
    const margin = order.clientSalePrice > 0 ? (grossProfit / order.clientSalePrice) * 100 : 0;

    const duplicatedOrder: PrintingJobOrder = {
      ...order,
      id: newId,
      code: newCode,
      date: new Date().toISOString().split('T')[0],
      status: 'in_progress',
      currentStageIndex: 0,
      operations: duplicatedOps,
      totalActualCost: totalCost,
      grossProfit,
      profitMarginPercent: margin,
      salesInvoiceId: undefined,
      cogsJournalEntryId: undefined,
      createdAt: new Date().toISOString()
    };

    setJobOrders(prev => [duplicatedOrder, ...prev]);
    logAction(`تكرار أمر تشغيل مطبوعات: تم نسخ ${order.code} إلى ${newCode}`);
    showNotification(`تم تكرار الطلبية بنجاح برقم جديد: ${newCode}`, 'success');
  };

  // ==================== Shop Floor Kiosk Handlers (صالة الإنتاج والماكينات) ====================
  const handleStartKioskStage = (orderId: string, opIndex: number) => {
    setJobOrders(prev => prev.map(order => {
      if (order.id !== orderId) return order;
      const newOps = [...order.operations];
      newOps[opIndex] = {
        ...newOps[opIndex],
        status: 'in_progress',
        startedAt: new Date().toISOString()
      };
      return { ...order, operations: newOps, status: 'in_progress' };
    }));
    showNotification('تم بدء تشغيل المرحلة على الماكينة بنجاح ▶️', 'info');
  };

  const handleOpenKioskComplete = (order: PrintingJobOrder, opIndex: number) => {
    const op = order.operations[opIndex];
    setKioskConfirmModal({
      orderId: order.id,
      opIndex,
      orderCode: order.code,
      opName: op.name,
      targetQty: order.quantity,
      goodQty: order.quantity,
      scrapQty: 0,
      notes: ''
    });
  };

  const handleSubmitKioskComplete = () => {
    if (!kioskConfirmModal) return;
    const { orderId, opIndex, goodQty, scrapQty, notes } = kioskConfirmModal;

    setJobOrders(prev => prev.map(order => {
      if (order.id !== orderId) return order;
      const newOps = [...order.operations];
      newOps[opIndex] = {
        ...newOps[opIndex],
        status: 'completed',
        completedAt: new Date().toISOString(),
        goodQuantity: Number(goodQty) || 0,
        scrapQuantity: Number(scrapQty) || 0,
        operatorNotes: notes
      };
      const nextIdx = Math.min(opIndex + 1, newOps.length - 1);
      const allDone = newOps.every(o => o.status === 'completed');
      return {
        ...order,
        operations: newOps,
        currentStageIndex: nextIdx,
        status: allDone ? 'completed' : 'in_progress'
      };
    }));

    logAction(`صالة الإنتاج: إتمام مرحلة (${kioskConfirmModal.opName}) بأمر شغل ${kioskConfirmModal.orderCode} (سليم: ${goodQty}، هالك: ${scrapQty})`);
    showNotification(`تم إتمام وتسليم مرحلة (${kioskConfirmModal.opName}) ونقلها للمرحلة التالية بنجاح ✅`, 'success');
    setKioskConfirmModal(null);
  };

  // Filter jobs for Kiosk view (only active jobs matching the selected kiosk station)
  const kioskJobs = useMemo(() => {
    return jobOrders.filter(order => {
      if (order.status === 'delivered' || order.status === 'cancelled') return false;
      const op = order.operations.find(o => o.operationId === kioskStation);
      return Boolean(op);
    }).map(order => {
      const opIndex = order.operations.findIndex(o => o.operationId === kioskStation);
      const op = order.operations[opIndex];
      return { order, op, opIndex };
    });
  }, [jobOrders, kioskStation]);

  // ==================== Stage Execution & Accounting ====================
  // 1. Operational Stage Completion (إتمام تشغيل المرحلة دون ترحيل مالي للمورد)
  const handleExecuteStage = (orderId: string, opIndex: number, updatedFields: Partial<JobOperationItem>) => {
    const order = jobOrders.find(o => o.id === orderId);
    if (!order) return;

    const op = order.operations[opIndex];
    if (!op) return;

    const executionType = updatedFields.executionType || op.executionType || 'internal';
    const cost = Number(updatedFields.cost ?? op.cost) || 0;
    const supplierId = updatedFields.supplierId || op.supplierId;
    const supplier = suppliers.find(s => s.id === supplierId);

    // Update operation item operationally
    const newOps = [...order.operations];
    newOps[opIndex] = {
      ...op,
      ...updatedFields,
      executionType,
      supplierId: executionType === 'internal' ? undefined : supplierId,
      supplierName: executionType === 'internal' ? undefined : (supplier?.name || supplier?.companyName || op.supplierName),
      status: 'completed',
      cost,
      completedAt: new Date().toISOString()
    };

    // Recalculate totals
    const totalActualCost = newOps.reduce((sum, o) => sum + (o.status === 'completed' ? (Number(o.cost) || 0) : 0), 0);
    const grossProfit = order.clientSalePrice - totalActualCost;
    const profitMarginPercent = order.clientSalePrice > 0 ? (grossProfit / order.clientSalePrice) * 100 : 0;

    // Advance stage index if all prior are completed
    let nextStageIndex = order.currentStageIndex;
    if (opIndex === order.currentStageIndex) {
      nextStageIndex = Math.min(order.operations.length - 1, opIndex + 1);
    }

    const updatedOrder: PrintingJobOrder = {
      ...order,
      operations: newOps,
      currentStageIndex: nextStageIndex,
      totalActualCost,
      grossProfit,
      profitMarginPercent
    };

    setJobOrders(prev => prev.map(o => o.id === orderId ? updatedOrder : o));
    if (viewingJob?.id === orderId) setViewingJob(updatedOrder);

    logAction(`إتمام مرحلة (${op.name}) تشغيلياً بأمر شغل ${order.code} (${executionType === 'internal' ? 'داخلياً' : 'لدى الغير'})`);
    showNotification(
      executionType === 'internal'
        ? `تم إتمام مرحلة (${op.name}) داخلياً ونقل الطلبية للخطوة التالية بنجاح ✅`
        : `تم إتمام تشغيل مرحلة (${op.name}) ونقلها للمرحلة التالية. يمكنك ترحيل فاتورة المورد عند وصولها ⏩`,
      'success'
    );
  };

  // Reopen an unposted stage for operational adjustment (إعادة فتح مرحلة غير مرحلة مالياً)
  const handleReopenStage = (orderId: string, opIndex: number) => {
    const order = jobOrders.find(o => o.id === orderId);
    if (!order) return;
    const op = order.operations[opIndex];
    if (!op || op.status !== 'completed') return;

    if (op.purchaseInvoiceId || op.billingStatus === 'confirmed_posted') {
      handleUndoStage(orderId, opIndex);
      return;
    }

    const newOps = [...order.operations];
    newOps[opIndex] = {
      ...op,
      status: 'pending',
      completedAt: undefined
    };

    const totalActualCost = newOps.reduce((sum, o) => sum + (o.status === 'completed' ? (Number(o.cost) || 0) : 0), 0);
    const grossProfit = order.clientSalePrice - totalActualCost;
    const profitMarginPercent = order.clientSalePrice > 0 ? (grossProfit / order.clientSalePrice) * 100 : 0;

    const updatedOrder: PrintingJobOrder = {
      ...order,
      operations: newOps,
      currentStageIndex: Math.min(order.currentStageIndex, opIndex),
      totalActualCost,
      grossProfit,
      profitMarginPercent
    };

    setJobOrders(prev => prev.map(o => o.id === orderId ? updatedOrder : o));
    if (viewingJob?.id === orderId) setViewingJob(updatedOrder);

    logAction(`إعادة فتح مرحلة (${op.name}) بأمر شغل ${order.code} للمتابعة`);
    showNotification(`تم إعادة فتح مرحلة (${op.name}) بنجاح`, 'info');
  };

  // 1. Save Physical Delivery Receipt (تسجيل إذن الاستلام والوزن الفعلي دون ترحيل مالي)
  const handleSaveDeliveryReceipt = (
    orderId: string,
    opIndex: number,
    data: { actualQuantity: number; deliveryNoteNumber: string; notes: string }
  ) => {
    const order = jobOrders.find(o => o.id === orderId);
    if (!order) return;
    const op = order.operations[opIndex];
    if (!op) return;

    const newOps = [...order.operations];
    newOps[opIndex] = {
      ...op,
      billingStatus: 'received_pending_invoice',
      actualQuantity: data.actualQuantity,
      deliveryNoteNumber: data.deliveryNoteNumber,
      notes: data.notes ? `${op.notes ? `${op.notes} | ` : ''}إذن استلام: ${data.deliveryNoteNumber} (${data.actualQuantity} ${op.unit || ''})` : op.notes
    };

    const updatedOrder = { ...order, operations: newOps };
    setJobOrders(prev => prev.map(o => o.id === orderId ? updatedOrder : o));
    if (viewingJob?.id === orderId) setViewingJob(updatedOrder);

    logAction(`تسجيل استلام خامات مرحلة (${op.name}) بأمر شغل ${order.code} بإذن رقم (${data.deliveryNoteNumber}) بكمية ${data.actualQuantity} ${op.unit || ''}`);
    showNotification(`تم تسجيل استلام الكمية الفعلية (${data.actualQuantity} ${op.unit || ''}) بنجاح. في انتظار فاتورة المورد للاعتماد المالي.`, 'success');
    setReceiveDeliveryModal(null);
  };

  // 2. Reconcile and Confirm Official Supplier Invoice (مطابقة الفاتورة الرسمية والترحيل للمورد)
  const handleConfirmSupplierInvoice = (
    orderId: string,
    opIndex: number,
    data: {
      supplierId?: string;
      supplierName?: string;
      supplierInvoiceNumber: string;
      actualQuantity?: number;
      actualRate?: number;
      actualCost: number;
      invoiceDate?: string;
      paymentMethod?: 'نقدي' | 'اجل';
      notes?: string;
    }
  ) => {
    const order = jobOrders.find(o => o.id === orderId);
    if (!order) return;
    const op = order.operations[opIndex];
    if (!op) return;

    // Resolve supplier robustly by ID or Name
    const passedSupplierId = data.supplierId || op.supplierId || (viewingJob?.id === orderId ? viewingJob.operations[opIndex]?.supplierId : undefined);
    let supplier = suppliers.find(s => s.id === passedSupplierId);
    if (!supplier && (data.supplierName || op.supplierName)) {
      const nameToMatch = (data.supplierName || op.supplierName || '').trim().toLowerCase();
      supplier = suppliers.find(s =>
        (s.name && s.name.trim().toLowerCase() === nameToMatch) ||
        (s.companyName && s.companyName.trim().toLowerCase() === nameToMatch)
      );
    }

    const supplierId = supplier?.id || passedSupplierId;
    if (!supplierId) {
      showNotification('يرجى تحديد المورد المسؤول أولاً', 'error');
      return;
    }
    const supplierName = supplier?.name || supplier?.companyName || data.supplierName || op.supplierName || 'مورد تشغيل';

    const actualCost = Number(data.actualCost) || 0;
    if (actualCost <= 0) {
      showNotification('يرجى إدخال إجمالي المبلغ الفعلي في فاتورة المورد', 'error');
      return;
    }

    const cleanInvNum = data.supplierInvoiceNumber.trim();
    if (!cleanInvNum) {
      showNotification('يرجى إدخال رقم فاتورة المورد الرسمية أو كشف الحساب', 'error');
      return;
    }

    const pinvCount = (purchaseInvoices?.length || 0) + 1;
    const yearStr = (data.invoiceDate || new Date().toISOString().split('T')[0]).split('-')[0];
    const safeInvClean = (cleanInvNum && cleanInvNum !== '0') ? cleanInvNum.replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const safeOpKey = op.operationId || `op${opIndex}`;
    const pInvId = safeInvClean 
      ? `PINV-${order.code}-${safeOpKey}-${safeInvClean}`
      : `PINV-${order.code}-${safeOpKey}-${yearStr}-${String(pinvCount).padStart(4, '0')}`;

    // Create Purchase Invoice
    const isPaperStage = op.operationId === 'paper_supply' || op.name.includes('ورق');
    const paperWeightTon = isPaperStage ? (Number(data.actualQuantity) || Number(op.actualQuantity) || Number(op.quantity) || 0) : undefined;
    const paperSpecsText = isPaperStage && order.paperSpecs ? `مقاس ${order.paperSpecs.sheetLength}×${order.paperSpecs.sheetWidth} سم • ${order.paperSpecs.grammage} جم • ${order.paperSpecs.sheetsCount ? order.paperSpecs.sheetsCount.toLocaleString() : '-'} فرخ` : undefined;

    const newPurchaseInvoice: PurchaseInvoice = {
      id: pInvId,
      supplierId,
      supplierName,
      companyName: supplier?.companyName,
      date: data.invoiceDate || new Date().toISOString().split('T')[0],
      items: [
        {
          productId: `SRV-${op.operationId}`,
          productName: `${op.name} (${cleanInvNum})`,
          batchCode: order.code,
          batchQuantity: order.quantity,
          weightTon: paperWeightTon,
          totalOrderSalePrice: order.clientSalePrice,
          specifications: paperSpecsText,
          quantity: data.actualQuantity || op.quantity || 1,
          price: data.actualRate || actualCost,
          total: actualCost,
          unit: (op.unit as any) || (isPaperStage ? 'طن' : 'عدد'),
          itemType: 'expense',
          cost: actualCost
        }
      ],
      subTotal: actualCost,
      total: actualCost,
      paymentMethod: data.paymentMethod || op.paymentMethod || 'اجل',
      invoiceType: 'purchase',
      notes: `فاتورة مورد رسمية رقم ${cleanInvNum} عن ${op.name} بأمر شغل ${order.code} للعميل ${order.customerName}${data.notes ? ` - ${data.notes}` : ''}`,
      status: 'active',
      branchId: currentBranchId
    };

    if (setPurchaseInvoices) {
      setPurchaseInvoices(prev => [newPurchaseInvoice, ...prev]);
    }

    // Create Journal Entry
    const entryDesc = `فاتورة مشتريات مورد ${cleanInvNum} (${pInvId}) - تكلفة ${op.name} - أمر شغل ${order.code} - مورد: ${supplierName}`;
    const jeId = createJournalEntry({
      description: entryDesc,
      date: data.invoiceDate || new Date().toISOString().split('T')[0],
      referenceType: 'PurchaseInvoice',
      referenceId: pInvId,
      branchId: currentBranchId,
      lines: [
        {
          accountId: wipAccountId,
          accountName: `${wipAccountName} (${order.code})`,
          debit: actualCost,
          credit: 0
        },
        {
          accountId: payablesAccountId,
          accountName: `الموردين - ${supplierName}`,
          debit: 0,
          credit: actualCost
        }
      ]
    });

    const estCost = Number(op.estimatedCost || op.cost) || 0;
    const costVariance = actualCost - estCost;

    const newOps = [...order.operations];
    newOps[opIndex] = {
      ...op,
      status: 'completed',
      billingStatus: 'confirmed_posted',
      cost: actualCost,
      actualCost: actualCost,
      actualQuantity: data.actualQuantity || op.actualQuantity,
      actualRate: data.actualRate || (data.actualQuantity ? actualCost / data.actualQuantity : actualCost),
      supplierInvoiceNumber: cleanInvNum,
      invoiceDate: data.invoiceDate,
      paymentMethod: data.paymentMethod,
      costVariance,
      reconciledAt: new Date().toISOString(),
      purchaseInvoiceId: pInvId,
      journalEntryId: jeId,
      completedAt: new Date().toISOString()
    };

    const totalActualCost = newOps.reduce((sum, o) => sum + (o.status === 'completed' ? (Number(o.cost) || 0) : 0), 0);
    const grossProfit = order.clientSalePrice - totalActualCost;
    const profitMarginPercent = order.clientSalePrice > 0 ? (grossProfit / order.clientSalePrice) * 100 : 0;
    const nextStageIndex = opIndex === order.currentStageIndex ? Math.min(order.operations.length - 1, opIndex + 1) : order.currentStageIndex;

    const updatedOrder: PrintingJobOrder = {
      ...order,
      operations: newOps,
      currentStageIndex: nextStageIndex,
      totalActualCost,
      grossProfit,
      profitMarginPercent
    };

    setJobOrders(prev => prev.map(o => o.id === orderId ? updatedOrder : o));
    if (viewingJob?.id === orderId) setViewingJob(updatedOrder);

    logAction(`اعتماد ومطابقة فاتورة مورد رقم (${cleanInvNum}) لمرحلة (${op.name}) بأمر شغل ${order.code} لحساب ${supplierName} بقيمة ${actualCost} ج.م`);
    showNotification(`تم اعتماد وترحيل فاتورة المورد (${cleanInvNum}) لحساب المورد والأستاذ العام بنجاح ✅`, 'success');
    setReconcileSupplierModal(null);
  };

  // Undo / Reset an approved stage (تراجع عن اعتماد مرحلة لتعديل التكلفة أو المورد)
  const handleUndoStage = (orderId: string, opIndex: number) => {
    const order = jobOrders.find(o => o.id === orderId);
    if (!order) return;
    const op = order.operations[opIndex];
    if (!op || op.status !== 'completed') return;

    if (!window.confirm(`هل أنت متأكد من إلغاء اعتماد مرحلة (${op.name})؟ سيتم حذف فاتورة المورد وقيدها المحاسبي لإتاحة تعديلها من جديد.`)) {
      return;
    }

    // 1. Remove linked purchase invoice from state
    if (op.purchaseInvoiceId && setPurchaseInvoices) {
      setPurchaseInvoices(prev => prev.filter(p => p.id !== op.purchaseInvoiceId));
    }

    // 2. Delete journal entry by reference and ID
    if (deleteJournalEntryByReference) {
      if (op.purchaseInvoiceId) deleteJournalEntryByReference(op.purchaseInvoiceId);
      if (op.journalEntryId) deleteJournalEntryByReference(op.journalEntryId);
    }
    if (setJournalEntries) {
      setJournalEntries(prev => prev.filter(e => 
        e.id !== op.journalEntryId && 
        e.referenceId !== op.purchaseInvoiceId && 
        e.referenceId !== op.journalEntryId
      ));
    }

    // 3. Reset operation state to pending/unposted
    const newOps = [...order.operations];
    newOps[opIndex] = {
      ...op,
      status: 'pending',
      billingStatus: op.actualQuantity ? 'received_pending_invoice' : 'provisional',
      journalEntryId: undefined,
      purchaseInvoiceId: undefined,
      supplierInvoiceNumber: undefined,
      reconciledAt: undefined,
      costVariance: undefined,
      cost: op.estimatedCost || op.cost,
      completedAt: undefined
    };

    const totalActualCost = newOps.reduce((sum, o) => sum + (o.status === 'completed' ? (Number(o.cost) || 0) : 0), 0);
    const grossProfit = order.clientSalePrice - totalActualCost;
    const profitMarginPercent = order.clientSalePrice > 0 ? (grossProfit / order.clientSalePrice) * 100 : 0;

    const updatedOrder: PrintingJobOrder = {
      ...order,
      operations: newOps,
      totalActualCost,
      grossProfit,
      profitMarginPercent
    };

    setJobOrders(prev => prev.map(o => o.id === orderId ? updatedOrder : o));
    if (viewingJob?.id === orderId) setViewingJob(updatedOrder);

    logAction(`إلغاء اعتماد مرحلة (${op.name}) بأمر شغل ${order.code} وحذف فاتورة المورد وقيدها`);
    showNotification(`تم إلغاء اعتماد المرحلة وإلغاء استحقاق المورد، يمكنك الآن تعديلها وإعادة الاعتماد ✅`, 'success');
  };

  // Delete Job Order completely (حذف أمر الشغل بالكامل وتنظيف القيود والفواتير المرتبطة)
  const handleDeleteJobOrder = (orderId: string) => {
    const order = jobOrders.find(o => o.id === orderId);
    if (!order) return;

    if (!window.confirm(`هل أنت متأكد تماماً من حذف أمر الشغل رقم (${order.code})؟ سيتم إلغاء فواتير الموردين وفاتورة البيع والقيود المرتبطة به نهائياً.`)) {
      return;
    }

    // 1. Remove all linked purchase invoices
    const pInvIds = order.operations.map(o => o.purchaseInvoiceId).filter(Boolean) as string[];
    if (pInvIds.length > 0 && setPurchaseInvoices) {
      setPurchaseInvoices(prev => prev.filter(p => !pInvIds.includes(p.id)));
    }

    // 2. Remove linked sales invoice if any
    if (order.salesInvoiceId && setSalesInvoices) {
      setSalesInvoices(prev => prev.filter(inv => inv.id !== order.salesInvoiceId));
    }

    // 3. Delete journal entries by reference & ID
    const jeIds = order.operations.map(o => o.journalEntryId).filter(Boolean) as string[];
    if (order.cogsJournalEntryId) jeIds.push(order.cogsJournalEntryId);

    if (deleteJournalEntryByReference) {
      deleteJournalEntryByReference(order.code);
      pInvIds.forEach(id => deleteJournalEntryByReference(id));
      if (order.salesInvoiceId) deleteJournalEntryByReference(order.salesInvoiceId);
    }
    if (setJournalEntries) {
      setJournalEntries(prev => prev.filter(e => 
        !jeIds.includes(e.id) &&
        e.referenceId !== order.code &&
        !pInvIds.includes(e.referenceId || '') &&
        e.referenceId !== order.salesInvoiceId
      ));
    }

    // 4. Remove from state
    setJobOrders(prev => prev.filter(o => o.id !== orderId));
    if (viewingJob?.id === orderId) setViewingJob(null);

    logAction(`حذف أمر تشغيل المطبوعات بالكامل: ${order.code}`);
    showNotification(`تم حذف أمر الشغل (${order.code}) وتنظيف كافة الحركات المرتبطة به بنجاح 🗑️`, 'success');
  };

  // Check if all manufacturing/production stages are completed prior to customer delivery
  const getJobDeliveryStatus = (order: PrintingJobOrder) => {
    const pendingStages = order.operations.filter(op => {
      const isShippingStage = op.operationId === 'shipping' ||
        op.name.includes('شحن') ||
        op.name.includes('تسليم للعميل') ||
        op.name.includes('تسليم وشحن');
      if (isShippingStage) return false;
      return op.status !== 'completed';
    });
    return {
      isDelivered: order.status === 'delivered',
      canDeliver: pendingStages.length === 0,
      pendingStages
    };
  };

  // Open Final Delivery Modal with Pre-checks
  const handleDeliverJobOrder = (order: PrintingJobOrder) => {
    if (order.status === 'delivered') return;

    // Strict validation: ALL previous production stages MUST be completed
    const deliveryStatus = getJobDeliveryStatus(order);
    if (!deliveryStatus.canDeliver) {
      const pendingNames = deliveryStatus.pendingStages.map(s => s.name).join('، ');
      showNotification(`لا يمكن تسليم الطلبية للعميل أو إصدار الفاتورة! توجد مراحل تشغيل لم تكتمل بعد (${pendingNames}) ⚠️`, 'error');
      return;
    }

    // Open delivery confirmation modal where final quantity is mandatory
    const prep = order.prepressDetails;
    setDeliverModal({
      order,
      deliveredQuantity: order.deliveredQuantity || order.quantity || 0,
      deliveryNoteNumber: order.deliveryNoteNumber || '',
      notes: '',
      moldType: prep?.moldType || 'existing',
      moldPrice: prep?.moldType === 'new' ? (prep?.moldPrice || 0) : 0,
      platesType: prep?.platesType || 'existing',
      platesPrice: prep?.platesType === 'new' ? (prep?.platesPrice || 0) : 0,
      designFee: prep?.designFee || 0,
      shippingFee: prep?.shippingFee || 0,
      otherFees: prep?.otherFees || 0
    });
  };

  // Final Delivery & Revenue Recognition (Creates real Sales Invoice in Sales Module based on Delivered Quantity)
  const handleConfirmDeliverJobOrder = (
    orderId: string,
    deliveredQuantity: number,
    deliveryNoteNumber: string,
    deliveryNotes: string,
    prepressConfig?: {
      moldType: 'new' | 'existing';
      moldPrice: number;
      platesType: 'new' | 'existing';
      platesPrice: number;
      designFee: number;
      shippingFee: number;
      otherFees: number;
    }
  ) => {
    const order = jobOrders.find(o => o.id === orderId);
    if (!order) return;
    if (order.status === 'delivered') return;

    // 1. Strict validation: check all prior production stages
    const deliveryStatus = getJobDeliveryStatus(order);
    if (!deliveryStatus.canDeliver) {
      const pendingNames = deliveryStatus.pendingStages.map(s => s.name).join('، ');
      showNotification(`لا يمكن تسليم الطلبية! يرجى إتمام كافة مراحل الإنتاج السابقة أولاً: ${pendingNames}`, 'error');
      return;
    }

    // 2. Mandatory final delivered quantity check
    const delQty = Number(deliveredQuantity);
    if (!delQty || delQty <= 0) {
      showNotification('الكمية النهائية المسلمة إلزامية ويجب أن تكون أكبر من صفر لإصدار الفاتورة', 'error');
      return;
    }

    const customer = customers.find(c => c.id === order.customerId);
    const customerName = customer?.name || order.customerName;
    const todayStr = new Date().toISOString().split('T')[0];
    const yearStr = todayStr.split('-')[0];

    // 3. Unit Price & Final Invoice Amount based on delivered quantity
    const unitPrice = order.unitPrice && order.unitPrice > 0
      ? order.unitPrice
      : (order.quantity > 0 ? (order.clientSalePrice / order.quantity) : order.clientSalePrice);
    const finalProductPrice = Math.round(delQty * unitPrice * 100) / 100;

    // Prepress items calculation
    const prep = prepressConfig || order.prepressDetails;
    const moldPrice = (prep?.moldType === 'new') ? (Number(prep.moldPrice) || 0) : 0;
    const platesPrice = (prep?.platesType === 'new') ? (Number(prep.platesPrice) || 0) : 0;
    const designFee = Number(prep?.designFee) || 0;
    const shippingFee = Number(prep?.shippingFee) || 0;
    const otherFees = Number(prep?.otherFees) || 0;
    const prepressTotal = moldPrice + platesPrice + designFee + shippingFee + otherFees;
    const finalGrandTotal = Math.round((finalProductPrice + prepressTotal) * 100) / 100;

    // Technical specifications string formatted cleanly
    const specsParts = [
      order.paperSpecs ? `ورق: مقاس ${order.paperSpecs.sheetLength}×${order.paperSpecs.sheetWidth} سم • وزن ${order.paperSpecs.grammage} جم` : '',
      order.cartonSpecs ? `نوع العلبة: ${order.cartonSpecs.structureName} (${order.cartonSpecs.length || '-'}×${order.cartonSpecs.width || '-'}×${order.cartonSpecs.height || '-'} سم)` : '',
      deliveryNoteNumber ? `إذن تسليم رقم: ${deliveryNoteNumber}` : '',
      order.operations ? `مراحل الإنتاج المنفذة: ${order.operations.filter(o => o.status === 'completed').map(o => o.name).join(' + ')}` : ''
    ].filter(Boolean);

    // Build invoice items
    const invoiceItems: InvoiceItem[] = [
      {
        productId: `PRNT-${order.code}`,
        productCode: order.code,
        batchCode: order.code, // رقم أمر الشغل في عمود مخصص
        productName: order.productTitle, // اسم الصنف نقي بدون دمج رقم أمر الشغل
        quantity: delQty,
        price: unitPrice,
        total: finalProductPrice,
        unit: (order.unit as any) || 'علبة',
        itemType: 'product',
        cost: order.totalActualCost,
        specifications: specsParts.join(' • ')
      }
    ];

    if (moldPrice > 0) {
      invoiceItems.push({
        productId: `MOLD-${order.code}`,
        productCode: `MOLD-${order.code}`,
        batchCode: order.code,
        productName: `فورمة تكسير (اسطمبة جديدة)`,
        description: `فورمة تكسير جديدة تم تصنيعها وتخصيصها لأمر شغل ${order.code} ومحملة على العميل`,
        quantity: 1,
        price: moldPrice,
        total: moldPrice,
        unit: 'عدد',
        itemType: 'product'
      });
    }

    if (platesPrice > 0) {
      invoiceItems.push({
        productId: `CTP-${order.code}`,
        productCode: `CTP-${order.code}`,
        batchCode: order.code,
        productName: `زنكات طباعة أوفست (CTP) جديدة`,
        description: `طقم زنكات فرز ألوان أوفست جديدة لأمر شغل ${order.code} ومحملة على العميل`,
        quantity: 1,
        price: platesPrice,
        total: platesPrice,
        unit: 'طقم',
        itemType: 'product'
      });
    }

    if (designFee > 0) {
      invoiceItems.push({
        productId: `DSGN-${order.code}`,
        productCode: `DSGN-${order.code}`,
        batchCode: order.code,
        productName: `تكاليف تصميم وتجهيز فني`,
        description: `تجهيزات وفرز ألوان وتصميم وطباعة تجريبية لأمر شغل ${order.code}`,
        quantity: 1,
        price: designFee,
        total: designFee,
        unit: 'خدمة',
        itemType: 'expense'
      });
    }

    if (shippingFee > 0) {
      invoiceItems.push({
        productId: `SHIP-${order.code}`,
        productCode: `SHIP-${order.code}`,
        batchCode: order.code,
        productName: `مصاريف شحن وتوصيل`,
        description: `رسوم شحن ونقل الطلبية للعميل${deliveryNoteNumber ? ` (إذن: ${deliveryNoteNumber})` : ''}`,
        quantity: 1,
        price: shippingFee,
        total: shippingFee,
        unit: 'شحنة',
        itemType: 'expense'
      });
    }

    if (otherFees > 0) {
      invoiceItems.push({
        productId: `MISC-${order.code}`,
        productCode: `MISC-${order.code}`,
        batchCode: order.code,
        productName: `مصاريف وتجهيزات إضافية`,
        description: order.prepressDetails?.otherFeesDescription || `مصاريف إضافية لأمر شغل ${order.code}`,
        quantity: 1,
        price: otherFees,
        total: otherFees,
        unit: 'خدمة',
        itemType: 'expense'
      });
    }

    // Generate Sales Invoice ID
    const invCount = (salesInvoices?.length || 0) + 1;
    const invId = `INV-${yearStr}-${String(invCount).padStart(4, '0')}`;

    // 4. Create the real Sales Invoice object
    const newInvoice: SalesInvoice = {
      id: invId,
      customerId: order.customerId,
      customerName: customerName,
      companyName: customer?.companyName || order.companyName,
      date: todayStr,
      items: invoiceItems,
      subTotal: finalGrandTotal,
      total: finalGrandTotal,
      paymentMethod: 'اجل',
      invoiceType: 'sale',
      notes: `فاتورة مبيعات عن أمر تشغيل ${order.code} - كمية مسلمة: ${delQty} ${order.unit || ''} (تعاقد: ${order.quantity})${deliveryNoteNumber ? ` - إذن شحن: ${deliveryNoteNumber}` : ''}${deliveryNotes ? ` - ${deliveryNotes}` : ''}${prepressTotal > 0 ? ` [يشمل تجهيزات وشحن: ${prepressTotal.toLocaleString()} ج.م]` : ''}`,
      status: 'active',
      branchId: currentBranchId
    };

    if (setSalesInvoices) {
      setSalesInvoices(prev => [newInvoice, ...prev]);
    }

    // 5. Revenue Entry: Debit Customer, Credit Printing Revenue with the Full Invoice Total
    const revenueEntryId = createJournalEntry({
      description: `فاتورة مبيعات ${invId} - تسليم أمر شغل ${order.code} (كمية: ${delQty} ${order.unit || ''}${prepressTotal > 0 ? ` + تجهيزات وشحن: ${prepressTotal} ج.م` : ''}) - العميل: ${customerName}`,
      date: todayStr,
      referenceType: 'SalesInvoice',
      referenceId: invId,
      branchId: currentBranchId,
      lines: [
        {
          accountId: receivablesAccountId,
          accountName: `العملاء - ${customerName}`,
          debit: finalGrandTotal,
          credit: 0
        },
        {
          accountId: revenueAccountId,
          accountName: revenueAccountName,
          debit: 0,
          credit: finalGrandTotal
        }
      ]
    });

    // 6. COGS Entry: Debit COGS (Printing), Credit WIP (Printing Job)
    let cogsEntryId: string | undefined = undefined;
    if (order.totalActualCost > 0) {
      cogsEntryId = createJournalEntry({
        description: `إقفال تكلفة أوامر تشغيل مطبوعات (COGS) - أمر شغل ${order.code} - فاتورة ${invId}`,
        date: todayStr,
        referenceType: 'SalesInvoice',
        referenceId: invId,
        branchId: currentBranchId,
        lines: [
          {
            accountId: cogsAccountId,
            accountName: cogsAccountName,
            debit: order.totalActualCost,
            credit: 0
          },
          {
            accountId: wipAccountId,
            accountName: wipAccountName,
            debit: 0,
            credit: order.totalActualCost
          }
        ]
      });
    }

    // 7. Mark shipping operation as completed if present
    const newOps = order.operations.map(op => {
      const isShippingStage = op.operationId === 'shipping' ||
        op.name.includes('شحن') ||
        op.name.includes('تسليم للعميل') ||
        op.name.includes('تسليم وشحن');
      if (isShippingStage && op.status !== 'completed') {
        return {
          ...op,
          status: 'completed' as const,
          completedAt: new Date().toISOString(),
          deliveryNoteNumber: deliveryNoteNumber || op.deliveryNoteNumber,
          actualQuantity: delQty
        };
      }
      return op;
    });

    const grossProfit = finalGrandTotal - order.totalActualCost;
    const profitMarginPercent = finalGrandTotal > 0 ? (grossProfit / finalGrandTotal) * 100 : 0;

    // 8. Stock & Warehouse Movement (تسجيل حركة المخزن وكارت الصنف)
    const targetProdName = (order.productTitle || '').trim();
    let matchedProduct = products?.find(p => 
      (p.customerId === order.customerId || !p.customerId) && 
      p.name.trim().toLowerCase() === targetProdName.toLowerCase()
    );

    const actualUnitCost = delQty > 0 ? Math.round((order.totalActualCost / delQty) * 100) / 100 : 0;
    const finalProdId = matchedProduct ? matchedProduct.id : `PROD-CUST-${order.code}`;

    if (!matchedProduct && setProducts) {
      const newInventoryProd: Product = {
        id: finalProdId,
        name: targetProdName,
        sku: order.code,
        category: order.productCategory || 'علب وتغليف كرتون',
        unit: order.unit || 'علبة',
        costPrice: actualUnitCost,
        salePrice: unitPrice,
        quantity: 0,
        productType: 'منتج تام',
        lowStockThreshold: 10,
        customerId: order.customerId,
        customerName: customerName
      };
      setProducts(prev => [newInventoryProd, ...prev]);
    } else if (matchedProduct && setProducts) {
      setProducts(prev => prev.map(p => p.id === matchedProduct!.id ? {
        ...p,
        costPrice: actualUnitCost > 0 ? actualUnitCost : p.costPrice,
        salePrice: unitPrice > 0 ? unitPrice : p.salePrice
      } : p));
    }

    if (setStockTransactions) {
      const nowIso = new Date().toISOString();
      const currentQty = Number(matchedProduct?.quantity) || 0;
      
      const inTx: StockTransaction = {
        id: `STX-IN-${order.code}-${Date.now()}`,
        date: todayStr,
        productId: finalProdId,
        productName: targetProdName,
        type: 'production_in',
        quantityIn: delQty,
        quantityOut: 0,
        unitCost: actualUnitCost,
        totalCost: order.totalActualCost,
        balanceAfter: currentQty + delQty,
        referenceId: order.code,
        referenceType: 'Adjustment',
        notes: `وارد إنتاج تام من أمر تشغيل ${order.code} - كمية ${delQty.toLocaleString()} ${order.unit || ''}`,
        createdAt: nowIso
      };

      const outTx: StockTransaction = {
        id: `STX-OUT-${order.code}-${Date.now() + 1}`,
        date: todayStr,
        productId: finalProdId,
        productName: targetProdName,
        type: 'sale',
        quantityIn: 0,
        quantityOut: delQty,
        unitCost: actualUnitCost,
        totalCost: order.totalActualCost,
        balanceAfter: currentQty,
        referenceId: invId,
        referenceType: 'SalesInvoice',
        notes: `تسليم للعميل ${customerName} بموجب فاتورة مبيعات ${invId} (أمر تشغيل ${order.code})`,
        createdAt: new Date(Date.now() + 1000).toISOString()
      };

      setStockTransactions(prev => [outTx, inTx, ...prev]);
    }

    const updatedOrder: PrintingJobOrder = {
      ...order,
      operations: newOps,
      status: 'delivered',
      unitPrice,
      deliveredQuantity: delQty,
      deliveryNoteNumber: deliveryNoteNumber || undefined,
      clientSalePrice: finalGrandTotal,
      grossProfit,
      profitMarginPercent,
      salesInvoiceId: invId,
      cogsJournalEntryId: cogsEntryId
    };

    setJobOrders(prev => prev.map(o => o.id === order.id ? updatedOrder : o));
    if (viewingJob?.id === order.id) setViewingJob(updatedOrder);

    logAction(`تسليم أمر شغل المطبوعات ${order.code} بالكمية المسلمة ${delQty} ${order.unit || ''} وإصدار فاتورة بيع ${invId} بقيمة ${finalGrandTotal} ج.م`);
    showNotification(`تم تسليم الطلبية بنجاح بالكمية المسلمة (${delQty}) وإصدار فاتورة المبيعات (${invId}) بقيمة ${finalGrandTotal.toLocaleString()} ج.م 📦`, 'success');
    setDeliverModal(null);
  };

  // 1-Page A4 Printable Cost Breakdown Audit Sheet
  const handlePrintCostBreakdown = (order: PrintingJobOrder) => {
    const printWindow = window.open('', '_blank', 'width=950,height=1000');
    if (!printWindow) {
      showNotification('يرجى السماح بالنوافذ المنبثقة للطباعة', 'error');
      return;
    }

    const todayStr = new Date().toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
    const orderQty = order.deliveredQuantity && order.deliveredQuantity > 0 ? order.deliveredQuantity : order.quantity;
    const unitPrice = order.unitPrice && order.unitPrice > 0 ? order.unitPrice : (order.quantity > 0 ? order.clientSalePrice / order.quantity : 0);
    const unitCost = orderQty > 0 ? (order.totalActualCost / orderQty) : 0;
    const totalCost = Number(order.totalActualCost) || 0;

    const rowsHtml = order.operations.map((op, idx) => {
      const isPaper = op.operationId === 'paper_supply' ||
        op.name.includes('ورق خام') ||
        op.name.includes('توريد ورق') ||
        op.name.includes('بكر وشيتات') ||
        (op.unit && (op.unit.trim() === 'طن' || op.unit.trim() === 'كجم'));
      const opCost = Number(op.cost || op.actualCost || op.estimatedCost) || 0;
      const pct = totalCost > 0 ? ((opCost / totalCost) * 100).toFixed(1) : '0.0';
      const opSupplier = suppliers.find(s => s.id === op.supplierId);
      const supplierName = op.executionType === 'internal' ? 'تشغيل داخلي (الورشة)' : (opSupplier?.name || op.supplierName || 'مورد تشغيل');

      let specDetail = '';
      let qtyStr = '';
      let rateStr = '';

      if (isPaper) {
        const l = op.paperSheetLength || order.paperSpecs?.sheetLength || 100;
        const w = op.paperSheetWidth || order.paperSpecs?.sheetWidth || 70;
        const g = op.paperGrammage || order.paperSpecs?.grammage || 300;
        const s = op.paperSheetsCount || order.paperSpecs?.sheetsCount || Math.ceil(order.quantity / 2);
        const weightTon = op.estimatedQuantity || op.actualQuantity || order.paperSpecs?.calculatedWeightTon || 0;
        const rateTon = op.actualRate || op.estimatedRate || order.paperSpecs?.pricePerTon || 0;
        specDetail = `فرخ ${w}×${l} سم • جراماج ${g} جم/م² • كمية الأفرخ: ${Number(s).toLocaleString()} فرخ`;
        qtyStr = `${Number(weightTon).toFixed(3)} طن`;
        rateStr = rateTon > 0 ? `${Number(rateTon).toLocaleString()} ج.م / طن` : '-';
      } else {
        const q = op.actualQuantity || op.estimatedQuantity || op.quantity || 0;
        const r = op.actualRate || op.estimatedRate || 0;
        specDetail = op.notes || (op.executionType === 'internal' ? 'مصنعية داخلية' : 'تشغيل لدى الغير');
        qtyStr = `${Number(q).toLocaleString()} ${op.unit || 'وحدة'}`;
        rateStr = r > 0 ? `${Number(r).toLocaleString()} ج.م` : '-';
      }

      const statusBadge = op.billingStatus === 'confirmed_posted'
        ? `فاتورة: ${op.supplierInvoiceNumber || 'مرحلة'}`
        : op.status === 'completed'
        ? 'مكتمل تشغيلياً'
        : 'تقديري أولي';

      return `
        <tr style="border-bottom: 1px solid #e5e7eb; font-size: 11px;">
          <td style="padding: 6px 8px; text-align: center; font-weight: bold; color: #4b5563;">${idx + 1}</td>
          <td style="padding: 6px 8px; font-weight: bold; color: #111827;">${op.name}</td>
          <td style="padding: 6px 8px; color: #374151;">${supplierName}</td>
          <td style="padding: 6px 8px; color: #4b5563; font-size: 10px;">${specDetail}</td>
          <td style="padding: 6px 8px; text-align: center; font-weight: bold; font-family: monospace;">${qtyStr}</td>
          <td style="padding: 6px 8px; text-align: center; font-family: monospace;">${rateStr}</td>
          <td style="padding: 6px 8px; text-align: left; font-weight: bold; font-family: monospace; color: #047857; font-size: 12px;">${opCost.toLocaleString('en-US')} ج.م</td>
          <td style="padding: 6px 8px; text-align: center; font-weight: bold; color: #6b7280;">${pct}%</td>
          <td style="padding: 6px 8px; text-align: center; font-size: 10px; color: #4b5563;">${statusBadge}</td>
        </tr>
      `;
    }).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="utf-8" />
        <title>كشف تحليل تكاليف أمر شغل ${order.code}</title>
        <style>
          @page { size: A4 portrait; margin: 8mm 10mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body {
            font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif;
            background: #fff;
            color: #111827;
            margin: 0;
            padding: 0;
            font-size: 11px;
            line-height: 1.4;
          }
          .header {
            border-bottom: 2px solid #047857;
            padding-bottom: 8px;
            margin-bottom: 10px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .header-title h1 {
            margin: 0;
            font-size: 18px;
            font-weight: 900;
            color: #064e3b;
          }
          .header-title p {
            margin: 2px 0 0;
            font-size: 10.5px;
            color: #4b5563;
          }
          .meta-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 6px;
            background: #f9fafb;
            border: 1px solid #e5e7eb;
            border-radius: 8px;
            padding: 8px 12px;
            margin-bottom: 12px;
          }
          .meta-item {
            font-size: 10.5px;
          }
          .meta-item span.label {
            color: #6b7280;
            display: block;
            font-size: 9.5px;
            font-weight: 600;
          }
          .meta-item span.val {
            color: #111827;
            font-weight: bold;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 10px;
          }
          th {
            background-color: #065f46;
            color: #ffffff;
            font-weight: bold;
            padding: 6px 8px;
            font-size: 10.5px;
            border: 1px solid #065f46;
          }
          .summary-card {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 8px;
            background: #ecfdf5;
            border: 1.5px solid #10b981;
            border-radius: 8px;
            padding: 10px;
            margin-bottom: 14px;
          }
          .summary-box {
            text-align: center;
          }
          .summary-box .title {
            font-size: 10px;
            color: #065f46;
            font-weight: bold;
            display: block;
          }
          .summary-box .amount {
            font-size: 14px;
            font-weight: 900;
            font-family: monospace;
            color: #064e3b;
          }
          .signatures {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 20px;
            margin-top: 18px;
            padding-top: 10px;
            border-top: 1px dashed #d1d5db;
            text-align: center;
          }
          .sig-box {
            font-size: 10.5px;
            color: #374151;
          }
          .sig-line {
            height: 35px;
            border-bottom: 1px solid #9ca3af;
            margin-bottom: 4px;
          }
          @media print {
            body { -webkit-print-color-adjust: exact; }
            .no-print { display: none !important; }
          }
        </style>
      </head>
      <body>
        <div class="no-print" style="background: #047857; color: white; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-radius: 6px;">
          <span style="font-weight: bold; font-size: 13px;">كشف تحليل تكلفة أمر الشغل (جاهز للطباعة على ورقة واحدة A4)</span>
          <button onclick="window.print()" style="background: #ffffff; color: #064e3b; border: none; padding: 6px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px;">🖨️ طباعة الآن (Print)</button>
        </div>

        <div class="header">
          <div class="header-title">
            <h1>كشف تحليل وتفصيل تكلفة مراحل أمر الشغل</h1>
            <p>أمر تشغيل مطبوعات: <strong>${order.code}</strong> • تاريخ الاستخراج: ${todayStr}</p>
          </div>
          <div style="text-align: left;">
            <div style="font-size: 14px; font-weight: 900; color: #047857;">MediaHive ERP</div>
            <div style="font-size: 10px; color: #6b7280;">قسم تشغيل وإدارة المطبوعات والتكاليف</div>
          </div>
        </div>

        <div class="meta-grid">
          <div class="meta-item">
            <span class="label">العميل:</span>
            <span class="val">${order.customerName}</span>
          </div>
          <div class="meta-item">
            <span class="label">اسم المطبوعة / المنتج:</span>
            <span class="val">${order.productTitle}</span>
          </div>
          <div class="meta-item">
            <span class="label">الكمية المسلمة / المطلوبة:</span>
            <span class="val">${orderQty.toLocaleString()} ${order.unit || 'علبة'}</span>
          </div>
          <div class="meta-item">
            <span class="label">حالة الطلبية:</span>
            <span class="val">${order.status === 'delivered' ? 'مكتملة ومسلمة للعميل' : 'قيد التشغيل والإنتاج'}</span>
          </div>
          <div class="meta-item">
            <span class="label">سعر بيع الوحدة:</span>
            <span class="val font-mono">${unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ج.م</span>
          </div>
          <div class="meta-item">
            <span class="label">تكلفة الوحدة الواحدة:</span>
            <span class="val font-mono" style="color: #047857;">${unitCost.toFixed(3)} ج.م</span>
          </div>
          <div class="meta-item">
            <span class="label">إجمالي سعر البيع (الإيراد):</span>
            <span class="val font-mono" style="color: #047857;">${order.clientSalePrice.toLocaleString('en-US')} ج.م</span>
          </div>
          <div class="meta-item">
            <span class="label">رقم فاتورة المبيعات:</span>
            <span class="val font-mono">${order.salesInvoiceId || 'لم تصدر بعد'}</span>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 30px;">#</th>
              <th>المرحلة التشغيلية</th>
              <th>الجهة المنفذة</th>
              <th>المواصفات والبيان</th>
              <th style="width: 75px;">الكمية/الوزن</th>
              <th style="width: 85px;">فئة السعر</th>
              <th style="width: 95px; text-align: left;">التكلفة (ج.م)</th>
              <th style="width: 45px;">النسبة</th>
              <th style="width: 95px;">الحالة المادية</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="summary-card">
          <div class="summary-box">
            <span class="title">إجمالي تكاليف الإنتاج (WIP / COGS):</span>
            <span class="amount" style="color: #b45309;">${totalCost.toLocaleString('en-US')} ج.م</span>
          </div>
          <div class="summary-box">
            <span class="title">إجمالي سعر البيع المفوتر للعميل:</span>
            <span class="amount" style="color: #047857;">${order.clientSalePrice.toLocaleString('en-US')} ج.م</span>
          </div>
          <div class="summary-box">
            <span class="title">صافي مجمل الربح (هامش الربح %):</span>
            <span class="amount" style="color: ${order.grossProfit >= 0 ? '#047857' : '#b91c1c'};">
              ${order.grossProfit.toLocaleString('en-US')} ج.م (${order.profitMarginPercent.toFixed(1)}%)
            </span>
          </div>
        </div>

        <div class="signatures">
          <div class="sig-box">
            <div class="sig-line"></div>
            <strong>إعداد مسؤول التكاليف والتشغيل</strong>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <strong>مراجعة وتدقيق الحسابات العامة</strong>
          </div>
          <div class="sig-box">
            <div class="sig-line"></div>
            <strong>اعتماد الإدارة العامة</strong>
          </div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.onload = () => {
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
      }, 350);
    };
  };

  // ==================== Feature 5: Consolidated Vendor Invoices ====================
  const [consForm, setConsForm] = useState<{
    supplierId: string;
    invoiceNumber: string;
    date: string;
    paymentMethod: 'نقدي' | 'اجل';
    notes: string;
    lines: {
      jobOrderId: string;
      operationId: PrintingOperationId;
      amount: number;
      notes: string;
    }[];
  }>({
    supplierId: '',
    invoiceNumber: '',
    date: new Date().toISOString().split('T')[0],
    paymentMethod: 'اجل',
    notes: '',
    lines: [{ jobOrderId: '', operationId: 'printing', amount: 0, notes: '' }]
  });

  const handleAddConsolidatedLine = () => {
    setConsForm(prev => ({
      ...prev,
      lines: [...prev.lines, { jobOrderId: '', operationId: 'printing', amount: 0, notes: '' }]
    }));
  };

  const handleRemoveConsolidatedLine = (idx: number) => {
    setConsForm(prev => ({
      ...prev,
      lines: prev.lines.filter((_, i) => i !== idx)
    }));
  };

  const handleSaveConsolidatedInvoice = () => {
    if (!consForm.supplierId) {
      showNotification('يرجى اختيار المورد أولاً', 'error');
      return;
    }
    if (consForm.lines.some(l => !l.jobOrderId || l.amount <= 0)) {
      showNotification('يرجى تحديد أمر الشغل والمبلغ لجميع بنود الفاتورة', 'error');
      return;
    }

    const supplier = suppliers.find(s => s.id === consForm.supplierId);
    const supplierName = supplier?.name || supplier?.companyName || 'مورد مجمع';
    const totalAmount = consForm.lines.reduce((sum, l) => sum + Number(l.amount || 0), 0);

    const formattedLines: ConsolidatedVendorInvoiceLine[] = consForm.lines.map(line => {
      const order = jobOrders.find(o => o.id === line.jobOrderId);
      const opDef = operationsCatalog.find(d => d.id === line.operationId) || STANDARD_PRINTING_OPERATIONS.find(d => d.id === line.operationId);
      return {
        id: `CL-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        jobOrderId: line.jobOrderId,
        jobOrderCode: order?.code || 'طلب غير معروف',
        customerName: order?.customerName || '',
        operationId: line.operationId,
        operationName: opDef?.name || line.operationId,
        amount: Number(line.amount) || 0,
        notes: line.notes
      };
    });

    // Generate real Purchase Invoice for supplier
    const pinvCount = (purchaseInvoices?.length || 0) + 1;
    const yearStr = consForm.date.split('-')[0] || new Date().getFullYear().toString();
    const cleanConsNum = (consForm.invoiceNumber && consForm.invoiceNumber.trim() !== '0') ? consForm.invoiceNumber.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const pInvId = cleanConsNum 
      ? `PINV-CONS-${cleanConsNum}-${Date.now().toString().slice(-4)}` 
      : `PINV-CONS-${yearStr}-${String(pinvCount).padStart(4, '0')}`;

    const newPurchaseInvoice: PurchaseInvoice = {
      id: pInvId,
      supplierId: consForm.supplierId,
      supplierName,
      companyName: supplier?.companyName,
      date: consForm.date,
      items: formattedLines.map(line => ({
        productId: `SRV-${line.operationId}`,
        productName: `${line.operationName} (أمر شغل ${line.jobOrderCode} - ${line.customerName})`,
        quantity: 1,
        price: line.amount,
        total: line.amount,
        unit: 'عدد',
        itemType: 'expense',
        cost: line.amount
      })),
      subTotal: totalAmount,
      total: totalAmount,
      paymentMethod: consForm.paymentMethod,
      invoiceType: 'purchase',
      notes: `فاتورة مورد مجمعة رقم ${consForm.invoiceNumber || ''} موزعة على ${formattedLines.length} طلبيات${consForm.notes ? ` - ${consForm.notes}` : ''}`,
      status: 'active',
      branchId: currentBranchId
    };

    if (setPurchaseInvoices) {
      setPurchaseInvoices(prev => [newPurchaseInvoice, ...prev]);
    }

    // Create single Journal Entry: Credit Supplier, Debit WIP split per job
    const jeLines = [
      {
        accountId: payablesAccountId,
        accountName: `الموردين - ${supplierName}`,
        debit: 0,
        credit: totalAmount
      },
      ...formattedLines.map(line => ({
        accountId: wipAccountId,
        accountName: `${wipAccountName} (${line.jobOrderCode} - ${line.operationName})`,
        debit: line.amount,
        credit: 0
      }))
    ];

    const jeId = createJournalEntry({
      description: `فاتورة مشتريات ${pInvId} - فاتورة مجمعة لمورد (${supplierName}) رقم ${consForm.invoiceNumber || 'بدون'} عن ${formattedLines.length} طلبيات`,
      date: consForm.date,
      referenceType: 'PurchaseInvoice',
      referenceId: pInvId,
      branchId: currentBranchId,
      lines: jeLines
    });

    // Update costs on the respective Job Orders
    setJobOrders(prevOrders => {
      return prevOrders.map(order => {
        const matchingLines = formattedLines.filter(l => l.jobOrderId === order.id);
        if (matchingLines.length === 0) return order;

        const updatedOps = [...order.operations];
        matchingLines.forEach(line => {
          const opIndex = updatedOps.findIndex(o => o.operationId === line.operationId);
          if (opIndex >= 0) {
            updatedOps[opIndex] = {
              ...updatedOps[opIndex],
              supplierId: consForm.supplierId,
              supplierName,
              cost: Number(updatedOps[opIndex].cost || 0) + line.amount,
              actualCost: Number(updatedOps[opIndex].cost || 0) + line.amount,
              supplierInvoiceNumber: consForm.invoiceNumber,
              billingStatus: 'confirmed_posted',
              reconciledAt: new Date().toISOString(),
              status: 'completed',
              journalEntryId: jeId,
              purchaseInvoiceId: pInvId,
              completedAt: new Date().toISOString()
            };
          }
        });

        const totalCost = updatedOps.reduce((sum, o) => sum + (o.status === 'completed' ? (Number(o.cost) || 0) : 0), 0);
        const grossProfit = order.clientSalePrice - totalCost;
        const profitMarginPercent = order.clientSalePrice > 0 ? (grossProfit / order.clientSalePrice) * 100 : 0;

        return {
          ...order,
          operations: updatedOps,
          totalActualCost: totalCost,
          grossProfit,
          profitMarginPercent
        };
      });
    });

    const newConsInvoice: ConsolidatedVendorInvoice = {
      id: `CONS_${Date.now()}`,
      invoiceNumber: consForm.invoiceNumber || `INV-${Date.now()}`,
      date: consForm.date,
      supplierId: consForm.supplierId,
      supplierName,
      totalAmount,
      paymentMethod: consForm.paymentMethod,
      lines: formattedLines,
      journalEntryId: jeId,
      purchaseInvoiceId: pInvId,
      createdAt: new Date().toISOString(),
      notes: consForm.notes
    };

    setConsolidatedInvoices(prev => [newConsInvoice, ...prev]);
    logAction(`تسجيل فاتورة مجمعة للمورد ${supplierName} بقيمة ${totalAmount} ج.م لـ ${formattedLines.length} طلبيات`);
    showNotification('تم تسجيل الفاتورة المجمعة وترحيل القيود وتحديث الطلبيات بنجاح ✅', 'success');
    setIsConsolidatedModalOpen(false);
  };

  const handleDeleteConsolidatedInvoice = (consId: string) => {
    const cons = consolidatedInvoices.find(c => c.id === consId);
    if (!cons) return;
    if (!window.confirm(`هل أنت متأكد من حذف الفاتورة المجمعة للمورد (${cons.supplierName})؟ سيتم إلغاء فاتورة المشتريات والقيود المرتبطة بها.`)) return;

    if (cons.purchaseInvoiceId && setPurchaseInvoices) {
      setPurchaseInvoices(prev => prev.filter(p => p.id !== cons.purchaseInvoiceId));
    }
    if (deleteJournalEntryByReference) {
      if (cons.purchaseInvoiceId) deleteJournalEntryByReference(cons.purchaseInvoiceId);
      if (cons.journalEntryId) deleteJournalEntryByReference(cons.journalEntryId);
      if (cons.invoiceNumber) deleteJournalEntryByReference(cons.invoiceNumber);
    }
    if (setJournalEntries) {
      setJournalEntries(prev => prev.filter(e => 
        e.id !== cons.journalEntryId && 
        e.referenceId !== cons.purchaseInvoiceId && 
        e.referenceId !== cons.invoiceNumber
      ));
    }
    setConsolidatedInvoices(prev => prev.filter(c => c.id !== consId));
    logAction(`حذف فاتورة مورد مجمعة: ${cons.supplierName} بقيمة ${cons.totalAmount}`);
    showNotification(`تم حذف الفاتورة المجمعة وإلغاء الاستحقاق بنجاح ✅`, 'success');
  };

  return (
    <div className="space-y-6 pb-12 font-sans" dir="rtl">
      {/* ==================== Top Header & Action Bar ==================== */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-3xl p-2.5 bg-indigo-50 text-indigo-700 rounded-xl">🖨️</span>
            <div>
              <h1 className="text-2xl font-black text-gray-800 tracking-tight">أوامر تشغيل المطبوعات والتوريدات</h1>
              <p className="text-xs text-gray-500 font-medium mt-0.5">
                إدارة ملفات تشغيل المطبوعات الورقية بالـ 18 مرحلة (تصنيع لدى الغير / داخلي) والربحية الحية
              </p>
            </div>
          </div>
        </div>

        {/* Top Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {hasPerm('create_printing_job') && (
            <button
              onClick={() => handleOpenCreateModal()}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-4 rounded-xl flex items-center gap-2 shadow-sm text-sm transition-all"
            >
              <span>➕</span>
              <span>أمر شغل مطبوعات جديد</span>
            </button>
          )}

          <button
            onClick={() => setIsConsolidatedModalOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-3.5 rounded-xl flex items-center gap-2 shadow-sm text-sm transition-all"
            title="تسجيل فاتورة مورد مجمعة تضم أكثر من أمر شغل (الميزة 5)"
          >
            <span>🧾</span>
            <span>فاتورة مورد مجمعة</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsManageOperationsModalOpen(true);
              setOpModalMode('list');
              setOpSearchQuery('');
            }}
            className="bg-white hover:bg-slate-50 text-gray-700 border border-gray-300 font-bold py-2.5 px-3.5 rounded-xl flex items-center gap-2 shadow-2xs text-sm transition-all"
            title="إعدادات وتخصيص مراحل وعمليات الطباعة والكرتون (إضافة، تعديل، حذف)"
          >
            <span>⚙️</span>
            <span>إدارة وتخصيص العمليات ({operationsCatalog.length})</span>
          </button>
        </div>
      </div>

      {/* ==================== Navigation Tabs ==================== */}
      <div className="flex border-b border-gray-200 gap-4 bg-white px-4 rounded-xl shadow-sm">
        <button
          onClick={() => setActiveTab('orders')}
          className={`py-3.5 px-4 font-bold text-sm border-b-2 flex items-center gap-2 transition-all ${
            activeTab === 'orders'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <span>📋</span>
          <span>أوامر الشغل ({jobOrders.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('consolidated')}
          className={`py-3.5 px-4 font-bold text-sm border-b-2 flex items-center gap-2 transition-all ${
            activeTab === 'consolidated'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <span>🧾</span>
          <span>فواتير الموردين المجمعة ({consolidatedInvoices.length})</span>
        </button>



        <button
          onClick={() => setActiveTab('kiosk')}
          className={`py-3.5 px-4 font-bold text-sm border-b-2 flex items-center gap-2 transition-all ${
            activeTab === 'kiosk'
              ? 'border-emerald-600 text-emerald-800 bg-emerald-50/60'
              : 'border-transparent text-gray-500 hover:text-emerald-700'
          }`}
        >
          <span>🖥️</span>
          <span>شاشات صالة الإنتاج (Kiosk)</span>
          <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-1.5 py-0.5 rounded-full">
            شاشات الماكينات
          </span>
        </button>

        <button
          onClick={() => setActiveTab('tooling')}
          className={`py-3.5 px-4 font-bold text-sm border-b-2 flex items-center gap-2 transition-all ${
            activeTab === 'tooling'
              ? 'border-amber-600 text-amber-800 bg-amber-50/60'
              : 'border-transparent text-gray-500 hover:text-amber-700'
          }`}
        >
          <span>🗄️</span>
          <span>سجل عُهد الزنكات والفورم ({toolingAssets.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('customerPaper')}
          className={`py-3.5 px-4 font-bold text-sm border-b-2 flex items-center gap-2 transition-all ${
            activeTab === 'customerPaper'
              ? 'border-cyan-600 text-cyan-800 bg-cyan-50/60'
              : 'border-transparent text-gray-500 hover:text-cyan-700'
          }`}
        >
          <span>📜</span>
          <span>خامات العملاء ({customerPaperTransactions.length})</span>
        </button>
      </div>

      {/* ==================== TAB: TOOLING CUSTODY REGISTER ==================== */}
      {activeTab === 'tooling' && setToolingAssets && (
        <ToolingRegistryTab
          toolingAssets={toolingAssets}
          setToolingAssets={setToolingAssets}
          customers={customers}
          currentBranchId={currentBranchId}
        />
      )}

      {/* ==================== TAB: CUSTOMER PAPER CUSTODY ==================== */}
      {activeTab === 'customerPaper' && setCustomerPaperTransactions && (
        <CustomerPaperTab
          transactions={customerPaperTransactions}
          setTransactions={setCustomerPaperTransactions}
          customers={customers}
          jobOrders={jobOrders}
          currentBranchId={currentBranchId}
        />
      )}

      {/* ==================== TAB 1: JOB ORDERS ==================== */}
      {activeTab === 'orders' && (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-100 p-4 rounded-xl shadow-sm">
              <span className="text-xs font-bold text-indigo-700">إجمالي الأوامر</span>
              <div className="text-2xl font-black text-indigo-900 mt-1">{kpis.totalOrders} أمر</div>
              <span className="text-xs text-indigo-600 font-medium">({kpis.inProgress} قيد التنفيذ)</span>
            </div>

            <div className="bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100 p-4 rounded-xl shadow-sm">
              <span className="text-xs font-bold text-emerald-700">إجمالي مبيعات المطبوعات</span>
              <div className="text-2xl font-black text-emerald-900 mt-1">
                {kpis.totalRevenue.toLocaleString('en-US')} ج.م
              </div>
              <span className="text-xs text-emerald-600 font-medium">قيمة الفواتير المسندة</span>
            </div>

            <div className="bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-100 p-4 rounded-xl shadow-sm">
              <span className="text-xs font-bold text-amber-700">إجمالي تكاليف التشغيل (الورش والمطابع)</span>
              <div className="text-2xl font-black text-amber-900 mt-1">
                {kpis.totalCost.toLocaleString('en-US')} ج.م
              </div>
              <span className="text-xs text-amber-600 font-medium">تكاليف منفذة لدى الغير/داخلي</span>
            </div>

            <div className="bg-gradient-to-br from-purple-50 to-violet-50 border border-purple-100 p-4 rounded-xl shadow-sm">
              <span className="text-xs font-bold text-purple-700">أوامر مكتملة ومسلمة</span>
              <div className="text-2xl font-black text-purple-900 mt-1">
                {kpis.delivered} أمر
              </div>
              <span className="text-xs text-purple-600 font-medium">تم إنجازها بنجاح</span>
            </div>
          </div>

          {/* Filters Bar */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex items-center gap-3 flex-1 min-w-[280px]">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="ابحث برقم الأمر، اسم العميل، أو اسم المطبوع..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-4 pr-10 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
                <span className="absolute right-3 top-2.5 text-gray-400">🔍</span>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="p-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">كل الحالات</option>
                <option value="in_progress">قيد التشغيل ⏳</option>
                <option value="completed">مكتمل التشغيل ✅</option>
                <option value="delivered">تم التسليم للعميل 📦</option>
                <option value="draft">مسودة</option>
              </select>

              <select
                value={customerFilter}
                onChange={e => setCustomerFilter(e.target.value)}
                className="p-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 max-w-[200px]"
              >
                <option value="all">كل العملاء</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Orders Table */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="p-3.5 text-xs font-bold text-gray-600">كود الأمر</th>
                    <th className="p-3.5 text-xs font-bold text-gray-600">العميل</th>
                    <th className="p-3.5 text-xs font-bold text-gray-600">المطبوع والكمية</th>
                    <th className="p-3.5 text-xs font-bold text-gray-600">سعر البيع</th>
                    <th className="p-3.5 text-xs font-bold text-gray-600">التكلفة الفعلية</th>
                    <th className="p-3.5 text-xs font-bold text-gray-600">صافي الربح (%)</th>
                    <th className="p-3.5 text-xs font-bold text-gray-600">مراحل التشغيل</th>
                    <th className="p-3.5 text-xs font-bold text-gray-600">الحالة</th>
                    <th className="p-3.5 text-xs font-bold text-gray-600 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {filteredOrders.map(order => {
                    const completedOps = order.operations.filter(o => o.status === 'completed').length;
                    const totalOps = order.operations.length;
                    const progressPercent = totalOps > 0 ? (completedOps / totalOps) * 100 : 0;

                    return (
                      <tr key={order.id} className="hover:bg-indigo-50/30 transition-colors">
                        <td className="p-3.5 font-mono font-bold text-indigo-700">
                          {order.code}
                          <div className="text-[10px] text-gray-400 font-sans">{order.date}</div>
                        </td>

                        <td className="p-3.5 font-bold text-gray-800">
                          {order.customerName}
                          {order.companyName && (
                            <div className="text-xs text-gray-500 font-normal">{order.companyName}</div>
                          )}
                        </td>

                        <td className="p-3.5">
                          <span className="font-semibold text-gray-800">{order.productTitle}</span>
                          <div className="text-xs text-gray-500">
                            {order.quantity.toLocaleString('en-US')} {order.unit}
                          </div>
                        </td>

                        <td className="p-3.5 font-bold text-gray-800">
                          <div>{order.clientSalePrice.toLocaleString('en-US')} ج.م</div>
                          <div className="text-[11px] text-indigo-700 font-semibold mt-0.5">
                            سعر الوحدة: {(order.unitPrice || (order.quantity > 0 ? order.clientSalePrice / order.quantity : 0)).toLocaleString('en-US', { maximumFractionDigits: 3 })} ج.م
                          </div>
                        </td>

                        <td className="p-3.5 font-semibold text-amber-700">
                          <button
                            type="button"
                            onClick={() => setCostBreakdownOrder(order)}
                            className="hover:underline flex items-center gap-1 font-mono font-bold text-amber-800 hover:text-amber-950 cursor-pointer"
                            title="اضغط لعرض تفصيل تكلفة كل مرحلة وطباعتها في صفحة واحدة A4"
                          >
                            <span>{order.totalActualCost.toLocaleString('en-US')} ج.م</span>
                            <span className="text-[10px] bg-amber-100 text-amber-900 px-1 py-0.5 rounded font-black">📊</span>
                          </button>
                        </td>

                        <td className="p-3.5">
                          <div className={`font-bold ${order.grossProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {order.grossProfit.toLocaleString('en-US')} ج.م
                          </div>
                          <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                            order.profitMarginPercent >= 25 ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {order.profitMarginPercent.toFixed(1)}%
                          </span>
                        </td>

                        {/* Progress Stepper Bar */}
                        <td className="p-3.5 min-w-[140px]">
                          <div className="flex items-center justify-between text-xs font-bold text-gray-600 mb-1">
                            <span>{completedOps} من {totalOps} مراحل</span>
                            <span>{progressPercent.toFixed(0)}%</span>
                          </div>
                          <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-indigo-600 h-2 transition-all duration-300"
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                        </td>

                        {/* Status Badge & Invoice Link */}
                        <td className="p-3.5">
                          {order.status === 'delivered' ? (
                            <div className="flex flex-col gap-1">
                              <span className="bg-emerald-100 text-emerald-800 font-bold px-2.5 py-1 rounded-full text-xs inline-flex items-center gap-1">
                                <span>📦</span> تم التسليم
                              </span>
                              {order.salesInvoiceId && (
                                <button
                                  onClick={() => onNavigate && onNavigate('sales')}
                                  className="text-[11px] font-bold text-blue-700 hover:text-blue-900 hover:underline flex items-center gap-1"
                                  title="فتح شاشة فواتير المبيعات"
                                >
                                  <span>🧾</span> {order.salesInvoiceId}
                                </button>
                              )}
                            </div>
                          ) : order.status === 'completed' ? (
                            <span className="bg-blue-100 text-blue-800 font-bold px-2.5 py-1 rounded-full text-xs inline-flex items-center gap-1">
                              <span>✅</span> مكتمل
                            </span>
                          ) : (
                            <span className="bg-amber-100 text-amber-800 font-bold px-2.5 py-1 rounded-full text-xs inline-flex items-center gap-1">
                              <span>⏳</span> قيد التشغيل
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="p-3.5 text-center space-x-1.5 space-x-reverse">
                          <button
                            onClick={() => setViewingJob(order)}
                            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all"
                            title="فتح ملف أمر الشغل والتشغيل"
                          >
                            👁️ ملف الشغل
                          </button>

                          <button
                            onClick={() => setCostBreakdownOrder(order)}
                            className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2 py-1.5 rounded-lg text-xs font-bold transition-all"
                            title="عرض تفصيل تكلفة كل مرحلة وطباعة كشف التكاليف A4"
                          >
                            📊 كشف التكلفة
                          </button>

                          {hasPerm('duplicate_printing_job') && (
                            <button
                              onClick={() => handleDuplicateJob(order)}
                              className="bg-teal-50 hover:bg-teal-100 text-teal-700 px-2 py-1.5 rounded-lg text-xs font-bold transition-all"
                              title="تكرار الطلبية بضغطة زر (الميزة 4)"
                            >
                              🔄 تكرار
                            </button>
                          )}

                          {order.status !== 'delivered' && (
                            <button
                              onClick={() => handleOpenCreateModal(order)}
                              className="bg-amber-50 hover:bg-amber-100 text-amber-700 px-2 py-1.5 rounded-lg text-xs font-bold transition-all"
                              title="تعديل أمر الشغل والكمية والأسعار"
                            >
                              ✏️ تعديل
                            </button>
                          )}

                          <button
                            onClick={() => handleDeleteJobOrder(order.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-700 px-2 py-1.5 rounded-lg text-xs font-bold transition-all"
                            title="حذف أمر الشغل بالكامل وتنظيف القيود والفواتير المرتبطة"
                          >
                            🗑️ حذف
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredOrders.length === 0 && (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-gray-500 font-medium">
                        لا توجد أوامر تشغيل مطبوعات تطابق البحث. يمكنك إنشاء أمر شغل جديد الآن!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: CONSOLIDATED INVOICES (FEATURE 5) ==================== */}
      {activeTab === 'consolidated' && (
        <div className="space-y-6">
          <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl flex items-center justify-between">
            <div>
              <h3 className="font-bold text-emerald-900 text-sm">💡 الفواتير المجمعة للموردين (Feature 5)</h3>
              <p className="text-xs text-emerald-700 mt-0.5">
                تتيح لك إثبات فاتورة واحدة من المطبعة أو تاجر الورق تضم مصنعيات عدة طلبيات لعملاء مختلفين وتوزيع التكلفة تلقائياً على كل أمر شغل.
              </p>
            </div>
            <button
              onClick={() => setIsConsolidatedModalOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
            >
              <span>➕</span>
              <span>تسجيل فاتورة مجمعة جديدة</span>
            </button>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <table className="w-full text-right text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="p-3.5 text-xs font-bold text-gray-600">رقم الفاتورة</th>
                  <th className="p-3.5 text-xs font-bold text-gray-600">التاريخ</th>
                  <th className="p-3.5 text-xs font-bold text-gray-600">المورد</th>
                  <th className="p-3.5 text-xs font-bold text-gray-600">عدد الطلبيات المغطاة</th>
                  <th className="p-3.5 text-xs font-bold text-gray-600">إجمالي الفاتورة</th>
                  <th className="p-3.5 text-xs font-bold text-gray-600">طريقة السداد</th>
                  <th className="p-3.5 text-xs font-bold text-gray-600">تفاصيل البنود</th>
                  <th className="p-3.5 text-xs font-bold text-gray-600 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {consolidatedInvoices.map(inv => (
                  <tr key={inv.id} className="hover:bg-gray-50">
                    <td className="p-3.5 font-mono font-bold text-gray-800">{inv.invoiceNumber}</td>
                    <td className="p-3.5 text-gray-600">{inv.date}</td>
                    <td className="p-3.5 font-bold text-emerald-800">{inv.supplierName}</td>
                    <td className="p-3.5 font-semibold text-gray-700">{inv.lines.length} طلبية</td>
                    <td className="p-3.5 font-black text-emerald-700">
                      {inv.totalAmount.toLocaleString('en-US')} ج.م
                    </td>
                    <td className="p-3.5">
                      <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-xs font-bold">
                        {inv.paymentMethod}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1">
                        {inv.lines.map((l, idx) => (
                          <span key={idx} className="bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded text-xs">
                            {l.jobOrderCode} ({l.operationName}): {l.amount.toLocaleString('en-US')} ج.م
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-3.5 text-center">
                      <button
                        onClick={() => handleDeleteConsolidatedInvoice(inv.id)}
                        className="bg-red-50 hover:bg-red-100 text-red-700 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all"
                        title="حذف الفاتورة المجمعة وإلغاء الاستحقاق"
                      >
                        🗑️ حذف
                      </button>
                    </td>
                  </tr>
                ))}

                {consolidatedInvoices.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-gray-500 font-medium">
                      لا توجد فواتير موردين مجمعة مسجلة حتى الآن.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: SHOP FLOOR / KIOSK VIEW (شاشات الماكينات) ==================== */}
      {activeTab === 'kiosk' && (
        <div className="space-y-6">
          {/* Kiosk Station Selector Bar */}
          <div className="bg-slate-900 p-4 rounded-2xl shadow-lg border border-slate-800 text-white">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></span>
                  <h2 className="text-lg font-black tracking-tight">شاشات صالة الإنتاج والماكينات (Kiosk Floor Mode)</h2>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  واجهة لمس مخصصة لعمال الماكينات لمتابعة وبدء وتسليم مراحل التشغيل بدون أي بيانات مالية سرية
                </p>
              </div>

              <div className="bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-700 text-xs font-bold text-amber-400">
                🔒 وضع أمان صالة الإنتاج: حجب الأسعار والأرباح وحسابات العملاء تلقائياً
              </div>
            </div>

            {/* Station Quick Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
              {operationsCatalog.map(st => {
                const count = jobOrders.filter(o => 
                  o.status !== 'delivered' && 
                  o.status !== 'cancelled' && 
                  o.operations.some(op => op.operationId === st.id && op.status !== 'completed')
                ).length;
                const isSelected = kioskStation === st.id;

                return (
                  <button
                    key={st.id}
                    onClick={() => setKioskStation(st.id as PrintingOperationId)}
                    className={`px-4 py-3 rounded-xl font-bold text-xs whitespace-nowrap flex items-center gap-2 transition-all ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/40 ring-2 ring-indigo-400'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    <span className="text-base">{st.icon}</span>
                    <span>{st.name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-900 text-slate-400'
                    }`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Current Station Active Queue */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {kioskJobs.map(({ order, op, opIndex }) => {
              const isPending = op.status === 'pending';
              const isInProgress = op.status === 'in_progress';
              const isDone = op.status === 'completed';
              const specs = order.cartonSpecs;

              return (
                <div
                  key={order.id}
                  className={`bg-white rounded-2xl border-2 transition-all shadow-sm overflow-hidden flex flex-col justify-between ${
                    isInProgress
                      ? 'border-indigo-600 ring-2 ring-indigo-200'
                      : isDone
                      ? 'border-emerald-300 bg-emerald-50/20'
                      : 'border-gray-200'
                  }`}
                >
                  <div className="p-5 space-y-4">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xl font-black font-mono text-indigo-900 bg-indigo-50 px-2.5 py-0.5 rounded-lg">
                            {order.code}
                          </span>
                          <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                            isInProgress
                              ? 'bg-amber-100 text-amber-800 animate-pulse'
                              : isDone
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-gray-100 text-gray-700'
                          }`}>
                            {isInProgress ? '⚡ جاري العمل على الماكينة' : isDone ? '✅ مكتملة ومسلّمة' : '⏳ في انتظار التشغيل'}
                          </span>
                        </div>
                        <h3 className="font-black text-gray-900 text-base mt-1.5">{order.productTitle}</h3>
                        <p className="text-xs text-gray-500 font-medium">العميل: {order.customerName}</p>
                      </div>

                      <div className="text-left bg-gray-50 p-2.5 rounded-xl border border-gray-200 min-w-[100px]">
                        <span className="text-[10px] font-bold text-gray-500 block">الكمية المطلوبة</span>
                        <span className="text-lg font-black text-gray-900 font-mono">
                          {order.quantity.toLocaleString('en-US')}
                        </span>
                        <span className="text-[10px] font-bold text-gray-600 block">{order.unit}</span>
                      </div>
                    </div>

                    {/* Technical Specs & Carton Layout Box */}
                    {specs ? (
                      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2 text-xs">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                          <span className="font-bold text-slate-700 flex items-center gap-1.5">
                            <span>📦</span>
                            <span>{specs.structureName}</span>
                          </span>
                          {specs.fluteType && (
                            <span className="bg-indigo-100 text-indigo-800 font-black px-2 py-0.5 rounded text-[11px]">
                              {specs.fluteType} {specs.topPaperType ? `+ ${specs.topPaperType}` : ''}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-slate-700 font-medium">
                          {specs.length && specs.width && specs.height ? (
                            <div>• الأبعاد: <strong className="font-mono text-slate-900">{specs.length} × {specs.width} × {specs.height}</strong> سم</div>
                          ) : null}
                          <div>• مسطح التكسير: <strong className="font-mono text-indigo-700">{specs.blankLength} × {specs.blankWidth}</strong> سم</div>
                          <div>• مقاس الفرخ: <strong className="font-mono text-slate-900">{specs.sheetLength} × {specs.sheetWidth}</strong> سم</div>
                          <div>• عدد العلب بالفرخ: <strong className="font-mono text-emerald-700">{specs.upsPerSheet} علبة</strong></div>
                          <div className="col-span-2 text-amber-900 bg-amber-50 p-1.5 rounded border border-amber-200 font-bold">
                            ⚠️ إجمالي الأفرخ المطلوب سحبها لهذه الماكينة: <span className="font-mono text-sm">{specs.totalSheetsRequired.toLocaleString('en-US')}</span> فرخ
                          </div>
                        </div>

                        {/* Mini Imposition Grid */}
                        <div className="pt-2 border-t border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 block mb-1">
                            مخطط رص وتقسيم العلب بالفرخ ({specs.upsPerSheet} علبة):
                          </span>
                          <div className="w-full bg-slate-200 p-2 rounded-lg border border-slate-300 flex items-center justify-center">
                            <div className="grid gap-1 bg-white p-1 rounded border border-slate-300 w-full max-w-[200px]" style={{
                              gridTemplateColumns: `repeat(${Math.min(specs.upsPerSheet > 4 ? 4 : specs.upsPerSheet, 4)}, minmax(0, 1fr))`
                            }}>
                              {Array.from({ length: Math.min(specs.upsPerSheet, 12) }).map((_, i) => (
                                <div key={i} className="h-6 bg-indigo-100 border border-indigo-300 rounded text-[9px] font-bold text-indigo-700 flex items-center justify-center">
                                  علبة {i + 1}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 text-xs text-gray-700">
                        <span className="font-bold text-gray-800">مواصفات المطبوع التجاري:</span>
                        <div className="mt-1 font-medium">{order.productTitle} - كمية: {order.quantity.toLocaleString('en-US')} {order.unit}</div>
                      </div>
                    )}

                    {order.notes && (
                      <div className="text-xs bg-yellow-50/80 border border-yellow-200 p-2.5 rounded-lg text-yellow-900">
                        <span className="font-bold">ملاحظات فنية:</span> {order.notes}
                      </div>
                    )}

                    {isDone && (
                      <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl text-xs flex justify-between items-center text-emerald-900 font-bold">
                        <span>✓ تم إنجاز المرحلة</span>
                        <span>سليم: {(op.goodQuantity ?? order.quantity).toLocaleString('en-US')} | هالك: {op.scrapQuantity ?? 0}</span>
                      </div>
                    )}
                  </div>

                  {/* Kiosk Action Buttons */}
                  <div className="p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-3">
                    {isPending ? (
                      <button
                        onClick={() => handleStartKioskStage(order.id, opIndex)}
                        className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.98]"
                      >
                        <span className="text-lg">▶️</span>
                        <span>بدء التشغيل على الماكينة</span>
                      </button>
                    ) : isInProgress ? (
                      <div className="flex items-center gap-2 w-full">
                        <button
                          onClick={() => {
                            const reason = window.prompt('سبب التوقف أو العطل المؤقت:');
                            if (reason) logAction(`توقف مرحلة (${op.name}) بأمر شغل ${order.code}: ${reason}`);
                          }}
                          className="px-3 py-3 bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold rounded-xl text-xs"
                          title="تسجيل عطل أو توقف مؤقت"
                        >
                          ⏸️ عطل / توقف
                        </button>

                        <button
                          onClick={() => handleOpenKioskComplete(order, opIndex)}
                          className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/30 transition-all active:scale-[0.98]"
                        >
                          <span className="text-lg">✅</span>
                          <span>إنهاء وتسليم للمرحلة التالية</span>
                        </button>
                      </div>
                    ) : (
                      <div className="w-full text-center py-2 text-xs font-bold text-emerald-700">
                        تم تسليم هذه المرحلة للمحطة اللاحقة ✓
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {kioskJobs.length === 0 && (
              <div className="col-span-1 md:col-span-2 p-12 text-center bg-white rounded-2xl border border-gray-200 space-y-3">
                <span className="text-5xl block">🎉</span>
                <h3 className="text-lg font-black text-gray-800">لا توجد طلبيات قيد الانتظار في هذه المحطة حالياً</h3>
                <p className="text-xs text-gray-500 max-w-md mx-auto">
                  جميع أوامر الشغل الخاصة بمحطة ({operationsCatalog.find(o => o.id === kioskStation)?.name || STANDARD_PRINTING_OPERATIONS.find(o => o.id === kioskStation)?.name || kioskStation}) إما تم إنجازها أو لم تصل بعد من المراحل السابقة.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL: KIOSK STAGE COMPLETION ==================== */}
      {kioskConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-100">
            <div className="bg-emerald-700 p-5 text-white flex justify-between items-center">
              <div>
                <h2 className="text-lg font-black">تسجيل إنهاء المرحلة وتسليمها</h2>
                <p className="text-xs text-emerald-100 mt-0.5">
                  أمر شغل: {kioskConfirmModal.orderCode} | المرحلة: {kioskConfirmModal.opName}
                </p>
              </div>
              <button
                onClick={() => setKioskConfirmModal(null)}
                className="text-white hover:text-emerald-200 text-2xl font-bold"
              >
                &times;
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Good Units Count */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  العدد السليم المنجز *
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setKioskConfirmModal(prev => prev ? ({ ...prev, goodQty: Math.max(0, prev.goodQty - 50) }) : null)}
                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold text-xs"
                  >
                    -50
                  </button>
                  <input
                    type="number"
                    value={kioskConfirmModal.goodQty}
                    onChange={e => setKioskConfirmModal(prev => prev ? ({ ...prev, goodQty: Number(e.target.value) || 0 }) : null)}
                    className="w-full p-3 border-2 border-emerald-400 rounded-xl text-center text-xl font-black text-emerald-800"
                  />
                  <button
                    type="button"
                    onClick={() => setKioskConfirmModal(prev => prev ? ({ ...prev, goodQty: prev.goodQty + 50 }) : null)}
                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold text-xs"
                  >
                    +50
                  </button>
                </div>
              </div>

              {/* Scrap / Waste Units Count */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  عدد الوحدات التالفة / الهالك (أفرخ ضبط أو تلف)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setKioskConfirmModal(prev => prev ? ({ ...prev, scrapQty: Math.max(0, prev.scrapQty - 5) }) : null)}
                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold text-xs"
                  >
                    -5
                  </button>
                  <input
                    type="number"
                    value={kioskConfirmModal.scrapQty}
                    onChange={e => setKioskConfirmModal(prev => prev ? ({ ...prev, scrapQty: Number(e.target.value) || 0 }) : null)}
                    className="w-full p-2.5 border-2 border-rose-300 rounded-xl text-center text-lg font-black text-rose-700"
                  />
                  <button
                    type="button"
                    onClick={() => setKioskConfirmModal(prev => prev ? ({ ...prev, scrapQty: prev.scrapQty + 5 }) : null)}
                    className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-bold text-xs"
                  >
                    +5
                  </button>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">ملاحظات المشغل / الوردية (اختياري)</label>
                <textarea
                  rows={2}
                  placeholder="أي ملاحظة بخصوص جودة السحب أو سبب الهالك..."
                  value={kioskConfirmModal.notes}
                  onChange={e => setKioskConfirmModal(prev => prev ? ({ ...prev, notes: e.target.value }) : null)}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setKioskConfirmModal(null)}
                className="px-5 py-2.5 bg-gray-200 text-gray-700 font-bold rounded-xl text-sm hover:bg-gray-300 transition-all"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSubmitKioskComplete}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-sm shadow-md transition-all active:scale-[0.98]"
              >
                تأكيد وتسليم للمرحلة التالية ✅
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ADD / EDIT JOB ORDER ==================== */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden border border-gray-100 my-8">
            <div className="bg-gradient-to-r from-indigo-700 to-blue-700 p-5 text-white flex justify-between items-center">
              <div>
                <h2 className="text-lg font-black">
                  {editingJob ? `تعديل أمر شغل: ${editingJob.code}` : 'إنشاء أمر شغل مطبوعات ورقية جديد'}
                </h2>
                <p className="text-xs text-indigo-100 mt-0.5">تحديد مواصفات الطلبية والعمليات الفنية المطلوبة</p>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-white hover:text-indigo-200 text-2xl font-bold"
              >
                &times;
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Job Type Selector Tabs */}
              {/* Row 1: Customer & Category */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">العميل *</label>
                  <select
                    value={formData.customerId}
                    onChange={e => setFormData(prev => ({ ...prev, customerId: e.target.value }))}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">-- اختر العميل --</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name} {c.companyName ? `(${c.companyName})` : ''}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">تصنيف المطبوع</label>
                  <select
                    value={formData.productCategory}
                    onChange={e => setFormData(prev => ({ ...prev, productCategory: e.target.value }))}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                  >
                    <option value="علب وتغليف كرتون">علب وتغليف كرتون فاخر</option>
                    <option value="مطبوعات تجارية">بروشور / فلاير / مطبوعات تجارية</option>
                    <option value="كتالوج ومجلات">كتالوج / مجلة / مفكرة</option>
                    <option value="استيكر وملصقات">استيكر وملصقات</option>
                    <option value="كروت شخصية">كروت ودعوات فاخرة</option>
                  </select>
                </div>
              </div>

              {/* Customer Product Presets Selector */}
              {formData.customerId && (
                <div className={`p-3.5 rounded-xl border transition-all ${
                  customerProductPresets.length > 0 
                    ? 'bg-gradient-to-r from-blue-50 via-indigo-50 to-purple-50 border-indigo-200 shadow-xs' 
                    : 'bg-amber-50/60 border-amber-200/80'
                }`}>
                  {customerProductPresets.length > 0 ? (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="flex items-center gap-1.5 text-xs font-black text-indigo-950">
                          <span className="text-base">📂</span>
                          <span>منتجات ومواصفات سابقة لهذا العميل ({customerProductPresets.length} منتج محفوظ):</span>
                        </label>
                        <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded-full">
                          استرجاع فوري لكافة المراحل والمقاسات
                        </span>
                      </div>
                      <select
                        onChange={e => {
                          const selectedId = e.target.value;
                          if (!selectedId) return;
                          const found = customerProductPresets.find(p => p.id === selectedId);
                          if (found) {
                            handleApplyCustomerPreset(found);
                          }
                        }}
                        defaultValue=""
                        className="w-full p-2.5 bg-white border-2 border-indigo-300 rounded-xl text-xs font-bold text-indigo-950 shadow-xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 cursor-pointer"
                      >
                        <option value="">-- اضغط هنا للاختيار واسترجاع كامل مراحل ومواصفات المنتج فوراً --</option>
                        {customerProductPresets.map(preset => (
                          <option key={preset.id} value={preset.id}>
                            📦 {preset.productTitle} {preset.orderCode ? `[أمر سابق: ${preset.orderCode}]` : '[صنف معتمد]'} {preset.quantity ? `• كمية: ${preset.quantity.toLocaleString('en-US')}` : ''} {preset.unitPrice ? `• سعر: ${preset.unitPrice} ج.م` : ''} {preset.paperGrammage ? `• ${preset.paperGrammage}جم (${preset.paperSheetLength}×${preset.paperSheetWidth})` : ''}
                          </option>
                        ))}
                      </select>
                      <p className="text-[10px] text-indigo-700 mt-1.5 flex items-center gap-1">
                        <span>💡 بمجرد اختيار الصنف، يتم تلقائياً ضبط الاسم وسعر البيع ومقاسات الورق ومراحل التشغيل المحددة، ويمكنك تعديل أي قيمة بحرية.</span>
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-amber-800">
                      <span className="text-base">✨</span>
                      <span>لا توجد منتجات سابقة مسجلة لهذا العميل حتى الآن. بمجرد حفظ هذا الأمر، سيتم حفظ الصنف ومراحله ومواصفاته الفنية تلقائياً لطلباته المستقبلية.</span>
                    </div>
                  )}
                </div>
              )}

              {/* Row 2: Title, Quantity, Price */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">اسم / وصف المطبوع *</label>
                  <input
                    type="text"
                    placeholder="مثال: علبة عطر 50 مل كوشيه 350 جم سلوفان مط وبصمة ذهبي"
                    value={formData.productTitle}
                    onChange={e => setFormData(prev => ({ ...prev, productTitle: e.target.value }))}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">الكمية المطلوبة *</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      placeholder="أدخل الكمية المطلوبة"
                      value={formData.quantity || ''}
                      onChange={e => {
                        const q = Number(e.target.value) || 0;
                        const up = formData.unitPrice || 0;
                        const total = (q > 0 && up > 0) ? Math.round(q * up * 100) / 100 : formData.clientSalePrice;
                        setFormData(prev => ({ ...prev, quantity: q, clientSalePrice: total }));
                      }}
                      className="w-full p-2.5 border border-gray-300 rounded-xl text-sm font-bold"
                    />
                    <select
                      value={formData.unit}
                      onChange={e => setFormData(prev => ({ ...prev, unit: e.target.value }))}
                      className="p-2.5 border border-gray-300 rounded-xl text-sm"
                    >
                      <option value="عدد">عدد</option>
                      <option value="علبة">علبة</option>
                      <option value="ألف">ألف</option>
                      <option value="كرتونة">كرتونة</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Row 3: Unit Price, Total Sale Price & Delivery Date */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-indigo-900 mb-1">
                    سعر بيع الوحدة المتفق عليه (ج.م / {formData.unit}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="0.00"
                    value={formData.unitPrice || ''}
                    onChange={e => {
                      const up = parseFloat(e.target.value) || 0;
                      const q = formData.quantity || 0;
                      const total = (q > 0 && up > 0) ? Math.round(q * up * 100) / 100 : 0;
                      setFormData(prev => ({
                        ...prev,
                        unitPrice: up,
                        clientSalePrice: total
                      }));
                    }}
                    className="w-full p-2.5 border-2 border-indigo-400 bg-indigo-50/40 rounded-xl text-sm font-black text-indigo-950 focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    إجمالي سعر البيع للطلبية (ج.م)
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="0.00"
                    value={formData.clientSalePrice || ''}
                    onChange={e => {
                      const total = parseFloat(e.target.value) || 0;
                      const q = formData.quantity || 1;
                      const up = q > 0 ? Math.round((total / q) * 1000) / 1000 : 0;
                      setFormData(prev => ({
                        ...prev,
                        clientSalePrice: total,
                        unitPrice: up
                      }));
                    }}
                    className="w-full p-2.5 border border-gray-300 bg-gray-50 rounded-xl text-sm font-bold text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">موعد التسليم المتوقع</label>
                  <input
                    type="date"
                    value={formData.deliveryDate}
                    onChange={e => setFormData(prev => ({ ...prev, deliveryDate: e.target.value }))}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                  />
                </div>
              </div>

              {/* Smart Paper Weight & Cost Calculator Section */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 space-y-2">
                <div className="flex justify-between items-center flex-wrap gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-base">🧮</span>
                    <span className="text-xs font-black text-amber-950">
                      الحساب التلقائي الذكي لـ (الوزن والتكلفة التقديرية للورق):
                    </span>
                    <div className="inline-flex bg-white border border-amber-300 rounded-lg p-0.5 text-[10.5px] font-bold">
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, paperOwnership: 'company' }))}
                        className={`px-2.5 py-1 rounded-md transition-all ${
                          formData.paperOwnership !== 'customer' ? 'bg-amber-600 text-white' : 'text-amber-900 hover:bg-amber-50'
                        }`}
                      >
                        مملوك للمطبعة
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, paperOwnership: 'customer', paperPricePerTon: 0 }))}
                        className={`px-2.5 py-1 rounded-md transition-all ${
                          formData.paperOwnership === 'customer' ? 'bg-cyan-700 text-white' : 'text-cyan-900 hover:bg-cyan-50'
                        }`}
                      >
                        📜 خامة واردة من العميل (تشغيل للغير)
                      </button>
                    </div>
                  </div>
                  {/* Live calculated weight and cost badge */}
                  {(() => {
                    const l = Number(formData.paperSheetLength) || 0;
                    const w = Number(formData.paperSheetWidth) || 0;
                    const g = Number(formData.paperGrammage) || 0;
                    const s = Number(formData.paperSheetsCount) || 0;
                    const rate = Number(formData.paperPricePerTon) || 0;
                    const ton = (l > 0 && w > 0 && g > 0 && s > 0)
                      ? Math.round(((l * w * g * s) / 10000000000) * 1000) / 1000
                      : 0;
                    const kg = Math.round(ton * 1000);
                    const cost = (ton > 0 && rate > 0) ? Math.round(ton * rate * 100) / 100 : 0;
                    return ton > 0 ? (
                      <span className="bg-amber-600 text-white font-black text-xs px-3 py-1 rounded-xl shadow-xs flex items-center gap-2">
                        <span>الوزن: {ton.toLocaleString('en-US', { maximumFractionDigits: 3 })} طن ({kg.toLocaleString('en-US')} كجم)</span>
                        {cost > 0 && <span>| التكلفة التقديرية: {cost.toLocaleString('en-US')} ج.م</span>}
                      </span>
                    ) : (
                      <span className="text-[11px] text-amber-800 font-semibold">
                        أدخل المقاس والجرام وكمية الأفرخ وسعر الطن لاحتساب التكلفة آلياً
                      </span>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      طول الفرخ (سم)
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="مثال: 100"
                      value={formData.paperSheetLength || ''}
                      onChange={e => setFormData(prev => ({ ...prev, paperSheetLength: parseFloat(e.target.value) || 0 }))}
                      className="w-full p-2 border border-amber-300 bg-white rounded-xl text-xs font-bold text-center"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      عرض الفرخ (سم)
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="مثال: 70"
                      value={formData.paperSheetWidth || ''}
                      onChange={e => setFormData(prev => ({ ...prev, paperSheetWidth: parseFloat(e.target.value) || 0 }))}
                      className="w-full p-2 border border-amber-300 bg-white rounded-xl text-xs font-bold text-center"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      جرام الورق (جم/م²)
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="مثال: 300"
                      value={formData.paperGrammage || ''}
                      onChange={e => setFormData(prev => ({ ...prev, paperGrammage: parseFloat(e.target.value) || 0 }))}
                      className="w-full p-2 border border-amber-300 bg-white rounded-xl text-xs font-bold text-center"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      كمية الأفرخ (فرخ)
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="مثال: 5000"
                      value={formData.paperSheetsCount || ''}
                      onChange={e => setFormData(prev => ({ ...prev, paperSheetsCount: parseFloat(e.target.value) || 0 }))}
                      className="w-full p-2 border border-amber-300 bg-white rounded-xl text-xs font-bold text-center"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-indigo-950 mb-1">
                      سعر الطن التقديري (ج.م)
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="مثال: 45000"
                      value={formData.paperPricePerTon || ''}
                      onChange={e => setFormData(prev => ({ ...prev, paperPricePerTon: parseFloat(e.target.value) || 0 }))}
                      className="w-full p-2 border-2 border-indigo-300 bg-white rounded-xl text-xs font-black text-center text-indigo-900"
                    />
                  </div>
                </div>

                {/* Quick Presets for Sheet Sizes */}
                <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[11px]">
                  <span className="text-gray-500 font-semibold">مقاسات شائعة:</span>
                  {[
                    { label: '70×100', l: 100, w: 70 },
                    { label: '60×85', l: 85, w: 60 },
                    { label: '66×96', l: 96, w: 66 },
                    { label: '72×102', l: 102, w: 72 },
                    { label: '50×70', l: 70, w: 50 },
                    { label: '57×82', l: 82, w: 57 }
                  ].map(p => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, paperSheetLength: p.l, paperSheetWidth: p.w }))}
                      className="px-2 py-0.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg text-[10.5px] font-bold transition-all"
                    >
                      {p.label}
                    </button>
                  ))}
                  <span className="text-gray-400 mr-1">|</span>
                  <span className="text-gray-500 font-semibold">جراماج شائع:</span>
                  {[230, 250, 300, 350, 400].map(g => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, paperGrammage: g }))}
                      className="px-2 py-0.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg text-[10.5px] font-bold transition-all"
                    >
                      {g} جم
                    </button>
                  ))}
                  <span className="text-gray-400 mr-1">|</span>
                  <span className="text-gray-500 font-semibold">سعر الطن:</span>
                  {[40000, 45000, 50000, 55000].map(r => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, paperPricePerTon: r }))}
                      className="px-2 py-0.5 bg-white hover:bg-indigo-50 text-indigo-900 border border-indigo-200 rounded-lg text-[10.5px] font-bold transition-all"
                    >
                      {(r / 1000)}k
                    </button>
                  ))}
                </div>
              </div>

              {/* Pre-press & Client Preparations (الفورمة والزنكات والتصميم والشحن) */}
              <div className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-4 space-y-3">
                <div className="flex justify-between items-center flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-base">🎨</span>
                    <div>
                      <span className="text-xs font-black text-indigo-950">
                        تجهيزات الطباعة والبنود الإضافية المحملة على العميل:
                      </span>
                      <span className="text-[11px] text-indigo-700 block">
                        حدد ما إذا كانت الفورمة أو الزنكات جديدة تُباع للعميل أم قديمة متوفرة، وتكاليف التصميم والشحن.
                      </span>
                    </div>
                  </div>
                  {/* Prepress total badge */}
                  {(() => {
                    const mPrice = formData.moldType === 'new' ? (Number(formData.moldPrice) || 0) : 0;
                    const pPrice = formData.platesType === 'new' ? (Number(formData.platesPrice) || 0) : 0;
                    const dFee = Number(formData.designFee) || 0;
                    const sFee = Number(formData.shippingFee) || 0;
                    const oFee = Number(formData.otherFees) || 0;
                    const prepTotal = mPrice + pPrice + dFee + sFee + oFee;
                    return (
                      <div className="flex items-center gap-2 bg-indigo-900 text-white px-3 py-1.5 rounded-xl text-xs font-bold">
                        <span>إجمالي التجهيزات والشحن:</span>
                        <span className="text-amber-300 font-mono font-black">{prepTotal.toLocaleString('en-US')} ج.م</span>
                      </div>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  {/* 1. Mold (الفورمة / اسطمبة التكسير) */}
                  <div className="bg-white p-3 rounded-xl border border-indigo-100 shadow-xs space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-[11px] font-black text-gray-800 flex items-center gap-1">
                        <span>📐</span>
                        <span>فورمة التكسير (الاسطمبة):</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-1 bg-gray-100 p-1 rounded-lg text-[10.5px] font-bold">
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, moldType: 'new' }))}
                        className={`py-1 rounded text-center transition-all ${
                          formData.moldType === 'new' ? 'bg-indigo-600 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        جديدة (على العميل)
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, moldType: 'existing', moldPrice: 0 }))}
                        className={`py-1 rounded text-center transition-all ${
                          formData.moldType === 'existing' ? 'bg-gray-700 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        قديمة / متوفرة
                      </button>
                    </div>
                    {formData.moldType === 'new' ? (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[10px] font-bold text-indigo-900 mb-1">
                            سعر بيع الفورمة للعميل (ج.م) *
                          </label>
                          <input
                            type="number"
                            step="any"
                            placeholder="مثال: 1200"
                            value={formData.moldPrice || ''}
                            onChange={e => setFormData(prev => ({ ...prev, moldPrice: parseFloat(e.target.value) || 0 }))}
                            className="w-full p-2 border-2 border-indigo-300 rounded-lg text-xs font-black text-center text-indigo-950 bg-indigo-50/50"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            placeholder="رقم الرف (مثلاً A-3)"
                            value={formData.moldRackLocation || ''}
                            onChange={e => setFormData(prev => ({ ...prev, moldRackLocation: e.target.value }))}
                            className="p-1.5 border border-gray-200 rounded text-[10px] text-center"
                          />
                          <input
                            type="number"
                            min="1"
                            title="توزيع التكلفة على عدد تشغيلات"
                            placeholder="عدد التشغيلات (1)"
                            value={formData.moldAmortizationRuns || 1}
                            onChange={e => setFormData(prev => ({ ...prev, moldAmortizationRuns: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
                            className="p-1.5 border border-gray-200 rounded text-[10px] text-center font-bold"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <select
                          value={formData.moldAssetId || ''}
                          onChange={e => setFormData(prev => ({ ...prev, moldAssetId: e.target.value }))}
                          className="w-full p-1.5 border border-gray-300 rounded-lg text-[10.5px] bg-white font-bold"
                        >
                          <option value="">-- اختر فورمة من سجل العُهد (اختياري) --</option>
                          {toolingAssets.filter(a => a.type === 'die' && a.status !== 'damaged').map(a => (
                            <option key={a.id} value={a.id}>
                              {a.code} | {a.name} {a.rackLocation ? `(${a.rackLocation})` : ''} - {a.runsUsed}/{a.amortizationRuns}
                            </option>
                          ))}
                        </select>
                        <div className="text-[10px] text-gray-500 py-0.5 text-center bg-gray-50 rounded border border-dashed border-gray-200">
                          فورمة سابقة لن تُحمّل على العميل (0 ج.م)
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2. Plates (الزنكات CTP) */}
                  <div className="bg-white p-3 rounded-xl border border-indigo-100 shadow-xs space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-[11px] font-black text-gray-800 flex items-center gap-1">
                        <span>💿</span>
                        <span>زنكات الطباعة (CTP):</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-1 bg-gray-100 p-1 rounded-lg text-[10.5px] font-bold">
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, platesType: 'new' }))}
                        className={`py-1 rounded text-center transition-all ${
                          formData.platesType === 'new' ? 'bg-indigo-600 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        جديدة (على العميل)
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, platesType: 'existing', platesPrice: 0 }))}
                        className={`py-1 rounded text-center transition-all ${
                          formData.platesType === 'existing' ? 'bg-gray-700 text-white shadow-xs' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        قديمة / مشمولة
                      </button>
                    </div>
                    {formData.platesType === 'new' ? (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[10px] font-bold text-indigo-900 mb-1">
                            سعر زنكات الطباعة للعميل (ج.م) *
                          </label>
                          <input
                            type="number"
                            step="any"
                            placeholder="مثال: 1000"
                            value={formData.platesPrice || ''}
                            onChange={e => setFormData(prev => ({ ...prev, platesPrice: parseFloat(e.target.value) || 0 }))}
                            className="w-full p-2 border-2 border-indigo-300 rounded-lg text-xs font-black text-center text-indigo-950 bg-indigo-50/50"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            placeholder="رقم الرف (مثلاً B-2)"
                            value={formData.platesRackLocation || ''}
                            onChange={e => setFormData(prev => ({ ...prev, platesRackLocation: e.target.value }))}
                            className="p-1.5 border border-gray-200 rounded text-[10px] text-center"
                          />
                          <input
                            type="number"
                            min="1"
                            title="توزيع التكلفة على عدد تشغيلات"
                            placeholder="عدد التشغيلات (1)"
                            value={formData.platesAmortizationRuns || 1}
                            onChange={e => setFormData(prev => ({ ...prev, platesAmortizationRuns: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
                            className="p-1.5 border border-gray-200 rounded text-[10px] text-center font-bold"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <select
                          value={formData.platesAssetId || ''}
                          onChange={e => setFormData(prev => ({ ...prev, platesAssetId: e.target.value }))}
                          className="w-full p-1.5 border border-gray-300 rounded-lg text-[10.5px] bg-white font-bold"
                        >
                          <option value="">-- اختر زنكات من سجل العُهد (اختياري) --</option>
                          {toolingAssets.filter(a => a.type === 'plates' && a.status !== 'damaged').map(a => (
                            <option key={a.id} value={a.id}>
                              {a.code} | {a.name} {a.rackLocation ? `(${a.rackLocation})` : ''} - {a.runsUsed}/{a.amortizationRuns}
                            </option>
                          ))}
                        </select>
                        <div className="text-[10px] text-gray-500 py-0.5 text-center bg-gray-50 rounded border border-dashed border-gray-200">
                          زنكات سابقة أو بدون تحميل إضافي (0 ج.م)
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Design Fee (تكلفة التصميم والتجهيز الفني) */}
                  <div className="bg-white p-3 rounded-xl border border-indigo-100 shadow-xs space-y-2">
                    <label className="text-[11px] font-black text-gray-800 flex items-center gap-1">
                      <span>🎨</span>
                      <span>تكلفة التصميم والتجهيز الفني:</span>
                    </label>
                    <div>
                      <input
                        type="number"
                        step="any"
                        placeholder="0.00 ج.م"
                        value={formData.designFee || ''}
                        onChange={e => setFormData(prev => ({ ...prev, designFee: parseFloat(e.target.value) || 0 }))}
                        className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold text-center text-gray-900"
                      />
                      <span className="block text-[10px] text-gray-500 mt-1">
                        أدخل 0 إذا كان التصميم جاهزاً من العميل مجاناً
                      </span>
                    </div>
                  </div>

                  {/* 4. Shipping / Delivery (الشحن والتوصيل) */}
                  <div className="bg-white p-3 rounded-xl border border-indigo-100 shadow-xs space-y-2">
                    <label className="text-[11px] font-black text-gray-800 flex items-center gap-1">
                      <span>🚚</span>
                      <span>مصاريف الشحن والتوصيل:</span>
                    </label>
                    <div>
                      <input
                        type="number"
                        step="any"
                        placeholder="0.00 ج.م"
                        value={formData.shippingFee || ''}
                        onChange={e => setFormData(prev => ({ ...prev, shippingFee: parseFloat(e.target.value) || 0 }))}
                        className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold text-center text-gray-900"
                      />
                      <span className="block text-[10px] text-gray-500 mt-1">
                        رسوم النولون ونقل الطلبية المحملة على العميل
                      </span>
                    </div>
                  </div>
                </div>

                {/* Auto Update Order Total with Prepress */}
                {(() => {
                  const mPrice = formData.moldType === 'new' ? (Number(formData.moldPrice) || 0) : 0;
                  const pPrice = formData.platesType === 'new' ? (Number(formData.platesPrice) || 0) : 0;
                  const dFee = Number(formData.designFee) || 0;
                  const sFee = Number(formData.shippingFee) || 0;
                  const oFee = Number(formData.otherFees) || 0;
                  const prepTotal = mPrice + pPrice + dFee + sFee + oFee;
                  const prodTotal = Math.round((formData.quantity || 0) * (formData.unitPrice || 0) * 100) / 100;
                  const fullTotal = prodTotal + prepTotal;

                  if (prepTotal > 0) {
                    return (
                      <div className="flex justify-between items-center flex-wrap gap-2 pt-2 border-t border-indigo-200/60 text-xs">
                        <div className="text-indigo-900">
                          <span>قيمة المنتجات: <strong>{prodTotal.toLocaleString('en-US')} ج.م</strong></span>
                          <span className="mx-2">+</span>
                          <span>التجهيزات والشحن: <strong>{prepTotal.toLocaleString('en-US')} ج.م</strong></span>
                          <span className="mx-2">=</span>
                          <span className="font-black text-indigo-950">الإجمالي الشامل: {fullTotal.toLocaleString('en-US')} ج.م</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, clientSalePrice: fullTotal }))}
                          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[11px] shadow-xs flex items-center gap-1 transition-all"
                        >
                          <span>🔄 تطبيق على إجمالي سعر الطلبية ({fullTotal.toLocaleString('en-US')} ج.م)</span>
                        </button>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>

              {/* Operations Checklist */}
              <div className="border-t border-gray-100 pt-4">
                <div className="flex justify-between items-center mb-2.5 flex-wrap gap-2">
                  <div>
                    <span className="text-xs font-bold text-gray-800">
                      حدد العمليات المطلوبة لهذه الطلبية ({formData.selectedOps.length} محددة من إجمالي {operationsCatalog.length}):
                    </span>
                    <span className="text-[11px] text-gray-500 block">
                      انقر لتفعيل أو إلغاء أي مرحلة
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({
                        ...prev,
                        selectedOps: operationsCatalog.map(o => o.id)
                      }))}
                      className="text-[11px] text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-lg font-bold transition-all"
                    >
                      تحديد الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({
                        ...prev,
                        selectedOps: []
                      }))}
                      className="text-[11px] text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-lg font-bold transition-all"
                    >
                      إلغاء التحديد
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsManageOperationsModalOpen(true);
                        setOpModalMode('list');
                        setOpSearchQuery('');
                      }}
                      className="text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all shadow-2xs"
                      title="إضافة عمليات جديدة أو تعديل العمليات الحالية أو حذفها"
                    >
                      <span>⚙️</span>
                      <span>تخصيص وإدارة العمليات</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-72 overflow-y-auto p-2 bg-slate-50/60 rounded-xl border border-gray-200">
                  {operationsCatalog.map(op => {
                    const isSelected = formData.selectedOps.includes(op.id);
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => toggleOperation(op.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-all select-none border ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs font-bold'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300 hover:bg-gray-100 font-medium'
                        }`}
                      >
                        <span className="text-xs shrink-0">{op.icon}</span>
                        <span className="text-[11.5px] whitespace-nowrap">{op.name}</span>
                        <span className={`text-[10px] font-mono font-bold mr-0.5 ${
                          isSelected ? 'text-white' : 'text-gray-400'
                        }`}>
                          {isSelected ? '✓' : '+'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">ملاحظات فنية إضافية</label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={e => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="أي تفاصيل تخص الألوان، الجراماج، أو متطلبات العميل الخاصة..."
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>

              {/* Save as preset checkbox */}
              {formData.customerId && (
                <label className="flex items-center gap-2.5 cursor-pointer bg-gradient-to-r from-blue-50 to-indigo-50 p-3 rounded-xl border border-indigo-200 text-xs font-bold text-indigo-950 hover:bg-indigo-100/50 transition-all select-none">
                  <input
                    type="checkbox"
                    checked={formData.saveAsCustomerPreset}
                    onChange={e => setFormData(prev => ({ ...prev, saveAsCustomerPreset: e.target.checked }))}
                    className="w-4 h-4 text-indigo-600 rounded border-indigo-300 focus:ring-indigo-500 cursor-pointer"
                  />
                  <div className="flex-1">
                    <span className="font-black text-indigo-900">💾 حفظ وتحديث هذا المنتج ومراحله ومواصفاته الفنية في قائمة منتجات العميل</span>
                    <span className="block text-[10px] text-indigo-700 mt-0.5">
                      يتيح لك إعادة تشغيل نفس الصنف بمقاساته ومراحله بضغطة زر واحدة في الأوامر القادمة لهذا العميل.
                    </span>
                  </div>
                </label>
              )}
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="px-5 py-2.5 bg-gray-200 text-gray-700 font-bold rounded-xl text-sm hover:bg-gray-300 transition-all"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSaveJobOrder}
                className="px-6 py-2.5 bg-indigo-600 text-white font-bold rounded-xl text-sm hover:bg-indigo-700 shadow-sm transition-all"
              >
                {editingJob ? 'حفظ التعديلات' : 'إنشاء أمر الشغل والبدء'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL / DRAWER: INTERACTIVE JOB DOSSIER ==================== */}
      {viewingJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-gray-100 my-6 flex flex-col max-h-[90vh]">
            {/* Dossier Header */}
            <div className="bg-gradient-to-r from-gray-900 via-indigo-950 to-blue-950 p-5 text-white flex justify-between items-center">
              <div>
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-mono font-black text-amber-400">{viewingJob.code}</span>
                  <span className="bg-indigo-600 text-white text-xs font-bold px-2.5 py-0.5 rounded-full">
                    {viewingJob.status === 'delivered' ? 'تم التسليم والفوترة' : 'قيد التشغيل'}
                  </span>
                </div>
                <div className="text-sm font-semibold text-gray-200 mt-1">
                  العميل: {viewingJob.customerName} {viewingJob.companyName ? `(${viewingJob.companyName})` : ''} | المطبوع: {viewingJob.productTitle} ({viewingJob.quantity.toLocaleString('en-US')} {viewingJob.unit})
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-indigo-200 mt-2 bg-white/10 px-3 py-1.5 rounded-xl border border-white/10">
                  <span>سعر بيع الوحدة: <strong className="text-white">{(viewingJob.unitPrice || (viewingJob.quantity > 0 ? viewingJob.clientSalePrice / viewingJob.quantity : 0)).toLocaleString('en-US', { maximumFractionDigits: 3 })} ج.م</strong></span>
                  <span className="text-white/40">|</span>
                  <span>إجمالي البيع: <strong className="text-emerald-300">{viewingJob.clientSalePrice.toLocaleString('en-US')} ج.م</strong></span>
                  <span className="text-white/40">|</span>
                  <button
                    type="button"
                    onClick={() => setCostBreakdownOrder(viewingJob)}
                    className="flex items-center gap-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 hover:text-white px-2.5 py-0.5 rounded-lg border border-amber-400/30 transition-all font-bold cursor-pointer shadow-2xs"
                    title="اضغط هنا لعرض تفصيل كل مرحلة كلفت كام لوحدها وطباعة كشف التكاليف في صفحة واحدة A4"
                  >
                    <span>إجمالي التكلفة:</span>
                    <strong className="text-amber-300 font-mono text-sm">{viewingJob.totalActualCost.toLocaleString('en-US')} ج.م</strong>
                    <span className="text-[10px] bg-amber-400 text-amber-950 px-1.5 py-0.5 rounded font-black">📊 تفصيل وطباعة</span>
                  </button>
                  <span className="text-white/40">|</span>
                  <span>الربح المتوقع: <strong className={viewingJob.grossProfit >= 0 ? "text-green-300" : "text-rose-300"}>{viewingJob.grossProfit.toLocaleString('en-US')} ج.م ({viewingJob.profitMarginPercent.toFixed(1)}%)</strong></span>
                </div>
              </div>
              <button
                onClick={() => setViewingJob(null)}
                className="text-gray-300 hover:text-white text-3xl font-bold leading-none"
              >
                &times;
              </button>
            </div>

            {/* Stages / Operations List */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="flex justify-between items-center mb-1">
                <div>
                  <h3 className="text-sm font-black text-gray-800">
                    مراحل وخط سير التشغيل ({viewingJob.operations.length} مرحلة):
                  </h3>
                  <span className="text-[11px] text-gray-500 block mt-0.5">
                    العمليات لدى الموردين تبدأ كـ (تقديري أولي ⏳) ثم (استلام فعلي 📦) ولا ترحل لحساب المورد إلا عند مطابقة الفاتورة الرسمية (🧾).
                  </span>
                </div>
              </div>

              {/* Pre-press & Client Preparations Card in Dossier */}
              {viewingJob.prepressDetails && (
                <div className="bg-indigo-50/70 p-3 rounded-xl border border-indigo-200 text-xs flex flex-wrap gap-4 items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">🎨</span>
                    <span className="font-bold text-indigo-950">تجهيزات الطلبية والتحميلات:</span>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="bg-white px-2.5 py-1 rounded-lg border border-indigo-100 font-medium">
                      الفورمة: <strong className={viewingJob.prepressDetails.moldType === 'new' ? 'text-indigo-700' : 'text-gray-600'}>
                        {viewingJob.prepressDetails.moldType === 'new' ? `جديدة (${(viewingJob.prepressDetails.moldPrice || 0).toLocaleString()} ج.م)` : 'قديمة / متوفرة'}
                      </strong>
                    </span>
                    <span className="bg-white px-2.5 py-1 rounded-lg border border-indigo-100 font-medium">
                      الزنكات: <strong className={viewingJob.prepressDetails.platesType === 'new' ? 'text-indigo-700' : 'text-gray-600'}>
                        {viewingJob.prepressDetails.platesType === 'new' ? `جديدة (${(viewingJob.prepressDetails.platesPrice || 0).toLocaleString()} ج.م)` : 'قديمة / مشمولة'}
                      </strong>
                    </span>
                    {(viewingJob.prepressDetails.designFee || 0) > 0 && (
                      <span className="bg-white px-2.5 py-1 rounded-lg border border-indigo-100 font-medium">
                        التصميم: <strong className="text-indigo-700">{viewingJob.prepressDetails.designFee?.toLocaleString()} ج.م</strong>
                      </span>
                    )}
                    {(viewingJob.prepressDetails.shippingFee || 0) > 0 && (
                      <span className="bg-white px-2.5 py-1 rounded-lg border border-indigo-100 font-medium">
                        الشحن: <strong className="text-cyan-700">{viewingJob.prepressDetails.shippingFee?.toLocaleString()} ج.م</strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {viewingJob.operations.map((op, idx) => {
                const isCompleted = op.status === 'completed';
                const isExternal = op.executionType === 'external';
                const isConfirmedPosted = isCompleted && !!op.purchaseInvoiceId;
                const isReceivedPending = op.billingStatus === 'received_pending_invoice';
                const isProvisional = isExternal && !isConfirmedPosted && !isReceivedPending;
                const opSupplier = suppliers.find(s => s.id === op.supplierId);
                const isPaperStage = op.operationId === 'paper_supply' ||
                  op.name.includes('ورق خام') ||
                  op.name.includes('توريد ورق') ||
                  op.name.includes('بكر وشيتات') ||
                  op.name.includes('بكر ورق') ||
                  (op.unit && (op.unit.trim() === 'طن' || op.unit.trim() === 'كجم'));
                const isShippingStage = op.operationId === 'shipping' ||
                  op.name.includes('شحن') ||
                  op.name.includes('تسليم للعميل') ||
                  op.name.includes('تسليم وشحن');

                return (
                  <div
                    key={op.id}
                    className={`p-4 rounded-xl border transition-all ${
                      isConfirmedPosted
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : isReceivedPending
                        ? 'bg-blue-50/40 border-blue-200'
                        : isCompleted
                        ? 'bg-gray-50 border-gray-200'
                        : 'bg-white border-gray-200 shadow-xs'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      {/* Left: Operation Name & Status Badges */}
                      <div className="flex items-center gap-3">
                        <span className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                          isConfirmedPosted
                            ? 'bg-emerald-600 text-white'
                            : isReceivedPending
                            ? 'bg-blue-600 text-white'
                            : isCompleted
                            ? 'bg-gray-600 text-white'
                            : 'bg-gray-200 text-gray-700'
                        }`}>
                          {isCompleted ? '✓' : idx + 1}
                        </span>

                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-gray-900 text-sm">{op.name}</h4>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              op.executionType === 'internal'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}>
                              {op.executionType === 'internal' ? '🏢 داخلي' : '🚚 لدى الغير'}
                            </span>

                            {/* Billing Status Pill */}
                            {isExternal && (
                              <>
                                {isConfirmedPosted ? (
                                  <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                                    <span>✅</span>
                                    <span>مرحّل للمورد (فاتورة {op.supplierInvoiceNumber || op.invoiceNumber})</span>
                                  </span>
                                ) : isReceivedPending ? (
                                  <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                                    <span>📦</span>
                                    <span>مستلم بالمخزن (بانتظار الفاتورة)</span>
                                  </span>
                                ) : (
                                  <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                                    <span>⏳</span>
                                    <span>تقديري أولي (غير مرحّل مالياً)</span>
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          <div className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-2">
                            {isConfirmedPosted ? (
                              <>
                                <span className="text-emerald-800 font-bold">
                                  معتمد بفاتورة رسمية: {op.cost.toLocaleString('en-US')} ج.م
                                </span>
                                {op.costVariance !== undefined && op.costVariance !== 0 && (
                                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                                    op.costVariance < 0
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}>
                                    {op.costVariance < 0
                                      ? `وفـر: ${Math.abs(op.costVariance).toLocaleString('en-US')} ج.م`
                                      : `زيادة: +${op.costVariance.toLocaleString('en-US')} ج.م`}
                                  </span>
                                )}
                                {op.reconciledAt && (
                                  <span className="text-gray-400 text-[10px]">
                                    ({new Date(op.reconciledAt).toLocaleDateString('ar-EG')})
                                  </span>
                                )}
                              </>
                            ) : isReceivedPending ? (
                              <span className="text-blue-700 font-bold">
                                مستلم فعلياً: {op.actualQuantity} {op.unit || ''}
                                {op.deliveryNoteNumber ? ` (إذن: ${op.deliveryNoteNumber})` : ''}
                                {op.cost > 0 ? ` • التقديري: ${op.cost.toLocaleString('en-US')} ج.م` : ''}
                              </span>
                            ) : isExternal ? (
                              isPaperStage ? (
                                <span className="text-amber-700 font-medium">
                                  الوزن التقديري: {op.estimatedQuantity ? (
                                    <strong className="text-amber-900 font-bold">
                                      {op.estimatedQuantity} طن
                                    </strong>
                                  ) : 'لم يحدد'}
                                  {op.estimatedRate ? ` • سعر الطن: ${op.estimatedRate.toLocaleString('en-US')} ج.م` : ''}
                                  {op.cost > 0 ? (
                                    <span className="text-emerald-800 font-bold mr-1">
                                      • التكلفة التقديرية: {op.cost.toLocaleString('en-US')} ج.م
                                    </span>
                                  ) : ''}
                                  {op.paperSheetLength && op.paperSheetWidth && op.paperGrammage && op.paperSheetsCount && (
                                    <span className="text-[11px] text-gray-500 font-normal mr-1 block sm:inline">
                                      ({op.paperSheetWidth}×{op.paperSheetLength} سم • {op.paperGrammage} جم • {op.paperSheetsCount.toLocaleString('en-US')} فرخ)
                                    </span>
                                  )}
                                  {opSupplier ? ` • مورد: ${opSupplier.name}` : ''}
                                </span>
                              ) : (
                                <span className="text-amber-700 font-medium">
                                  التكلفة التقديرية: {op.cost ? (
                                    <strong className="text-amber-900 font-bold">
                                      {op.cost.toLocaleString('en-US')} ج.م
                                    </strong>
                                  ) : 'لم تحدد'}
                                  {opSupplier ? ` • مورد: ${opSupplier.name}` : ''}
                                </span>
                              )
                            ) : (
                              <span>
                                {isCompleted ? 'مكتملة داخلياً' : 'في انتظار بدء التشغيل الداخلي'}
                              </span>
                            )}

                            {op.goodQuantity !== undefined && (
                              <span className="text-emerald-700 font-bold text-[11px]">
                                (إنتاج سليم: {op.goodQuantity.toLocaleString('en-US')} {op.scrapQuantity ? ` | هالك: ${op.scrapQuantity}` : ''})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Supplier, Cost & Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        {isShippingStage ? (
                          /* Specialized Shipping Stage Actions for Client Delivery */
                          <>
                            {viewingJob.status === 'delivered' ? (
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                                  <span>✅</span>
                                  <span>تم التسليم للعميل (الكمية المسلمة: {viewingJob.deliveredQuantity || viewingJob.quantity} {viewingJob.unit || ''})</span>
                                  <span className="text-[10px] text-emerald-700">| فاتورة: {viewingJob.salesInvoiceId}</span>
                                </span>
                                {onNavigate && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigate('sales')}
                                    className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1 transition-all"
                                  >
                                    <span>🧾</span>
                                    <span>عرض الفاتورة</span>
                                  </button>
                                )}
                              </div>
                            ) : (() => {
                              const deliveryStatus = getJobDeliveryStatus(viewingJob);
                              if (!deliveryStatus.canDeliver) {
                                return (
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="bg-amber-100 text-amber-900 text-xs font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1">
                                      <span>⏳</span>
                                      <span>بانتظار إتمام {deliveryStatus.pendingStages.length} مراحل سابقة</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const pendingNames = deliveryStatus.pendingStages.map(s => s.name).join('، ');
                                        showNotification(`لا يمكن تسليم الطلبية للعميل أو إصدار الفاتورة! توجد مراحل تشغيل لم تكتمل بعد (${pendingNames}) ⚠️`, 'warning');
                                      }}
                                      className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer transition-all"
                                      title={`المراحل المتبقية: ${deliveryStatus.pendingStages.map(s => s.name).join('، ')}`}
                                    >
                                      <span>📦</span>
                                      <span>تسليم وشحن (مراحل سابقة معلقة)</span>
                                    </button>
                                  </div>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  onClick={() => handleDeliverJobOrder(viewingJob)}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all"
                                  title="تسليم الطلبية للعميل وتحديد الكمية المسلمة النهائية وإصدار الفاتورة الرسمية"
                                >
                                  <span>📦</span>
                                  <span>تسليم الطلبية للعميل وإصدار الفاتورة</span>
                                </button>
                              );
                            })()}
                          </>
                        ) : (
                          <>
                            {/* Toggle Internal / External if not financially confirmed */}
                        {!isConfirmedPosted && (
                          <select
                            value={op.executionType}
                            onChange={e => {
                              const newType = e.target.value as any;
                              const newOps = [...viewingJob.operations];
                              newOps[idx].executionType = newType;
                              setViewingJob({ ...viewingJob, operations: newOps });
                              setJobOrders(prev => prev.map(o => o.id === viewingJob.id ? { ...o, operations: newOps } : o));
                            }}
                            className="p-1.5 border border-gray-200 rounded-lg text-xs bg-white font-medium"
                          >
                            <option value="external">🚚 لدى الغير</option>
                            <option value="internal">🏢 داخلي</option>
                          </select>
                        )}

                        {/* Supplier Selector if External and not confirmed */}
                        {isExternal && !isConfirmedPosted && (
                          <select
                            value={op.supplierId || ''}
                            onChange={e => {
                              const sid = e.target.value;
                              const sObj = suppliers.find(s => s.id === sid);
                              const newOps = [...viewingJob.operations];
                              newOps[idx].supplierId = sid;
                              newOps[idx].supplierName = sObj?.name || sObj?.companyName || '';
                              setViewingJob({ ...viewingJob, operations: newOps });
                              setJobOrders(prev => prev.map(o => o.id === viewingJob.id ? { ...o, operations: newOps } : o));
                            }}
                            className="p-1.5 border border-gray-200 rounded-lg text-xs max-w-[150px] bg-white font-bold text-gray-800"
                          >
                            <option value="">-- اختر المورد --</option>
                            {suppliers.map(s => (
                              <option key={s.id} value={s.id}>{s.name} ({s.companyName || s.name})</option>
                            ))}
                          </select>
                        )}

                        {/* Estimated Input if External and not confirmed */}
                        {isExternal && !isConfirmedPosted && (
                          isPaperStage ? (
                            /* Paper Supply: Weight + Price Per Ton + Estimated Cost Auto Calculation */
                            <div className="flex flex-wrap items-center gap-1.5 bg-amber-50/90 border border-amber-300 rounded-xl p-1.5 shadow-2xs">
                              {/* Weight Input */}
                              <div className="flex items-center gap-1">
                                <span className="text-[10.5px] font-bold text-amber-900 whitespace-nowrap">الوزن:</span>
                                <input
                                  type="number"
                                  step="any"
                                  placeholder="0.00"
                                  value={op.estimatedQuantity !== undefined ? (op.estimatedQuantity || '') : ''}
                                  onChange={e => {
                                    const weight = parseFloat(e.target.value) || 0;
                                    const rate = op.estimatedRate || 0;
                                    const cost = (weight > 0 && rate > 0) ? Math.round(weight * rate * 100) / 100 : op.cost;
                                    const newOps = [...viewingJob.operations];
                                    newOps[idx].estimatedQuantity = weight;
                                    newOps[idx].quantity = weight;
                                    newOps[idx].cost = cost;
                                    newOps[idx].estimatedCost = cost;
                                    setViewingJob({ ...viewingJob, operations: newOps });
                                    setJobOrders(prev => prev.map(o => o.id === viewingJob.id ? { ...o, operations: newOps } : o));
                                  }}
                                  className="w-16 p-1 border border-amber-300 bg-white rounded text-xs font-black text-center text-amber-950 focus:ring-2 focus:ring-amber-500"
                                  title="الوزن التقديري المطلوب للورق (بالطن)"
                                />
                                <span className="text-[10.5px] font-bold text-amber-800">طن</span>
                              </div>

                              {/* Price per Ton Input */}
                              <div className="flex items-center gap-1">
                                <span className="text-[10.5px] font-bold text-gray-700 whitespace-nowrap">سعر الطن:</span>
                                <input
                                  type="number"
                                  step="any"
                                  placeholder="ج.م/طن"
                                  value={op.estimatedRate || ''}
                                  onChange={e => {
                                    const rate = parseFloat(e.target.value) || 0;
                                    const weight = op.estimatedQuantity || 0;
                                    const cost = (weight > 0 && rate > 0) ? Math.round(weight * rate * 100) / 100 : 0;
                                    const newOps = [...viewingJob.operations];
                                    newOps[idx].estimatedRate = rate;
                                    newOps[idx].cost = cost;
                                    newOps[idx].estimatedCost = cost;
                                    setViewingJob({ ...viewingJob, operations: newOps });
                                    setJobOrders(prev => prev.map(o => o.id === viewingJob.id ? { ...o, operations: newOps } : o));
                                  }}
                                  className="w-20 p-1 border border-gray-300 bg-white rounded text-xs font-bold text-center text-gray-900 focus:ring-2 focus:ring-amber-500"
                                  title="سعر الطن التقديري للورق (ج.م / طن)"
                                />
                              </div>

                              {/* Auto Calculated Cost Input */}
                              <div className="flex items-center gap-1">
                                <span className="text-[10.5px] font-bold text-emerald-900 whitespace-nowrap">التكلفة:</span>
                                <input
                                  type="number"
                                  step="any"
                                  placeholder="0.00"
                                  value={op.cost || ''}
                                  onChange={e => {
                                    const cost = parseFloat(e.target.value) || 0;
                                    const weight = op.estimatedQuantity || 0;
                                    const rate = (cost > 0 && weight > 0) ? Math.round((cost / weight) * 100) / 100 : (op.estimatedRate || 0);
                                    const newOps = [...viewingJob.operations];
                                    newOps[idx].cost = cost;
                                    newOps[idx].estimatedCost = cost;
                                    newOps[idx].estimatedRate = rate;
                                    setViewingJob({ ...viewingJob, operations: newOps });
                                    setJobOrders(prev => prev.map(o => o.id === viewingJob.id ? { ...o, operations: newOps } : o));
                                  }}
                                  className="w-20 p-1 border border-emerald-300 bg-emerald-50 rounded text-xs font-black text-center text-emerald-950 focus:ring-2 focus:ring-emerald-500"
                                  title="إجمالي التكلفة التقديرية للورق = الوزن × سعر الطن"
                                />
                                <span className="text-[10px] text-emerald-800 font-bold">ج.م</span>
                              </div>

                              {/* Calculator Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setPaperCalcModal({
                                    orderId: viewingJob.id,
                                    opIndex: idx,
                                    sheetLength: op.paperSheetLength || viewingJob.paperSpecs?.sheetLength || 100,
                                    sheetWidth: op.paperSheetWidth || viewingJob.paperSpecs?.sheetWidth || 70,
                                    grammage: op.paperGrammage || viewingJob.paperSpecs?.grammage || 300,
                                    sheetsCount: op.paperSheetsCount || viewingJob.paperSpecs?.sheetsCount || Math.ceil(viewingJob.quantity / 2) || 1000,
                                    pricePerTon: op.estimatedRate || viewingJob.paperSpecs?.pricePerTon || 45000
                                  });
                                }}
                                className="px-2 py-1 bg-amber-200 hover:bg-amber-300 text-amber-950 rounded-lg text-xs font-black flex items-center gap-1 transition-all shadow-2xs"
                                title="الحساب التلقائي الذكي لوزن الورق وتكلفته بالطن (مقاس الفرخ - جرام الورق - كمية الأفرخ - سعر الطن)"
                              >
                                <span>🧮</span>
                                <span className="text-[10px]">حاسبة</span>
                              </button>
                            </div>
                          ) : (
                            /* Other Stages (Printing, Lamination, Die-cutting...): Estimated Cost in EGP */
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                step="any"
                                placeholder="تقديري ج.م"
                                value={op.cost || ''}
                                onChange={e => {
                                  const newCost = Number(e.target.value) || 0;
                                  const newOps = [...viewingJob.operations];
                                  newOps[idx].cost = newCost;
                                  newOps[idx].estimatedCost = newCost;
                                  setViewingJob({ ...viewingJob, operations: newOps });
                                  setJobOrders(prev => prev.map(o => o.id === viewingJob.id ? { ...o, operations: newOps } : o));
                                }}
                                className="w-24 p-1.5 border border-amber-300 bg-amber-50/50 rounded-lg text-xs font-bold text-center"
                                title="التكلفة التقديرية الأولية لهذه المرحلة"
                              />
                              <span className="text-[11px] text-gray-500 font-bold">ج.م</span>
                            </div>
                          )
                        )}

                        {/* --- CASE 1: Stage NOT completed operationally yet (!isCompleted) --- */}
                        {!isCompleted && (
                          <>
                            {isExternal ? (
                              <>
                                {/* External Operational Completion (Advances stage without financial debt) */}
                                <button
                                  type="button"
                                  onClick={() => handleExecuteStage(viewingJob.id, idx, {
                                    executionType: 'external',
                                    cost: op.cost
                                  })}
                                  className="bg-teal-600 hover:bg-teal-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 shadow-xs transition-all"
                                  title="إنهاء تشغيل المرحلة واستلامها تشغيلياً ونقل الطلبية للمرحلة التالية في صالة الإنتاج دون ترحيل مالي"
                                >
                                  <span>⏩</span>
                                  <span>إتمام التشغيل والمرحلة</span>
                                </button>

                                {/* Option to execute internally instead */}
                                <button
                                  type="button"
                                  onClick={() => handleExecuteStage(viewingJob.id, idx, {
                                    executionType: 'internal',
                                    cost: op.cost
                                  })}
                                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold px-2 py-1.5 rounded-lg text-xs flex items-center gap-1 transition-all"
                                  title="تنفيذ هذه المرحلة داخل الورشة داخلياً بدلاً من إرسالها لمورد خارجي"
                                >
                                  <span>🏢</span>
                                  <span>إتمام داخلياً</span>
                                </button>

                                {/* Delivery Receipt Modal Button */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!op.supplierId) {
                                      showNotification('يرجى اختيار المورد المسؤول أولاً', 'error');
                                      return;
                                    }
                                    const stageUnit = isPaperStage ? (op.unit?.includes('كجم') ? 'كجم' : 'طن') : (op.unit || 'فرخ');
                                    setReceiveDeliveryModal({
                                      orderId: viewingJob.id,
                                      opIndex: idx,
                                      orderCode: viewingJob.code,
                                      opName: op.name,
                                      supplierName: opSupplier?.name || opSupplier?.companyName || 'مورد تشغيل',
                                      unit: stageUnit,
                                      isPaper: isPaperStage,
                                      estimatedQty: op.estimatedQuantity || op.quantity || 0,
                                      actualQuantity: op.actualQuantity || op.estimatedQuantity || 0,
                                      deliveryNoteNumber: op.deliveryNoteNumber || '',
                                      notes: op.notes || ''
                                    });
                                  }}
                                  className="bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold px-2 py-1.5 rounded-lg text-xs flex items-center gap-1 transition-all"
                                  title="تسجيل وصول الخامات أو المصنعية الفعلية بالمخزن مع رقم الإذن دون ترحيل مالي"
                                >
                                  <span>📦</span>
                                  <span>{isReceivedPending ? 'تعديل الاستلام' : (isPaperStage ? 'استلام خامات' : 'استلام تشغيل')}</span>
                                </button>

                                {/* Official Invoice Reconciliation Button */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const est = Number(op.estimatedCost || op.cost) || 0;
                                    const initialSupId = op.supplierId || (suppliers[0]?.id || '');
                                    const initialSupName = opSupplier?.name || opSupplier?.companyName || (suppliers.find(s => s.id === initialSupId)?.name || 'مورد تشغيل');
                                    const stageUnit = isPaperStage ? (op.unit?.includes('كجم') ? 'كجم' : 'طن') : (op.unit || 'فرخ');
                                    setReconcileSupplierModal({
                                      orderId: viewingJob.id,
                                      opIndex: idx,
                                      orderCode: viewingJob.code,
                                      customerName: viewingJob.customerName,
                                      opName: op.name,
                                      supplierId: initialSupId,
                                      supplierName: initialSupName,
                                      unit: stageUnit,
                                      isPaper: isPaperStage,
                                      estimatedQty: op.estimatedQuantity || op.quantity || 0,
                                      estimatedRate: op.estimatedRate || 0,
                                      estimatedCost: est,
                                      receivedQty: op.actualQuantity || 0,
                                      deliveryNoteNumber: op.deliveryNoteNumber || '',
                                      supplierInvoiceNumber: op.supplierInvoiceNumber || '',
                                      actualQuantity: op.actualQuantity || op.estimatedQuantity || op.quantity || 0,
                                      actualRate: op.actualRate || op.estimatedRate || 0,
                                      actualCost: op.actualCost || (op.actualRate && op.actualQuantity ? op.actualRate * op.actualQuantity : (op.cost || est)),
                                      invoiceDate: new Date().toISOString().split('T')[0],
                                      paymentMethod: op.paymentMethod || 'اجل',
                                      notes: ''
                                    });
                                  }}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 shadow-xs transition-all"
                                  title="مطابقة فاتورة أو كشف حساب المورد النهائي وترحيل القيد لحساب المورد رسمياً"
                                >
                                  <span>🧾</span>
                                  <span>مطابقة الفاتورة والترحيل</span>
                                </button>
                              </>
                            ) : (
                              /* Internal Stage Completion */
                              <button
                                type="button"
                                onClick={() => handleExecuteStage(viewingJob.id, idx, {
                                  cost: op.cost,
                                  executionType: 'internal'
                                })}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 shadow-xs transition-all"
                              >
                                <span>إتمام المرحلة داخلياً ✅</span>
                              </button>
                            )}
                          </>
                        )}

                        {/* --- CASE 2: External Stage Operationally Completed BUT Waiting for Official Supplier Invoice --- */}
                        {isCompleted && isExternal && !isConfirmedPosted && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="bg-teal-100 text-teal-800 text-xs font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1">
                              <span>✓</span>
                              <span>مكتملة تشغيلياً</span>
                              <span className="text-[10px] text-teal-600 font-normal">(بانتظار الفاتورة)</span>
                            </span>

                            {/* Reconcile Invoice is accessible anytime */}
                            <button
                              type="button"
                              onClick={() => {
                                const est = Number(op.estimatedCost || op.cost) || 0;
                                const initialSupId = op.supplierId || (suppliers[0]?.id || '');
                                const initialSupName = opSupplier?.name || opSupplier?.companyName || (suppliers.find(s => s.id === initialSupId)?.name || 'مورد تشغيل');
                                setReconcileSupplierModal({
                                  orderId: viewingJob.id,
                                  opIndex: idx,
                                  orderCode: viewingJob.code,
                                  customerName: viewingJob.customerName,
                                  opName: op.name,
                                  supplierId: initialSupId,
                                  supplierName: initialSupName,
                                  unit: isPaperStage ? (op.unit?.includes('كجم') ? 'كجم' : 'طن') : (op.unit || 'فرخ'),
                                  isPaper: isPaperStage,
                                  estimatedQty: op.estimatedQuantity || op.quantity || 0,
                                  estimatedRate: op.estimatedRate || 0,
                                  estimatedCost: est,
                                  receivedQty: op.actualQuantity || 0,
                                  deliveryNoteNumber: op.deliveryNoteNumber || '',
                                  supplierInvoiceNumber: op.supplierInvoiceNumber || '',
                                  actualQuantity: op.actualQuantity || op.estimatedQuantity || op.quantity || 0,
                                  actualRate: op.actualRate || op.estimatedRate || 0,
                                  actualCost: op.actualCost || (op.actualRate && op.actualQuantity ? op.actualRate * op.actualQuantity : (op.cost || est)),
                                  invoiceDate: new Date().toISOString().split('T')[0],
                                  paymentMethod: op.paymentMethod || 'اجل',
                                  notes: ''
                                });
                              }}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 shadow-xs transition-all"
                              title="مطابقة فاتورة أو كشف حساب المورد النهائي وترحيل القيد لحساب المورد رسمياً"
                            >
                              <span>🧾</span>
                              <span>مطابقة الفاتورة والترحيل</span>
                            </button>

                            {/* Reopen stage */}
                            {viewingJob.status !== 'delivered' && (
                              <button
                                type="button"
                                onClick={() => handleReopenStage(viewingJob.id, idx)}
                                className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold px-2 py-1.5 rounded-lg transition-all"
                                title="إعادة فتح المرحلة للمتابعة التشغيلية"
                              >
                                <span>↩️ إعادة فتح</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* --- CASE 3: Internal Stage Completed --- */}
                        {isCompleted && !isExternal && (
                          <div className="flex items-center gap-2">
                            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1">
                              <span>✓</span>
                              <span>مكتمل داخلياً</span>
                              {op.cost > 0 && <span className="font-mono">({op.cost.toLocaleString('en-US')} ج.م)</span>}
                            </span>

                            {viewingJob.status !== 'delivered' && (
                              <button
                                type="button"
                                onClick={() => handleReopenStage(viewingJob.id, idx)}
                                className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold px-2.5 py-1.5 rounded-lg transition-all"
                                title="إعادة فتح المرحلة لتعديلها"
                              >
                                <span>↩️ تعديل / إعادة فتح</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* --- CASE 4: Confirmed & Posted to Accounting (External) --- */}
                        {isConfirmedPosted && (
                          <div className="flex items-center gap-2">
                            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1">
                              <span>✓</span>
                              <span>مرحّل بالحسابات</span>
                              {op.supplierInvoiceNumber && <span className="text-[10px] text-emerald-700 font-mono">(فاتورة: {op.supplierInvoiceNumber})</span>}
                              {op.cost > 0 && <span className="font-mono">({op.cost.toLocaleString('en-US')} ج.م)</span>}
                            </span>

                            {viewingJob.status !== 'delivered' && (
                              <button
                                type="button"
                                onClick={() => handleUndoStage(viewingJob.id, idx)}
                                className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold px-2.5 py-1.5 rounded-lg transition-all flex items-center gap-1"
                                title="إلغاء اعتماد المرحلة لتصحيح التكلفة أو تغيير المورد وإعادة ترحيلها"
                              >
                                <span>↩️</span>
                                <span>تراجع / إلغاء الاعتماد</span>
                              </button>
                            )}
                          </div>
                        )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Dossier Footer / Final Actions */}
            <div className="p-4 bg-gray-50 border-t border-gray-200 flex flex-wrap justify-between items-center gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {hasPerm('duplicate_printing_job') && (
                  <button
                    onClick={() => {
                      handleDuplicateJob(viewingJob);
                      setViewingJob(null);
                    }}
                    className="bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all"
                  >
                    <span>🔄</span>
                    <span>تكرار هذا الشغل</span>
                  </button>
                )}

                {/* Printable Cost Breakdown Button */}
                <button
                  type="button"
                  onClick={() => setCostBreakdownOrder(viewingJob)}
                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-2xs"
                  title="عرض كشف تحليلي لتكلفة كل مرحلة على حدة وطباعته في صفحة واحدة A4"
                >
                  <span>🖨️</span>
                  <span>كشف التكاليف التفصيلي</span>
                </button>

                {viewingJob.status !== 'delivered' && (
                  <button
                    onClick={() => {
                      const job = viewingJob;
                      setViewingJob(null);
                      handleOpenCreateModal(job);
                    }}
                    className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all"
                    title="تعديل مواصفات أو كميات أو سعر أمر الشغل"
                  >
                    <span>✏️</span>
                    <span>تعديل بيانات الطلبية</span>
                  </button>
                )}

                <button
                  onClick={() => handleDeleteJobOrder(viewingJob.id)}
                  className="bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all"
                  title="حذف أمر الشغل نهائياً مع فواتير الموردين والقيود المرتبطة"
                >
                  <span>🗑️</span>
                  <span>حذف أمر الشغل</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setViewingJob(null)}
                  className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-xl text-xs hover:bg-gray-300 transition-all"
                >
                  إغلاق
                </button>

                {viewingJob.status === 'delivered' ? (
                  <button
                    onClick={() => {
                      if (onNavigate) onNavigate('sales');
                    }}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5 transition-all"
                  >
                    <span>🧾</span>
                    <span>عرض فاتورة البيع في المبيعات ({viewingJob.salesInvoiceId || 'فاتورة المبيعات'})</span>
                  </button>
                ) : (() => {
                  const deliveryStatus = getJobDeliveryStatus(viewingJob);
                  if (!deliveryStatus.canDeliver) {
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          const pendingNames = deliveryStatus.pendingStages.map(s => s.name).join('، ');
                          showNotification(`لا يمكن تسليم الطلبية للعميل أو إصدار الفاتورة! توجد مراحل تشغيل لم تكتمل بعد (${pendingNames}) ⚠️`, 'warning');
                        }}
                        className="px-5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                        title={`المراحل المتبقية: ${deliveryStatus.pendingStages.map(s => s.name).join('، ')}`}
                      >
                        <span>⏳</span>
                        <span>تسليم الطلبية (بانتظار إتمام {deliveryStatus.pendingStages.length} مراحل تشغيل)</span>
                      </button>
                    );
                  }
                  return (
                    <button
                      type="button"
                      onClick={() => handleDeliverJobOrder(viewingJob)}
                      className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5 transition-all"
                      title="تسليم الطلبية للعميل وتحديد الكمية المسلمة وإصدار الفاتورة الرسمية"
                    >
                      <span>📦</span>
                      <span>تسليم الطلبية للعميل وتحديد الكمية المسلمة وإصدار الفاتورة</span>
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CONSOLIDATED VENDOR INVOICE (FEATURE 5) ==================== */}
      {isConsolidatedModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-gray-100 my-8">
            <div className="bg-emerald-700 p-5 text-white flex justify-between items-center">
              <div>
                <h2 className="text-lg font-black">تسجيل فاتورة مورد مجمعة (أكثر من طلبية)</h2>
                <p className="text-xs text-emerald-100 mt-0.5">
                  إثبات فاتورة واحدة للمطبعة أو تاجر الورق وتوزيع بنودها على طلبيات العملاء المختلفة
                </p>
              </div>
              <button
                onClick={() => setIsConsolidatedModalOpen(false)}
                className="text-white hover:text-emerald-200 text-2xl font-bold"
              >
                &times;
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Row 1: Supplier & Number */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">المورد *</label>
                  <select
                    value={consForm.supplierId}
                    onChange={e => setConsForm(prev => ({ ...prev, supplierId: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded-xl text-sm"
                  >
                    <option value="">-- اختر المورد --</option>
                    {suppliers.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.companyName || s.name})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">رقم فاتورة المورد</label>
                  <input
                    type="text"
                    placeholder="مثال: INV-9842"
                    value={consForm.invoiceNumber}
                    onChange={e => setConsForm(prev => ({ ...prev, invoiceNumber: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded-xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">التاريخ</label>
                  <input
                    type="date"
                    value={consForm.date}
                    onChange={e => setConsForm(prev => ({ ...prev, date: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded-xl text-sm"
                  />
                </div>
              </div>

              {/* Lines Table */}
              <div className="border-t border-gray-100 pt-3">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold text-gray-800">بنود الفاتورة وتوزيعها على الطلبيات:</span>
                  <button
                    type="button"
                    onClick={handleAddConsolidatedLine}
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
                  >
                    <span>➕</span>
                    <span>إضافة سطر طلبية</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {consForm.lines.map((line, idx) => (
                    <div key={idx} className="p-3 bg-gray-50 border border-gray-200 rounded-xl flex flex-wrap gap-2 items-center">
                      {/* Job Order Selector */}
                      <select
                        value={line.jobOrderId}
                        onChange={e => {
                          const newLines = [...consForm.lines];
                          newLines[idx].jobOrderId = e.target.value;
                          setConsForm(prev => ({ ...prev, lines: newLines }));
                        }}
                        className="p-1.5 border border-gray-300 rounded-lg text-xs flex-1 min-w-[180px]"
                      >
                        <option value="">-- اختر أمر الشغل --</option>
                        {jobOrders.map(o => (
                          <option key={o.id} value={o.id}>
                            {o.code} - {o.customerName} ({o.productTitle})
                          </option>
                        ))}
                      </select>

                      {/* Operation Selector */}
                      <select
                        value={line.operationId}
                        onChange={e => {
                          const newLines = [...consForm.lines];
                          newLines[idx].operationId = e.target.value as any;
                          setConsForm(prev => ({ ...prev, lines: newLines }));
                        }}
                        className="p-1.5 border border-gray-300 rounded-lg text-xs min-w-[120px]"
                      >
                        {operationsCatalog.map(op => (
                          <option key={op.id} value={op.id}>{op.icon} {op.name}</option>
                        ))}
                      </select>

                      {/* Amount */}
                      <div className="flex items-center gap-1 w-28">
                        <input
                          type="number"
                          placeholder="المبلغ"
                          value={line.amount || ''}
                          onChange={e => {
                            const newLines = [...consForm.lines];
                            newLines[idx].amount = Number(e.target.value) || 0;
                            setConsForm(prev => ({ ...prev, lines: newLines }));
                          }}
                          className="w-full p-1.5 border border-gray-300 rounded-lg text-xs font-bold text-emerald-800"
                        />
                        <span className="text-[10px] text-gray-500">ج.م</span>
                      </div>

                      {/* Remove Line */}
                      {consForm.lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveConsolidatedLine(idx)}
                          className="text-red-500 hover:text-red-700 text-sm font-bold px-1"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Total Preview */}
                <div className="mt-3 p-3 bg-emerald-50 rounded-xl flex justify-between items-center text-sm font-bold text-emerald-900">
                  <span>إجمالي الفاتورة المجمعة:</span>
                  <span className="text-base font-black">
                    {consForm.lines.reduce((sum, l) => sum + Number(l.amount || 0), 0).toLocaleString('en-US')} ج.م
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsConsolidatedModalOpen(false)}
                className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-xl text-xs hover:bg-gray-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSaveConsolidatedInvoice}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm"
              >
                حفظ وترحيل الفاتورة وتوزيع التكاليف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: SMART PAPER WEIGHT CALCULATOR ==================== */}
      {paperCalcModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-100 my-6">
            <div className="p-4 bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 text-white flex justify-between items-center">
              <div>
                <h3 className="font-black text-sm flex items-center gap-2">
                  <span>🧮</span>
                  <span>الحساب التلقائي الذكي لـ (الوزن التقديري للورق)</span>
                </h3>
                <p className="text-[11px] text-amber-100 mt-0.5">
                  مقاس الفرخ (سم) × جرام الورق (جم/م²) × كمية الأفرخ ⬅️ إجمالي الوزن بالطن
                </p>
              </div>
              <button
                onClick={() => setPaperCalcModal(null)}
                className="text-white/80 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Presets */}
              <div className="bg-amber-50/80 p-3 rounded-xl border border-amber-200 space-y-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-amber-950">مقاسات فرخ شائعة:</span>
                  {[
                    { label: '70×100', l: 100, w: 70 },
                    { label: '60×85', l: 85, w: 60 },
                    { label: '66×96', l: 96, w: 66 },
                    { label: '72×102', l: 102, w: 72 },
                    { label: '50×70', l: 70, w: 50 },
                    { label: '57×82', l: 82, w: 57 }
                  ].map(p => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setPaperCalcModal({
                        ...paperCalcModal,
                        sheetLength: p.l,
                        sheetWidth: p.w
                      })}
                      className="px-2 py-1 bg-white hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold transition-all shadow-2xs"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-amber-950">جراماج شائع:</span>
                  {[230, 250, 300, 350, 400].map(g => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setPaperCalcModal({
                        ...paperCalcModal,
                        grammage: g
                      })}
                      className="px-2 py-1 bg-white hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold transition-all shadow-2xs"
                    >
                      {g} جم
                    </button>
                  ))}
                </div>
              </div>

              {/* Input Fields */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    طول الفرخ (سم) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="100"
                    value={paperCalcModal.sheetLength || ''}
                    onChange={e => setPaperCalcModal({
                      ...paperCalcModal,
                      sheetLength: parseFloat(e.target.value) || 0
                    })}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm font-bold text-center focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    عرض الفرخ (سم) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="70"
                    value={paperCalcModal.sheetWidth || ''}
                    onChange={e => setPaperCalcModal({
                      ...paperCalcModal,
                      sheetWidth: parseFloat(e.target.value) || 0
                    })}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm font-bold text-center focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    جرام الورق (جم/م²) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="300"
                    value={paperCalcModal.grammage || ''}
                    onChange={e => setPaperCalcModal({
                      ...paperCalcModal,
                      grammage: parseFloat(e.target.value) || 0
                    })}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm font-bold text-center focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    كمية الأفرخ (فرخ) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="5000"
                    value={paperCalcModal.sheetsCount || ''}
                    onChange={e => setPaperCalcModal({
                      ...paperCalcModal,
                      sheetsCount: parseFloat(e.target.value) || 0
                    })}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-sm font-bold text-center focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-black text-indigo-950 text-xs">
                      سعر الطن التقديري (ج.م / طن) *
                    </label>
                    <div className="flex items-center gap-1">
                      {[40000, 45000, 50000, 55000].map(p => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPaperCalcModal(prev => prev ? ({ ...prev, pricePerTon: p }) : null)}
                          className="px-1.5 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 rounded text-[10px] font-bold border border-indigo-200"
                        >
                          {(p / 1000)}k
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    step="any"
                    placeholder="مثال: 45000"
                    value={paperCalcModal.pricePerTon || ''}
                    onChange={e => setPaperCalcModal({
                      ...paperCalcModal,
                      pricePerTon: parseFloat(e.target.value) || 0
                    })}
                    className="w-full p-2.5 border-2 border-indigo-300 bg-white rounded-xl text-sm font-black text-center text-indigo-900 focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Calculated Results Box */}
              {(() => {
                const l = Number(paperCalcModal.sheetLength) || 0;
                const w = Number(paperCalcModal.sheetWidth) || 0;
                const g = Number(paperCalcModal.grammage) || 0;
                const s = Number(paperCalcModal.sheetsCount) || 0;
                const rate = Number(paperCalcModal.pricePerTon) || 0;

                const sheetAreaM2 = (l * w) / 10000;
                const singleSheetWeightGrams = sheetAreaM2 * g;
                const totalWeightKg = (singleSheetWeightGrams * s) / 1000;
                const totalWeightTon = Math.round((totalWeightKg / 1000) * 1000) / 1000;
                const totalCost = (totalWeightTon > 0 && rate > 0) ? Math.round(totalWeightTon * rate * 100) / 100 : 0;

                return (
                  <div className="bg-gradient-to-br from-amber-600 via-amber-700 to-indigo-900 text-white p-4 rounded-2xl shadow-sm space-y-3">
                    <div className="flex justify-between items-center text-xs font-semibold text-amber-100 border-b border-white/15 pb-2">
                      <span>مساحة الفرخ: {sheetAreaM2.toFixed(3)} م²</span>
                      <span>وزن الفرخ الواحد: {singleSheetWeightGrams.toFixed(1)} جم</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 items-center">
                      <div>
                        <span className="text-[11px] text-amber-100 block">إجمالي وزن الورق:</span>
                        <span className="text-2xl font-black">{totalWeightTon.toLocaleString('en-US', { maximumFractionDigits: 3 })} طن</span>
                        <span className="text-[10px] text-amber-200 block mt-0.5">({Math.round(totalWeightKg).toLocaleString('en-US')} كجم)</span>
                      </div>
                      <div className="text-left bg-black/20 p-2.5 rounded-xl border border-white/10">
                        <span className="text-[10px] text-amber-100 block">التكلفة التقديرية للورق:</span>
                        <span className="font-mono font-black text-xl text-emerald-300">{totalCost.toLocaleString('en-US')} ج.م</span>
                        {rate > 0 && totalWeightTon > 0 && (
                          <span className="text-[10px] text-gray-300 block font-mono mt-0.5">({totalWeightTon} طن × {rate.toLocaleString()} ج.م)</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaperCalcModal(null)}
                className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-xl text-xs hover:bg-gray-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  const l = Number(paperCalcModal.sheetLength) || 0;
                  const w = Number(paperCalcModal.sheetWidth) || 0;
                  const g = Number(paperCalcModal.grammage) || 0;
                  const s = Number(paperCalcModal.sheetsCount) || 0;
                  const rate = Number(paperCalcModal.pricePerTon) || 0;

                  if (l <= 0 || w <= 0 || g <= 0 || s <= 0) {
                    showNotification('يرجى إدخال المقاس والجرام وكمية الأفرخ', 'warning');
                    return;
                  }

                  const weightTon = Math.round(((l * w * g * s) / 10000000000) * 1000) / 1000;
                  const paperCost = (weightTon > 0 && rate > 0) ? Math.round(weightTon * rate * 100) / 100 : 0;

                  if (paperCalcModal.orderId && paperCalcModal.opIndex !== undefined) {
                    const order = jobOrders.find(o => o.id === paperCalcModal.orderId);
                    if (order) {
                      const newOps = [...order.operations];
                      const targetOp = newOps[paperCalcModal.opIndex];
                      if (targetOp) {
                        newOps[paperCalcModal.opIndex] = {
                          ...targetOp,
                          estimatedQuantity: weightTon,
                          quantity: weightTon,
                          unit: 'طن',
                          estimatedRate: rate > 0 ? rate : targetOp.estimatedRate,
                          cost: paperCost > 0 ? paperCost : targetOp.cost,
                          estimatedCost: paperCost > 0 ? paperCost : targetOp.estimatedCost,
                          paperSheetLength: l,
                          paperSheetWidth: w,
                          paperGrammage: g,
                          paperSheetsCount: s
                        };

                        const updatedPaperSpecs = {
                          ...(order.paperSpecs || {}),
                          sheetLength: l,
                          sheetWidth: w,
                          grammage: g,
                          sheetsCount: s,
                          pricePerTon: rate,
                          calculatedWeightTon: weightTon,
                          estimatedCost: paperCost
                        };

                        const totalActualCost = newOps.reduce((sum, o) => sum + (o.status === 'completed' ? (Number(o.cost) || 0) : 0), 0);
                        const grossProfit = order.clientSalePrice - totalActualCost;
                        const profitMarginPercent = order.clientSalePrice > 0 ? (grossProfit / order.clientSalePrice) * 100 : 0;

                        const updatedOrder: PrintingJobOrder = {
                          ...order,
                          operations: newOps,
                          paperSpecs: updatedPaperSpecs,
                          totalActualCost,
                          grossProfit,
                          profitMarginPercent
                        };

                        setJobOrders(prev => prev.map(o => o.id === order.id ? updatedOrder : o));
                        if (viewingJob?.id === order.id) setViewingJob(updatedOrder);
                        showNotification(`تم تطبيق وزن وتكلفة الورق بنجاح (${weightTon} طن = ${paperCost.toLocaleString()} ج.م)`, 'success');
                        logAction(`حساب وزن وتكلفة الورق لأمر ${order.code}: ${weightTon} طن بسعر ${rate} ج.م = ${paperCost} ج.م`);
                      }
                    }
                  }
                  setPaperCalcModal(null);
                }}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5"
              >
                <span>✅</span>
                <span>تطبيق واعتماد الوزن والتكلفة التقديرية</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: PHYSICAL DELIVERY RECEIPT ==================== */}
      {receiveDeliveryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-100">
            <div className={`p-4 text-white flex justify-between items-center ${
              receiveDeliveryModal.isPaper
                ? 'bg-gradient-to-r from-amber-700 via-amber-800 to-amber-900'
                : 'bg-gradient-to-r from-blue-700 to-indigo-800'
            }`}>
              <div>
                <h3 className="font-black text-sm flex items-center gap-2">
                  <span>{receiveDeliveryModal.isPaper ? '📜' : '📦'}</span>
                  <span>
                    {receiveDeliveryModal.isPaper
                      ? 'تسجيل استلام خامات الورق (الوزن الفعلي)'
                      : 'تسجيل استلام إنتاج / مصنعية المرحلة (بالكمية)'}
                  </span>
                </h3>
                <p className="text-[11px] text-white/80 mt-0.5">
                  أمر شغل: {receiveDeliveryModal.orderCode} • {receiveDeliveryModal.opName}
                </p>
              </div>
              <button
                onClick={() => setReceiveDeliveryModal(null)}
                className="text-white/80 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className={`${receiveDeliveryModal.isPaper ? 'bg-amber-50/70 border-amber-200' : 'bg-blue-50/70 border-blue-200'} p-3 rounded-xl border`}>
                <div className="flex justify-between items-center mb-1">
                  <span className="font-bold text-gray-700">المورد:</span>
                  <span className={`font-black ${receiveDeliveryModal.isPaper ? 'text-amber-950' : 'text-blue-900'}`}>{receiveDeliveryModal.supplierName}</span>
                </div>
                {receiveDeliveryModal.estimatedQty > 0 && (
                  <div className="flex justify-between items-center">
                    <span className="text-gray-500">
                      {receiveDeliveryModal.isPaper ? 'الوزن التقديري المطلوب:' : 'الكمية التقديرية المطلوبة:'}
                    </span>
                    <span className={`font-mono font-bold ${receiveDeliveryModal.isPaper ? 'text-amber-800' : 'text-indigo-700'}`}>
                      {receiveDeliveryModal.estimatedQty} {receiveDeliveryModal.unit}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  {receiveDeliveryModal.isPaper
                    ? 'الوزن الفعلي المستلم من المورد (بالطن) *'
                    : `الكمية الفعلية المنفذة / المستلمة (${receiveDeliveryModal.unit}) *`}
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder={receiveDeliveryModal.isPaper ? 'مثال: 1.050 طن' : `مثال: 5000 ${receiveDeliveryModal.unit}`}
                  value={receiveDeliveryModal.actualQuantity || ''}
                  onChange={e => setReceiveDeliveryModal({
                    ...receiveDeliveryModal,
                    actualQuantity: parseFloat(e.target.value) || 0
                  })}
                  className={`w-full p-2.5 border rounded-xl font-black text-sm focus:ring-2 ${
                    receiveDeliveryModal.isPaper
                      ? 'border-amber-400 text-amber-950 focus:ring-amber-500'
                      : 'border-blue-300 text-blue-900 focus:ring-blue-500'
                  }`}
                />
                <span className="text-[10px] text-gray-500 mt-1 block">
                  {receiveDeliveryModal.isPaper
                    ? 'سجل الوزن الفعلي على البسكول بالطن للورق الخام المستلم بالمخزن'
                    : `سجل عدد ${receiveDeliveryModal.unit} المستلمة والمنفذة فعلياً من هذه المرحلة`}
                </span>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  رقم إذن الاستلام / بوليصة الشحن / وزن البسكول
                </label>
                <input
                  type="text"
                  placeholder="مثال: بوليصة 10482 أو إذن مخزن 301"
                  value={receiveDeliveryModal.deliveryNoteNumber}
                  onChange={e => setReceiveDeliveryModal({
                    ...receiveDeliveryModal,
                    deliveryNoteNumber: e.target.value
                  })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">ملاحظات الاستلام أو الجودة</label>
                <textarea
                  rows={2}
                  placeholder="أي ملاحظات تخص حالة الورق، التغليف، أو عيوب تشغيل..."
                  value={receiveDeliveryModal.notes}
                  onChange={e => setReceiveDeliveryModal({
                    ...receiveDeliveryModal,
                    notes: e.target.value
                  })}
                  className="w-full p-2 border border-gray-300 rounded-xl text-xs"
                />
              </div>

              <div className="bg-amber-50 p-2.5 rounded-xl border border-amber-200 text-[11px] text-amber-800 leading-relaxed">
                ℹ️ <strong>تنبيه مالي:</strong> تسجيل الاستلام يثبت وصول الخامات للمخزن فقط، <strong>ولا يرحل أي مبالغ لحساب المورد</strong> حتى وصول الفاتورة الرسمية أو كشف الحساب ومطابقتها.
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiveDeliveryModal(null)}
                className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-xl text-xs hover:bg-gray-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleSaveDeliveryReceipt(
                  receiveDeliveryModal.orderId,
                  receiveDeliveryModal.opIndex,
                  {
                    actualQuantity: receiveDeliveryModal.actualQuantity,
                    deliveryNoteNumber: receiveDeliveryModal.deliveryNoteNumber,
                    notes: receiveDeliveryModal.notes
                  }
                )}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5"
              >
                <span>📦</span>
                <span>حفظ إذن الاستلام الفعلي</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: SUPPLIER INVOICE RECONCILIATION & POSTING ==================== */}
      {reconcileSupplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-gray-100 my-6">
            <div className="p-4 bg-gradient-to-r from-emerald-700 to-teal-800 text-white flex justify-between items-center">
              <div>
                <h3 className="font-black text-sm flex items-center gap-2">
                  <span>🧾</span>
                  <span>مطابقة واعتماد فاتورة المورد الرسمية والترحيل للحسابات</span>
                </h3>
                <p className="text-[11px] text-emerald-100 mt-0.5">
                  أمر شغل: {reconcileSupplierModal.orderCode} • عميل: {reconcileSupplierModal.customerName}
                </p>
              </div>
              <button
                onClick={() => setReconcileSupplierModal(null)}
                className="text-white/80 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Stage & Supplier Banner */}
              <div className="bg-emerald-50/60 p-3 rounded-xl border border-emerald-200 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className="text-gray-500 block text-[10px]">المرحلة التشغيلية:</span>
                  <span className="font-black text-gray-900 text-sm">{reconcileSupplierModal.opName}</span>
                </div>
                <div>
                  <span className="text-gray-500 block text-[10px] mb-0.5">المورد المسؤول:</span>
                  <select
                    value={reconcileSupplierModal.supplierId || ''}
                    onChange={e => {
                      const sid = e.target.value;
                      const sObj = suppliers.find(s => s.id === sid);
                      const sName = sObj?.name || sObj?.companyName || 'مورد تشغيل';
                      setReconcileSupplierModal(prev => prev ? ({
                        ...prev,
                        supplierId: sid,
                        supplierName: sName
                      }) : null);
                    }}
                    className="font-bold text-emerald-900 text-xs p-1.5 rounded-lg border border-emerald-300 bg-white shadow-2xs"
                  >
                    <option value="">-- اختر المورد --</option>
                    {suppliers.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.companyName || s.name})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Comparison: Estimated vs Received */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-amber-50/60 p-3 rounded-xl border border-amber-200">
                  <span className="font-bold text-amber-900 block mb-1">
                    {reconcileSupplierModal.isPaper ? '⏳ وزن وتكلفة الورق المسجل مبدئياً:' : '⏳ المسجل مبدئياً بأمر الشغل:'}
                  </span>
                  <div className="space-y-1 text-gray-700">
                    <div className="flex justify-between">
                      <span>{reconcileSupplierModal.isPaper ? 'الوزن التقديري:' : 'الكمية التقديرية:'}</span>
                      <span className="font-mono font-bold text-amber-950">
                        {reconcileSupplierModal.estimatedQty || '-'} {reconcileSupplierModal.unit}
                      </span>
                    </div>
                    {reconcileSupplierModal.estimatedRate > 0 && (
                      <div className="flex justify-between text-[11px] text-gray-500">
                        <span>{reconcileSupplierModal.isPaper ? 'سعر الطن التقديري:' : 'سعر الوحدة التقديري:'}</span>
                        <span className="font-mono font-semibold">
                          {reconcileSupplierModal.estimatedRate.toLocaleString()} ج.م
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-0.5 border-t border-amber-200/60">
                      <span>التكلفة التقديرية:</span>
                      <span className="font-mono font-bold text-amber-800">
                        {reconcileSupplierModal.estimatedCost.toLocaleString('en-US')} ج.م
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-blue-50/60 p-3 rounded-xl border border-blue-200">
                  <span className="font-bold text-blue-900 block mb-1">
                    {reconcileSupplierModal.isPaper ? '📦 استلام الورق الفعلي (البسكول):' : '📦 استلام الإنتاج الفعلي بالمخزن:'}
                  </span>
                  <div className="space-y-1 text-gray-700">
                    <div className="flex justify-between">
                      <span>{reconcileSupplierModal.isPaper ? 'الوزن المستلم الفعلي:' : 'الكمية المستلمة الفعلية:'}</span>
                      <span className="font-mono font-bold text-blue-800">
                        {reconcileSupplierModal.receivedQty || '-'} {reconcileSupplierModal.unit}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>رقم إذن الاستلام / البوليصة:</span>
                      <span className="font-mono">{reconcileSupplierModal.deliveryNoteNumber || 'لا يوجد'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Official Supplier Invoice Inputs */}
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-3">
                <span className="font-black text-gray-900 block text-xs">
                  بيانات فاتورة / كشف حساب المورد الفعلي:
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      رقم فاتورة المورد الرسمية *
                    </label>
                    <input
                      type="text"
                      placeholder="مثال: INV-98432 أو كشف حساب 42"
                      value={reconcileSupplierModal.supplierInvoiceNumber}
                      onChange={e => setReconcileSupplierModal({
                        ...reconcileSupplierModal,
                        supplierInvoiceNumber: e.target.value
                      })}
                      className="w-full p-2.5 border border-gray-300 rounded-xl font-bold text-gray-900 text-xs focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">تاريخ الفاتورة</label>
                    <input
                      type="date"
                      value={reconcileSupplierModal.invoiceDate}
                      onChange={e => setReconcileSupplierModal({
                        ...reconcileSupplierModal,
                        invoiceDate: e.target.value
                      })}
                      className="w-full p-2.5 border border-gray-300 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      {reconcileSupplierModal.isPaper ? 'الوزن الفعلي المفوتر (بالطن) *' : `الكمية الفعلية المنفذة (${reconcileSupplierModal.unit}) *`}
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder={reconcileSupplierModal.isPaper ? 'مثال: 1.050' : 'مثال: 5000'}
                      value={reconcileSupplierModal.actualQuantity || ''}
                      onChange={e => {
                        const q = parseFloat(e.target.value) || 0;
                        const rate = reconcileSupplierModal.actualRate || 0;
                        const newCost = (rate > 0 && q > 0) ? Math.round(q * rate) : reconcileSupplierModal.actualCost;
                        setReconcileSupplierModal({
                          ...reconcileSupplierModal,
                          actualQuantity: q,
                          actualCost: newCost
                        });
                      }}
                      className="w-full p-2 border border-gray-300 rounded-xl font-mono text-center text-xs font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      {reconcileSupplierModal.isPaper ? 'سعر الطن الفعلي (ج.م/طن)' : `سعر الوحدة (${reconcileSupplierModal.unit}) ج.م`}
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder={reconcileSupplierModal.isPaper ? 'مثال: 45000' : 'مثال: 0.25'}
                      value={reconcileSupplierModal.actualRate || ''}
                      onChange={e => {
                        const rate = parseFloat(e.target.value) || 0;
                        const q = reconcileSupplierModal.actualQuantity || 0;
                        const newCost = (rate > 0 && q > 0) ? Math.round(q * rate) : reconcileSupplierModal.actualCost;
                        setReconcileSupplierModal({
                          ...reconcileSupplierModal,
                          actualRate: rate,
                          actualCost: newCost
                        });
                      }}
                      className="w-full p-2 border border-gray-300 rounded-xl font-mono text-center text-xs font-bold"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-emerald-800 text-xs">
                        {reconcileSupplierModal.isPaper ? 'إجمالي فاتورة الورق الرسمية (ج.م) *' : 'إجمالي فاتورة التشغيل الفعلية (ج.م) *'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setReconcileSupplierModal(prev => prev ? ({ ...prev, actualCost: prev.estimatedCost }) : null)}
                        className="text-[10px] text-amber-700 hover:text-amber-900 bg-amber-100 hover:bg-amber-200 px-1.5 py-0.5 rounded font-bold"
                        title="نسخ التكلفة التقديرية المسجلة بأمر الشغل"
                      >
                        نسخ التقديري ({reconcileSupplierModal.estimatedCost.toLocaleString('en-US')})
                      </button>
                    </div>
                    <input
                      type="number"
                      step="any"
                      placeholder="أدخل مبلغ الفاتورة المراد ترحيله"
                      value={reconcileSupplierModal.actualCost || ''}
                      onChange={e => setReconcileSupplierModal({
                        ...reconcileSupplierModal,
                        actualCost: parseFloat(e.target.value) || 0
                      })}
                      className="w-full p-2 border-2 border-emerald-500 rounded-xl font-black text-emerald-900 text-center text-sm bg-emerald-50/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">طريقة السداد</label>
                    <select
                      value={reconcileSupplierModal.paymentMethod}
                      onChange={e => setReconcileSupplierModal({
                        ...reconcileSupplierModal,
                        paymentMethod: e.target.value as any
                      })}
                      className="w-full p-2 border border-gray-300 rounded-xl text-xs"
                    >
                      <option value="اجل">أجل (حساب جاري المورد)</option>
                      <option value="نقدي">نقدي (من الخزينة)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">ملاحظات المطابقة</label>
                    <input
                      type="text"
                      placeholder="مثال: متطابق مع كشف حساب شهر أكتوبر"
                      value={reconcileSupplierModal.notes}
                      onChange={e => setReconcileSupplierModal({
                        ...reconcileSupplierModal,
                        notes: e.target.value
                      })}
                      className="w-full p-2 border border-gray-300 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Live Variance Analysis Pill */}
              {(() => {
                const diff = (reconcileSupplierModal.actualCost || 0) - (reconcileSupplierModal.estimatedCost || 0);
                return (
                  <div className={`p-3 rounded-xl border flex items-center justify-between text-xs font-bold ${
                    diff < 0
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : diff > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-blue-50 border-blue-200 text-blue-900'
                  }`}>
                    <div className="flex items-center gap-2">
                      <span>{diff < 0 ? '🟢' : diff > 0 ? '🟠' : '🔵'}</span>
                      <span>
                        {diff < 0
                          ? `وفر في التكلفة مقارنة بالتقديري: ${Math.abs(diff).toLocaleString('en-US')} ج.م`
                          : diff > 0
                          ? `تكلفة إضافية مقارنة بالتقديري: +${diff.toLocaleString('en-US')} ج.م`
                          : 'مطابق تماماً للتكلفة التقديرية المبدئية'}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-black">
                      {reconcileSupplierModal.actualCost.toLocaleString('en-US')} ج.م
                    </span>
                  </div>
                );
              })()}

              <div className="bg-slate-100 p-2.5 rounded-xl border border-slate-200 text-[11px] text-slate-700">
                💡 <strong>الأثر المالي:</strong> عند الضغط على زر الاعتماد أدناه، سيتم تلقائياً إصدار فاتورة مشتريات رسمية برقم <strong>{reconcileSupplierModal.supplierInvoiceNumber || '...'}</strong> وترحيل قيد دائن لحساب المورد <strong>{reconcileSupplierModal.supplierName}</strong> في كشف الحساب والأستاذ العام بمبلغ <strong>{reconcileSupplierModal.actualCost.toLocaleString('en-US')} ج.م</strong>.
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReconcileSupplierModal(null)}
                className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-xl text-xs hover:bg-gray-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleConfirmSupplierInvoice(
                  reconcileSupplierModal.orderId,
                  reconcileSupplierModal.opIndex,
                  {
                    supplierId: reconcileSupplierModal.supplierId,
                    supplierName: reconcileSupplierModal.supplierName,
                    supplierInvoiceNumber: reconcileSupplierModal.supplierInvoiceNumber,
                    actualQuantity: reconcileSupplierModal.actualQuantity,
                    actualRate: reconcileSupplierModal.actualRate,
                    actualCost: reconcileSupplierModal.actualCost,
                    invoiceDate: reconcileSupplierModal.invoiceDate,
                    paymentMethod: reconcileSupplierModal.paymentMethod,
                    notes: reconcileSupplierModal.notes
                  }
                )}
                className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md flex items-center gap-1.5 transition-all"
              >
                <span>✅</span>
                <span>اعتماد وترحيل الفاتورة رسمياً لحساب المورد</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: FINAL DELIVERY & SALES INVOICE (الكمية النهائية المسلمة) ==================== */}
      {deliverModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-100 my-6 animate-in fade-in">
            {/* Header */}
            <div className="p-4 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 text-white flex justify-between items-center">
              <div>
                <h3 className="font-black text-sm flex items-center gap-2">
                  <span>📦</span>
                  <span>تسليم الطلبية للعميل وإصدار فاتورة المبيعات الرسمية</span>
                </h3>
                <p className="text-[11px] text-emerald-100 mt-0.5">
                  أمر شغل: {deliverModal.order.code} • العميل: {deliverModal.order.customerName}
                </p>
              </div>
              <button
                onClick={() => setDeliverModal(null)}
                className="text-white/80 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-xs">
              {/* Job Info Banner */}
              <div className="bg-emerald-50/70 p-3 rounded-xl border border-emerald-200 space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-gray-700">اسم المنتج / المطبوعة:</span>
                  <span className="font-black text-emerald-950">{deliverModal.order.productTitle}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">الكمية المتعاقد عليها بأمر الشغل:</span>
                  <span className="font-mono font-bold text-gray-900">
                    {deliverModal.order.quantity.toLocaleString('en-US')} {deliverModal.order.unit || 'علبة'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">سعر الوحدة المتفق عليه:</span>
                  <span className="font-mono font-bold text-emerald-800">
                    {((deliverModal.order.unitPrice && deliverModal.order.unitPrice > 0)
                      ? deliverModal.order.unitPrice
                      : (deliverModal.order.quantity > 0 ? deliverModal.order.clientSalePrice / deliverModal.order.quantity : deliverModal.order.clientSalePrice)
                    ).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ج.م
                  </span>
                </div>
              </div>

              {/* Mandatory Delivered Quantity Field */}
              <div className="bg-amber-50/70 p-3.5 rounded-xl border-2 border-amber-300">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-black text-amber-950 text-xs flex items-center gap-1.5">
                    <span>الكمية النهائية المسلمة للعميل (إلزامية) *</span>
                    <span className="text-rose-600 font-bold text-[10px]">مطلوب لإصدار الفاتورة</span>
                  </label>
                  <span className="text-[11px] font-bold text-amber-800 font-mono">
                    {deliverModal.order.unit || 'علبة'}
                  </span>
                </div>
                <input
                  type="number"
                  min="1"
                  step="any"
                  placeholder="أدخل عدد الوحدات المسلمة فعلياً (مثال: 5000 أو 4850)"
                  value={deliverModal.deliveredQuantity || ''}
                  onChange={e => {
                    const val = parseFloat(e.target.value) || 0;
                    setDeliverModal({
                      ...deliverModal,
                      deliveredQuantity: val
                    });
                  }}
                  className="w-full p-2.5 border-2 border-amber-400 bg-white rounded-xl font-black text-center text-base text-gray-900 focus:ring-2 focus:ring-amber-500 shadow-inner"
                  autoFocus
                />
                {(!deliverModal.deliveredQuantity || deliverModal.deliveredQuantity <= 0) && (
                  <p className="text-rose-600 text-[11px] font-bold mt-1.5 flex items-center gap-1">
                    <span>⚠️</span>
                    <span>لا يمكن تفعيل أو إصدار الفاتورة دون كتابة الكمية النهائية المسلمة أكبر من صفر.</span>
                  </p>
                )}
                <p className="text-[10px] text-gray-600 mt-1">
                  💡 سيتم حساب إجمالي فاتورة المبيعات الرسمية بناءً على هذه الكمية المسلمة × سعر الوحدة المتفق عليه.
                </p>
              </div>

              {/* Pre-press & Extra Charges for Delivery */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                <span className="font-bold text-gray-800 text-[11px] block">
                  🎨 التجهيزات والمصاريف الإضافية الصادرة بالفاتورة (تحميل على العميل):
                </span>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {/* Mold */}
                  <div className="p-2 bg-white rounded-lg border border-gray-200 space-y-1">
                    <div className="flex justify-between items-center text-[10.5px]">
                      <span className="font-bold text-gray-700">فورمة التكسير:</span>
                      <span className={`px-1.5 py-0.2 rounded font-bold text-[9.5px] ${
                        deliverModal.moldType === 'new' ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {deliverModal.moldType === 'new' ? 'جديدة' : 'قديمة'}
                      </span>
                    </div>
                    {deliverModal.moldType === 'new' ? (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-gray-500">السعر:</span>
                        <input
                          type="number"
                          step="any"
                          value={deliverModal.moldPrice || ''}
                          onChange={e => setDeliverModal({ ...deliverModal, moldPrice: parseFloat(e.target.value) || 0 })}
                          className="w-full p-1 border border-indigo-300 rounded text-center text-xs font-bold text-indigo-950"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeliverModal({ ...deliverModal, moldType: 'new', moldPrice: 1000 })}
                        className="w-full py-0.5 text-[10px] text-indigo-600 hover:underline"
                      >
                        + تحويل إلى فورمة جديدة
                      </button>
                    )}
                  </div>

                  {/* Plates */}
                  <div className="p-2 bg-white rounded-lg border border-gray-200 space-y-1">
                    <div className="flex justify-between items-center text-[10.5px]">
                      <span className="font-bold text-gray-700">زنكات الطباعة:</span>
                      <span className={`px-1.5 py-0.2 rounded font-bold text-[9.5px] ${
                        deliverModal.platesType === 'new' ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {deliverModal.platesType === 'new' ? 'جديدة' : 'قديمة'}
                      </span>
                    </div>
                    {deliverModal.platesType === 'new' ? (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-gray-500">السعر:</span>
                        <input
                          type="number"
                          step="any"
                          value={deliverModal.platesPrice || ''}
                          onChange={e => setDeliverModal({ ...deliverModal, platesPrice: parseFloat(e.target.value) || 0 })}
                          className="w-full p-1 border border-indigo-300 rounded text-center text-xs font-bold text-indigo-950"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeliverModal({ ...deliverModal, platesType: 'new', platesPrice: 800 })}
                        className="w-full py-0.5 text-[10px] text-indigo-600 hover:underline"
                      >
                        + تحويل إلى زنكات جديدة
                      </button>
                    )}
                  </div>

                  {/* Design Fee */}
                  <div className="p-2 bg-white rounded-lg border border-gray-200 space-y-1">
                    <span className="font-bold text-gray-700 text-[10.5px] block">تكلفة التصميم والتجهيز:</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="0.00 ج.م"
                      value={deliverModal.designFee || ''}
                      onChange={e => setDeliverModal({ ...deliverModal, designFee: parseFloat(e.target.value) || 0 })}
                      className="w-full p-1 border border-gray-300 rounded text-center text-xs font-bold"
                    />
                  </div>

                  {/* Shipping Fee */}
                  <div className="p-2 bg-white rounded-lg border border-gray-200 space-y-1">
                    <span className="font-bold text-gray-700 text-[10.5px] block">مصاريف الشحن والتوصيل:</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="0.00 ج.م"
                      value={deliverModal.shippingFee || ''}
                      onChange={e => setDeliverModal({ ...deliverModal, shippingFee: parseFloat(e.target.value) || 0 })}
                      className="w-full p-1 border border-gray-300 rounded text-center text-xs font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Delivery Note & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    رقم إذن التسليم / بوليصة الشحن (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: إذن تسليم 501 / بوليصة 94"
                    value={deliverModal.deliveryNoteNumber}
                    onChange={e => setDeliverModal({
                      ...deliverModal,
                      deliveryNoteNumber: e.target.value
                    })}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    ملاحظات التسليم
                  </label>
                  <input
                    type="text"
                    placeholder="ملاحظات العميل، السائق، التسليم..."
                    value={deliverModal.notes}
                    onChange={e => setDeliverModal({
                      ...deliverModal,
                      notes: e.target.value
                    })}
                    className="w-full p-2.5 border border-gray-300 rounded-xl text-xs"
                  />
                </div>
              </div>

              {/* Live Invoice Preview Calculation */}
              {(() => {
                const uPrice = (deliverModal.order.unitPrice && deliverModal.order.unitPrice > 0)
                  ? deliverModal.order.unitPrice
                  : (deliverModal.order.quantity > 0 ? deliverModal.order.clientSalePrice / deliverModal.order.quantity : deliverModal.order.clientSalePrice);
                const delQty = Number(deliverModal.deliveredQuantity) || 0;
                const prodTotal = Math.round(delQty * uPrice * 100) / 100;
                const moldP = deliverModal.moldType === 'new' ? (Number(deliverModal.moldPrice) || 0) : 0;
                const platP = deliverModal.platesType === 'new' ? (Number(deliverModal.platesPrice) || 0) : 0;
                const desF = Number(deliverModal.designFee) || 0;
                const shipF = Number(deliverModal.shippingFee) || 0;
                const otherF = Number(deliverModal.otherFees) || 0;
                const prepTotal = moldP + platP + desF + shipF + otherF;
                const grandTotal = prodTotal + prepTotal;
                const qtyDiff = delQty - deliverModal.order.quantity;

                return (
                  <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-4 rounded-2xl shadow-sm space-y-2.5">
                    <div className="flex justify-between items-center text-xs font-semibold text-emerald-100">
                      <span>الكمية المسلمة: {delQty.toLocaleString('en-US')} {deliverModal.order.unit || ''}</span>
                      {qtyDiff !== 0 && (
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          qtyDiff > 0 ? 'bg-amber-400 text-amber-950' : 'bg-rose-400 text-rose-950'
                        }`}>
                          {qtyDiff > 0 ? `زيادة إنتاج: +${qtyDiff}` : `عجز / هالك: ${qtyDiff}`}
                        </span>
                      )}
                    </div>

                    {/* Breakdown of items */}
                    <div className="bg-black/15 p-2 rounded-xl text-[11px] space-y-1 border border-white/10 font-mono">
                      <div className="flex justify-between text-emerald-100">
                        <span>1. {deliverModal.order.productTitle} ({delQty} × {uPrice.toFixed(2)}):</span>
                        <span className="font-bold text-white">{prodTotal.toLocaleString('en-US')} ج.م</span>
                      </div>
                      {moldP > 0 && (
                        <div className="flex justify-between text-amber-200">
                          <span>2. فورمة تكسير جديدة:</span>
                          <span className="font-bold">+{moldP.toLocaleString('en-US')} ج.م</span>
                        </div>
                      )}
                      {platP > 0 && (
                        <div className="flex justify-between text-amber-200">
                          <span>3. زنكات طباعة CTP جديدة:</span>
                          <span className="font-bold">+{platP.toLocaleString('en-US')} ج.م</span>
                        </div>
                      )}
                      {desF > 0 && (
                        <div className="flex justify-between text-indigo-200">
                          <span>4. خدمات تصميم وتجهيز:</span>
                          <span className="font-bold">+{desF.toLocaleString('en-US')} ج.م</span>
                        </div>
                      )}
                      {shipF > 0 && (
                        <div className="flex justify-between text-cyan-200">
                          <span>5. مصاريف شحن وتوصيل:</span>
                          <span className="font-bold">+{shipF.toLocaleString('en-US')} ج.م</span>
                        </div>
                      )}
                    </div>

                    <div className="border-t border-white/20 pt-2 flex justify-between items-center">
                      <div>
                        <span className="text-[11px] text-emerald-100 block">إجمالي فاتورة المبيعات الرسمية:</span>
                        <span className="text-2xl font-black">{grandTotal.toLocaleString('en-US')} ج.م</span>
                      </div>
                      <div className="text-left bg-black/20 px-3 py-1.5 rounded-xl border border-white/10 text-right">
                        <span className="text-[10px] text-emerald-200 block">عمود رقم أمر الشغل:</span>
                        <span className="font-mono text-xs font-black text-amber-300">{deliverModal.order.code}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="bg-slate-100 p-2.5 rounded-xl border border-slate-200 text-[11px] text-slate-700 leading-relaxed">
                ⚖️ <strong>الأثر المحاسبي والمالي:</strong> عند تأكيد التسليم، سيتم إصدار فاتورة مبيعات جديدة باسم العميل <strong>{deliverModal.order.customerName}</strong> تحتوي على عمود مخصص لرقم أمر الشغل <strong>({deliverModal.order.code})</strong> وبنود التجهيزات المنفصلة، وترحيل قيد إيرادات المبيعات لحساب العملاء.
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeliverModal(null)}
                className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-xl text-xs hover:bg-gray-300"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={!deliverModal.deliveredQuantity || deliverModal.deliveredQuantity <= 0}
                onClick={() => handleConfirmDeliverJobOrder(
                  deliverModal.order.id,
                  deliverModal.deliveredQuantity,
                  deliverModal.deliveryNoteNumber,
                  deliverModal.notes,
                  {
                    moldType: deliverModal.moldType,
                    moldPrice: deliverModal.moldPrice,
                    platesType: deliverModal.platesType,
                    platesPrice: deliverModal.platesPrice,
                    designFee: deliverModal.designFee,
                    shippingFee: deliverModal.shippingFee,
                    otherFees: deliverModal.otherFees
                  }
                )}
                className={`px-6 py-2.5 font-bold rounded-xl text-xs shadow-md flex items-center gap-2 transition-all ${
                  (!deliverModal.deliveredQuantity || deliverModal.deliveredQuantity <= 0)
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30'
                }`}
              >
                <span>📦</span>
                <span>تأكيد التسليم بالكمية المسلمة وإصدار الفاتورة الرسمية</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: JOB ORDER COST BREAKDOWN & 1-PAGE A4 PRINT (كشف تفصيل التكاليف) ==================== */}
      {costBreakdownOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-gray-100 my-6 flex flex-col max-h-[90vh] animate-in fade-in">
            {/* Modal Header */}
            <div className="p-4 bg-gradient-to-r from-gray-900 via-indigo-950 to-blue-950 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <span className="text-2xl p-2 bg-white/10 rounded-xl">📊</span>
                <div>
                  <h3 className="font-black text-sm flex items-center gap-2">
                    <span>كشف تحليل وتفصيل تكلفة مراحل أمر الشغل</span>
                    <span className="font-mono text-amber-300">({costBreakdownOrder.code})</span>
                  </h3>
                  <p className="text-[11px] text-indigo-200 mt-0.5">
                    العميل: {costBreakdownOrder.customerName} • المطبوع: {costBreakdownOrder.productTitle} • جاهز للطباعة على ورقة واحدة A4
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintCostBreakdown(costBreakdownOrder)}
                  className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-gray-900 font-black rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                  title="طباعة كشف التكاليف المفصل على صفحة واحدة A4"
                >
                  <span>🖨️</span>
                  <span>طباعة الكشف A4</span>
                </button>
                <button
                  onClick={() => setCostBreakdownOrder(null)}
                  className="text-white/80 hover:text-white text-xl font-bold p-1 leading-none"
                >
                  &times;
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              {/* Order KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                  <span className="text-gray-500 text-[10.5px] block font-bold">الكمية المسلمة / المتعاقد عليها:</span>
                  <span className="font-mono font-black text-gray-900 text-sm">
                    {(costBreakdownOrder.deliveredQuantity || costBreakdownOrder.quantity).toLocaleString()} {costBreakdownOrder.unit || 'علبة'}
                  </span>
                  {costBreakdownOrder.deliveredQuantity && costBreakdownOrder.deliveredQuantity !== costBreakdownOrder.quantity && (
                    <span className="text-[10px] text-gray-400 block font-normal">(تعاقد: {costBreakdownOrder.quantity})</span>
                  )}
                </div>

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                  <span className="text-amber-800 text-[10.5px] block font-bold">إجمالي التكلفة الفعلية:</span>
                  <span className="font-mono font-black text-amber-950 text-sm">
                    {costBreakdownOrder.totalActualCost.toLocaleString('en-US')} ج.م
                  </span>
                  <span className="text-[10px] text-amber-700 block font-semibold">
                    (تكلفة الوحدة: {((costBreakdownOrder.totalActualCost / (costBreakdownOrder.deliveredQuantity || costBreakdownOrder.quantity || 1))).toFixed(2)} ج.م)
                  </span>
                </div>

                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <span className="text-emerald-800 text-[10.5px] block font-bold">إجمالي سعر البيع (الإيراد):</span>
                  <span className="font-mono font-black text-emerald-950 text-sm">
                    {costBreakdownOrder.clientSalePrice.toLocaleString('en-US')} ج.م
                  </span>
                  <span className="text-[10px] text-emerald-700 block font-semibold">
                    (سعر الوحدة: {((costBreakdownOrder.unitPrice || (costBreakdownOrder.quantity > 0 ? costBreakdownOrder.clientSalePrice / costBreakdownOrder.quantity : 0))).toFixed(2)} ج.م)
                  </span>
                </div>

                <div className={`p-3 border rounded-xl ${costBreakdownOrder.grossProfit >= 0 ? 'bg-teal-50 border-teal-200' : 'bg-rose-50 border-rose-200'}`}>
                  <span className={`text-[10.5px] block font-bold ${costBreakdownOrder.grossProfit >= 0 ? 'text-teal-800' : 'text-rose-800'}`}>
                    صافي مجمل الربح:
                  </span>
                  <span className={`font-mono font-black text-sm ${costBreakdownOrder.grossProfit >= 0 ? 'text-teal-950' : 'text-rose-950'}`}>
                    {costBreakdownOrder.grossProfit.toLocaleString('en-US')} ج.م
                  </span>
                  <span className={`text-[10px] block font-bold ${costBreakdownOrder.grossProfit >= 0 ? 'text-teal-700' : 'text-rose-700'}`}>
                    هامش الربح: {costBreakdownOrder.profitMarginPercent.toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Stages Detailed Cost Table */}
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-gray-100 text-gray-700 text-[11px] font-bold border-b border-gray-200">
                      <th className="p-2.5 text-center w-8">#</th>
                      <th className="p-2.5">المرحلة التشغيلية</th>
                      <th className="p-2.5">طريقة التنفيذ / المورد</th>
                      <th className="p-2.5">البيان والمواصفات الفنية</th>
                      <th className="p-2.5 text-center">الكمية / الوزن</th>
                      <th className="p-2.5 text-center">فئة السعر</th>
                      <th className="p-2.5 text-left">التكلفة (ج.م)</th>
                      <th className="p-2.5 text-center">النسبة</th>
                      <th className="p-2.5 text-center">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {costBreakdownOrder.operations.map((op, idx) => {
                      const isPaper = op.operationId === 'paper_supply' ||
                        op.name.includes('ورق خام') ||
                        op.name.includes('توريد ورق') ||
                        op.name.includes('بكر وشيتات') ||
                        (op.unit && (op.unit.trim() === 'طن' || op.unit.trim() === 'كجم'));
                      const opCost = Number(op.cost || op.actualCost || op.estimatedCost) || 0;
                      const totalCost = Number(costBreakdownOrder.totalActualCost) || 0;
                      const pct = totalCost > 0 ? ((opCost / totalCost) * 100).toFixed(1) : '0.0';
                      const opSupplier = suppliers.find(s => s.id === op.supplierId);
                      const supplierName = op.executionType === 'internal'
                        ? 'تشغيل داخلي (الورشة)'
                        : (opSupplier?.name || op.supplierName || 'مورد تشغيل');

                      let specDetail = '';
                      let qtyStr = '';
                      let rateStr = '';

                      if (isPaper) {
                        const l = op.paperSheetLength || costBreakdownOrder.paperSpecs?.sheetLength || 100;
                        const w = op.paperSheetWidth || costBreakdownOrder.paperSpecs?.sheetWidth || 70;
                        const g = op.paperGrammage || costBreakdownOrder.paperSpecs?.grammage || 300;
                        const s = op.paperSheetsCount || costBreakdownOrder.paperSpecs?.sheetsCount || Math.ceil(costBreakdownOrder.quantity / 2);
                        const weightTon = op.estimatedQuantity || op.actualQuantity || costBreakdownOrder.paperSpecs?.calculatedWeightTon || 0;
                        const rateTon = op.actualRate || op.estimatedRate || costBreakdownOrder.paperSpecs?.pricePerTon || 0;
                        specDetail = `فرخ ${w}×${l} سم • ${g} جم/م² • ${Number(s).toLocaleString()} فرخ`;
                        qtyStr = `${Number(weightTon).toFixed(3)} طن`;
                        rateStr = rateTon > 0 ? `${Number(rateTon).toLocaleString()} ج.م / طن` : '-';
                      } else {
                        const q = op.actualQuantity || op.estimatedQuantity || op.quantity || 0;
                        const r = op.actualRate || op.estimatedRate || 0;
                        specDetail = op.notes || (op.executionType === 'internal' ? 'مصنعية داخلية' : 'تشغيل لدى الغير');
                        qtyStr = `${Number(q).toLocaleString()} ${op.unit || 'وحدة'}`;
                        rateStr = r > 0 ? `${Number(r).toLocaleString()} ج.م` : '-';
                      }

                      return (
                        <tr key={op.id || idx} className="hover:bg-gray-50/80 transition-colors">
                          <td className="p-2.5 text-center font-bold text-gray-500">{idx + 1}</td>
                          <td className="p-2.5 font-bold text-gray-900">{op.name}</td>
                          <td className="p-2.5 text-gray-700">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              op.executionType === 'internal' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                            }`}>
                              {supplierName}
                            </span>
                          </td>
                          <td className="p-2.5 text-gray-600 text-[11px]">{specDetail}</td>
                          <td className="p-2.5 text-center font-mono font-bold text-gray-800">{qtyStr}</td>
                          <td className="p-2.5 text-center font-mono text-gray-600">{rateStr}</td>
                          <td className="p-2.5 text-left font-mono font-black text-emerald-800 text-xs">
                            {opCost.toLocaleString('en-US')} ج.م
                          </td>
                          <td className="p-2.5 text-center font-bold text-gray-500">{pct}%</td>
                          <td className="p-2.5 text-center">
                            {op.billingStatus === 'confirmed_posted' ? (
                              <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">
                                معتمد ({op.supplierInvoiceNumber || 'فاتورة'})
                              </span>
                            ) : op.status === 'completed' ? (
                              <span className="bg-teal-100 text-teal-800 px-2 py-0.5 rounded text-[10px] font-bold">
                                مكتمل
                              </span>
                            ) : (
                              <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[10px] font-bold">
                                تقديري
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-gray-50 border-t-2 border-gray-300 font-bold text-gray-900">
                      <td colSpan={6} className="p-3 text-left">إجمالي تكاليف خط سير التشغيل والمصنعيات:</td>
                      <td className="p-3 text-left font-mono font-black text-emerald-800 text-sm">
                        {costBreakdownOrder.totalActualCost.toLocaleString('en-US')} ج.م
                      </td>
                      <td className="p-3 text-center text-gray-500">100%</td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Printing Helper Note */}
              <div className="bg-blue-50 p-3 rounded-xl border border-blue-200 flex justify-between items-center text-xs">
                <span className="text-blue-900 font-semibold">
                  📄 تقرير التكاليف أعلاه مهيأ ومصمم بالكامل لطباعته في <strong>ورقة واحدة A4</strong> تشمل كافة بيانات الموردين والمواصفات والتوقيعات الرسمية.
                </span>
                <button
                  type="button"
                  onClick={() => handlePrintCostBreakdown(costBreakdownOrder)}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs flex items-center gap-1 shadow-xs transition-all shrink-0 cursor-pointer"
                >
                  <span>🖨️</span>
                  <span>طباعة فورية</span>
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-between items-center shrink-0">
              <span className="text-[11px] text-gray-500 font-medium">
                تم استخراج البيانات آلياً من سجل أوامر تشغيل MediaHive
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCostBreakdownOrder(null)}
                  className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-xl text-xs hover:bg-gray-300 transition-all"
                >
                  إغلاق
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintCostBreakdown(costBreakdownOrder)}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>🖨️</span>
                  <span>طباعة كشف التكاليف (A4)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {isManageOperationsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-gray-100 my-6 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-4 bg-gradient-to-r from-indigo-700 to-slate-900 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <span className="text-2xl p-2 bg-white/10 rounded-xl">⚙️</span>
                <div>
                  <h3 className="font-black text-base flex items-center gap-2">
                    <span>إعدادات وتخصيص مراحل وعمليات التشغيل</span>
                    <span className="bg-indigo-500/40 text-indigo-100 text-xs px-2 py-0.5 rounded-full font-bold">
                      {operationsCatalog.length} عملية
                    </span>
                  </h3>
                  <p className="text-xs text-indigo-200 mt-0.5">
                    إضافة مراحل جديدة للمطبعة، تعديل المسميات والوحدات، أو حذف العمليات غير المستخدمة
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsManageOperationsModalOpen(false)}
                className="text-white/80 hover:text-white text-xl font-bold p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
              {/* If in Add/Edit mode: show the form */}
              {opModalMode === 'add' || opModalMode === 'edit' ? (
                <div className="bg-slate-50 border-2 border-indigo-200 p-5 rounded-2xl space-y-4 animate-fadeIn">
                  <div className="flex justify-between items-center border-b border-indigo-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{opModalMode === 'add' ? '➕' : '✏️'}</span>
                      <h4 className="font-black text-gray-900 text-sm">
                        {opModalMode === 'add' ? 'إضافة مرحلة / عملية تشغيل جديدة' : `تعديل بيانات مرحلة: ${opFormData.name}`}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpModalMode('list')}
                      className="text-gray-500 hover:text-gray-800 font-bold text-xs"
                    >
                      ← العودة للقائمة
                    </button>
                  </div>

                  <form onSubmit={handleSaveOperation} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Name */}
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">اسم المرحلة / العملية *</label>
                        <input
                          type="text"
                          required
                          placeholder="مثال: ورنيش مائي، لصق دبل فيس، بصمة ذهبي خاص..."
                          value={opFormData.name}
                          onChange={e => setOpFormData({ ...opFormData, name: e.target.value })}
                          className="w-full p-2.5 border border-gray-300 rounded-xl font-bold text-gray-900 text-xs focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>

                      {/* Category */}
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">الفئة والتصنيف *</label>
                        <select
                          value={opFormData.category}
                          onChange={e => setOpFormData({ ...opFormData, category: e.target.value })}
                          className="w-full p-2.5 border border-gray-300 rounded-xl text-xs font-bold"
                        >
                          {OP_CATEGORIES.map(cat => (
                            <option key={cat.id} value={cat.id}>{cat.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Default Unit */}
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">الوحدة الافتراضية</label>
                        <input
                          type="text"
                          placeholder="مثال: فرخ، سحبة، ضربة، علبة، طن..."
                          value={opFormData.defaultUnit}
                          onChange={e => setOpFormData({ ...opFormData, defaultUnit: e.target.value })}
                          className="w-full p-2.5 border border-gray-300 rounded-xl text-xs font-bold"
                        />
                      </div>

                      {/* Default Execution Type */}
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">نوع التشغيل الافتراضي</label>
                        <select
                          value={opFormData.defaultExecutionType || 'internal'}
                          onChange={e => setOpFormData({ ...opFormData, defaultExecutionType: e.target.value as any })}
                          className="w-full p-2.5 border border-gray-300 rounded-xl text-xs font-bold"
                        >
                          <option value="internal">🏢 داخلي (داخل المطبعة)</option>
                          <option value="external">🚚 لدى الغير (مورد أو ورشة خارجية)</option>
                        </select>
                      </div>

                      {/* Icon */}
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">الأيقونة / الرمز</label>
                        <input
                          type="text"
                          value={opFormData.icon}
                          onChange={e => setOpFormData({ ...opFormData, icon: e.target.value })}
                          className="w-full p-2.5 border border-gray-300 rounded-xl text-center text-sm font-bold"
                        />
                      </div>
                    </div>

                    {/* Quick Emojis Picker */}
                    <div>
                      <span className="block text-[11px] font-bold text-gray-500 mb-1.5">اختر أيقونة سريعة:</span>
                      <div className="flex flex-wrap gap-1.5 p-2 bg-white rounded-xl border border-gray-200">
                        {QUICK_EMOJIS.map((emoji, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setOpFormData({ ...opFormData, icon: emoji })}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center text-base hover:bg-indigo-50 border transition-all ${
                              opFormData.icon === emoji ? 'border-indigo-600 bg-indigo-50 scale-110 shadow-xs' : 'border-transparent'
                            }`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Form Actions */}
                    <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
                      <button
                        type="button"
                        onClick={() => setOpModalMode('list')}
                        className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-xl text-xs hover:bg-gray-300 transition-colors"
                      >
                        إلغاء
                      </button>
                      <button
                        type="submit"
                        className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5"
                      >
                        <span>💾</span>
                        <span>{opModalMode === 'add' ? 'إضافة العملية وحفظها' : 'حفظ التعديلات'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                /* List View */
                <>
                  {/* Action Bar & Filters */}
                  <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
                    <div className="flex items-center gap-2 flex-1 max-w-sm">
                      <span className="text-gray-400">🔍</span>
                      <input
                        type="text"
                        placeholder="بحث في أسماء العمليات أو الفئات..."
                        value={opSearchQuery}
                        onChange={e => setOpSearchQuery(e.target.value)}
                        className="w-full p-2 border border-gray-300 rounded-lg text-xs bg-white"
                      />
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={handleOpenAddOperation}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-all"
                      >
                        <span>➕</span>
                        <span>إضافة عملية جديدة</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleResetOperations}
                        className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 border border-gray-300 transition-all"
                        title="استعادة العمليات القياسية الافتراضية"
                      >
                        <span>🔄</span>
                        <span>استعادة الافتراضي</span>
                      </button>
                    </div>
                  </div>

                  {/* Category Filter Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin text-xs">
                    <button
                      type="button"
                      onClick={() => setOpCategoryFilter('all')}
                      className={`px-3 py-1 rounded-lg font-bold transition-all whitespace-nowrap ${
                        opCategoryFilter === 'all'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      الكل ({operationsCatalog.length})
                    </button>
                    {OP_CATEGORIES.map(cat => {
                      const count = operationsCatalog.filter(o => o.category === cat.id).length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setOpCategoryFilter(cat.id)}
                          className={`px-3 py-1 rounded-lg font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
                            opCategoryFilter === cat.id
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          <span>{cat.label}</span>
                          <span className="text-[10px] opacity-80 font-mono">({count})</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Operations Grid */}
                  {(() => {
                    const filtered = operationsCatalog.filter(op => {
                      if (opCategoryFilter !== 'all' && op.category !== opCategoryFilter) return false;
                      if (!opSearchQuery.trim()) return true;
                      const q = opSearchQuery.toLowerCase();
                      return op.name.toLowerCase().includes(q) || op.id.toLowerCase().includes(q);
                    });

                    if (filtered.length === 0) {
                      return (
                        <div className="text-center py-10 bg-gray-50 rounded-xl border border-dashed border-gray-300 text-gray-500">
                          <span className="text-3xl block mb-2">🔍</span>
                          <p className="font-bold">لا توجد عمليات تطابق البحث</p>
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {filtered.map(op => {
                          const catInfo = OP_CATEGORIES.find(c => c.id === op.category);
                          return (
                            <div
                              key={op.id}
                              className="p-3.5 bg-white border border-gray-200 rounded-xl hover:border-indigo-300 hover:shadow-sm transition-all flex flex-col justify-between gap-3 group"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="text-base p-1.5 bg-gray-50 group-hover:bg-indigo-50 rounded-lg shrink-0 transition-colors">
                                    {op.icon}
                                  </span>
                                  <div className="min-w-0">
                                    <h4 className="font-bold text-gray-900 text-xs truncate" title={op.name}>
                                      {op.name}
                                    </h4>
                                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${catInfo?.badgeColor || 'bg-gray-100 text-gray-700'}`}>
                                        {catInfo?.label || 'أخرى'}
                                      </span>
                                      <span className="text-[10px] text-gray-500 font-medium">
                                        الوحدة: {op.defaultUnit || 'عدد'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-between border-t border-gray-100 pt-2 text-[11px]">
                                <span className="font-bold text-gray-500">
                                  {op.defaultExecutionType === 'external' ? '🚚 لدى الغير' : '🏢 داخلي'}
                                </span>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditOperation(op)}
                                    className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg font-bold flex items-center gap-1 transition-colors"
                                    title="تعديل بيانات هذه العملية"
                                  >
                                    <span>✏️</span>
                                    <span>تعديل</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteOperation(op.id)}
                                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg font-bold flex items-center gap-1 transition-colors"
                                    title="حذف هذه العملية"
                                  >
                                    <span>🗑️</span>
                                    <span>حذف</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-between items-center shrink-0">
              <span className="text-gray-500 text-xs">
                💡 كافة التعديلات والإضافات تُحفظ تلقائياً في المتصفح وتظهر في قائمة الاختيار وفلاتر صالة الإنتاج فوراً.
              </span>
              <button
                type="button"
                onClick={() => setIsManageOperationsModalOpen(false)}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-sm transition-all"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PrintingJobOrders;
