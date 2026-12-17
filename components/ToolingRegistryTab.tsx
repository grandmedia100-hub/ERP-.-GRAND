import React, { useState, useMemo } from 'react';
import type { ToolingAsset, Customer } from '../types.ts';

interface ToolingRegistryTabProps {
  toolingAssets: ToolingAsset[];
  setToolingAssets: React.Dispatch<React.SetStateAction<ToolingAsset[]>>;
  customers: Customer[];
  currentBranchId: string;
}

const ToolingRegistryTab: React.FC<ToolingRegistryTabProps> = ({
  toolingAssets,
  setToolingAssets,
  customers,
  currentBranchId
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'die' | 'plates'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<ToolingAsset | null>(null);

  const [form, setForm] = useState({
    code: '',
    type: 'die' as 'die' | 'plates',
    name: '',
    customerId: '',
    customerName: '',
    dimensions: '',
    rackLocation: '',
    ownership: 'customer' as 'company' | 'customer',
    status: 'available' as 'available' | 'in_use' | 'damaged' | 'fully_amortized',
    totalCost: 0,
    amortizationRuns: 1,
    runsUsed: 0,
    notes: ''
  });

  const openAddModal = () => {
    setEditingAsset(null);
    const nextNum = (toolingAssets.length + 1).toString().padStart(3, '0');
    setForm({
      code: `DIE-${new Date().getFullYear()}-${nextNum}`,
      type: 'die',
      name: '',
      customerId: '',
      customerName: '',
      dimensions: '',
      rackLocation: '',
      ownership: 'customer',
      status: 'available',
      totalCost: 0,
      amortizationRuns: 1,
      runsUsed: 0,
      notes: ''
    });
    setIsModalOpen(true);
  };

  const openEditModal = (asset: ToolingAsset) => {
    setEditingAsset(asset);
    setForm({
      code: asset.code,
      type: asset.type,
      name: asset.name,
      customerId: asset.customerId || '',
      customerName: asset.customerName || '',
      dimensions: asset.dimensions || '',
      rackLocation: asset.rackLocation || '',
      ownership: asset.ownership || 'customer',
      status: asset.status || 'available',
      totalCost: Number(asset.totalCost) || 0,
      amortizationRuns: Number(asset.amortizationRuns) || 1,
      runsUsed: Number(asset.runsUsed) || 0,
      notes: asset.notes || ''
    });
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      alert('يرجى إدخال اسم الفورمة أو طقم الزنكات');
      return;
    }

    const cust = customers.find(c => c.id === form.customerId);
    const now = new Date().toISOString();
    const runsTarget = Math.max(1, Number(form.amortizationRuns) || 1);
    const runsUsed = Math.max(0, Number(form.runsUsed) || 0);

    const record: ToolingAsset = {
      id: editingAsset?.id || `TOOL-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      code: form.code.trim() || `${form.type === 'die' ? 'DIE' : 'CTP'}-${Date.now().toString().slice(-4)}`,
      type: form.type,
      name: form.name.trim(),
      customerId: form.customerId || undefined,
      customerName: cust ? cust.name : (form.customerName || 'عام / المطبعة'),
      dimensions: form.dimensions.trim(),
      rackLocation: form.rackLocation.trim(),
      ownership: form.ownership,
      status: runsUsed >= runsTarget && form.totalCost > 0 && form.status === 'available' ? 'fully_amortized' : form.status,
      totalCost: Number(form.totalCost) || 0,
      amortizationRuns: runsTarget,
      runsUsed,
      lastUsedDate: editingAsset?.lastUsedDate,
      linkedJobOrderIds: editingAsset?.linkedJobOrderIds || [],
      notes: form.notes.trim(),
      createdAt: editingAsset?.createdAt || now,
      branchId: editingAsset?.branchId || currentBranchId
    };

    if (editingAsset) {
      setToolingAssets(prev => prev.map(a => a.id === editingAsset.id ? record : a));
    } else {
      setToolingAssets(prev => [record, ...prev]);
    }
    setIsModalOpen(false);
  };

  const handleDelete = (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الأداة من سجل العُهد؟')) return;
    setToolingAssets(prev => prev.filter(a => a.id !== id));
  };

  const filtered = useMemo(() => {
    return toolingAssets.filter(a => {
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          (a.name || '').toLowerCase().includes(q) ||
          (a.code || '').toLowerCase().includes(q) ||
          (a.customerName || '').toLowerCase().includes(q) ||
          (a.rackLocation || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [toolingAssets, typeFilter, statusFilter, search]);

  const stats = useMemo(() => {
    let totalCost = 0;
    let amortizedValue = 0;
    let availableCount = 0;
    toolingAssets.forEach(a => {
      const cost = Number(a.totalCost) || 0;
      const target = Math.max(1, Number(a.amortizationRuns) || 1);
      const used = Math.min(target, Number(a.runsUsed) || 0);
      totalCost += cost;
      amortizedValue += (cost / target) * used;
      if (a.status === 'available' || a.status === 'in_use') availableCount++;
    });
    return {
      totalCount: toolingAssets.length,
      availableCount,
      totalCost,
      amortizedValue,
      remainingCost: Math.max(0, totalCost - amortizedValue)
    };
  }, [toolingAssets]);

  const statusBadge = (s: ToolingAsset['status']) => {
    switch (s) {
      case 'available': return { label: 'متاح على الرف', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
      case 'in_use': return { label: 'تحت التشغيل', cls: 'bg-blue-100 text-blue-800 border-blue-200' };
      case 'fully_amortized': return { label: 'مستهلَك بالكامل', cls: 'bg-purple-100 text-purple-800 border-purple-200' };
      case 'damaged': return { label: 'تالف / مفقود', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-indigo-50 border border-indigo-200 p-4 rounded-xl">
          <div className="text-xs font-bold text-indigo-700">إجمالي الفورم والزنكات</div>
          <div className="text-2xl font-black text-indigo-950 mt-1">{stats.totalCount}</div>
          <div className="text-[11px] text-indigo-600 mt-0.5">متاح/نشط: {stats.availableCount}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl">
          <div className="text-xs font-bold text-emerald-700">إجمالي قيمة التجهيزات</div>
          <div className="text-2xl font-black text-emerald-950 mt-1">{stats.totalCost.toLocaleString()} ج.م</div>
        </div>
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl">
          <div className="text-xs font-bold text-blue-700">التكلفة الموزعة (المستردة)</div>
          <div className="text-2xl font-black text-blue-950 mt-1">{Math.round(stats.amortizedValue).toLocaleString()} ج.م</div>
        </div>
        <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl">
          <div className="text-xs font-bold text-amber-700">المتبقي غير المستهلك</div>
          <div className="text-2xl font-black text-amber-950 mt-1">{Math.round(stats.remainingCost).toLocaleString()} ج.م</div>
        </div>
      </div>

      {/* Filters & Add Button */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالكود، اسم الفورمة/الزنك، العميل، أو رقم الرف..."
            className="p-2 border border-gray-300 rounded-lg text-sm w-full sm:w-72"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="p-2 border border-gray-300 rounded-lg text-sm font-bold bg-white"
          >
            <option value="all">كل الأنواع</option>
            <option value="die">📐 فورم تكسير</option>
            <option value="plates">💿 أطقم زنكات CTP</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="p-2 border border-gray-300 rounded-lg text-sm font-bold bg-white"
          >
            <option value="all">كل الحالات</option>
            <option value="available">متاح على الرف</option>
            <option value="in_use">تحت التشغيل</option>
            <option value="fully_amortized">مستهلَك بالكامل</option>
            <option value="damaged">تالف / مفقود</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-xl text-sm flex items-center gap-2 shadow-sm"
        >
          <span>+</span>
          <span>إضافة فورمة / طقم زنكات</span>
        </button>
      </div>

      {/* Registry Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
        <table className="w-full text-right min-w-[850px]">
          <thead className="bg-slate-50 border-b border-gray-200 text-xs font-bold text-slate-700">
            <tr>
              <th className="p-3">الكود / النوع</th>
              <th className="p-3">البيان والمقاس</th>
              <th className="p-3">العميل / الملكية</th>
              <th className="p-3">رقم الرف</th>
              <th className="p-3">توزيع التكلفة (الإهلاك)</th>
              <th className="p-3">الحالة</th>
              <th className="p-3 text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-gray-400">
                  لا توجد فورم أو أطقم زنكات مسجلة. أضف أول أداة أو اربطها تلقائياً من أمر الشغل.
                </td>
              </tr>
            ) : (
              filtered.map(asset => {
                const badge = statusBadge(asset.status);
                const targetRuns = Math.max(1, Number(asset.amortizationRuns) || 1);
                const usedRuns = Number(asset.runsUsed) || 0;
                const costPerRun = (Number(asset.totalCost) || 0) / targetRuns;
                const pct = Math.min(100, Math.round((usedRuns / targetRuns) * 100));

                return (
                  <tr key={asset.id} className="hover:bg-slate-50/70">
                    <td className="p-3">
                      <div className="font-mono text-xs font-bold text-indigo-700">{asset.code}</div>
                      <div className="text-[11px] font-bold text-gray-600 mt-0.5">
                        {asset.type === 'die' ? '📐 فورمة تكسير' : '💿 زنكات CTP'}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-gray-800">{asset.name}</div>
                      {asset.dimensions && <div className="text-xs text-gray-500">المقاس/الألوان: {asset.dimensions}</div>}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-gray-800">{asset.customerName || 'عام'}</div>
                      <div className="text-[11px] text-gray-500">
                        {asset.ownership === 'customer' ? 'عهدة عميل' : 'مملوك للمطبعة'}
                      </div>
                    </td>
                    <td className="p-3">
                      {asset.rackLocation ? (
                        <span className="px-2 py-1 bg-slate-100 border border-slate-300 rounded font-mono text-xs font-bold text-slate-800">
                          🗄️ {asset.rackLocation}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">غير محدد</span>
                      )}
                    </td>
                    <td className="p-3 min-w-[180px]">
                      <div className="flex justify-between text-xs font-bold mb-1">
                        <span>التكلفة: {(Number(asset.totalCost) || 0).toLocaleString()} ج.م</span>
                        <span className="text-indigo-700">{usedRuns} / {targetRuns} تشغيلة</span>
                      </div>
                      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-600" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[10.5px] text-gray-500 mt-1">
                        نصيب التشغيلة: <strong>{costPerRun.toFixed(2)} ج.م</strong>
                      </div>
                    </td>
                    <td className="p-3">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(asset)}
                          className="text-blue-600 hover:bg-blue-50 px-2 py-1 rounded text-xs font-bold border border-blue-200"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(asset.id)}
                          className="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded text-xs font-bold border border-rose-200"
                        >
                          حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setIsModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="bg-indigo-900 text-white px-6 py-4 flex justify-between items-center">
              <h3 className="text-lg font-bold">
                {editingAsset ? 'تعديل بيانات الفورمة / الزنكات' : 'إضافة فورمة أو طقم زنكات للسجل'}
              </h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-xl font-bold">✕</button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">النوع</label>
                  <select
                    value={form.type}
                    onChange={(e) => {
                      const t = e.target.value as 'die' | 'plates';
                      setForm(prev => ({
                        ...prev,
                        type: t,
                        code: editingAsset ? prev.code : prev.code.replace(/^(DIE|CTP)-/, t === 'die' ? 'DIE-' : 'CTP-')
                      }));
                    }}
                    className="w-full p-2 border rounded-lg text-sm font-bold"
                  >
                    <option value="die">📐 فورمة تكسير (Laser Die)</option>
                    <option value="plates">💿 طقم زنكات (CTP Plates)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">كود الأداة</label>
                  <input
                    type="text"
                    value={form.code}
                    onChange={e => setForm(prev => ({ ...prev, code: e.target.value }))}
                    className="w-full p-2 border rounded-lg text-sm font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">اسم الصنف / العلبة *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="مثال: فورمة علبة بيتزا 33 سم"
                  className="w-full p-2 border rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">العميل المرتبط</label>
                  <select
                    value={form.customerId}
                    onChange={e => {
                      const c = customers.find(x => x.id === e.target.value);
                      setForm(prev => ({ ...prev, customerId: e.target.value, customerName: c?.name || '' }));
                    }}
                    className="w-full p-2 border rounded-lg text-sm"
                  >
                    <option value="">-- عام / بدون عميل محدد --</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">المقاس / عدد الألوان</label>
                  <input
                    type="text"
                    value={form.dimensions}
                    onChange={e => setForm(prev => ({ ...prev, dimensions: e.target.value }))}
                    placeholder="مثال: 33×34×5 أو 4 لون"
                    className="w-full p-2 border rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">رقم الرف / المخزن</label>
                  <input
                    type="text"
                    value={form.rackLocation}
                    onChange={e => setForm(prev => ({ ...prev, rackLocation: e.target.value }))}
                    placeholder="مثال: رف A-12"
                    className="w-full p-2 border rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">الملكية</label>
                  <select
                    value={form.ownership}
                    onChange={e => setForm(prev => ({ ...prev, ownership: e.target.value as any }))}
                    className="w-full p-2 border rounded-lg text-sm"
                  >
                    <option value="customer">عهدة عميل</option>
                    <option value="company">مملوك للمطبعة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">الحالة</label>
                  <select
                    value={form.status}
                    onChange={e => setForm(prev => ({ ...prev, status: e.target.value as any }))}
                    className="w-full p-2 border rounded-lg text-sm"
                  >
                    <option value="available">متاح على الرف</option>
                    <option value="in_use">تحت التشغيل</option>
                    <option value="fully_amortized">مستهلَك بالكامل</option>
                    <option value="damaged">تالف / مفقود</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 bg-indigo-50 p-3 rounded-xl border border-indigo-100">
                <div>
                  <label className="block text-xs font-bold text-indigo-900 mb-1">التكلفة الإجمالية (ج.م)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.totalCost}
                    onChange={e => setForm(prev => ({ ...prev, totalCost: parseFloat(e.target.value) || 0 }))}
                    className="w-full p-2 border rounded-lg text-sm font-bold text-center"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-indigo-900 mb-1">التوزيع على (تشغيلة)</label>
                  <input
                    type="number"
                    min="1"
                    value={form.amortizationRuns}
                    onChange={e => setForm(prev => ({ ...prev, amortizationRuns: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
                    className="w-full p-2 border rounded-lg text-sm font-bold text-center"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-indigo-900 mb-1">التشغيلات المستخدمة</label>
                  <input
                    type="number"
                    min="0"
                    value={form.runsUsed}
                    onChange={e => setForm(prev => ({ ...prev, runsUsed: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                    className="w-full p-2 border rounded-lg text-sm font-bold text-center"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">ملاحظات</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full p-2 border rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 rounded-lg bg-gray-100 text-gray-700 font-bold text-sm">
                  إلغاء
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm">
                  حفظ في السجل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ToolingRegistryTab;
