import React, { useState, useMemo } from 'react';
import type { CustomerPaperTransaction, Customer, PrintingJobOrder } from '../types.ts';

interface CustomerPaperTabProps {
  transactions: CustomerPaperTransaction[];
  setTransactions: React.Dispatch<React.SetStateAction<CustomerPaperTransaction[]>>;
  customers: Customer[];
  jobOrders: PrintingJobOrder[];
  currentBranchId: string;
}

const CustomerPaperTab: React.FC<CustomerPaperTabProps> = ({
  transactions,
  setTransactions,
  customers,
  jobOrders,
  currentBranchId
}) => {
  const [customerFilter, setCustomerFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    customerId: '',
    type: 'receive' as 'receive' | 'issue' | 'return' | 'adjustment',
    materialName: '',
    dimensions: '70×100',
    grammage: 300,
    quantitySheets: 0,
    weightKg: 0,
    jobOrderId: '',
    deliveryNoteNumber: '',
    notes: ''
  });

  const handleAutoCalcWeight = (sheets: number, dims: string, gsm: number) => {
    const parts = dims.replace(/[×*xX]/g, 'x').split('x').map(n => parseFloat(n.trim()));
    if (parts.length === 2 && parts[0] > 0 && parts[1] > 0 && gsm > 0 && sheets > 0) {
      const kg = (parts[0] * parts[1] * gsm * sheets) / 10000000;
      return Math.round(kg * 100) / 100;
    }
    return form.weightKg;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cust = customers.find(c => c.id === form.customerId);
    if (!cust) {
      alert('يرجى اختيار العميل');
      return;
    }
    if (!form.materialName.trim()) {
      alert('يرجى إدخال نوع الورق / الخامة');
      return;
    }
    if ((Number(form.quantitySheets) || 0) <= 0 && (Number(form.weightKg) || 0) <= 0) {
      alert('يرجى إدخال عدد الأفرخ أو الوزن بالكيلو');
      return;
    }

    const job = jobOrders.find(j => j.id === form.jobOrderId);
    const tx: CustomerPaperTransaction = {
      id: `CPAP-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      date: form.date,
      customerId: cust.id,
      customerName: cust.name,
      type: form.type,
      materialName: form.materialName.trim(),
      dimensions: form.dimensions.trim(),
      grammage: Number(form.grammage) || 0,
      quantitySheets: Number(form.quantitySheets) || 0,
      weightKg: Number(form.weightKg) || 0,
      jobOrderId: job?.id,
      jobOrderCode: job?.code,
      deliveryNoteNumber: form.deliveryNoteNumber.trim(),
      notes: form.notes.trim(),
      createdAt: new Date().toISOString(),
      branchId: currentBranchId
    };

    setTransactions(prev => [tx, ...prev]);
    setIsModalOpen(false);
    setForm({
      date: new Date().toISOString().split('T')[0],
      customerId: '',
      type: 'receive',
      materialName: '',
      dimensions: '70×100',
      grammage: 300,
      quantitySheets: 0,
      weightKg: 0,
      jobOrderId: '',
      deliveryNoteNumber: '',
      notes: ''
    });
  };

  const handleDelete = (id: string) => {
    if (!window.confirm('هل تريد حذف هذه الحركة من سجل خامات العملاء؟')) return;
    setTransactions(prev => prev.filter(t => t.id !== id));
  };

  // Compute current balances per Customer + Material + Dimensions
  const balances = useMemo(() => {
    const map = new Map<string, {
      customerId: string;
      customerName: string;
      materialName: string;
      dimensions: string;
      grammage: number;
      sheets: number;
      weightKg: number;
    }>();

    transactions.forEach(t => {
      const key = `${t.customerId}::${t.materialName}::${t.dimensions || ''}`;
      if (!map.has(key)) {
        map.set(key, {
          customerId: t.customerId,
          customerName: t.customerName,
          materialName: t.materialName,
          dimensions: t.dimensions || '-',
          grammage: Number(t.grammage) || 0,
          sheets: 0,
          weightKg: 0
        });
      }
      const entry = map.get(key)!;
      const sign = (t.type === 'issue' || t.type === 'return') ? -1 : 1;
      entry.sheets += sign * (Number(t.quantitySheets) || 0);
      entry.weightKg += sign * (Number(t.weightKg) || 0);
    });

    return Array.from(map.values()).filter(b => Math.abs(b.sheets) > 0.01 || Math.abs(b.weightKg) > 0.01);
  }, [transactions]);

  const stats = useMemo(() => {
    const custSet = new Set(balances.map(b => b.customerId));
    const totalSheets = balances.reduce((s, b) => s + b.sheets, 0);
    const totalKg = balances.reduce((s, b) => s + b.weightKg, 0);
    return {
      customerCount: custSet.size,
      totalSheets,
      totalKg,
      txCount: transactions.length
    };
  }, [balances, transactions]);

  const filteredTx = useMemo(() => {
    return transactions.filter(t => {
      if (customerFilter !== 'all' && t.customerId !== customerFilter) return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const m =
          (t.customerName || '').toLowerCase().includes(q) ||
          (t.materialName || '').toLowerCase().includes(q) ||
          (t.deliveryNoteNumber || '').toLowerCase().includes(q) ||
          (t.jobOrderCode || '').toLowerCase().includes(q);
        if (!m) return false;
      }
      return true;
    });
  }, [transactions, customerFilter, typeFilter, search]);

  const typeBadge = (type: CustomerPaperTransaction['type']) => {
    switch (type) {
      case 'receive': return { label: '📥 وارد من العميل', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
      case 'issue': return { label: '🖨️ صرف لأمر شغل', cls: 'bg-blue-100 text-blue-800 border-blue-200' };
      case 'return': return { label: '↩️ مرتجع للعميل', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
      case 'adjustment': return { label: '⚖️ تسوية جردية', cls: 'bg-purple-100 text-purple-800 border-purple-200' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Accounting isolation notice */}
      <div className="bg-cyan-50 border border-cyan-200 rounded-xl p-3.5 text-xs text-cyan-900 flex flex-wrap items-center justify-between gap-2">
        <div>
          <strong>📜 نظام أمانات ورق العملاء (التشغيل لدى الغير / Toll Manufacturing):</strong>
          {' '}هذا المخزون يُراقب <strong>كمياً فقط</strong> كعهدة مملوكة للعملاء، ولا يدخل ضمن أصول المطبعة أو تكلفة البضاعة المباعة (COGS).
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="bg-cyan-700 hover:bg-cyan-800 text-white font-bold py-2 px-4 rounded-xl text-xs shadow-sm"
        >
          + تسجيل استلام / صرف خامة عميل
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-cyan-50 border border-cyan-200 p-4 rounded-xl">
          <div className="text-xs font-bold text-cyan-700">عملاء لديهم أرصدة ورق</div>
          <div className="text-2xl font-black text-cyan-950 mt-1">{stats.customerCount}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl">
          <div className="text-xs font-bold text-emerald-700">رصيد الأفرخ (أمانة)</div>
          <div className="text-2xl font-black text-emerald-950 mt-1">{stats.totalSheets.toLocaleString()} فرخ</div>
        </div>
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl">
          <div className="text-xs font-bold text-blue-700">إجمالي الوزن (أمانة)</div>
          <div className="text-2xl font-black text-blue-950 mt-1">{stats.totalKg.toLocaleString()} كجم</div>
          <div className="text-[11px] text-blue-700">({(stats.totalKg / 1000).toFixed(3)} طن)</div>
        </div>
        <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
          <div className="text-xs font-bold text-slate-700">إجمالي الحركات</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.txCount}</div>
        </div>
      </div>

      {/* Balances Summary */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="bg-slate-50 px-4 py-3 border-b border-gray-200 font-bold text-sm text-slate-800">
          📊 أرصدة خامات العملاء المتاحة حالياً بالمطبعة
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead className="bg-gray-50 text-xs text-gray-600 border-b">
              <tr>
                <th className="p-3">العميل</th>
                <th className="p-3">نوع الورق / الخامة</th>
                <th className="p-3">المقاس</th>
                <th className="p-3">الجراماج</th>
                <th className="p-3">الرصيد (فرخ)</th>
                <th className="p-3">الرصيد (كجم)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {balances.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-gray-400">
                    لا توجد أرصدة خامات عملاء حالياً.
                  </td>
                </tr>
              ) : (
                balances.map((b, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="p-3 font-bold text-gray-800">{b.customerName}</td>
                    <td className="p-3 font-semibold">{b.materialName}</td>
                    <td className="p-3 font-mono text-xs">{b.dimensions}</td>
                    <td className="p-3">{b.grammage > 0 ? `${b.grammage} جم` : '-'}</td>
                    <td className="p-3 font-bold text-emerald-700">{b.sheets.toLocaleString()} فرخ</td>
                    <td className="p-3 font-bold text-blue-700">{b.weightKg.toLocaleString()} كجم</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Ledger */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <div className="font-bold text-sm text-slate-800">📑 سجل حركات خامات العملاء التفصيلي</div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="بحث بالعميل / الخامة / الإذن..."
              className="p-1.5 border rounded-lg text-xs w-48"
            />
            <select value={customerFilter} onChange={e => setCustomerFilter(e.target.value)} className="p-1.5 border rounded-lg text-xs bg-white font-bold">
              <option value="all">كل العملاء</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="p-1.5 border rounded-lg text-xs bg-white font-bold">
              <option value="all">كل الحركات</option>
              <option value="receive">وارد من العميل</option>
              <option value="issue">صرف لأمر شغل</option>
              <option value="return">مرتجع للعميل</option>
              <option value="adjustment">تسوية جردية</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm min-w-[800px]">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b">
              <tr>
                <th className="p-3">التاريخ</th>
                <th className="p-3">الحركة</th>
                <th className="p-3">العميل</th>
                <th className="p-3">نوع الورق والمقاس</th>
                <th className="p-3">الأفرخ</th>
                <th className="p-3">الوزن (كجم)</th>
                <th className="p-3">المرجع / أمر الشغل</th>
                <th className="p-3 text-center">حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredTx.length === 0 ? (
                <tr><td colSpan={8} className="p-6 text-center text-gray-400">لا توجد حركات مسجلة</td></tr>
              ) : (
                filteredTx.map(t => {
                  const badge = typeBadge(t.type);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="p-3 text-xs font-mono">{t.date}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}>{badge.label}</span>
                      </td>
                      <td className="p-3 font-bold">{t.customerName}</td>
                      <td className="p-3">
                        <div className="font-semibold">{t.materialName}</div>
                        <div className="text-[11px] text-gray-500">
                          {t.dimensions || ''} {t.grammage ? `• ${t.grammage} جم` : ''}
                        </div>
                      </td>
                      <td className="p-3 font-bold">{t.quantitySheets.toLocaleString()}</td>
                      <td className="p-3 font-bold">{t.weightKg.toLocaleString()}</td>
                      <td className="p-3 text-xs">
                        {t.jobOrderCode && <div className="font-mono font-bold text-indigo-700">{t.jobOrderCode}</div>}
                        {t.deliveryNoteNumber && <div className="text-gray-500">إذن: {t.deliveryNoteNumber}</div>}
                        {t.notes && <div className="text-gray-400">{t.notes}</div>}
                      </td>
                      <td className="p-3 text-center">
                        <button type="button" onClick={() => handleDelete(t.id)} className="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded text-xs font-bold">
                          حذف
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setIsModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="bg-cyan-900 text-white px-6 py-4 flex justify-between items-center">
              <h3 className="text-lg font-bold">تسجيل حركة خامة عميل</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-xl font-bold">✕</button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">التاريخ</label>
                  <input type="date" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} className="w-full p-2 border rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">نوع الحركة</label>
                  <select value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value as any }))} className="w-full p-2 border rounded-lg text-sm font-bold">
                    <option value="receive">📥 استلام خامة من العميل</option>
                    <option value="issue">🖨️ صرف لأمر شغل</option>
                    <option value="return">↩️ مرتجع للعميل</option>
                    <option value="adjustment">⚖️ تسوية جردية</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">العميل *</label>
                <select required value={form.customerId} onChange={e => setForm(p => ({ ...p, customerId: e.target.value }))} className="w-full p-2 border rounded-lg text-sm font-bold">
                  <option value="">-- اختر العميل --</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">نوع الورق / الخامة *</label>
                <input
                  type="text"
                  required
                  value={form.materialName}
                  onChange={e => setForm(p => ({ ...p, materialName: e.target.value }))}
                  placeholder="مثال: دوبلكس أبيض ظهر رمادي / كوشيه / كرافت"
                  className="w-full p-2 border rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">المقاس (سم)</label>
                  <input
                    type="text"
                    value={form.dimensions}
                    onChange={e => {
                      const d = e.target.value;
                      setForm(p => ({ ...p, dimensions: d, weightKg: handleAutoCalcWeight(p.quantitySheets, d, p.grammage) }));
                    }}
                    placeholder="70×100"
                    className="w-full p-2 border rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">الجراماج (جم/م²)</label>
                  <input
                    type="number"
                    value={form.grammage}
                    onChange={e => {
                      const g = parseFloat(e.target.value) || 0;
                      setForm(p => ({ ...p, grammage: g, weightKg: handleAutoCalcWeight(p.quantitySheets, p.dimensions, g) }));
                    }}
                    className="w-full p-2 border rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-cyan-50 p-3 rounded-xl border border-cyan-100">
                <div>
                  <label className="block text-xs font-bold text-cyan-900 mb-1">عدد الأفرخ</label>
                  <input
                    type="number"
                    min="0"
                    value={form.quantitySheets || ''}
                    onChange={e => {
                      const s = parseFloat(e.target.value) || 0;
                      setForm(p => ({ ...p, quantitySheets: s, weightKg: handleAutoCalcWeight(s, p.dimensions, p.grammage) }));
                    }}
                    className="w-full p-2 border rounded-lg text-sm font-bold text-center"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-cyan-900 mb-1">الوزن (كجم)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.weightKg || ''}
                    onChange={e => setForm(p => ({ ...p, weightKg: parseFloat(e.target.value) || 0 }))}
                    className="w-full p-2 border rounded-lg text-sm font-bold text-center"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">رقم إذن الاستلام/الصرف</label>
                  <input type="text" value={form.deliveryNoteNumber} onChange={e => setForm(p => ({ ...p, deliveryNoteNumber: e.target.value }))} className="w-full p-2 border rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">ربط بأمر شغل (اختياري)</label>
                  <select value={form.jobOrderId} onChange={e => setForm(p => ({ ...p, jobOrderId: e.target.value }))} className="w-full p-2 border rounded-lg text-sm">
                    <option value="">-- بدون ربط --</option>
                    {jobOrders.map(j => <option key={j.id} value={j.id}>{j.code} - {j.productTitle}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">ملاحظات</label>
                <textarea rows={2} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} className="w-full p-2 border rounded-lg text-sm" />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 rounded-lg bg-gray-100 text-gray-700 font-bold text-sm">إلغاء</button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white font-bold text-sm">حفظ الحركة</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerPaperTab;
