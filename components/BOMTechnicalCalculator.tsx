import React, { useState, useMemo } from 'react';
import type { BOMPartSpec, BOMTechnicalSpecs, BOMItem, Product } from '../types.ts';
import { DEFAULT_FLUTE_FACTORS } from '../utils/supervisorJobSheet.ts';
import { showNotification } from '../services/notificationService.ts';

const DEFAULTS_STORAGE_KEY = 'mediahive_bom_calc_defaults_v1';

export const UPS_PRESETS: Array<{ id: string; label: string; value: number }> = [
  { id: 'half', label: 'نصف كرتونة', value: 0.5 },
  { id: 'full', label: 'كرتونة كاملة', value: 1 },
  { id: 'two_halves', label: 'كرتونة نصفين', value: 1 },
  { id: 'one_half', label: 'كرتونة ونصف', value: 1.5 },
  { id: 'two', label: '2 علبة', value: 2 },
  { id: 'three', label: '3 علبة', value: 3 },
  { id: 'four', label: '4 علبة', value: 4 },
  { id: 'six', label: '6 علبة', value: 6 },
  { id: 'eight', label: '8 علبة', value: 8 },
];

const r4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function computePartValues<T extends Omit<BOMPartSpec, 'id' | 'partName'>>(raw: T): T {
  const sheetL = Math.max(0, Number(raw.sheetLengthCm) || 0);
  const sheetW = Math.max(0, Number(raw.sheetWidthCm) || 0);
  const ups = Math.max(0.01, Number(raw.upsPerSheet) || 1);
  const waste = Math.max(0, Number(raw.wastePercent) || 0);

  const unitAreaM2 = sheetL > 0 && sheetW > 0
    ? r4(((sheetL * sheetW) / 10000 / ups) * (1 + waste / 100))
    : 0;

  const takeUp1 = Number(raw.fluteTakeUpFactor) || DEFAULT_FLUTE_FACTORS[raw.fluteType || 'B'] || 1.35;
  const takeUp2 = Number(raw.flute2TakeUpFactor) || DEFAULT_FLUTE_FACTORS[raw.flute2Type || 'C'] || 1.42;

  const showOuter = raw.showOuterTest !== false;
  const outerTestKg = showOuter ? r4((unitAreaM2 * (Number(raw.outerTestGsm) || 0)) / 1000) : 0;
  const flute1Kg = r4((unitAreaM2 * (Number(raw.flute1Gsm) || 0) * takeUp1) / 1000);
  const backLinerKg = r4((unitAreaM2 * (Number(raw.backLinerGsm) || 0)) / 1000);

  const is5Ply = raw.layersCount === 5;
  const middleLinerKg = is5Ply ? r4((unitAreaM2 * (Number(raw.middleLinerGsm) || 0)) / 1000) : 0;
  const flute2Kg = is5Ply ? r4((unitAreaM2 * (Number(raw.flute2Gsm) || 0) * takeUp2) / 1000) : 0;

  const singleFacerBaseKg = r4(flute1Kg + backLinerKg + middleLinerKg + flute2Kg);
  const totalPaperKg = r4(outerTestKg + singleFacerBaseKg);

  const starchKg = r4(singleFacerBaseKg * ((Number(raw.starchKgPerTon) || 0) / 1000));
  const glueKg = raw.hasLaminator
    ? r4(singleFacerBaseKg * ((Number(raw.glueKgPerTon) || 0) / 1000))
    : 0;

  return {
    ...raw,
    unitAreaM2,
    outerTestKg,
    flute1Kg,
    middleLinerKg,
    flute2Kg,
    backLinerKg,
    singleFacerBaseKg,
    totalPaperKg,
    starchKg,
    glueKg,
  };
}

export function calculateBOMTechnicalSpecs(raw: BOMTechnicalSpecs): BOMTechnicalSpecs {
  if (raw.isMultiPart && raw.parts && raw.parts.length > 0) {
    const computedParts = raw.parts.map((pt) => computePartValues(pt));
    return {
      ...raw,
      parts: computedParts,
      unitAreaM2: r4(computedParts.reduce((s, p) => s + p.unitAreaM2, 0)),
      outerTestKg: r4(computedParts.reduce((s, p) => s + p.outerTestKg, 0)),
      flute1Kg: r4(computedParts.reduce((s, p) => s + p.flute1Kg, 0)),
      middleLinerKg: r4(computedParts.reduce((s, p) => s + p.middleLinerKg, 0)),
      flute2Kg: r4(computedParts.reduce((s, p) => s + p.flute2Kg, 0)),
      backLinerKg: r4(computedParts.reduce((s, p) => s + p.backLinerKg, 0)),
      singleFacerBaseKg: r4(computedParts.reduce((s, p) => s + p.singleFacerBaseKg, 0)),
      totalPaperKg: r4(computedParts.reduce((s, p) => s + p.totalPaperKg, 0)),
      starchKg: r4(computedParts.reduce((s, p) => s + p.starchKg, 0)),
      glueKg: r4(computedParts.reduce((s, p) => s + p.glueKg, 0)),
    };
  }
  return computePartValues(raw);
}

export function loadDefaultBOMSpecs(): BOMTechnicalSpecs {
  const base: BOMTechnicalSpecs = {
    sheetLengthCm: 0,
    sheetWidthCm: 0,
    upsPerSheet: 1,
    wastePercent: 3,
    boxLengthCm: 0,
    boxWidthCm: 0,
    boxHeightCm: 0,
    layersCount: 3,
    fluteType: 'B',
    fluteTakeUpFactor: 1.35,
    flute2Type: 'C',
    flute2TakeUpFactor: 1.42,
    outerTestProductId: '',
    outerTestGsm: 150,
    showOuterTest: true,
    outerTestFinish: 'plain',
    flute1ProductId: '',
    flute1Gsm: 115,
    middleLinerProductId: '',
    middleLinerGsm: 125,
    flute2ProductId: '',
    flute2Gsm: 115,
    backLinerProductId: '',
    backLinerGsm: 125,
    starchProductId: '',
    starchKgPerTon: 20,
    hasLaminator: false,
    glueProductId: '',
    glueKgPerTon: 200,
    unitAreaM2: 0,
    outerTestKg: 0,
    flute1Kg: 0,
    middleLinerKg: 0,
    flute2Kg: 0,
    backLinerKg: 0,
    singleFacerBaseKg: 0,
    totalPaperKg: 0,
    starchKg: 0,
    glueKg: 0,
  };

  try {
    const savedRaw = localStorage.getItem(DEFAULTS_STORAGE_KEY);
    if (savedRaw) {
      const saved = JSON.parse(savedRaw);
      return calculateBOMTechnicalSpecs({ ...base, ...saved });
    }
  } catch {
    // Ignore malformed saved defaults
  }
  return base;
}

interface BOMTechnicalCalculatorProps {
  specs?: BOMTechnicalSpecs;
  outputQuantity: number;
  products: Product[];
  onChange: (nextSpecs: BOMTechnicalSpecs) => void;
  onApplyToItems: (generatedItems: BOMItem[], nextSpecs: BOMTechnicalSpecs) => void;
}

const BOMTechnicalCalculator: React.FC<BOMTechnicalCalculatorProps> = ({
  specs,
  outputQuantity,
  products,
  onChange,
  onApplyToItems,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [activePartIdx, setActivePartIdx] = useState<number>(0);

  const current = useMemo<BOMTechnicalSpecs>(
    () => calculateBOMTechnicalSpecs(specs || loadDefaultBOMSpecs()),
    [specs]
  );

  const isMultiPart = !!(current.isMultiPart && current.parts && current.parts.length > 0);
  const safePartIdx = isMultiPart ? Math.min(activePartIdx, (current.parts?.length || 1) - 1) : 0;
  const activePart = isMultiPart ? current.parts![safePartIdx] : null;
  const view: BOMPartSpec | BOMTechnicalSpecs = activePart || current;

  const qty = Math.max(1, Number(outputQuantity) || 1);

  const update = (patch: Partial<BOMPartSpec>) => {
    if (isMultiPart && current.parts) {
      const nextParts = current.parts.map((pt, i) => (i === safePartIdx ? { ...pt, ...patch } : pt));
      onChange(calculateBOMTechnicalSpecs({ ...current, parts: nextParts }));
    } else {
      const next = calculateBOMTechnicalSpecs({ ...current, ...patch });
      onChange(next);
    }
  };

  const makePartFromCurrent = (partName: string, idx: number): BOMPartSpec => {
    const { isMultiPart: _im, parts: _pts, ...rest } = current;
    return computePartValues({
      ...rest,
      id: `PART-${Date.now()}-${idx}`,
      partName,
    });
  };

  const toggleMultiPartMode = (enable: boolean) => {
    if (enable) {
      const existing = current.parts && current.parts.length >= 2
        ? current.parts
        : [makePartFromCurrent('القاعدة (القاع)', 1), makePartFromCurrent('الغطاء', 2)];
      setActivePartIdx(0);
      onChange(calculateBOMTechnicalSpecs({ ...current, isMultiPart: true, parts: existing }));
    } else {
      onChange(calculateBOMTechnicalSpecs({ ...current, isMultiPart: false }));
    }
  };

  const handleAddPart = () => {
    const parts = current.parts || [];
    if (parts.length >= 4) return;
    const nextIdx = parts.length + 1;
    const nextPart = makePartFromCurrent(`جزء ${nextIdx}`, nextIdx);
    const nextParts = [...parts, nextPart];
    setActivePartIdx(nextParts.length - 1);
    onChange(calculateBOMTechnicalSpecs({ ...current, isMultiPart: true, parts: nextParts }));
  };

  const handleRemovePart = (idx: number) => {
    const parts = current.parts || [];
    if (parts.length <= 2) return;
    const nextParts = parts.filter((_, i) => i !== idx);
    setActivePartIdx(Math.max(0, Math.min(safePartIdx, nextParts.length - 1)));
    onChange(calculateBOMTechnicalSpecs({ ...current, parts: nextParts }));
  };

  const extractGsmFromProduct = (productId: string, fallbackGsm: number): number => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return fallbackGsm;
    const specGsm = Number((prod as any).paperSpecs?.gsm);
    if (Number.isFinite(specGsm) && specGsm > 0) return specGsm;
    const normalizedName = (prod.name || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    const withUnitMatch = normalizedName.match(/(\d+(?:\.\d+)?)\s*(?:جرام|جم|غ|gsm|g\b)/i);
    if (withUnitMatch) {
      const val = Number(withUnitMatch[1]);
      if (val > 0) return val;
    }
    const numberMatches = normalizedName.match(/\b(\d{2,3})\b/g);
    if (numberMatches) {
      for (const numStr of numberMatches) {
        const val = Number(numStr);
        if (val >= 50 && val <= 700) return val;
      }
    }
    return fallbackGsm;
  };

  const handleSaveDefaults = () => {
    const toStore = {
      upsPerSheet: current.upsPerSheet,
      wastePercent: current.wastePercent,
      layersCount: current.layersCount,
      fluteType: current.fluteType,
      fluteTakeUpFactor: current.fluteTakeUpFactor,
      flute2Type: current.flute2Type,
      flute2TakeUpFactor: current.flute2TakeUpFactor,
      outerTestProductId: current.outerTestProductId,
      outerTestGsm: current.outerTestGsm,
      flute1ProductId: current.flute1ProductId,
      flute1Gsm: current.flute1Gsm,
      middleLinerProductId: current.middleLinerProductId,
      middleLinerGsm: current.middleLinerGsm,
      flute2ProductId: current.flute2ProductId,
      flute2Gsm: current.flute2Gsm,
      backLinerProductId: current.backLinerProductId,
      backLinerGsm: current.backLinerGsm,
      starchProductId: current.starchProductId,
      starchKgPerTon: current.starchKgPerTon,
      hasLaminator: current.hasLaminator,
      glueProductId: current.glueProductId,
      glueKgPerTon: current.glueKgPerTon,
    };
    localStorage.setItem(DEFAULTS_STORAGE_KEY, JSON.stringify(toStore));
    showNotification('تم حفظ الثوابت والأصناف الافتراضية في المتصفح بنجاح', 'success');
  };

  const handleAutoRSCBlank = () => {
    const l = Number(current.boxLengthCm) || 0;
    const w = Number(current.boxWidthCm) || 0;
    const h = Number(current.boxHeightCm) || 0;
    if (l <= 0 || w <= 0 || h <= 0) {
      showNotification('أدخل الطول والعرض والارتفاع أولاً لحساب مساحة العمل', 'warning');
      return;
    }
    update({
      sheetLengthCm: r2(2 * (l + w) + 4),
      sheetWidthCm: r2(w + h),
    });
  };

  const handleApplyToBOM = () => {
    if (current.unitAreaM2 <= 0) {
      showNotification('أدخل طول وعرض الشيت أو مساحة العمل أولاً', 'warning');
      return;
    }

    const sources: Array<BOMPartSpec | BOMTechnicalSpecs> =
      isMultiPart && current.parts ? current.parts : [current];

    const candidates: Array<{ productId?: string; qtyPerUnit: number; label: string }> = [];
    for (const src of sources) {
      if (src.showOuterTest !== false) {
        candidates.push({ productId: src.outerTestProductId, qtyPerUnit: src.outerTestKg, label: 'الوجه الخارجي' });
      }
      candidates.push({ productId: src.flute1ProductId, qtyPerUnit: src.flute1Kg, label: 'الفلوت 1' });
      candidates.push({ productId: src.backLinerProductId, qtyPerUnit: src.backLinerKg, label: 'الظهر' });
      if (src.layersCount === 5) {
        candidates.push({ productId: src.middleLinerProductId, qtyPerUnit: src.middleLinerKg, label: 'البطانة الوسطى' });
        candidates.push({ productId: src.flute2ProductId, qtyPerUnit: src.flute2Kg, label: 'الفلوت 2' });
      }
      candidates.push({ productId: src.starchProductId, qtyPerUnit: src.starchKg, label: 'النشا' });
      if (src.hasLaminator) {
        candidates.push({ productId: src.glueProductId, qtyPerUnit: src.glueKg, label: 'الغراء' });
      }
    }

    // Merge items sharing the same productId
    const mergedMap = new Map<string, number>();
    for (const c of candidates) {
      if (!c.productId || c.qtyPerUnit <= 0) continue;
      const totalForOutputQty = r4(c.qtyPerUnit * qty);
      mergedMap.set(c.productId, r4((mergedMap.get(c.productId) || 0) + totalForOutputQty));
    }

    if (mergedMap.size === 0) {
      showNotification('اختر صنفاً واحداً على الأقل من المخزن لربط الكميات المحسوبة به', 'warning');
      return;
    }

    const items: BOMItem[] = [];
    mergedMap.forEach((itemQty, productId) => {
      const prod = products.find((p) => p.id === productId);
      const uc = prod?.costPrice || 0;
      items.push({
        productId,
        productName: prod?.name || '',
        quantity: itemQty,
        unit: prod?.unit || 'كجم',
        unitCost: uc,
        totalCost: r2(itemQty * uc),
      });
    });

    onApplyToItems(items, current);
    showNotification(`تم حساب وتعبئة ${items.length} خامة في قائمة المواد بنجاح`, 'success');
  };

  const renderProductSelect = (value: string | undefined, onSelect: (id: string) => void) => (
    <select
      className="w-full p-1.5 border border-gray-300 rounded-lg bg-white text-[11px] font-medium"
      value={value || ''}
      onChange={(e) => onSelect(e.target.value)}
    >
      <option value="">-- اختر الصنف من المخزن --</option>
      {products.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name} ({p.unit || 'كجم'})
        </option>
      ))}
    </select>
  );

  return (
    <div className="border border-indigo-200 rounded-xl bg-indigo-50/40 overflow-hidden">
      <div
        className="px-4 py-2.5 bg-indigo-100/80 border-b border-indigo-200 flex flex-wrap items-center justify-between gap-2 cursor-pointer"
        onClick={() => setIsOpen((v) => !v)}
      >
        <div className="flex items-center gap-2">
          <span className="text-base">🧮</span>
          <div>
            <h4 className="text-xs font-black text-indigo-950">حاسبة الخامات الفنية للكرتون (3 و 5 طبقات + معادلات النشا والغراء)</h4>
            <p className="text-[10px] text-indigo-700">أدخل مقاس الشيت ونوع سنة التضليع وجرامات الورق وثوابت الطن لحساب الكيلوجرامات تلقائياً</p>
          </div>
        </div>
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={handleSaveDefaults}
            className="px-2.5 py-1 bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-300 rounded-lg text-[11px] font-bold transition-colors"
            title="حفظ الثوابت والأصناف المختارة كقيم افتراضية في المتصفح"
          >
            💾 حفظ كقيم افتراضية
          </button>
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className="px-2 py-1 bg-indigo-200/70 hover:bg-indigo-200 text-indigo-900 rounded-lg text-[11px] font-bold"
          >
            {isOpen ? '▲ إخفاء' : '▼ فتح الحاسبة'}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="p-4 space-y-4 text-xs">
          {/* Single Part vs Multi-Part Mode Selector */}
          <div className="bg-white border border-indigo-200 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-indigo-950">تكوين الكرتونة:</span>
              <div className="inline-flex rounded-lg border border-gray-300 bg-gray-100 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => toggleMultiPartMode(false)}
                  className={`px-3 py-1 rounded-md font-bold transition-colors ${!isMultiPart ? 'bg-indigo-600 text-white' : 'text-gray-700 hover:bg-white'}`}
                >
                  📦 قطعة واحدة
                </button>
                <button
                  type="button"
                  onClick={() => toggleMultiPartMode(true)}
                  className={`px-3 py-1 rounded-md font-bold transition-colors ${isMultiPart ? 'bg-indigo-600 text-white' : 'text-gray-700 hover:bg-white'}`}
                >
                  🧩 متعدد الأجزاء (قاع وغطاء / جزئين / 4 أجزاء)
                </button>
              </div>
            </div>

            {isMultiPart && current.parts && (
              <div className="flex flex-wrap items-center gap-1.5">
                {current.parts.map((pt, pIdx) => (
                  <div key={pt.id} className="inline-flex items-center">
                    <button
                      type="button"
                      onClick={() => setActivePartIdx(pIdx)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${safePartIdx === pIdx ? 'bg-purple-600 text-white border-purple-700' : 'bg-purple-50 text-purple-900 border-purple-200 hover:bg-purple-100'}`}
                    >
                      {pIdx + 1}. {pt.partName}
                    </button>
                    {current.parts!.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePart(pIdx)}
                        className="mr-0.5 text-red-500 hover:text-red-700 text-[11px] font-bold px-1"
                        title="حذف هذا الجزء"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
                {current.parts.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddPart}
                    className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold"
                  >
                    + إضافة جزء
                  </button>
                )}
              </div>
            )}
          </div>

          {isMultiPart && activePart && (
            <div className="bg-purple-50/70 border border-purple-200 rounded-xl px-3 py-2 flex flex-wrap items-center gap-3">
              <label className="font-bold text-purple-950">اسم الجزء الحالي:</label>
              <input
                type="text"
                value={activePart.partName}
                onChange={(e) => update({ partName: e.target.value })}
                placeholder="مثال: القاعدة / الغطاء / النصف الأيمن"
                className="p-1.5 px-3 border border-purple-300 rounded-lg bg-white font-bold text-xs w-60"
              />
              <span className="text-[11px] text-purple-700">
                المساحة للجزء: <strong>{activePart.unitAreaM2} م²</strong> | إجمالي الأجزاء: <strong>{current.unitAreaM2} م²</strong>
              </span>
            </div>
          )}

          {/* Row 1: Sheet Dimensions & Layers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-gray-800">1️⃣ مقاس الشيت / مساحة العمل (سم)</span>
                <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                  المساحة الفعلية: {view.unitAreaM2} م² / وحدة
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-[10px] text-gray-500 mb-0.5">طول الشيت (سم)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    className="w-full p-1.5 border border-gray-300 rounded-lg text-center font-bold"
                    value={view.sheetLengthCm || ''}
                    onChange={(e) => update({ sheetLengthCm: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-500 mb-0.5">عرض الشيت (سم)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    className="w-full p-1.5 border border-gray-300 rounded-lg text-center font-bold"
                    value={view.sheetWidthCm || ''}
                    onChange={(e) => update({ sheetWidthCm: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-500 mb-0.5">القطع/شيت (Ups)</label>
                  {(() => {
                    const upsNum = Number(view.upsPerSheet) || 1;
                    const matchedPreset =
                      (view.upsLabel ? UPS_PRESETS.find((p) => p.label === view.upsLabel) : undefined) ||
                      UPS_PRESETS.find((p) => Math.abs(p.value - upsNum) < 0.001);
                    const selectVal = matchedPreset ? matchedPreset.id : '__custom__';
                    return (
                      <div className="space-y-1">
                        <select
                          className="w-full p-1.5 border border-gray-300 rounded-lg text-center font-bold bg-white text-[11px]"
                          value={selectVal}
                          onChange={(e) => {
                            const id = e.target.value;
                            if (id === '__custom__') {
                              update({ upsPerSheet: matchedPreset ? 5 : upsNum, upsLabel: undefined });
                            } else {
                              const preset = UPS_PRESETS.find((p) => p.id === id);
                              if (preset) update({ upsPerSheet: preset.value, upsLabel: preset.label });
                            }
                          }}
                        >
                          {UPS_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                          <option value="__custom__">✏️ رقم مخصص</option>
                        </select>
                        {selectVal === '__custom__' && (
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            className="w-full p-1 border border-indigo-300 rounded text-center font-bold text-[11px]"
                            value={view.upsPerSheet || ''}
                            onChange={(e) => update({ upsPerSheet: Math.max(0.01, Number(e.target.value) || 1), upsLabel: undefined })}
                            placeholder="أدخل العدد"
                          />
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <label className="block text-[10px] text-gray-500 mb-0.5">نسبة الهالك (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className="w-full p-1.5 border border-gray-300 rounded-lg text-center font-bold"
                    value={view.wastePercent ?? 3}
                    onChange={(e) => update({ wastePercent: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-dashed border-gray-200 flex flex-wrap items-end gap-2">
                <div>
                  <label className="block text-[10px] text-gray-400">طول الكرتونة</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    className="w-16 p-1 border border-gray-200 rounded text-center text-[11px]"
                    value={current.boxLengthCm || ''}
                    onChange={(e) => update({ boxLengthCm: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-400">العرض</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    className="w-16 p-1 border border-gray-200 rounded text-center text-[11px]"
                    value={current.boxWidthCm || ''}
                    onChange={(e) => update({ boxWidthCm: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-400">الارتفاع</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    className="w-16 p-1 border border-gray-200 rounded text-center text-[11px]"
                    value={current.boxHeightCm || ''}
                    onChange={(e) => update({ boxHeightCm: Number(e.target.value) })}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAutoRSCBlank}
                  className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded text-[11px] font-bold"
                >
                  حساب مساحة العمل (RSC)
                </button>
              </div>
            </div>

            {/* Layers & Flute Configuration */}
            <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2.5">
              <div className="font-black text-gray-800">2️⃣ الطبقات ونوع سنة التضليع (Flute)</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-gray-500 mb-0.5">عدد الطبقات</label>
                  <select
                    className="w-full p-1.5 border border-gray-300 rounded-lg font-bold bg-white"
                    value={view.layersCount}
                    onChange={(e) => update({ layersCount: Number(e.target.value) === 5 ? 5 : 3 })}
                  >
                    <option value={3}>3 طبقات (Single Wall)</option>
                    <option value={5}>5 طبقات (Double Wall)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-gray-500 mb-0.5">سنة التضليع 1</label>
                  <select
                    className="w-full p-1.5 border border-gray-300 rounded-lg font-bold bg-white"
                    value={view.fluteType}
                    onChange={(e) => {
                      const ft = e.target.value;
                      update({ fluteType: ft, fluteTakeUpFactor: DEFAULT_FLUTE_FACTORS[ft] || 1.35 });
                    }}
                  >
                    <option value="E">E Flute (1.27)</option>
                    <option value="B">B Flute (1.35)</option>
                    <option value="C">C Flute (1.42)</option>
                    <option value="F">F Flute (1.22)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-gray-500 mb-0.5">معامل التضليع 1</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    className="w-full p-1.5 border border-gray-300 rounded-lg text-center font-bold"
                    value={view.fluteTakeUpFactor}
                    onChange={(e) => update({ fluteTakeUpFactor: Number(e.target.value) })}
                  />
                </div>
              </div>

              {view.layersCount === 5 && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] text-gray-500 mb-0.5">سنة التضليع 2 (الدبل)</label>
                    <select
                      className="w-full p-1.5 border border-gray-300 rounded-lg font-bold bg-white"
                      value={view.flute2Type || 'C'}
                      onChange={(e) => {
                        const ft = e.target.value;
                        update({ flute2Type: ft, flute2TakeUpFactor: DEFAULT_FLUTE_FACTORS[ft] || 1.42 });
                      }}
                    >
                      <option value="C">C Flute (1.42)</option>
                      <option value="B">B Flute (1.35)</option>
                      <option value="E">E Flute (1.27)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-500 mb-0.5">معامل التضليع 2</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      className="w-full p-1.5 border border-gray-300 rounded-lg text-center font-bold"
                      value={view.flute2TakeUpFactor || 1.42}
                      onChange={(e) => update({ flute2TakeUpFactor: Number(e.target.value) })}
                    />
                  </div>
                </div>
              )}

              {/* Starch & Glue Constants */}
              <div className="pt-2 border-t border-gray-100 grid grid-cols-2 gap-2">
                <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-2 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-amber-900">ثابت النشا (كجم / طن Single Facer)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      className="w-16 p-1 border border-amber-300 rounded text-center font-bold bg-white text-[11px]"
                      value={view.starchKgPerTon}
                      onChange={(e) => update({ starchKgPerTon: Number(e.target.value) })}
                    />
                  </div>
                  {renderProductSelect(view.starchProductId, (id) => update({ starchProductId: id }))}
                </div>

                <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-2 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <label className="flex items-center gap-1 text-[10px] font-black text-blue-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={view.hasLaminator}
                        onChange={(e) => update({ hasLaminator: e.target.checked })}
                      />
                      <span>غراء دمج (كجم / طن)</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      disabled={!view.hasLaminator}
                      className="w-16 p-1 border border-blue-300 rounded text-center font-bold bg-white text-[11px] disabled:opacity-50"
                      value={view.glueKgPerTon}
                      onChange={(e) => update({ glueKgPerTon: Number(e.target.value) })}
                    />
                  </div>
                  {view.hasLaminator && renderProductSelect(view.glueProductId, (id) => update({ glueProductId: id }))}
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Paper Layers Table */}
          <div className="bg-white border border-gray-200 rounded-xl p-3">
            <div className="font-black text-gray-800 mb-2">3️⃣ طبقات الورق والجرامات وربطها بالمخزن</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className={`border rounded-lg p-2 space-y-1.5 ${view.showOuterTest === false ? 'border-gray-300 bg-gray-100/70' : 'border-gray-200 bg-gray-50/60'}`}>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-bold text-gray-700">الوجه الخارجي (تيست)</span>
                  <div className="flex items-center gap-1">
                    {view.showOuterTest !== false && (
                      <div className="inline-flex rounded border border-gray-300 bg-white overflow-hidden text-[10px]">
                        <button
                          type="button"
                          onClick={() => update({ outerTestFinish: 'plain' })}
                          className={`px-1.5 py-0.5 font-bold ${(view.outerTestFinish || 'plain') === 'plain' ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                          سادة
                        </button>
                        <button
                          type="button"
                          onClick={() => update({ outerTestFinish: 'printed' })}
                          className={`px-1.5 py-0.5 font-bold ${view.outerTestFinish === 'printed' ? 'bg-rose-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                          مطبوعة
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => update({ showOuterTest: view.showOuterTest === false })}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${view.showOuterTest === false ? 'bg-white text-indigo-700 border-indigo-300 hover:bg-indigo-50' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'}`}
                      title="إظهار أو إخفاء الورقة الخارجية في النموذج وبطاقة الإنتاج"
                    >
                      {view.showOuterTest === false ? '👁️ إظهار' : '🙈 إخفاء'}
                    </button>
                  </div>
                </div>
                {view.showOuterTest === false ? (
                  <div className="text-[11px] text-gray-500 py-1.5 text-center font-semibold">
                    الورقة الخارجية مخفية (لن تُضاف للقائمة ولن تظهر في بطاقة الإنتاج)
                  </div>
                ) : (
                  <>
                    <div className="text-[11px] font-black text-indigo-700 text-left">
                      {view.outerTestKg} كجم ({r2(view.outerTestKg * 1000)} جم)
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        className="w-20 p-1.5 border border-gray-300 rounded-lg text-center font-bold bg-white"
                        value={view.outerTestGsm}
                        onChange={(e) => update({ outerTestGsm: Number(e.target.value) })}
                        title="جرام الورق (جم/م²)"
                      />
                      <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                      {renderProductSelect(view.outerTestProductId, (id) => update({ outerTestProductId: id, outerTestGsm: extractGsmFromProduct(id, view.outerTestGsm) }))}
                    </div>
                  </>
                )}
              </div>

              <div className="border border-amber-200 rounded-lg p-2 space-y-1.5 bg-amber-50/40">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-900">سنة التضليع 1 (فلوت {view.fluteType})</span>
                  <span className="text-[11px] font-black text-amber-900">
                    {view.flute1Kg} كجم ({r2(view.flute1Kg * 1000)} جم)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    className="w-20 p-1.5 border border-amber-300 rounded-lg text-center font-bold bg-white"
                    value={view.flute1Gsm}
                    onChange={(e) => update({ flute1Gsm: Number(e.target.value) })}
                  />
                  <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                  {renderProductSelect(view.flute1ProductId, (id) => update({ flute1ProductId: id, flute1Gsm: extractGsmFromProduct(id, view.flute1Gsm) }))}
                </div>
              </div>

              <div className="border border-emerald-200 rounded-lg p-2 space-y-1.5 bg-emerald-50/40">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-900">الظهر (البطانة الداخلية)</span>
                  <span className="text-[11px] font-black text-emerald-900">
                    {view.backLinerKg} كجم ({r2(view.backLinerKg * 1000)} جم)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    className="w-20 p-1.5 border border-emerald-300 rounded-lg text-center font-bold bg-white"
                    value={view.backLinerGsm}
                    onChange={(e) => update({ backLinerGsm: Number(e.target.value) })}
                  />
                  <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                  {renderProductSelect(view.backLinerProductId, (id) => update({ backLinerProductId: id, backLinerGsm: extractGsmFromProduct(id, view.backLinerGsm) }))}
                </div>
              </div>

              {view.layersCount === 5 && (
                <>
                  <div className="border border-purple-200 rounded-lg p-2 space-y-1.5 bg-purple-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-purple-900">البطانة الوسطى (5 طبقات)</span>
                      <span className="text-[11px] font-black text-purple-900">
                        {view.middleLinerKg} كجم ({r2(view.middleLinerKg * 1000)} جم)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        className="w-20 p-1.5 border border-purple-300 rounded-lg text-center font-bold bg-white"
                        value={view.middleLinerGsm}
                        onChange={(e) => update({ middleLinerGsm: Number(e.target.value) })}
                      />
                      <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                      {renderProductSelect(view.middleLinerProductId, (id) => update({ middleLinerProductId: id, middleLinerGsm: extractGsmFromProduct(id, view.middleLinerGsm) }))}
                    </div>
                  </div>

                  <div className="border border-orange-200 rounded-lg p-2 space-y-1.5 bg-orange-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-orange-900">سنة التضليع 2 (فلوت {view.flute2Type || 'C'})</span>
                      <span className="text-[11px] font-black text-orange-900">
                        {view.flute2Kg} كجم ({r2(view.flute2Kg * 1000)} جم)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        className="w-20 p-1.5 border border-orange-300 rounded-lg text-center font-bold bg-white"
                        value={view.flute2Gsm}
                        onChange={(e) => update({ flute2Gsm: Number(e.target.value) })}
                      />
                      <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                      {renderProductSelect(view.flute2ProductId, (id) => update({ flute2ProductId: id, flute2Gsm: extractGsmFromProduct(id, view.flute2Gsm) }))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Summary Bar + Apply Button */}
          <div className="bg-white border border-indigo-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-3 text-[11px]">
              <span className="px-2 py-1 rounded bg-gray-100 font-bold text-gray-800">
                أساس السينجل فيسر (فلوت+ظهر): {current.singleFacerBaseKg} كجم/وحدة
              </span>
              <span className="px-2 py-1 rounded bg-indigo-50 font-bold text-indigo-900">
                إجمالي الورق: {current.totalPaperKg} كجم/وحدة ({r2(current.totalPaperKg * qty)} كجم لـ {qty})
              </span>
              <span className="px-2 py-1 rounded bg-amber-50 font-bold text-amber-900">
                النشا: {current.starchKg} كجم ({r2(current.starchKg * 1000)} جم)
              </span>
              {current.hasLaminator && (
                <span className="px-2 py-1 rounded bg-blue-50 font-bold text-blue-900">
                  الغراء: {current.glueKg} كجم ({r2(current.glueKg * 1000)} جم)
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleApplyToBOM}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black shadow-sm flex items-center gap-1.5 transition-colors"
            >
              <span>⚡</span>
              <span>تطبيق وتعبئة الخامات في القائمة (لـ {qty} وحدة)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default BOMTechnicalCalculator;
