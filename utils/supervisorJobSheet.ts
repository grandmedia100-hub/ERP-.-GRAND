import type { CartonPartSpec, CompanyInfo, ProductionOrder, ProductionOrderSpecs } from '../types.ts';

export const DEFAULT_FLUTE_FACTORS: Record<string, number> = {
  E: 1.27,
  B: 1.35,
  C: 1.42,
  BC: 1.4,
  F: 1.22,
};

export function createDefaultOrderSpecs(cartonName = ''): ProductionOrderSpecs {
  return {
    cartonName,
    boxType: 'كرتونة عادية (RSC)',
    layersCount: 3,
    fluteType: 'B',
    fluteTakeUpFactor: 1.35,
    lengthCm: 0,
    widthCm: 0,
    heightCm: 0,
    blankLengthCm: 0,
    blankWidthCm: 0,
    corrugatorSheetLengthCm: 0,
    corrugatorSheetWidthCm: 0,
    upsPerSheet: 1,
    wastePercent: 3,
    sheetsRequired: 0,
    outerTestMaterial: 'تيست لاينر (Test Liner)',
    outerTestGsm: 150,
    outerTestKg: 0,
    showOuterTest: true,
    outerTestFinish: 'plain',
    fluteMaterial: 'ورق فلوت (Fluting)',
    fluteGsm: 115,
    fluteKg: 0,
    innerLinerMaterial: 'كرافت / رمادي داخلي',
    innerLinerGsm: 125,
    innerLinerKg: 0,
    starchRateGsm: 15,
    starchKgPerTon: 20,
    starchKg: 0,
    hasLaminator: false,
    laminatorGlueRateGsm: 18,
    glueKgPerTon: 200,
    laminatorGlueKg: 0,
    finishingMethod: 'staple',
    staplesPerCarton: 4,
    totalStaples: 0,
    cartonsPerBundle: 25,
    totalBundles: 0,
    supervisorNotes: '',
  };
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Computes staples per carton from carton height (1 staple every 4 cm, rounded up).
 */
export function calcStaplesFromHeight(
  heightCm?: number,
  finishingMethod?: 'staple' | 'glue' | 'both' | string,
  stepCm = 4
): number {
  if (finishingMethod === 'glue') return 0;
  const h = Number(heightCm) || 0;
  if (h > 0) return Math.max(1, Math.ceil(h / stepCm));
  return 4;
}

export function createDefaultCartonPart(partName = 'القاعدة', id?: string): CartonPartSpec {
  return {
    id: id || `PART-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    partName,
    layersCount: 3,
    fluteType: 'B',
    fluteTakeUpFactor: 1.35,
    blankLengthCm: 0,
    blankWidthCm: 0,
    corrugatorSheetLengthCm: 0,
    corrugatorSheetWidthCm: 0,
    upsPerSheet: 1,
    wastePercent: 3,
    sheetsRequired: 0,
    outerTestMaterial: 'تيست لاينر (Test Liner)',
    outerTestGsm: 150,
    outerTestKg: 0,
    showOuterTest: true,
    outerTestFinish: 'plain',
    fluteMaterial: 'ورق فلوت (Fluting)',
    fluteGsm: 115,
    fluteKg: 0,
    innerLinerMaterial: 'كرافت / رمادي داخلي',
    innerLinerGsm: 125,
    innerLinerKg: 0,
    starchKgPerTon: 20,
    starchKg: 0,
    hasLaminator: false,
    glueKgPerTon: 200,
    laminatorGlueKg: 0,
  };
}

export function recalculateCartonPart(part: CartonPartSpec, plannedQuantity: number): CartonPartSpec {
  const qty = Math.max(0, Number(plannedQuantity) || 0);
  const ups = Math.max(0.01, Number(part.upsPerSheet) || 1);
  const waste = Math.max(0, Number(part.wastePercent) || 0);
  const sheetsRequired = qty > 0 ? Math.ceil((qty / ups) * (1 + waste / 100)) : 0;

  const sheetL = Number(part.corrugatorSheetLengthCm) || Number(part.blankLengthCm) || 0;
  const sheetW = Number(part.corrugatorSheetWidthCm) || Number(part.blankWidthCm) || 0;
  const totalAreaM2 = sheetsRequired * ((sheetL * sheetW) / 10000);

  const takeUp = Number(part.fluteTakeUpFactor) || DEFAULT_FLUTE_FACTORS[part.fluteType || 'B'] || 1.35;
  const outerTestKg = totalAreaM2 > 0 && part.showOuterTest !== false ? r2((totalAreaM2 * (Number(part.outerTestGsm) || 0)) / 1000) : 0;
  const fluteKg = totalAreaM2 > 0 ? r2((totalAreaM2 * (Number(part.fluteGsm) || 0) * takeUp) / 1000) : 0;
  const innerLinerKg = totalAreaM2 > 0 ? r2((totalAreaM2 * (Number(part.innerLinerGsm) || 0)) / 1000) : 0;

  const singleFacerBaseKg = fluteKg + innerLinerKg;
  const starchKgPerTon = part.starchKgPerTon !== undefined ? (Number(part.starchKgPerTon) || 0) : 20;
  const glueKgPerTon = part.hasLaminator ? (part.glueKgPerTon !== undefined ? (Number(part.glueKgPerTon) || 0) : 200) : 0;

  const starchKg = singleFacerBaseKg > 0 ? r2(singleFacerBaseKg * (starchKgPerTon / 1000)) : 0;
  const laminatorGlueKg = singleFacerBaseKg > 0 && part.hasLaminator ? r2(singleFacerBaseKg * (glueKgPerTon / 1000)) : 0;

  return {
    ...part,
    sheetsRequired,
    outerTestKg,
    fluteKg,
    innerLinerKg,
    starchKg,
    laminatorGlueKg,
  };
}

/**
 * Computes all corrugator sheet counts, paper/starch/glue weights (kg),
 * staples, and bundles from the carton dimensions and planned quantity.
 */
export function recalculateOrderSpecs(
  specs: ProductionOrderSpecs,
  plannedQuantity: number
): ProductionOrderSpecs {
  const qty = Math.max(0, Number(plannedQuantity) || 0);
  const staplesPerCarton = specs.finishingMethod === 'glue' ? 0 : Math.max(0, Number(specs.staplesPerCarton) || 0);
  const totalStaples = Math.ceil(qty * staplesPerCarton);
  const cartonsPerBundle = Math.max(0, Number(specs.cartonsPerBundle) || 0);
  const totalBundles = cartonsPerBundle > 0 && qty > 0 ? Math.ceil(qty / cartonsPerBundle) : 0;

  if (specs.isMultiPart && specs.parts && specs.parts.length > 0) {
    const updatedParts = specs.parts.map((pt) => recalculateCartonPart(pt, qty));
    return {
      ...specs,
      parts: updatedParts,
      sheetsRequired: updatedParts.reduce((s, p) => s + (p.sheetsRequired || 0), 0),
      outerTestKg: r2(updatedParts.reduce((s, p) => s + (p.outerTestKg || 0), 0)),
      fluteKg: r2(updatedParts.reduce((s, p) => s + (p.fluteKg || 0), 0)),
      innerLinerKg: r2(updatedParts.reduce((s, p) => s + (p.innerLinerKg || 0), 0)),
      starchKg: r2(updatedParts.reduce((s, p) => s + (p.starchKg || 0), 0)),
      laminatorGlueKg: r2(updatedParts.reduce((s, p) => s + (p.laminatorGlueKg || 0), 0)),
      totalStaples,
      totalBundles,
    };
  }

  const ups = Math.max(0.01, Number(specs.upsPerSheet) || 1);
  const waste = Math.max(0, Number(specs.wastePercent) || 0);

  const sheetsRequired = qty > 0 ? Math.ceil((qty / ups) * (1 + waste / 100)) : 0;

  const sheetL = Number(specs.corrugatorSheetLengthCm) || Number(specs.blankLengthCm) || 0;
  const sheetW = Number(specs.corrugatorSheetWidthCm) || Number(specs.blankWidthCm) || 0;
  const sheetAreaM2 = (sheetL * sheetW) / 10000;
  const totalAreaM2 = sheetsRequired * sheetAreaM2;

  const takeUp = Number(specs.fluteTakeUpFactor) || DEFAULT_FLUTE_FACTORS[specs.fluteType || 'B'] || 1.35;
  const outerGsm = Number(specs.outerTestGsm) || 0;
  const fluteGsm = Number(specs.fluteGsm) || 0;
  const innerGsm = Number(specs.innerLinerGsm) || 0;
  const starchKgPerTon = specs.starchKgPerTon !== undefined ? (Number(specs.starchKgPerTon) || 0) : 20;
  const glueKgPerTon = specs.hasLaminator
    ? (specs.glueKgPerTon !== undefined ? (Number(specs.glueKgPerTon) || 0) : 200)
    : 0;

  const outerTestKg = totalAreaM2 > 0 && specs.showOuterTest !== false ? r2((totalAreaM2 * outerGsm) / 1000) : 0;
  const fluteKg = totalAreaM2 > 0 ? r2((totalAreaM2 * fluteGsm * takeUp) / 1000) : 0;
  const innerLinerKg = totalAreaM2 > 0 ? r2((totalAreaM2 * innerGsm) / 1000) : 0;
  // Single Facer basis: Flute + Inner/Back Liner (changes whenever Flute or Inner GSM changes)
  const singleFacerBaseKg = fluteKg + innerLinerKg;
  const starchKg = singleFacerBaseKg > 0 ? r2(singleFacerBaseKg * (starchKgPerTon / 1000)) : 0;
  const laminatorGlueKg = singleFacerBaseKg > 0 && specs.hasLaminator
    ? r2(singleFacerBaseKg * (glueKgPerTon / 1000))
    : 0;

  return {
    ...specs,
    sheetsRequired,
    outerTestKg,
    fluteKg,
    innerLinerKg,
    starchKg,
    laminatorGlueKg,
    totalStaples,
    totalBundles,
  };
}

/**
 * Generates an A4 Supervisor Job Sheet HTML WITHOUT any financial prices or costs.
 * Designed for direct Print / PDF / PNG / JPEG export via `openReportExportWindow`.
 */
export function buildSupervisorJobSheetHtml(order: ProductionOrder, companyInfo?: Partial<CompanyInfo>): string {
  const s = order.orderSpecs || {};
  const compName = companyInfo?.name || 'MediaHive ERP';
  const compLogo = companyInfo?.logo || '';
  const compAddress = companyInfo?.address || '';
  const compPhone = companyInfo?.phone || '';

  const cartonTitle = s.cartonName || order.outputProductName || order.name;
  const dimsText = (s.lengthCm || s.widthCm || s.heightCm)
    ? `${s.lengthCm || 0} × ${s.widthCm || 0} × ${s.heightCm || 0} سم`
    : 'غير محدد';
  const blankText = (s.blankLengthCm || s.blankWidthCm)
    ? `${s.blankLengthCm || 0} × ${s.blankWidthCm || 0} سم`
    : 'غير محدد';
  const sheetText = (s.corrugatorSheetLengthCm || s.corrugatorSheetWidthCm)
    ? `${s.corrugatorSheetLengthCm || 0} × ${s.corrugatorSheetWidthCm || 0} سم`
    : 'غير محدد';

  const finishingLabel =
    s.finishingMethod === 'glue' ? 'لصق غراء' :
    s.finishingMethod === 'both' ? 'تدبيس + لصق' : 'تدبيس (دبوس)';

  return `
    <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>كارت تشغيل مشرف الإنتاج - ${order.code}</title>
        <style>
          body { font-family: 'Cairo', 'Tajawal', Tahoma, Arial, sans-serif; direction: rtl; color: #0f172a; }
          .sheet-header {
            display: flex; justify-content: space-between; align-items: center;
            border-bottom: 3px solid #047857; padding-bottom: 12px; margin-bottom: 14px;
          }
          .sheet-header img { max-height: 58px; object-fit: contain; }
          .sheet-title { text-align: center; }
          .sheet-title h1 { margin: 0; font-size: 20px; font-weight: 800; color: #064e3b; }
          .sheet-title p { margin: 2px 0 0; font-size: 11px; color: #475569; font-weight: 700; }
          .code-box { text-align: left; }
          .code-badge {
            display: inline-block; background: #ecfdf5; border: 1.5px solid #059669;
            color: #065f46; padding: 4px 10px; border-radius: 8px; font-family: monospace; font-weight: 800; font-size: 14px;
          }
          .info-grid {
            display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;
            background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; margin-bottom: 14px;
            font-size: 12px;
          }
          .info-item span.lbl { color: #64748b; font-weight: 700; display: block; font-size: 10.5px; }
          .info-item span.val { color: #0f172a; font-weight: 800; font-size: 12.5px; }
          .qty-highlight { color: #1d4ed8 !important; font-size: 15px !important; }
          .stage-card {
            border: 1.5px solid #cbd5e1; border-radius: 10px; overflow: hidden; margin-bottom: 12px;
            page-break-inside: avoid;
          }
          .stage-head {
            background: #0f172a; color: #ffffff; padding: 7px 12px; font-size: 12.5px; font-weight: 800;
            display: flex; justify-content: space-between; align-items: center;
          }
          .stage-head.corrugator { background: #065f46; }
          .stage-head.laminator { background: #1e40af; }
          .stage-head.finishing { background: #7c2d12; }
          .stage-body { padding: 10px 12px; background: #ffffff; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: right; }
          th { background: #f1f5f9; color: #1e293b; font-weight: 800; }
          .num { font-weight: 800; color: #065f46; text-align: center; }
          .check-col { width: 85px; text-align: center; color: #94a3b8; font-family: monospace; }
          .notes-box {
            background: #fffbeb; border: 1.5px solid #f59e0b; border-radius: 8px; padding: 9px 12px;
            font-size: 11.5px; margin-bottom: 14px;
          }
          .sigs {
            display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px;
            margin-top: 20px; padding-top: 12px; border-top: 1.5px dashed #cbd5e1; text-align: center; font-size: 11px;
          }
          .sig-line { margin-top: 28px; border-top: 1px dashed #64748b; padding-top: 3px; color: #64748b; }
          .footer-line { margin-top: 14px; text-align: center; font-size: 10px; color: #64748b; }
        </style>
      </head>
      <body>
        <div class="sheet-header">
          <div>${compLogo ? `<img src="${compLogo}" alt="Logo">` : `<strong style="font-size:16px;color:#064e3b;">${compName}</strong>`}</div>
          <div class="sheet-title">
            <h1>كارت تشغيل أمر إنتاج (نسخة مشرف الإنتاج)</h1>
            <p>مواصفات الكرتونة ومراحل التصنيع والخامات المطلوبة (بدون أسعار)</p>
          </div>
          <div class="code-box">
            <div class="code-badge">${order.code}</div>
            <div style="font-size:10.5px;color:#475569;margin-top:3px;">تاريخ الأمر: ${order.date}</div>
          </div>
        </div>

        <div class="info-grid">
          <div class="info-item"><span class="lbl">اسم الكرتونة / الصنف</span><span class="val">${cartonTitle}</span></div>
          <div class="info-item"><span class="lbl">الكمية المطلوبة للإنتاج</span><span class="val qty-highlight">${(Number(order.plannedQuantity) || 0).toLocaleString('en-US')} كرتونة</span></div>
          <div class="info-item"><span class="lbl">الشركة / المنتج التابع له</span><span class="val">${order.outputProductName || compName}</span></div>
          <div class="info-item"><span class="lbl">نوع العلبة والطبقات</span><span class="val">${s.boxType || 'كرتونة عادية'} (${s.layersCount || 3} طبقات - فلوت ${s.fluteType || 'B'})</span></div>
          <div class="info-item"><span class="lbl">مقاس الكرتونة (طول × عرض × ارتفاع)</span><span class="val">${dimsText}</span></div>
          <div class="info-item"><span class="lbl">تاريخ التسليم المستهدف</span><span class="val">${order.toDate || order.fromDate || '—'}</span></div>
        </div>

        ${(s.isMultiPart && s.parts && s.parts.length > 0) ? s.parts.map((pt, pIdx) => {
          const ptBlank = (pt.blankLengthCm || pt.blankWidthCm) ? `${pt.blankLengthCm || 0} × ${pt.blankWidthCm || 0} سم` : 'غير محدد';
          const ptSheet = (pt.corrugatorSheetLengthCm || pt.corrugatorSheetWidthCm) ? `${pt.corrugatorSheetLengthCm || 0} × ${pt.corrugatorSheetWidthCm || 0} سم` : 'غير محدد';
          return `
        <div class="stage-card">
          <div class="stage-head corrugator">
            <span>🧩 جزء (${pIdx + 1}): ${pt.partName} (${pt.layersCount || 3} طبقات - فلوت ${pt.fluteType || 'B'})</span>
            <span style="display:flex;align-items:center;gap:8px;">
              <span>مساحة العمل: <strong>${ptBlank}</strong></span>
              <span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:5px;font-weight:900;font-size:14px;">شيت الكوروجيتور: ${ptSheet}</span>
            </span>
          </div>
          <div class="stage-body">
            <table>
              <thead>
                <tr>
                  <th>البند / الخامة</th>
                  <th>المواصفة / الجراماج</th>
                  <th style="text-align:center;">الكمية المطلوبة للجزء</th>
                  <th class="check-col">تم التنفيذ [✓]</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>الشيتات المطلوبة</strong></td>
                  <td>مقاس الشيت: <strong style="font-size:14px;font-weight:900;color:#0f172a;background:#fef9c3;padding:1px 6px;border-radius:4px;">${ptSheet}</strong> • علب بالشيت: ${pt.upsLabel || pt.upsPerSheet || 1} • هالك: ${pt.wastePercent ?? 3}%</td>
                  <td class="num">${(Number(pt.sheetsRequired) || 0).toLocaleString('en-US')} شيت</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>
                ${pt.showOuterTest !== false ? `
                <tr>
                  <td><strong>الطبقة الخارجية (تيست)</strong></td>
                  <td>${pt.outerTestMaterial || 'تيست لاينر'} (${pt.outerTestFinish === 'printed' ? 'مطبوعة' : 'سادة'}) — ${pt.outerTestGsm || 0} جم/م²</td>
                  <td class="num">${(Number(pt.outerTestKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>` : ''}
                <tr>
                  <td><strong>الطبقة المضلعة (فلوت ${pt.fluteType || 'B'})</strong></td>
                  <td>${pt.fluteMaterial || 'ورق فلوت'} — ${pt.fluteGsm || 0} جم/م² (معامل ${pt.fluteTakeUpFactor || 1.35})</td>
                  <td class="num">${(Number(pt.fluteKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>
                ${(pt.innerLinerGsm || 0) > 0 ? `
                <tr>
                  <td><strong>البطانة الداخلية (الظهر)</strong></td>
                  <td>${pt.innerLinerMaterial || 'كرافت / رمادي'} — ${pt.innerLinerGsm || 0} جم/م²</td>
                  <td class="num">${(Number(pt.innerLinerKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>` : ''}
                <tr>
                  <td><strong>خلطة النشا</strong></td>
                  <td>ثابت: ${pt.starchKgPerTon ?? 20} كجم/طن (فلوت + ظهر)</td>
                  <td class="num">${(Number(pt.starchKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>
                ${pt.hasLaminator ? `
                <tr>
                  <td><strong>غراء الدمج / اللامينيتور</strong></td>
                  <td>ثابت: ${pt.glueKgPerTon ?? 200} كجم/طن (فلوت + ظهر)</td>
                  <td class="num">${(Number(pt.laminatorGlueKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>` : ''}
              </tbody>
            </table>
            ${(pt.dieCutProductSize || pt.dieCutFormArea || pt.dieCutFormCode || pt.dieCutPiecesPerForm) ? `
            <div style="margin-top:6px;padding:6px 10px;background:#fff1f2;border:1px solid #fecdd3;border-radius:6px;display:flex;flex-wrap:wrap;gap:14px;font-size:12.5px;">
              <div><span style="color:#475569;font-weight:700;">مقاس التكسير:</span> <strong>${pt.dieCutProductSize || '—'}</strong></div>
              <div><span style="color:#475569;font-weight:700;">مساحة الفورمة:</span> <strong>${pt.dieCutFormArea || '—'}</strong></div>
              <div><span style="color:#475569;font-weight:700;">رقم الفورمة:</span> <strong>${pt.dieCutFormCode || '—'}</strong></div>
              <div><span style="color:#475569;font-weight:700;">القطع بالفورمة:</span> <strong>${pt.dieCutPiecesPerForm || '—'}</strong></div>
            </div>` : ''}
          </div>
        </div>`;
        }).join('') : `
        <!-- Stage 1: Corrugator -->
        <div class="stage-card">
          <div class="stage-head corrugator">
            <span>1️⃣ مرحلة خط الكوروجيتور وإنتاج الشيت</span>
            <span style="display:flex;align-items:center;gap:8px;">
              <span>مساحة العمل: <strong>${blankText}</strong></span>
              <span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:5px;font-weight:900;font-size:14px;">شيت الكوروجيتور: ${sheetText}</span>
            </span>
          </div>
          <div class="stage-body">
            <table>
              <thead>
                <tr>
                  <th>البند / الخامة</th>
                  <th>المواصفة / الجراماج</th>
                  <th style="text-align:center;">الكمية المطلوبة للأوردر</th>
                  <th class="check-col">تم التنفيذ [✓]</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>الشيتات المطلوبة من الكوروجيتور</strong></td>
                  <td>مقاس الشيت: <strong style="font-size:14px;font-weight:900;color:#0f172a;background:#fef9c3;padding:1px 6px;border-radius:4px;">${sheetText}</strong> • علب بالشيت: ${s.upsLabel || s.upsPerSheet || 1} • هالك: ${s.wastePercent ?? 3}%</td>
                  <td class="num">${(Number(s.sheetsRequired) || 0).toLocaleString('en-US')} شيت</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>
                ${s.showOuterTest !== false ? `
                <tr>
                  <td><strong>الطبقة الخارجية (تيست Test)</strong></td>
                  <td>${s.outerTestMaterial || 'تيست لاينر'} (${s.outerTestFinish === 'printed' ? 'مطبوعة' : 'سادة'}) — ${s.outerTestGsm || 0} جم/م²</td>
                  <td class="num">${(Number(s.outerTestKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>` : ''}
                <tr>
                  <td><strong>الطبقة المضلعة (فلوت Fluting)</strong></td>
                  <td>${s.fluteMaterial || 'فلوت'} — ${s.fluteGsm || 0} جم/م² (معامل تموج: ${s.fluteTakeUpFactor || 1.35})</td>
                  <td class="num">${(Number(s.fluteKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>
                ${(Number(s.innerLinerGsm) || 0) > 0 ? `
                <tr>
                  <td><strong>البطانة الداخلية (Liner)</strong></td>
                  <td>${s.innerLinerMaterial || 'بطانة'} — ${s.innerLinerGsm || 0} جم/م²</td>
                  <td class="num">${(Number(s.innerLinerKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>` : ''}
                <tr>
                  <td><strong>خلطة النشا (غراء الكوروجيتور)</strong></td>
                  <td>ثابت: ${s.starchKgPerTon ?? 20} كجم/طن (فلوت + ظهر)</td>
                  <td class="num">${(Number(s.starchKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        ${s.hasLaminator ? `
        <!-- Stage 2: Laminator -->
        <div class="stage-card">
          <div class="stage-head laminator">
            <span>2️⃣ مرحلة الدمج واللامينيتور (تبطين الأوفست)</span>
            <span>مطلوب للتشغيل</span>
          </div>
          <div class="stage-body">
            <table>
              <tbody>
                <tr>
                  <td><strong>غراء الدمج / اللامينيتور</strong></td>
                  <td>ثابت: ${s.glueKgPerTon ?? 200} كجم/طن (فلوت + ظهر)</td>
                  <td class="num">${(Number(s.laminatorGlueKg) || 0).toLocaleString('en-US')} كجم</td>
                  <td class="check-col">[ &nbsp; &nbsp; ]</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>` : ''}
        `}

        <!-- Stage 3: Die-Cutting & Finishing & Bundling -->
        <div class="stage-card">
          <div class="stage-head finishing">
            <span>${s.hasLaminator ? '3️⃣' : '2️⃣'} مرحلة التكسير والتقفيل والتحزيم</span>
            <span style="font-size:13.5px;font-weight:900;">مساحة العمل: ${blankText}</span>
          </div>
          <div class="stage-body" style="padding:8px 10px;">
            ${(s.dieCutProductSize || s.dieCutFormArea || s.dieCutFormCode || s.dieCutPiecesPerForm || s.dieCutFormPreviewDataUrl) ? `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:7px 10px; margin-bottom:7px; background:#fff1f2; border:1px solid #fecdd3; border-radius:6px;">
              <div style="flex:1; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px 14px; font-size:13.5px; line-height:1.45;">
                <div><span style="color:#475569;font-weight:700;">مقاس المنتج (التكسير):</span> <strong style="font-size:14.5px;font-weight:900;color:#0f172a;">${s.dieCutProductSize || '—'}</strong></div>
                <div><span style="color:#475569;font-weight:700;">مساحة الفورمة:</span> <strong style="font-size:14.5px;font-weight:900;color:#0f172a;">${s.dieCutFormArea || '—'}</strong></div>
                <div><span style="color:#475569;font-weight:700;">رقم الفورمة:</span> <strong style="font-size:14.5px;font-weight:900;color:#0f172a;">${s.dieCutFormCode || '—'}</strong></div>
                <div><span style="color:#475569;font-weight:700;">عدد القطع في الفورمة:</span> <strong style="font-size:14.5px;font-weight:900;color:#0f172a;">${s.dieCutPiecesPerForm && String(s.dieCutPiecesPerForm).trim() ? (/^\d+$/.test(String(s.dieCutPiecesPerForm).trim()) ? `${s.dieCutPiecesPerForm} قطعة` : s.dieCutPiecesPerForm) : '—'}</strong></div>
                ${s.dieCutFormFileName ? `<div style="grid-column:1 / -1;font-size:12px;"><span style="color:#475569;font-weight:700;">ملف الفورمة:</span> <span style="font-weight:800;color:#0f172a;">${s.dieCutFormFileName}</span></div>` : ''}
              </div>
              ${s.dieCutFormPreviewDataUrl ? `
              <div style="flex-shrink:0; text-align:center; background:#ffffff; border:1px solid #cbd5e1; border-radius:6px; padding:3px;">
                <img src="${s.dieCutFormPreviewDataUrl}" alt="شكل الفورمة" style="max-width:165px; max-height:110px; object-fit:contain; display:block;" />
                <div style="font-size:9.5px; color:#334155; margin-top:2px; font-weight:800;">مراجعة شكل الفورمة</div>
              </div>` : ''}
            </div>` : ''}
            <table style="font-size:13px;">
              <thead>
                <tr>
                  <th style="padding:5px 8px;">البيان</th>
                  <th style="padding:5px 8px;">المعدل لكل كرتونة / ربطة</th>
                  <th style="padding:5px 8px;text-align:center;">الإجمالي المطلوب للأوردر</th>
                  <th class="check-col" style="padding:5px 8px;">تم التنفيذ [✓]</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="padding:5px 8px;"><strong style="font-size:13.5px;">التقفيل (${finishingLabel})</strong></td>
                  <td style="padding:5px 8px;font-weight:700;">${s.finishingMethod === 'glue' ? 'تقفيل بالغراء' : `${s.staplesPerCarton || 0} دبوس / كرتونة`}</td>
                  <td class="num" style="padding:5px 8px;font-size:14.5px;font-weight:900;">${s.finishingMethod === 'glue' ? 'حسب التشغيل' : `${(Number(s.totalStaples) || 0).toLocaleString('en-US')} دبوس`}</td>
                  <td class="check-col" style="padding:5px 8px;">[ &nbsp; &nbsp; ]</td>
                </tr>
                <tr>
                  <td style="padding:5px 8px;"><strong style="font-size:13.5px;">التحزيم والربطات</strong></td>
                  <td style="padding:5px 8px;font-weight:700;">${s.cartonsPerBundle || 0} كرتونة / ربطة</td>
                  <td class="num" style="padding:5px 8px;font-size:14.5px;font-weight:900;">${(Number(s.totalBundles) || 0).toLocaleString('en-US')} ربطة</td>
                  <td class="check-col" style="padding:5px 8px;">[ &nbsp; &nbsp; ]</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        ${(order.bomItems || []).length > 0 ? `
        <div class="stage-card">
          <div class="stage-head">
            <span>📦 إذن صرف المخزن (الخامات المسجلة بالأمر - بدون أسعار)</span>
            <span>${(order.bomItems || []).length} بند</span>
          </div>
          <div class="stage-body">
            <table>
              <thead>
                <tr>
                  <th style="width:35px;text-align:center;">#</th>
                  <th>اسم الخامة</th>
                  <th style="text-align:center;">الكمية المطلوبة</th>
                  <th style="text-align:center;">الوحدة</th>
                  <th style="text-align:center;width:130px;">الكمية المصروفة فعلياً</th>
                  <th class="check-col">تم الصرف [✓]</th>
                </tr>
              </thead>
              <tbody>
                ${(order.bomItems || []).map((item, idx) => `
                  <tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td><strong>${item.productName}</strong></td>
                    <td class="num">${(Math.round(((Number(item.quantity) || 0) + Number.EPSILON) * 1000) / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 })}</td>
                    <td style="text-align:center;">${item.unit}</td>
                    <td style="text-align:center;color:#94a3b8;font-family:monospace;">[ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ]</td>
                    <td class="check-col">[ &nbsp; &nbsp; ]</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>` : ''}

        ${(s.supervisorNotes || order.notes) ? `
        <div class="notes-box">
          <strong>⚠️ تعليمات فنية لمشرف الإنتاج:</strong><br>
          ${[s.supervisorNotes, order.notes].filter(Boolean).join(' — ')}
        </div>` : ''}

        <div class="sigs">
          <div><div>مسؤول التخطيط</div><div class="sig-line">التوقيع</div></div>
          <div><div>مشرف الكوروجيتور</div><div class="sig-line">التوقيع</div></div>
          <div><div>مشرف التقفيل والتحزيم</div><div class="sig-line">التوقيع</div></div>
          <div><div>مراقب الجودة</div><div class="sig-line">التوقيع</div></div>
        </div>

        <div class="footer-line">${compName}${compAddress ? ' — ' + compAddress : ''}${compPhone ? ' — هاتف: ' + compPhone : ''}</div>
      </body>
    </html>
  `;
}
