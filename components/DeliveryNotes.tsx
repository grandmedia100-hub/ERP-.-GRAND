import React, { useState, useMemo, useEffect } from 'react';
import type {
  DeliveryNote,
  DeliveryNoteItem,
  Customer,
  Product,
  ProductionOrder,
  Quotation,
  SalesInvoice,
  Permission,
} from '../types.ts';
import { generateNextSequence } from '../utils/sequenceManager.ts';
import { openReportExportWindow } from '../utils/reportExportWindow.ts';
import { buildDeliveryNoteHtml } from '../utils/deliveryNotePrint.ts';
import { showNotification } from '../services/notificationService.ts';
import { recordDocumentCreator, getDocumentCreator, useDocCreatorsVersion } from '../utils/userStamp.ts';

interface DeliveryNotesProps {
  deliveryNotes: DeliveryNote[];
  setDeliveryNotes: React.Dispatch<React.SetStateAction<DeliveryNote[]>>;
  customers: Customer[];
  products: Product[];
  productionOrders: ProductionOrder[];
  quotations: Quotation[];
  onConvertToInvoice: (invoiceData: Partial<SalesInvoice>) => void;
  initialDeliveryNoteData?: Partial<DeliveryNote> | null;
  onClearInitialData?: () => void;
  currentBranchId?: string;
  currentUser?: any;
  logAction: (action: string) => void;
}

const statusMeta: Record<DeliveryNote['status'], { label: string; cls: string }> = {
  draft: { label: 'مسودة', cls: 'bg-gray-100 text-gray-700 border border-gray-300' },
  delivered: { label: 'تم التسليم', cls: 'bg-teal-100 text-teal-800 border border-teal-200' },
  invoiced: { label: 'تمت الفوترة', cls: 'bg-emerald-100 text-emerald-800 border border-emerald-200' },
  cancelled: { label: 'ملغي', cls: 'bg-red-100 text-red-700 border border-red-200' },
};

const createEmptyItem = (): DeliveryNoteItem => ({
  id: `DNI-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
  productName: '',
  productCode: '',
  sizeLabel: '',
  orderedQuantity: undefined,
  deliveredQuantity: 0,
  unit: 'عدد',
  bundlesCount: undefined,
  unitsPerBundle: undefined,
  unitPrice: undefined,
  notes: '',
});

const DeliveryNotes: React.FC<DeliveryNotesProps> = ({
  deliveryNotes,
  setDeliveryNotes,
  customers,
  products,
  productionOrders,
  quotations,
  onConvertToInvoice,
  initialDeliveryNoteData,
  onClearInitialData,
  currentBranchId,
  currentUser,
  logAction,
}) => {
  useDocCreatorsVersion();

  const hasPerm = (perm: Permission) => {
    if (!currentUser) return true;
    if (currentUser.role === 'admin' || currentUser.role === 'developer') return true;
    return currentUser.permissions ? currentUser.permissions.includes(perm) : true;
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DeliveryNote['status']>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Form state
  const [code, setCode] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [productionOrderId, setProductionOrderId] = useState('');
  const [productionOrderCode, setProductionOrderCode] = useState('');
  const [quotationId, setQuotationId] = useState('');
  const [planId, setPlanId] = useState('');
  const [planCode, setPlanCode] = useState('');
  const [driverName, setDriverName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<DeliveryNote['status']>('delivered');
  const [items, setItems] = useState<DeliveryNoteItem[]>([createEmptyItem()]);

  // Calculate delivered quantities per production order (excluding cancelled and current editing note)
  const getDeliveredForOrder = (orderId?: string, excludeNoteId?: string | null) => {
    if (!orderId) return 0;
    return deliveryNotes
      .filter((dn) => dn.productionOrderId === orderId && dn.status !== 'cancelled' && dn.id !== excludeNoteId)
      .reduce((sum, dn) => sum + (Number(dn.totalDeliveredQuantity) || 0), 0);
  };

  const openNewModal = (prefill?: Partial<DeliveryNote>) => {
    const nextCode = generateNextSequence('deliveryNotes', deliveryNotes);

    setEditingNoteId(null);
    setCode(prefill?.code || nextCode);
    setDate(prefill?.date || new Date().toISOString().split('T')[0]);
    setCustomerId(prefill?.customerId || '');
    setCustomerName(prefill?.customerName || '');
    setCompanyName(prefill?.companyName || '');
    setProductionOrderId(prefill?.productionOrderId || '');
    setProductionOrderCode(prefill?.productionOrderCode || '');
    setQuotationId(prefill?.quotationId || '');
    setPlanId(prefill?.planId || '');
    setPlanCode(prefill?.planCode || '');
    setDriverName(prefill?.driverName || '');
    setVehicleNumber(prefill?.vehicleNumber || '');
    setRecipientName(prefill?.recipientName || '');
    setNotes(prefill?.notes || '');
    setStatus(prefill?.status || 'delivered');
    setItems(prefill?.items && prefill.items.length > 0 ? prefill.items : [createEmptyItem()]);
    setIsModalOpen(true);
  };

  const openEditModal = (note: DeliveryNote) => {
    setEditingNoteId(note.id);
    setCode(note.code);
    setDate(note.date);
    setCustomerId(note.customerId);
    setCustomerName(note.customerName);
    setCompanyName(note.companyName || '');
    setProductionOrderId(note.productionOrderId || '');
    setProductionOrderCode(note.productionOrderCode || '');
    setQuotationId(note.quotationId || '');
    setPlanId(note.planId || '');
    setPlanCode(note.planCode || '');
    setDriverName(note.driverName || '');
    setVehicleNumber(note.vehicleNumber || '');
    setRecipientName(note.recipientName || '');
    setNotes(note.notes || '');
    setStatus(note.status);
    setItems(note.items.length > 0 ? note.items.map((it) => ({ ...it })) : [createEmptyItem()]);
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (initialDeliveryNoteData) {
      openNewModal(initialDeliveryNoteData);
      if (onClearInitialData) onClearInitialData();
    }
  }, [initialDeliveryNoteData]);

  // Helper to resolve quotation unit price for an item
  const resolveUnitPrice = (qId?: string, prodId?: string, prodName?: string, orderPrices?: Record<string, number>): number | undefined => {
    if (orderPrices) {
      if (prodId && orderPrices[prodId] !== undefined) return orderPrices[prodId];
      if (prodName && orderPrices[prodName] !== undefined) return orderPrices[prodName];
    }
    if (qId) {
      const q = quotations.find((qt) => qt.id === qId);
      const qItem = q?.items?.find(
        (it) => (prodId && it.productId === prodId) || (prodName && it.productName === prodName)
      );
      if (qItem && qItem.price > 0) return qItem.price;
    }
    const prod = products.find((p) => (prodId && p.id === prodId) || (prodName && p.name === prodName));
    return prod?.salePrice || undefined;
  };

  const handleLinkProductionOrder = (orderId: string) => {
    setProductionOrderId(orderId);
    const order = productionOrders.find((o) => o.id === orderId);
    if (!order) {
      setProductionOrderCode('');
      return;
    }
    setProductionOrderCode(order.code);
    if (order.quotationId) setQuotationId(order.quotationId);
    if (order.customerId) {
      setCustomerId(order.customerId);
      const c = customers.find((cu) => cu.id === order.customerId);
      setCustomerName(c?.name || order.customerName || '');
      setCompanyName(c?.companyName || '');
    } else if (order.customerName) {
      setCustomerName(order.customerName);
    }

    const prevDelivered = getDeliveredForOrder(order.id, editingNoteId);
    const remainingQty = Math.max(0, (order.plannedQuantity || 0) - prevDelivered);
    const prod = products.find((p) => p.id === order.outputProductId || p.name === order.outputProductName);
    const specs = order.orderSpecs;
    const sizeLabel =
      specs?.lengthCm && specs?.widthCm && specs?.heightCm
        ? `${specs.lengthCm}×${specs.widthCm}×${specs.heightCm} سم`
        : specs?.blankLengthCm && specs?.blankWidthCm
        ? `شيت ${specs.blankLengthCm}×${specs.blankWidthCm} سم`
        : '';
    const perBundle = specs?.cartonsPerBundle || undefined;
    const bundles = perBundle && remainingQty > 0 ? Math.ceil(remainingQty / perBundle) : undefined;
    const unitPrice = resolveUnitPrice(order.quotationId, order.outputProductId, order.outputProductName, order.quotationUnitPrices);

    setItems([
      {
        id: `DNI-${Date.now()}`,
        productId: order.outputProductId,
        productName: order.outputProductName || order.name,
        productCode: prod?.sku || '',
        sizeLabel,
        orderedQuantity: order.plannedQuantity,
        deliveredQuantity: remainingQty,
        unit: prod?.unit || 'عدد',
        bundlesCount: bundles,
        unitsPerBundle: perBundle,
        unitPrice,
        notes: prevDelivered > 0 ? `تسليم جزئي (سابق: ${prevDelivered.toLocaleString('en-US')})` : '',
      },
    ]);
  };

  const handleCustomerChange = (cId: string) => {
    setCustomerId(cId);
    const c = customers.find((cu) => cu.id === cId);
    if (c) {
      setCustomerName(c.name);
      setCompanyName(c.companyName || '');
    }
  };

  const updateItem = (idx: number, patch: Partial<DeliveryNoteItem>) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        if (
          (patch.bundlesCount !== undefined || patch.unitsPerBundle !== undefined) &&
          patch.deliveredQuantity === undefined
        ) {
          const b = Number(next.bundlesCount) || 0;
          const u = Number(next.unitsPerBundle) || 0;
          if (b > 0 && u > 0) {
            next.deliveredQuantity = b * u;
          }
        }
        return next;
      })
    );
  };

  const totalDeliveredInForm = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.deliveredQuantity) || 0), 0),
    [items]
  );

  const selectedOrder = useMemo(
    () => productionOrders.find((o) => o.id === productionOrderId),
    [productionOrders, productionOrderId]
  );
  const previouslyDeliveredForSelectedOrder = useMemo(
    () => getDeliveredForOrder(productionOrderId, editingNoteId),
    [productionOrderId, deliveryNotes, editingNoteId]
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      alert('يرجى اختيار العميل أو إدخال اسمه');
      return;
    }
    const validItems = items.filter((it) => it.productName.trim() && Number(it.deliveredQuantity) > 0);
    if (validItems.length === 0) {
      alert('يرجى إدخال صنف واحد على الأقل بكمية مسلمة أكبر من صفر');
      return;
    }

    const totalQty = validItems.reduce((sum, it) => sum + (Number(it.deliveredQuantity) || 0), 0);
    const nowIso = new Date().toISOString();

    if (editingNoteId) {
      setDeliveryNotes((prev) =>
        prev.map((dn) =>
          dn.id === editingNoteId
            ? {
                ...dn,
                code,
                date,
                customerId,
                customerName: customerName.trim(),
                companyName: companyName.trim() || undefined,
                quotationId: quotationId || undefined,
                productionOrderId: productionOrderId || undefined,
                productionOrderCode: productionOrderCode || undefined,
                planId: planId || undefined,
                planCode: planCode || undefined,
                driverName: driverName.trim() || undefined,
                vehicleNumber: vehicleNumber.trim() || undefined,
                recipientName: recipientName.trim() || undefined,
                items: validItems,
                totalDeliveredQuantity: totalQty,
                status,
                notes: notes.trim() || undefined,
              }
            : dn
        )
      );
      logAction(`تعديل إذن تسليم بضاعة رقم ${code}`);
      showNotification('success', 'تم التحديث', `تم تحديث إذن التسليم ${code}`);
    } else {
      const newId = `DN-${Date.now()}`;
      const newNote: DeliveryNote = {
        id: newId,
        code,
        date,
        customerId,
        customerName: customerName.trim(),
        companyName: companyName.trim() || undefined,
        branchId: currentBranchId,
        quotationId: quotationId || undefined,
        productionOrderId: productionOrderId || undefined,
        productionOrderCode: productionOrderCode || undefined,
        planId: planId || undefined,
        planCode: planCode || undefined,
        driverName: driverName.trim() || undefined,
        vehicleNumber: vehicleNumber.trim() || undefined,
        recipientName: recipientName.trim() || undefined,
        items: validItems,
        totalDeliveredQuantity: totalQty,
        status,
        notes: notes.trim() || undefined,
        createdAt: nowIso,
      };
      setDeliveryNotes((prev) => [newNote, ...prev]);
      recordDocumentCreator('deliveryNote', newId, currentUser);
      logAction(`إنشاء إذن تسليم بضاعة رقم ${code} للعميل ${customerName}`);
      showNotification('success', 'تم الحفظ', `تم إنشاء إذن التسليم ${code} بنجاح`);
    }
    setIsModalOpen(false);
  };

  const handleDelete = (note: DeliveryNote) => {
    if (note.status === 'invoiced' && note.salesInvoiceId) {
      alert(`لا يمكن حذف إذن التسليم لأنه مرتبط بفاتورة بيع رقم ${note.salesInvoiceId}`);
      return;
    }
    if (!confirm(`هل أنت متأكد من حذف إذن التسليم ${note.code}؟`)) return;
    setDeliveryNotes((prev) => prev.filter((dn) => dn.id !== note.id));
    logAction(`حذف إذن تسليم بضاعة رقم ${note.code}`);
  };

  const handlePrint = (note: DeliveryNote, autoFormat?: 'pdf' | 'image') => {
    const html = buildDeliveryNoteHtml(note);
    const safeName = `إذن_تسليم_${note.code}_${(note.customerName || 'عميل').replace(/[\\/:*?"<>|\r\n]+/g, '_')}`;
    openReportExportWindow(html, {
      title: `إذن تسليم ${note.code}`,
      fileName: safeName,
      autoAction: autoFormat === 'image' ? 'png' : autoFormat === 'pdf' ? 'print' : 'none',
    });
  };

  const handleConvertNoteToInvoice = (note: DeliveryNote) => {
    const order = note.productionOrderId
      ? productionOrders.find((o) => o.id === note.productionOrderId)
      : undefined;

    const invoiceItems = note.items.map((it) => {
      const price =
        it.unitPrice ??
        resolveUnitPrice(note.quotationId, it.productId, it.productName, order?.quotationUnitPrices) ??
        0;
      const prod = products.find((p) => (it.productId && p.id === it.productId) || p.name === it.productName);
      const qty = Number(it.deliveredQuantity) || 0;
      return {
        productId: it.productId || prod?.id,
        productName: it.productName,
        productCode: it.productCode || prod?.sku || '',
        description: it.sizeLabel ? `مقاس: ${it.sizeLabel}` : '',
        quantity: qty,
        price,
        cost: prod?.costPrice || 0,
        total: qty * price,
        itemType: 'product' as const,
      };
    });

    const total = invoiceItems.reduce((sum, it) => sum + it.total, 0);

    onConvertToInvoice({
      customerId: note.customerId,
      customerName: note.customerName,
      companyName: note.companyName,
      date: new Date().toISOString().split('T')[0],
      items: invoiceItems,
      total,
      paymentMethod: 'اجل',
      quotationId: note.quotationId,
      productionOrderId: note.productionOrderId,
      productionOrderCode: note.productionOrderCode,
      deliveryNoteId: note.id,
      deliveryNoteCode: note.code,
      notes: `محولة من إذن تسليم رقم ${note.code}${note.productionOrderCode ? ` | أمر شغل ${note.productionOrderCode}` : ''}${note.quotationId ? ` | عرض سعر ${note.quotationId}` : ''}`,
    });
  };

  const filteredNotes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return deliveryNotes.filter((dn) => {
      if (statusFilter !== 'all' && dn.status !== statusFilter) return false;
      if (!q) return true;
      return (
        dn.code.toLowerCase().includes(q) ||
        dn.customerName.toLowerCase().includes(q) ||
        (dn.productionOrderCode || '').toLowerCase().includes(q) ||
        (dn.quotationId || '').toLowerCase().includes(q) ||
        (dn.driverName || '').toLowerCase().includes(q) ||
        dn.items.some((it) => it.productName.toLowerCase().includes(q))
      );
    });
  }, [deliveryNotes, searchTerm, statusFilter]);

  const stats = useMemo(() => {
    const active = deliveryNotes.filter((d) => d.status !== 'cancelled');
    return {
      total: active.length,
      awaitingInvoice: active.filter((d) => d.status === 'delivered').length,
      invoiced: active.filter((d) => d.status === 'invoiced').length,
      totalQty: active.reduce((sum, d) => sum + (Number(d.totalDeliveredQuantity) || 0), 0),
    };
  }, [deliveryNotes]);

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="bg-white/95 backdrop-blur rounded-2xl shadow-sm border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <span>🚚</span>
            <span>أذون تسليم البضاعة (منتج جاهز - بدون أسعار)</span>
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            تسجيل الكميات المسلمة فعلياً (كامل أو تسليم جزئي) مع بيانات السائق والسيارة، والتحويل الفوري لفاتورة بيع بسعر عرض السعر.
          </p>
        </div>
        {hasPerm('create_delivery_note') && (
          <button
            onClick={() => openNewModal()}
            className="bg-teal-600 hover:bg-teal-700 text-white font-bold px-5 py-2.5 rounded-xl shadow-sm flex items-center gap-2 transition"
          >
            <span>+</span>
            <span>إذن تسليم جديد</span>
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
          <div className="text-xs font-bold text-gray-500">إجمالي الأذون الفعالة</div>
          <div className="text-2xl font-extrabold text-gray-900 mt-1">{stats.total.toLocaleString('en-US')}</div>
        </div>
        <div className="bg-teal-50 rounded-xl border border-teal-200 p-4 shadow-sm">
          <div className="text-xs font-bold text-teal-700">بانتظار الفوترة</div>
          <div className="text-2xl font-extrabold text-teal-900 mt-1">{stats.awaitingInvoice.toLocaleString('en-US')}</div>
        </div>
        <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-4 shadow-sm">
          <div className="text-xs font-bold text-emerald-700">أذون مفوترة</div>
          <div className="text-2xl font-extrabold text-emerald-900 mt-1">{stats.invoiced.toLocaleString('en-US')}</div>
        </div>
        <div className="bg-indigo-50 rounded-xl border border-indigo-200 p-4 shadow-sm">
          <div className="text-xs font-bold text-indigo-700">إجمالي الكميات المسلمة</div>
          <div className="text-2xl font-extrabold text-indigo-900 mt-1">{stats.totalQty.toLocaleString('en-US')}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="بحث برقم الإذن، العميل، الصنف، أمر الشغل، أو السائق..."
          className="flex-1 min-w-[240px] border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
        >
          <option value="all">كل الحالات</option>
          <option value="delivered">تم التسليم (بانتظار الفوترة)</option>
          <option value="invoiced">تمت الفوترة</option>
          <option value="draft">مسودة</option>
          <option value="cancelled">ملغي</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-700">
              <tr>
                <th className="p-3">رقم الإذن</th>
                <th className="p-3">التاريخ</th>
                <th className="p-3">العميل</th>
                <th className="p-3">الأصناف والكمية المسلمة</th>
                <th className="p-3">السائق / العربية</th>
                <th className="p-3">سلسلة الربط والتسليم</th>
                <th className="p-3">الحالة</th>
                <th className="p-3 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredNotes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-gray-400">
                    لا توجد أذون تسليم مسجلة بعد. يمكنك إنشاء إذن جديد أو إصداره مباشرة من أمر الشغل.
                  </td>
                </tr>
              ) : (
                filteredNotes.map((note) => {
                  const st = statusMeta[note.status] || statusMeta.delivered;
                  const creator = getDocumentCreator('deliveryNote', note.id);
                  const order = note.productionOrderId
                    ? productionOrders.find((o) => o.id === note.productionOrderId)
                    : undefined;
                  const totalOrderDelivered = order ? getDeliveredForOrder(order.id, null) : 0;
                  const orderRemaining = order ? Math.max(0, (order.plannedQuantity || 0) - totalOrderDelivered) : 0;

                  return (
                    <tr key={note.id} className="hover:bg-teal-50/30 transition">
                      <td className="p-3 font-bold text-teal-800">
                        <div>{note.code}</div>
                        {creator && <div className="text-[11px] font-normal text-gray-400">بواسطة: {creator.userName}</div>}
                      </td>
                      <td className="p-3 text-gray-600">{note.date}</td>
                      <td className="p-3">
                        <div className="font-bold text-gray-900">{note.customerName}</div>
                        {note.companyName && <div className="text-xs text-gray-500">{note.companyName}</div>}
                      </td>
                      <td className="p-3">
                        {note.items.map((it) => (
                          <div key={it.id} className="text-xs mb-1 last:mb-0">
                            <span className="font-bold text-gray-800">{it.productName}</span>
                            {it.sizeLabel && <span className="text-gray-500"> ({it.sizeLabel})</span>}
                            <span className="mx-1 font-extrabold text-teal-700">
                              — {Number(it.deliveredQuantity).toLocaleString('en-US')} {it.unit || 'عدد'}
                            </span>
                            {it.bundlesCount ? (
                              <span className="text-gray-500">({it.bundlesCount} لفة)</span>
                            ) : null}
                          </div>
                        ))}
                      </td>
                      <td className="p-3 text-xs text-gray-700">
                        <div>{note.driverName || '—'}</div>
                        {note.vehicleNumber && <div className="text-gray-500">🚗 {note.vehicleNumber}</div>}
                      </td>
                      <td className="p-3 text-xs">
                        <div className="flex flex-wrap gap-1">
                          {note.quotationId && (
                            <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                              عرض: {note.quotationId}
                            </span>
                          )}
                          {note.productionOrderCode && (
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                              شغل: {note.productionOrderCode}
                            </span>
                          )}
                          {note.salesInvoiceId && (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                              فاتورة: {note.salesInvoiceId}
                            </span>
                          )}
                        </div>
                        {order && (
                          <div className="mt-1 text-[11px] text-gray-600">
                            إجمالي المسلم للأمر: <strong>{totalOrderDelivered.toLocaleString('en-US')}</strong> / {order.plannedQuantity.toLocaleString('en-US')}
                            {orderRemaining > 0 && (
                              <span className="text-amber-700 font-bold"> (متبقي {orderRemaining.toLocaleString('en-US')})</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${st.cls}`}>{st.label}</span>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          {note.status !== 'invoiced' && note.status !== 'cancelled' && hasPerm('convert_delivery_note_to_invoice') && (
                            <button
                              onClick={() => handleConvertNoteToInvoice(note)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg text-xs font-bold shadow-sm"
                              title="تحويل لفاتورة بيع بالكمية المسلمة وسعر عرض السعر"
                            >
                              💰 تحويل لفاتورة
                            </button>
                          )}
                          <button
                            onClick={() => handlePrint(note)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-2 py-1 rounded-lg text-xs font-semibold"
                            title="طباعة"
                          >
                            🖨️ طباعة
                          </button>
                          <button
                            onClick={() => handlePrint(note, 'pdf')}
                            className="bg-red-50 hover:bg-red-100 text-red-700 px-2 py-1 rounded-lg text-xs font-semibold"
                          >
                            PDF
                          </button>
                          <button
                            onClick={() => handlePrint(note, 'image')}
                            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2 py-1 rounded-lg text-xs font-semibold"
                          >
                            🖼️ صورة
                          </button>
                          {hasPerm('edit_delivery_note') && (
                            <button
                              onClick={() => openEditModal(note)}
                              className="bg-amber-50 hover:bg-amber-100 text-amber-800 px-2 py-1 rounded-lg text-xs font-semibold"
                            >
                              تعديل
                            </button>
                          )}
                          {hasPerm('delete_delivery_note') && (
                            <button
                              onClick={() => handleDelete(note)}
                              className="bg-red-50 hover:bg-red-100 text-red-700 px-2 py-1 rounded-lg text-xs font-semibold"
                            >
                              حذف
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-teal-700 text-white px-6 py-4 rounded-t-2xl flex items-center justify-between z-10">
              <h2 className="text-lg font-extrabold">
                {editingNoteId ? `تعديل إذن تسليم ${code}` : `إصدار إذن تسليم بضاعة جديد (${code})`}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-white/80 hover:text-white text-2xl leading-none">
                ×
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5">
              {/* Link Production Order */}
              <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 space-y-2">
                <label className="block text-xs font-bold text-teal-900">
                  🔗 ربط بأمر شغل (اختياري — يجلب العميل، الصنف، المقاس، المتبقي للتسليم، وسعر عرض السعر تلقائياً)
                </label>
                <select
                  value={productionOrderId}
                  onChange={(e) => handleLinkProductionOrder(e.target.value)}
                  className="w-full border border-teal-300 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="">-- بدون ربط بأمر شغل (إدخال يدوي) --</option>
                  {productionOrders
                    .filter((o) => o.status !== 'cancelled')
                    .map((o) => {
                      const prev = getDeliveredForOrder(o.id, editingNoteId);
                      const rem = Math.max(0, (o.plannedQuantity || 0) - prev);
                      return (
                        <option key={o.id} value={o.id}>
                          {o.code} — {o.outputProductName || o.name} ({o.customerName || 'عميل غير محدد'}) | المطلوب: {o.plannedQuantity} | المتبقي: {rem}
                        </option>
                      );
                    })}
                </select>

                {selectedOrder && (
                  <div className="flex flex-wrap gap-3 text-xs pt-1 text-teal-900">
                    <span>الكمية المطلوبة بالأمر: <strong>{selectedOrder.plannedQuantity.toLocaleString('en-US')}</strong></span>
                    <span>المسلم سابقاً: <strong>{previouslyDeliveredForSelectedOrder.toLocaleString('en-US')}</strong></span>
                    <span>
                      المتبقي بعد هذا الإذن:{' '}
                      <strong className="text-amber-800">
                        {Math.max(0, selectedOrder.plannedQuantity - previouslyDeliveredForSelectedOrder - totalDeliveredInForm).toLocaleString('en-US')}
                      </strong>
                    </span>
                    {quotationId && (
                      <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-bold">
                        مربوط بعرض سعر: {quotationId}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Header fields */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">رقم الإذن</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">تاريخ التسليم</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">العميل *</label>
                  <select
                    value={customerId}
                    onChange={(e) => handleCustomerChange(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">-- اختر العميل --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.companyName ? `(${c.companyName})` : ''}
                      </option>
                    ))}
                  </select>
                  {!customerId && (
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="أو اكتب اسم العميل يدوياً"
                      className="mt-1.5 w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
                    />
                  )}
                </div>
              </div>

              {/* Logistics */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">اسم السائق</label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="مثال: أ/ محمود"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">رقم العربية / السيارة</label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="مثال: س ب ج 1234"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">اسم المستلم لدى العميل</label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="اختياري"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">الحالة</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as DeliveryNote['status'])}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="delivered">تم التسليم</option>
                    <option value="draft">مسودة</option>
                    {editingNoteId && <option value="invoiced">تمت الفوترة</option>}
                    {editingNoteId && <option value="cancelled">ملغي</option>}
                  </select>
                </div>
              </div>

              {/* Items Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-extrabold text-gray-800">الأصناف المسلمة (بدون أسعار في الطباعة)</h3>
                  <button
                    type="button"
                    onClick={() => setItems((prev) => [...prev, createEmptyItem()])}
                    className="text-xs bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold px-3 py-1.5 rounded-lg border border-teal-200"
                  >
                    + إضافة صنف
                  </button>
                </div>

                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                  <table className="w-full text-xs text-right">
                    <thead className="bg-gray-50 border-b border-gray-200 text-gray-700">
                      <tr>
                        <th className="p-2">الصنف / المنتج *</th>
                        <th className="p-2">المقاس</th>
                        <th className="p-2 w-24">عدد اللفات</th>
                        <th className="p-2 w-24">العدد باللفة</th>
                        <th className="p-2 w-28">الكمية المسلمة *</th>
                        <th className="p-2 w-20">الوحدة</th>
                        <th className="p-2">ملاحظات</th>
                        <th className="p-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {items.map((item, idx) => (
                        <tr key={item.id}>
                          <td className="p-2 min-w-[180px]">
                            <input
                              type="text"
                              list={`dn-products-${idx}`}
                              value={item.productName}
                              onChange={(e) => {
                                const val = e.target.value;
                                const prod = products.find((p) => p.name === val);
                                updateItem(idx, {
                                  productName: val,
                                  productId: prod?.id || item.productId,
                                  productCode: prod?.sku || item.productCode,
                                  unit: prod?.unit || item.unit,
                                  unitPrice: item.unitPrice ?? resolveUnitPrice(quotationId, prod?.id, val),
                                });
                              }}
                              placeholder="اسم الصنف"
                              className="w-full border border-gray-300 rounded px-2 py-1.5"
                            />
                            <datalist id={`dn-products-${idx}`}>
                              {products.map((p) => (
                                <option key={p.id} value={p.name} />
                              ))}
                            </datalist>
                          </td>
                          <td className="p-2 min-w-[110px]">
                            <input
                              type="text"
                              value={item.sizeLabel || ''}
                              onChange={(e) => updateItem(idx, { sizeLabel: e.target.value })}
                              placeholder="مثال: 30×20×15"
                              className="w-full border border-gray-300 rounded px-2 py-1.5"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={0}
                              value={item.bundlesCount ?? ''}
                              onChange={(e) =>
                                updateItem(idx, {
                                  bundlesCount: e.target.value === '' ? undefined : Number(e.target.value),
                                })
                              }
                              placeholder="لفات"
                              className="w-full border border-gray-300 rounded px-2 py-1.5"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={0}
                              value={item.unitsPerBundle ?? ''}
                              onChange={(e) =>
                                updateItem(idx, {
                                  unitsPerBundle: e.target.value === '' ? undefined : Number(e.target.value),
                                })
                              }
                              placeholder="باللفة"
                              className="w-full border border-gray-300 rounded px-2 py-1.5"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={item.deliveredQuantity}
                              onChange={(e) =>
                                updateItem(idx, { deliveredQuantity: Number(e.target.value) || 0 })
                              }
                              className="w-full border border-teal-400 rounded px-2 py-1.5 font-extrabold text-teal-900 bg-teal-50/40"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={item.unit || 'عدد'}
                              onChange={(e) => updateItem(idx, { unit: e.target.value })}
                              className="w-full border border-gray-300 rounded px-2 py-1.5"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={item.notes || ''}
                              onChange={(e) => updateItem(idx, { notes: e.target.value })}
                              placeholder="ملاحظة"
                              className="w-full border border-gray-300 rounded px-2 py-1.5"
                            />
                          </td>
                          <td className="p-2 text-center">
                            {items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-red-500 hover:text-red-700 font-bold"
                              >
                                ✕
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">ملاحظات عامة على الإذن</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  placeholder="أي ملاحظات تخص الاستلام أو الشحن..."
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-300 text-gray-700 font-semibold text-sm hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm shadow"
                >
                  {editingNoteId ? 'حفظ التعديلات' : 'حفظ إذن التسليم'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeliveryNotes;
