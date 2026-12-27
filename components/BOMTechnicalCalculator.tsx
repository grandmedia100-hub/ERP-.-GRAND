import React, { useState, useMemo } from 'react';
import type { BOMTechnicalSpecs, BOMItem, Product } from '../types.ts';
import { DEFAULT_FLUTE_FACTORS } from '../utils/supervisorJobSheet.ts';
import { showNotification } from '../services/notificationService.ts';

const DEFAULTS_STORAGE_KEY = 'mediahive_bom_calc_defaults_v1';

export const UPS_PRESETS: Array<{ label: string; value: number }> = [
  { label: 'نصف كرتونة', value: 0.5 },
  { label: 'كرتونة كاملة', value: 1 },
  { label: 'كرتونة ونصف', value: 1.5 },
  { label: '2 علبة', value: 2 },
  { label: '3 علبة', value: 3 },
  { label: '4 علبة', value: 4 },
  { label: '6 علبة', value: 6 },
  { label: '8 علبة', value: 8 },
];

const r4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function calculateBOMTechnicalSpecs(raw: BOMTechnicalSpecs): BOMTechnicalSpecs {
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

  // Single Facer basis: Flute + Back Liner (for 3-ply) or Flute1 + Middle + Flute2 + Back (for 5-ply)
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

  const current = useMemo<BOMTechnicalSpecs>(
    () => calculateBOMTechnicalSpecs(specs || loadDefaultBOMSpecs()),
    [specs]
  );

  const qty = Math.max(1, Number(outputQuantity) || 1);

  const update = (patch: Partial<BOMTechnicalSpecs>) => {
    const next = calculateBOMTechnicalSpecs({ ...current, ...patch });
    onChange(next);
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

    const candidates: Array<{ productId?: string; qtyPerUnit: number; label: string }> = [
      ...(current.showOuterTest !== false
        ? [{ productId: current.outerTestProductId, qtyPerUnit: current.outerTestKg, label: 'الوجه الخارجي' }]
        : []),
      { productId: current.flute1ProductId, qtyPerUnit: current.flute1Kg, label: 'الفلوت 1' },
      { productId: current.backLinerProductId, qtyPerUnit: current.backLinerKg, label: 'الظهر' },
      ...(current.layersCount === 5
        ? [
            { productId: current.middleLinerProductId, qtyPerUnit: current.middleLinerKg, label: 'البطانة الوسطى' },
            { productId: current.flute2ProductId, qtyPerUnit: current.flute2Kg, label: 'الفلوت 2' },
          ]
        : []),
      { productId: current.starchProductId, qtyPerUnit: current.starchKg, label: 'النشا' },
      ...(current.hasLaminator
        ? [{ productId: current.glueProductId, qtyPerUnit: current.glueKg, label: 'الغراء' }]
        : []),
    ];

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
          {/* Row 1: Sheet Dimensions & Layers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-gray-800">1️⃣ مقاس الشيت / مساحة العمل (سم)</span>
                <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                  المساحة الفعلية: {current.unitAreaM2} م² / وحدة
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
                    value={current.sheetLengthCm || ''}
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
                    value={current.sheetWidthCm || ''}
                    onChange={(e) => update({ sheetWidthCm: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-500 mb-0.5">القطع/شيت (Ups)</label>
                  {(() => {
                    const upsNum = Number(current.upsPerSheet) || 1;
                    const matchedPreset = UPS_PRESETS.find((p) => Math.abs(p.value - upsNum) < 0.001);
                    const selectVal = matchedPreset ? String(matchedPreset.value) : '__custom__';
                    return (
                      <div className="space-y-1">
                        <select
                          className="w-full p-1.5 border border-gray-300 rounded-lg text-center font-bold bg-white text-[11px]"
                          value={selectVal}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === '__custom__') {
                              update({ upsPerSheet: matchedPreset ? 5 : upsNum, upsLabel: undefined });
                            } else {
                              const num = Number(v);
                              const preset = UPS_PRESETS.find((p) => p.value === num);
                              update({ upsPerSheet: num, upsLabel: preset?.label });
                            }
                          }}
                        >
                          {UPS_PRESETS.map((p) => (
                            <option key={p.value} value={String(p.value)}>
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
                            value={current.upsPerSheet || ''}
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
                    value={current.wastePercent ?? 3}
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
                    value={current.layersCount}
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
                    value={current.fluteType}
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
                    value={current.fluteTakeUpFactor}
                    onChange={(e) => update({ fluteTakeUpFactor: Number(e.target.value) })}
                  />
                </div>
              </div>

              {current.layersCount === 5 && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] text-gray-500 mb-0.5">سنة التضليع 2 (الدبل)</label>
                    <select
                      className="w-full p-1.5 border border-gray-300 rounded-lg font-bold bg-white"
                      value={current.flute2Type || 'C'}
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
                      value={current.flute2TakeUpFactor || 1.42}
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
                      value={current.starchKgPerTon}
                      onChange={(e) => update({ starchKgPerTon: Number(e.target.value) })}
                    />
                  </div>
                  {renderProductSelect(current.starchProductId, (id) => update({ starchProductId: id }))}
                </div>

                <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-2 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <label className="flex items-center gap-1 text-[10px] font-black text-blue-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={current.hasLaminator}
                        onChange={(e) => update({ hasLaminator: e.target.checked })}
                      />
                      <span>غراء دمج (كجم / طن)</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      disabled={!current.hasLaminator}
                      className="w-16 p-1 border border-blue-300 rounded text-center font-bold bg-white text-[11px] disabled:opacity-50"
                      value={current.glueKgPerTon}
                      onChange={(e) => update({ glueKgPerTon: Number(e.target.value) })}
                    />
                  </div>
                  {current.hasLaminator && renderProductSelect(current.glueProductId, (id) => update({ glueProductId: id }))}
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Paper Layers Table */}
          <div className="bg-white border border-gray-200 rounded-xl p-3">
            <div className="font-black text-gray-800 mb-2">3️⃣ طبقات الورق والجرامات وربطها بالمخزن</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className={`border rounded-lg p-2 space-y-1.5 ${current.showOuterTest === false ? 'border-gray-300 bg-gray-100/70' : 'border-gray-200 bg-gray-50/60'}`}>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-bold text-gray-700">الوجه الخارجي (تيست)</span>
                  <div className="flex items-center gap-1">
                    {current.showOuterTest !== false && (
                      <div className="inline-flex rounded border border-gray-300 bg-white overflow-hidden text-[10px]">
                        <button
                          type="button"
                          onClick={() => update({ outerTestFinish: 'plain' })}
                          className={`px-1.5 py-0.5 font-bold ${(current.outerTestFinish || 'plain') === 'plain' ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                          سادة
                        </button>
                        <button
                          type="button"
                          onClick={() => update({ outerTestFinish: 'printed' })}
                          className={`px-1.5 py-0.5 font-bold ${current.outerTestFinish === 'printed' ? 'bg-rose-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                          مطبوعة
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => update({ showOuterTest: current.showOuterTest === false })}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${current.showOuterTest === false ? 'bg-white text-indigo-700 border-indigo-300 hover:bg-indigo-50' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'}`}
                      title="إظهار أو إخفاء الورقة الخارجية في النموذج وبطاقة الإنتاج"
                    >
                      {current.showOuterTest === false ? '👁️ إظهار' : '🙈 إخفاء'}
                    </button>
                  </div>
                </div>
                {current.showOuterTest === false ? (
                  <div className="text-[11px] text-gray-500 py-1.5 text-center font-semibold">
                    الورقة الخارجية مخفية (لن تُضاف للقائمة ولن تظهر في بطاقة الإنتاج)
                  </div>
                ) : (
                  <>
                    <div className="text-[11px] font-black text-indigo-700 text-left">
                      {current.outerTestKg} كجم ({r2(current.outerTestKg * 1000)} جم)
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        className="w-20 p-1.5 border border-gray-300 rounded-lg text-center font-bold bg-white"
                        value={current.outerTestGsm}
                        onChange={(e) => update({ outerTestGsm: Number(e.target.value) })}
                        title="جرام الورق (جم/م²)"
                      />
                      <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                      {renderProductSelect(current.outerTestProductId, (id) => update({ outerTestProductId: id, outerTestGsm: extractGsmFromProduct(id, current.outerTestGsm) }))}
                    </div>
                  </>
                )}
              </div>

              <div className="border border-amber-200 rounded-lg p-2 space-y-1.5 bg-amber-50/40">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-900">سنة التضليع 1 (فلوت {current.fluteType})</span>
                  <span className="text-[11px] font-black text-amber-900">
                    {current.flute1Kg} كجم ({r2(current.flute1Kg * 1000)} جم)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    className="w-20 p-1.5 border border-amber-300 rounded-lg text-center font-bold bg-white"
                    value={current.flute1Gsm}
                    onChange={(e) => update({ flute1Gsm: Number(e.target.value) })}
                  />
                  <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                  {renderProductSelect(current.flute1ProductId, (id) => update({ flute1ProductId: id, flute1Gsm: extractGsmFromProduct(id, current.flute1Gsm) }))}
                </div>
              </div>

              <div className="border border-emerald-200 rounded-lg p-2 space-y-1.5 bg-emerald-50/40">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-900">الظهر (البطانة الداخلية)</span>
                  <span className="text-[11px] font-black text-emerald-900">
                    {current.backLinerKg} كجم ({r2(current.backLinerKg * 1000)} جم)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    className="w-20 p-1.5 border border-emerald-300 rounded-lg text-center font-bold bg-white"
                    value={current.backLinerGsm}
                    onChange={(e) => update({ backLinerGsm: Number(e.target.value) })}
                  />
                  <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                  {renderProductSelect(current.backLinerProductId, (id) => update({ backLinerProductId: id, backLinerGsm: extractGsmFromProduct(id, current.backLinerGsm) }))}
                </div>
              </div>

              {current.layersCount === 5 && (
                <>
                  <div className="border border-purple-200 rounded-lg p-2 space-y-1.5 bg-purple-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-purple-900">البطانة الوسطى (5 طبقات)</span>
                      <span className="text-[11px] font-black text-purple-900">
                        {current.middleLinerKg} كجم ({r2(current.middleLinerKg * 1000)} جم)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        className="w-20 p-1.5 border border-purple-300 rounded-lg text-center font-bold bg-white"
                        value={current.middleLinerGsm}
                        onChange={(e) => update({ middleLinerGsm: Number(e.target.value) })}
                      />
                      <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                      {renderProductSelect(current.middleLinerProductId, (id) => update({ middleLinerProductId: id, middleLinerGsm: extractGsmFromProduct(id, current.middleLinerGsm) }))}
                    </div>
                  </div>

                  <div className="border border-orange-200 rounded-lg p-2 space-y-1.5 bg-orange-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-orange-900">سنة التضليع 2 (فلوت {current.flute2Type || 'C'})</span>
                      <span className="text-[11px] font-black text-orange-900">
                        {current.flute2Kg} كجم ({r2(current.flute2Kg * 1000)} جم)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        className="w-20 p-1.5 border border-orange-300 rounded-lg text-center font-bold bg-white"
                        value={current.flute2Gsm}
                        onChange={(e) => update({ flute2Gsm: Number(e.target.value) })}
                      />
                      <span className="text-[10px] text-gray-500 whitespace-nowrap">جم/م²</span>
                      {renderProductSelect(current.flute2ProductId, (id) => update({ flute2ProductId: id, flute2Gsm: extractGsmFromProduct(id, current.flute2Gsm) }))}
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
