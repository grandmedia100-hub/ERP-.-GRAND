import React, { useEffect, useState } from 'react';
import type { CartonPartSpec, ProductionOrderSpecs } from '../types.ts';
import {
  DEFAULT_FLUTE_FACTORS,
  calcStaplesFromHeight,
  createDefaultOrderSpecs,
  createDefaultCartonPart,
  recalculateOrderSpecs,
} from '../utils/supervisorJobSheet.ts';
import { renderFileToMiniaturePreview } from '../utils/pdfThumbnail.ts';

interface ManufacturingOrderSpecsSectionProps {
  specs: ProductionOrderSpecs | undefined;
  plannedQuantity: number;
  defaultCartonName?: string;
  onChange: (nextSpecs: ProductionOrderSpecs) => void;
}

const ManufacturingOrderSpecsSection: React.FC<ManufacturingOrderSpecsSectionProps> = ({
  specs,
  plannedQuantity,
  defaultCartonName = '',
  onChange,
}) => {
  const s: ProductionOrderSpecs = {
    ...createDefaultOrderSpecs(defaultCartonName),
    ...(specs || {}),
  };
  const [isProcessingForm, setIsProcessingForm] = useState(false);
  const [activePartIdx, setActivePartIdx] = useState(0);

  const isMultiPart = !!(s.isMultiPart && s.parts && s.parts.length > 0);
  const safePartIdx = isMultiPart ? Math.min(activePartIdx, (s.parts?.length || 1) - 1) : 0;
  const activePart = isMultiPart ? s.parts![safePartIdx] : null;

  const toggleMultiPart = (enable: boolean) => {
    if (enable) {
      const existing = s.parts && s.parts.length >= 2
        ? s.parts
        : [
            { ...createDefaultCartonPart('القاعدة (القاع)', 'PART-1'), blankLengthCm: s.blankLengthCm, blankWidthCm: s.blankWidthCm, corrugatorSheetLengthCm: s.corrugatorSheetLengthCm, corrugatorSheetWidthCm: s.corrugatorSheetWidthCm, outerTestGsm: s.outerTestGsm, fluteGsm: s.fluteGsm, innerLinerGsm: s.innerLinerGsm },
            { ...createDefaultCartonPart('الغطاء', 'PART-2'), blankLengthCm: s.blankLengthCm, blankWidthCm: s.blankWidthCm, corrugatorSheetLengthCm: s.corrugatorSheetLengthCm, corrugatorSheetWidthCm: s.corrugatorSheetWidthCm, outerTestGsm: s.outerTestGsm, fluteGsm: s.fluteGsm, innerLinerGsm: s.innerLinerGsm },
          ];
      setActivePartIdx(0);
      onChange(recalculateOrderSpecs({ ...s, isMultiPart: true, parts: existing }, plannedQuantity));
    } else {
      onChange(recalculateOrderSpecs({ ...s, isMultiPart: false }, plannedQuantity));
    }
  };

  const addOrderPart = () => {
    const parts = s.parts || [];
    if (parts.length >= 4) return;
    const next = [...parts, createDefaultCartonPart(`جزء ${parts.length + 1}`)];
    setActivePartIdx(next.length - 1);
    onChange(recalculateOrderSpecs({ ...s, isMultiPart: true, parts: next }, plannedQuantity));
  };

  const removeOrderPart = (idx: number) => {
    const parts = s.parts || [];
    if (parts.length <= 2) return;
    const next = parts.filter((_, i) => i !== idx);
    setActivePartIdx(Math.max(0, Math.min(safePartIdx, next.length - 1)));
    onChange(recalculateOrderSpecs({ ...s, parts: next }, plannedQuantity));
  };

  const updateActivePart = (patch: Partial<CartonPartSpec>, autoCalc = true) => {
    if (!isMultiPart || !s.parts) return;
    const nextParts = s.parts.map((pt, i) => (i === safePartIdx ? { ...pt, ...patch } : pt));
    const merged = { ...s, parts: nextParts };
    onChange(autoCalc ? recalculateOrderSpecs(merged, plannedQuantity) : merged);
  };

  const handleDieCutFormUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingForm(true);
    try {
      const res = await renderFileToMiniaturePreview(file);
      if (res.error) {
        alert(res.error);
      }
      updateAndRecalc({
        dieCutFormFileName: res.fileName,
        dieCutFormPreviewDataUrl: res.previewDataUrl || s.dieCutFormPreviewDataUrl,
      }, false);
    } finally {
      setIsProcessingForm(false);
      e.target.value = '';
    }
  };

  useEffect(() => {
    if (specs) {
      const recalced = recalculateOrderSpecs(s, plannedQuantity);
      if (
        recalced.sheetsRequired !== s.sheetsRequired ||
        recalced.starchKg !== s.starchKg ||
        recalced.laminatorGlueKg !== s.laminatorGlueKg
      ) {
        onChange(recalced);
      }
    }
  }, [plannedQuantity]);

  const updateAndRecalc = (patch: Partial<ProductionOrderSpecs>, autoCalc = true) => {
    const merged: ProductionOrderSpecs = { ...s, ...patch };
    onChange(autoCalc ? recalculateOrderSpecs(merged, plannedQuantity) : merged);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
        <div>
          <div className="font-bold text-emerald-950 text-sm flex items-center gap-1.5">
            <span>📐</span>
            <span>مواصفات الأوردر وكارت تشغيل مشرف الإنتاج</span>
          </div>
          <div className="text-[11px] text-emerald-800 mt-0.5">
            تُحسب الكميات والأوزان (كيلو تيست / فلوت / نشا / غراء / دبابيس / ربطات) تلقائياً للكمية المطلوبة ({(Number(plannedQuantity) || 0).toLocaleString('en-US')} كرتونة) بدون إظهار أي أسعار للمشرف.
          </div>
        </div>
        <button
          type="button"
          onClick={() => onChange(recalculateOrderSpecs(s, plannedQuantity))}
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 shadow-xs"
        >
          <span>🔄</span>
          <span>إعادة حساب تلقائي</span>
        </button>
      </div>

      {/* Multi-Part Selector (قاع وغطاء / جزئين / 4 أجزاء) */}
      <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-black text-purple-950">تكوين الكرتونة في أمر الشغل:</span>
          <div className="inline-flex rounded-lg border border-purple-300 bg-white p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => toggleMultiPart(false)}
              className={`px-3 py-1 rounded-md font-bold transition-colors ${!isMultiPart ? 'bg-purple-700 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              📦 قطعة واحدة
            </button>
            <button
              type="button"
              onClick={() => toggleMultiPart(true)}
              className={`px-3 py-1 rounded-md font-bold transition-colors ${isMultiPart ? 'bg-purple-700 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              🧩 متعدد الأجزاء (قاع وغطاء / جزئين / 4 أجزاء)
            </button>
          </div>
        </div>
        {isMultiPart && s.parts && (
          <div className="flex flex-wrap items-center gap-1.5">
            {s.parts.map((pt, idx) => (
              <div key={pt.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setActivePartIdx(idx)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${safePartIdx === idx ? 'bg-purple-700 text-white border-purple-800' : 'bg-white text-purple-900 border-purple-200 hover:bg-purple-100'}`}
                >
                  {idx + 1}. {pt.partName}
                </button>
                {s.parts!.length > 2 && (
                  <button type="button" onClick={() => removeOrderPart(idx)} className="text-red-500 font-bold px-1 text-[11px]">✕</button>
                )}
              </div>
            ))}
            {s.parts.length < 4 && (
              <button type="button" onClick={addOrderPart} className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold">
                + إضافة جزء
              </button>
            )}
          </div>
        )}
      </div>

      {isMultiPart && activePart && (
        <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-2">
            <div className="flex items-center gap-2">
              <span className="font-black text-amber-950">تعديل مقاسات الجزء:</span>
              <input
                type="text"
                value={activePart.partName}
                onChange={(e) => updateActivePart({ partName: e.target.value }, false)}
                className="p-1.5 px-2.5 border border-amber-300 rounded-lg bg-white font-bold text-xs w-48"
              />
            </div>
            <span className="text-[11px] font-bold text-amber-900">
              الشيتات المطلوبة للجزء: {(activePart.sheetsRequired || 0).toLocaleString('en-US')} شيت
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-blue-800 mb-0.5">طول مساحة العمل</label>
              <input type="number" step="any" value={activePart.blankLengthCm || ''} onChange={(e) => updateActivePart({ blankLengthCm: parseFloat(e.target.value) || 0 })} className="w-full p-1.5 border rounded bg-white text-center font-bold" />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-blue-800 mb-0.5">عرض مساحة العمل</label>
              <input type="number" step="any" value={activePart.blankWidthCm || ''} onChange={(e) => updateActivePart({ blankWidthCm: parseFloat(e.target.value) || 0 })} className="w-full p-1.5 border rounded bg-white text-center font-bold" />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-emerald-800 mb-0.5">طول شيت الكوروجيتور</label>
              <input type="number" step="any" value={activePart.corrugatorSheetLengthCm || ''} onChange={(e) => updateActivePart({ corrugatorSheetLengthCm: parseFloat(e.target.value) || 0 })} className="w-full p-1.5 border rounded bg-white text-center font-bold" />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-emerald-800 mb-0.5">عرض شيت الكوروجيتور</label>
              <input type="number" step="any" value={activePart.corrugatorSheetWidthCm || ''} onChange={(e) => updateActivePart({ corrugatorSheetWidthCm: parseFloat(e.target.value) || 0 })} className="w-full p-1.5 border rounded bg-white text-center font-bold" />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-gray-700 mb-0.5">جرام الوجه / الفلوت / الظهر</label>
              <div className="grid grid-cols-3 gap-1">
                <input type="number" value={activePart.outerTestGsm || 0} onChange={(e) => updateActivePart({ outerTestGsm: parseFloat(e.target.value) || 0 })} className="p-1 border rounded text-center font-bold bg-white" title="تيست" />
                <input type="number" value={activePart.fluteGsm || 0} onChange={(e) => updateActivePart({ fluteGsm: parseFloat(e.target.value) || 0 })} className="p-1 border rounded text-center font-bold bg-white" title="فلوت" />
                <input type="number" value={activePart.innerLinerGsm || 0} onChange={(e) => updateActivePart({ innerLinerGsm: parseFloat(e.target.value) || 0 })} className="p-1 border rounded text-center font-bold bg-white" title="ظهر" />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-rose-800 mb-0.5">رقم الفورمة (التكسير)</label>
              <input type="text" value={activePart.dieCutFormCode || ''} onChange={(e) => updateActivePart({ dieCutFormCode: e.target.value }, false)} placeholder="F-101" className="w-full p-1.5 border rounded bg-white text-center font-bold" />
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] font-bold text-gray-700 pt-1">
            <span>تيست: <strong className="text-emerald-800">{activePart.outerTestKg || 0} كجم</strong></span>
            <span>فلوت: <strong className="text-amber-800">{activePart.fluteKg || 0} كجم</strong></span>
            <span>ظهر: <strong className="text-emerald-800">{activePart.innerLinerKg || 0} كجم</strong></span>
            <span>نشا: <strong className="text-blue-800">{activePart.starchKg || 0} كجم</strong></span>
            {activePart.hasLaminator && <span>غراء: <strong className="text-indigo-800">{activePart.laminatorGlueKg || 0} كجم</strong></span>}
          </div>
        </div>
      )}

      {/* 1. Carton Identity & Dimensions */}
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-3">
        <div className="font-bold text-gray-800 border-b border-gray-200 pb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span>1️⃣ بيانات الكرتونة والمقاسات</span>
          <span className="text-[11px] font-medium text-gray-500">
            مقاس الكرتونة (طول × عرض × ارتفاع) يظهر كبيان للمشرف فقط دون التأثير على مساحة العمل أو مقاس الشيت
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div className="sm:col-span-2">
            <label className="block font-bold text-gray-700 mb-1">اسم الكرتونة</label>
            <input
              type="text"
              value={s.cartonName || ''}
              onChange={(e) => updateAndRecalc({ cartonName: e.target.value }, false)}
              placeholder={defaultCartonName || 'مثال: كرتونة مقرمشات 5 كيلو'}
              className="w-full p-2 border border-gray-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">نوع الكرتونة</label>
            <input
              type="text"
              value={s.boxType || ''}
              onChange={(e) => updateAndRecalc({ boxType: e.target.value }, false)}
              placeholder="RSC / بيتزا / قفل أوتوماتيك"
              className="w-full p-2 border border-gray-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">الطبقات والفلوت</label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={s.layersCount || 3}
                onChange={(e) => updateAndRecalc({ layersCount: Number(e.target.value) as 3 | 5 })}
                className="p-2 border border-gray-300 rounded-lg bg-white font-bold"
              >
                <option value={3}>3 طبقات</option>
                <option value={5}>5 طبقات</option>
              </select>
              <select
                value={s.fluteType || 'B'}
                onChange={(e) => {
                  const ft = e.target.value as any;
                  updateAndRecalc({
                    fluteType: ft,
                    fluteTakeUpFactor: DEFAULT_FLUTE_FACTORS[ft] || 1.35,
                  });
                }}
                className="p-2 border border-gray-300 rounded-lg bg-white font-bold"
              >
                <option value="B">B-Flute</option>
                <option value="C">C-Flute</option>
                <option value="E">E-Flute</option>
                <option value="BC">BC-Flute</option>
                <option value="F">F-Flute</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <div>
            <label className="block font-bold text-gray-700 mb-1">طول الكرتونة (سم)</label>
            <input type="number" step="any" value={s.lengthCm || ''} onChange={(e) => updateAndRecalc({ lengthCm: parseFloat(e.target.value) || 0 }, false)} className="w-full p-2 border rounded-lg bg-white text-center font-bold" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">عرض الكرتونة (سم)</label>
            <input type="number" step="any" value={s.widthCm || ''} onChange={(e) => updateAndRecalc({ widthCm: parseFloat(e.target.value) || 0 }, false)} className="w-full p-2 border rounded-lg bg-white text-center font-bold" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">ارتفاع الكرتونة (سم)</label>
            <input
              type="number"
              step="any"
              value={s.heightCm || ''}
              onChange={(e) => {
                const newHeight = parseFloat(e.target.value) || 0;
                const autoStaples = calcStaplesFromHeight(newHeight, s.finishingMethod);
                updateAndRecalc({ heightCm: newHeight, staplesPerCarton: autoStaples });
              }}
              className="w-full p-2 border rounded-lg bg-white text-center font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-blue-800 mb-1">طول مساحة العمل (سم)</label>
            <input type="number" step="any" value={s.blankLengthCm || ''} onChange={(e) => updateAndRecalc({ blankLengthCm: parseFloat(e.target.value) || 0 })} className="w-full p-2 border border-blue-300 rounded-lg bg-white text-center font-bold" />
          </div>
          <div>
            <label className="block font-bold text-blue-800 mb-1">عرض مساحة العمل (سم)</label>
            <input type="number" step="any" value={s.blankWidthCm || ''} onChange={(e) => updateAndRecalc({ blankWidthCm: parseFloat(e.target.value) || 0 })} className="w-full p-2 border border-blue-300 rounded-lg bg-white text-center font-bold" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">نسبة الهالك (%)</label>
            <input type="number" step="any" min="0" value={s.wastePercent ?? 3} onChange={(e) => updateAndRecalc({ wastePercent: parseFloat(e.target.value) || 0 })} className="w-full p-2 border rounded-lg bg-white text-center font-bold" />
          </div>
        </div>

        {/* Corrugator Sheet */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-gray-200">
          <div>
            <label className="block font-bold text-emerald-800 mb-1">طول شيت الكوروجيتور (سم)</label>
            <input type="number" step="any" value={s.corrugatorSheetLengthCm || ''} onChange={(e) => updateAndRecalc({ corrugatorSheetLengthCm: parseFloat(e.target.value) || 0 })} className="w-full p-2 border border-emerald-300 rounded-lg bg-white text-center font-bold" />
          </div>
          <div>
            <label className="block font-bold text-emerald-800 mb-1">عرض شيت الكوروجيتور (سم)</label>
            <input type="number" step="any" value={s.corrugatorSheetWidthCm || ''} onChange={(e) => updateAndRecalc({ corrugatorSheetWidthCm: parseFloat(e.target.value) || 0 })} className="w-full p-2 border border-emerald-300 rounded-lg bg-white text-center font-bold" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">عدد الكراتين في الشيت (Ups)</label>
            <input type="number" min="1" value={s.upsPerSheet || 1} onChange={(e) => updateAndRecalc({ upsPerSheet: Math.max(1, parseInt(e.target.value, 10) || 1) })} className="w-full p-2 border rounded-lg bg-white text-center font-bold" />
          </div>
          <div>
            <label className="block font-bold text-emerald-900 mb-1">إجمالي الشيتات المطلوبة</label>
            <input type="number" value={s.sheetsRequired || 0} onChange={(e) => updateAndRecalc({ sheetsRequired: parseInt(e.target.value, 10) || 0 }, false)} className="w-full p-2 border-2 border-emerald-400 rounded-lg bg-emerald-50 text-center font-black text-emerald-900" />
          </div>
        </div>
      </div>

      {/* 2. Corrugator Raw Materials (Test, Flute, Inner Liner, Starch) */}
      <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3.5 space-y-3">
        <div className="font-bold text-amber-950 border-b border-amber-200 pb-1.5">
          2️⃣ خامات خط الكوروجيتور (أوزان بالكيلوجرام للأوردر بالكامل)
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Outer Test */}
          <div className={`p-2.5 rounded-lg border space-y-2 ${s.showOuterTest === false ? 'bg-gray-100 border-gray-300' : 'bg-white border-amber-200'}`}>
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-bold text-gray-800">الطبقة الخارجية (تيست)</span>
              <div className="flex items-center gap-1">
                {s.showOuterTest !== false && (
                  <div className="inline-flex rounded border border-gray-300 bg-white overflow-hidden text-[10px]">
                    <button
                      type="button"
                      onClick={() => updateAndRecalc({ outerTestFinish: 'plain' }, false)}
                      className={`px-1.5 py-0.5 font-bold ${(s.outerTestFinish || 'plain') === 'plain' ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                      سادة
                    </button>
                    <button
                      type="button"
                      onClick={() => updateAndRecalc({ outerTestFinish: 'printed' }, false)}
                      className={`px-1.5 py-0.5 font-bold ${s.outerTestFinish === 'printed' ? 'bg-rose-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                      مطبوعة
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => updateAndRecalc({ showOuterTest: s.showOuterTest === false })}
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                  title="إظهار أو إخفاء الورقة الخارجية في بطاقة الإنتاج"
                >
                  {s.showOuterTest === false ? '👁️ إظهار' : '🙈 إخفاء'}
                </button>
              </div>
            </div>
            {s.showOuterTest === false ? (
              <div className="text-[11px] text-gray-500 py-3 text-center font-semibold">
                مخفية (لن تظهر في بطاقة الإنتاج)
              </div>
            ) : (
              <>
                <input type="text" value={s.outerTestMaterial || ''} onChange={(e) => updateAndRecalc({ outerTestMaterial: e.target.value }, false)} placeholder="اسم الخامة" className="w-full p-1.5 border rounded text-[11px]" />
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="text-[10px] text-gray-500 block">جراماج (جم/م²)</label>
                    <input type="number" value={s.outerTestGsm || 0} onChange={(e) => updateAndRecalc({ outerTestGsm: parseFloat(e.target.value) || 0 })} className="w-full p-1.5 border rounded text-center font-bold" />
                  </div>
                  <div>
                    <label className="text-[10px] text-emerald-700 font-bold block">المطلوب (كجم)</label>
                    <input type="number" step="any" value={s.outerTestKg || 0} onChange={(e) => updateAndRecalc({ outerTestKg: parseFloat(e.target.value) || 0 }, false)} className="w-full p-1.5 border-2 border-emerald-300 bg-emerald-50 rounded text-center font-black text-emerald-900" />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Flute */}
          <div className="bg-white p-2.5 rounded-lg border border-amber-200 space-y-2">
            <div className="font-bold text-gray-800">الطبقة المضلعة (فلوت)</div>
            <input type="text" value={s.fluteMaterial || ''} onChange={(e) => updateAndRecalc({ fluteMaterial: e.target.value }, false)} placeholder="اسم الخامة" className="w-full p-1.5 border rounded text-[11px]" />
            <div className="grid grid-cols-3 gap-1">
              <div>
                <label className="text-[10px] text-gray-500 block">جراماج</label>
                <input type="number" value={s.fluteGsm || 0} onChange={(e) => updateAndRecalc({ fluteGsm: parseFloat(e.target.value) || 0 })} className="w-full p-1.5 border rounded text-center font-bold" />
              </div>
              <div>
                <label className="text-[10px] text-gray-500 block">معامل تموج</label>
                <input type="number" step="0.01" value={s.fluteTakeUpFactor || 1.35} onChange={(e) => updateAndRecalc({ fluteTakeUpFactor: parseFloat(e.target.value) || 1.35 })} className="w-full p-1.5 border rounded text-center font-bold" />
              </div>
              <div>
                <label className="text-[10px] text-emerald-700 font-bold block">المطلوب (كجم)</label>
                <input type="number" step="any" value={s.fluteKg || 0} onChange={(e) => updateAndRecalc({ fluteKg: parseFloat(e.target.value) || 0 }, false)} className="w-full p-1.5 border-2 border-emerald-300 bg-emerald-50 rounded text-center font-black text-emerald-900" />
              </div>
            </div>
          </div>

          {/* Inner Liner */}
          <div className="bg-white p-2.5 rounded-lg border border-amber-200 space-y-2">
            <div className="font-bold text-gray-800">البطانة الداخلية</div>
            <input type="text" value={s.innerLinerMaterial || ''} onChange={(e) => updateAndRecalc({ innerLinerMaterial: e.target.value }, false)} placeholder="اسم الخامة" className="w-full p-1.5 border rounded text-[11px]" />
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="text-[10px] text-gray-500 block">جراماج (جم/م²)</label>
                <input type="number" value={s.innerLinerGsm || 0} onChange={(e) => updateAndRecalc({ innerLinerGsm: parseFloat(e.target.value) || 0 })} className="w-full p-1.5 border rounded text-center font-bold" />
              </div>
              <div>
                <label className="text-[10px] text-emerald-700 font-bold block">المطلوب (كجم)</label>
                <input type="number" step="any" value={s.innerLinerKg || 0} onChange={(e) => updateAndRecalc({ innerLinerKg: parseFloat(e.target.value) || 0 }, false)} className="w-full p-1.5 border-2 border-emerald-300 bg-emerald-50 rounded text-center font-black text-emerald-900" />
              </div>
            </div>
          </div>
        </div>

        {/* Starch & Laminator Glue */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="bg-white p-2.5 rounded-lg border border-amber-200 flex items-center justify-between gap-2">
            <div className="font-bold text-gray-800">🥣 خلطة النشا (الكوروجيتور)</div>
            <div className="flex items-center gap-2">
              <div>
                <label className="text-[10px] text-gray-500 block">كجم/طن (فلوت+ظهر)</label>
                <input type="number" step="any" value={s.starchKgPerTon ?? 20} onChange={(e) => updateAndRecalc({ starchKgPerTon: parseFloat(e.target.value) || 0 })} className="w-20 p-1 border rounded text-center font-bold" />
              </div>
              <div>
                <label className="text-[10px] text-blue-700 font-bold block">الكمية (كجم)</label>
                <input type="number" step="any" value={s.starchKg || 0} onChange={(e) => updateAndRecalc({ starchKg: parseFloat(e.target.value) || 0 }, false)} className="w-24 p-1 border-2 border-blue-300 bg-blue-50 rounded text-center font-black text-blue-900" />
              </div>
            </div>
          </div>

          <div className="bg-white p-2.5 rounded-lg border border-amber-200 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 font-bold text-gray-800 cursor-pointer">
              <input
                type="checkbox"
                checked={!!s.hasLaminator}
                onChange={(e) => updateAndRecalc({ hasLaminator: e.target.checked })}
                className="w-4 h-4 text-blue-600 rounded"
              />
              <span>🧴 مرحلة الدمج / اللامينيتور</span>
            </label>
            {s.hasLaminator && (
              <div className="flex items-center gap-2">
                <div>
                  <label className="text-[10px] text-gray-500 block">كجم/طن (فلوت+ظهر)</label>
                  <input type="number" step="any" value={s.glueKgPerTon ?? 200} onChange={(e) => updateAndRecalc({ glueKgPerTon: parseFloat(e.target.value) || 0 })} className="w-20 p-1 border rounded text-center font-bold" />
                </div>
                <div>
                  <label className="text-[10px] text-indigo-700 font-bold block">غراء (كجم)</label>
                  <input type="number" step="any" value={s.laminatorGlueKg || 0} onChange={(e) => updateAndRecalc({ laminatorGlueKg: parseFloat(e.target.value) || 0 }, false)} className="w-24 p-1 border-2 border-indigo-300 bg-indigo-50 rounded text-center font-black text-indigo-900" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2.5. Die-Cutting Stage (مرحلة التكسير) */}
      <div className="bg-rose-50/50 border border-rose-200 rounded-xl p-3.5 space-y-3">
        <div className="font-bold text-rose-950 border-b border-rose-200 pb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span>🔪 مرحلة التكسير (بيانات الفورمة والمقاس)</span>
          <span className="text-[11px] font-medium text-rose-700">تظهر في كارت تشغيل المشرف مع معاينة مصغرة لشكل الفورمة</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="block font-bold text-gray-700 mb-1">مقاس المنتج (في التكسير)</label>
            <input
              type="text"
              value={s.dieCutProductSize || ''}
              onChange={(e) => updateAndRecalc({ dieCutProductSize: e.target.value }, false)}
              placeholder="مثال: 32 × 23 × 17 سم"
              className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">مساحة الفورمة</label>
            <input
              type="text"
              value={s.dieCutFormArea || ''}
              onChange={(e) => updateAndRecalc({ dieCutFormArea: e.target.value }, false)}
              placeholder="مثال: 85 × 59 سم"
              className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">رقم الفورمة</label>
            <input
              type="text"
              value={s.dieCutFormCode || ''}
              onChange={(e) => updateAndRecalc({ dieCutFormCode: e.target.value }, false)}
              placeholder="مثال: F-104"
              className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">عدد القطع في الفورمة</label>
            {(() => {
              const presets = [
                '1 علبة',
                '2 علبة',
                '3 علبة',
                '4 علبة',
                '9 علبة',
                'نصف كرتونة',
                'نصين كرتونة',
                'كرتونة كاملة',
              ];
              const rawVal = s.dieCutPiecesPerForm !== undefined && s.dieCutPiecesPerForm !== null
                ? String(s.dieCutPiecesPerForm)
                : '';
              const isPreset = presets.includes(rawVal);
              const selectVal = rawVal === '' ? '' : (isPreset ? rawVal : '__custom__');
              return (
                <div className="space-y-1.5">
                  <select
                    value={selectVal}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === '__custom__') {
                        updateAndRecalc({ dieCutPiecesPerForm: isPreset || rawVal === '' ? ' ' : rawVal }, false);
                      } else {
                        updateAndRecalc({ dieCutPiecesPerForm: v }, false);
                      }
                    }}
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs font-bold"
                  >
                    <option value="">-- اختر أو اكتب --</option>
                    {presets.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                    <option value="__custom__">✏️ إدخال حر (نص مخصص)</option>
                  </select>
                  {(selectVal === '__custom__') && (
                    <input
                      type="text"
                      value={rawVal.trim() === '' ? '' : rawVal}
                      onChange={(e) => updateAndRecalc({ dieCutPiecesPerForm: e.target.value || ' ' }, false)}
                      placeholder="اكتب البيان الحر هنا..."
                      className="w-full p-2 border border-rose-300 rounded-lg bg-white text-xs font-bold"
                    />
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-rose-200 rounded-lg p-2.5">
          <div className="space-y-1">
            <label className="block font-bold text-gray-800 text-xs">
              📎 إرفاق شكل الفورمة (ملف PDF أو صورة — يظهر مصغراً في كارت الطباعة لمراجعة الفني)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                <span>{isProcessingForm ? '⏳ جاري تحويل المعاينة...' : '📄 اختيار ملف PDF أو صورة'}</span>
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  onChange={handleDieCutFormUpload}
                  disabled={isProcessingForm}
                  className="hidden"
                />
              </label>
              {s.dieCutFormFileName && (
                <span className="text-[11px] font-bold text-gray-600">{s.dieCutFormFileName}</span>
              )}
              {(s.dieCutFormPreviewDataUrl || s.dieCutFormFileName) && (
                <button
                  type="button"
                  onClick={() => updateAndRecalc({ dieCutFormFileName: '', dieCutFormPreviewDataUrl: '' }, false)}
                  className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded text-[11px] font-bold"
                >
                  ✕ إزالة المرفق
                </button>
              )}
            </div>
          </div>

          {s.dieCutFormPreviewDataUrl && (
            <div className="border border-gray-200 rounded-lg p-1.5 bg-gray-50 flex flex-col items-center">
              <img
                src={s.dieCutFormPreviewDataUrl}
                alt="معاينة مصغرة للفورمة"
                className="max-w-[160px] max-h-[110px] object-contain rounded"
              />
              <span className="text-[10px] text-gray-500 mt-1 font-bold">معاينة مصغرة للفني</span>
            </div>
          )}
        </div>
      </div>

      {/* 3. Finishing & Bundling */}
      <div className="bg-purple-50/50 border border-purple-200 rounded-xl p-3.5 space-y-3">
        <div className="font-bold text-purple-950 border-b border-purple-200 pb-1.5">
          3️⃣ مرحلة التقفيل والتحزيم والربطات
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div>
            <label className="block font-bold text-gray-700 mb-1">طريقة التقفيل</label>
            <select
              value={s.finishingMethod || 'staple'}
              onChange={(e) => {
                const nextMethod = e.target.value as 'staple' | 'glue' | 'both';
                const patch: Partial<ProductionOrderSpecs> = { finishingMethod: nextMethod };
                if (nextMethod === 'glue') {
                  patch.staplesPerCarton = 0;
                } else if ((Number(s.heightCm) || 0) > 0) {
                  patch.staplesPerCarton = calcStaplesFromHeight(s.heightCm, nextMethod);
                }
                updateAndRecalc(patch);
              }}
              className="w-full p-2 border rounded-lg bg-white font-bold"
            >
              <option value="staple">تدبيس (دبوس)</option>
              <option value="glue">لصق غراء</option>
              <option value="both">تدبيس + لصق</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">
              دبوس / كرتونة <span className="text-[10px] font-normal text-purple-700">(كل 4 سم)</span>
            </label>
            <input type="number" min="0" value={s.staplesPerCarton ?? 4} onChange={(e) => updateAndRecalc({ staplesPerCarton: parseInt(e.target.value, 10) || 0 })} disabled={s.finishingMethod === 'glue'} className="w-full p-2 border rounded-lg bg-white text-center font-bold disabled:opacity-50" />
          </div>
          <div>
            <label className="block font-bold text-purple-800 mb-1">إجمالي الدبابيس</label>
            <input type="number" value={s.totalStaples || 0} onChange={(e) => updateAndRecalc({ totalStaples: parseInt(e.target.value, 10) || 0 }, false)} className="w-full p-2 border-2 border-purple-300 bg-purple-50 rounded-lg text-center font-black text-purple-950" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">عدد الكراتين بالربطة</label>
            <input type="number" min="1" value={s.cartonsPerBundle ?? 25} onChange={(e) => updateAndRecalc({ cartonsPerBundle: parseInt(e.target.value, 10) || 0 })} className="w-full p-2 border rounded-lg bg-white text-center font-bold" />
          </div>
          <div>
            <label className="block font-bold text-purple-800 mb-1">إجمالي الربطات</label>
            <input type="number" value={s.totalBundles || 0} onChange={(e) => updateAndRecalc({ totalBundles: parseInt(e.target.value, 10) || 0 }, false)} className="w-full p-2 border-2 border-purple-300 bg-purple-50 rounded-lg text-center font-black text-purple-950" />
          </div>
        </div>
        <div>
          <label className="block font-bold text-gray-700 mb-1">تعليمات فنية لمشرف الإنتاج (اتجاه التضليع / التحزيم / الطباعة)</label>
          <textarea
            rows={2}
            value={s.supervisorNotes || ''}
            onChange={(e) => updateAndRecalc({ supervisorNotes: e.target.value }, false)}
            placeholder="أي تعليمات خاصة لخط الكوروجيتور أو اللامينيتور أو التقفيل..."
            className="w-full p-2 border border-gray-300 rounded-lg bg-white"
          />
        </div>
      </div>
    </div>
  );
};

export default ManufacturingOrderSpecsSection;
