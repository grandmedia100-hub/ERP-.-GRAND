import type {
  BillOfMaterials,
  CompanyInfo,
  Product,
  ProductionPlan,
  ProductionPlanItem,
} from '../types.ts';

export const REEL_WIDTH_PRESETS = [45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105];

export const MACHINE_PRESETS = [
  'خط الكوروجيتور',
  'ماكينة التكسير (الفورمة)',
  'ماكينة الطباعة',
  'ماكينة اللامينيتور / الدمج',
  'ماكينة التقفيل / التدبيس',
];

const PLAN_MAT_ABBR_STORAGE_KEY = 'mediahive_plan_material_abbrs_v1';

export const DEFAULT_MATERIAL_ABBR_PRESETS = [
  'ت 125 • ف ف 112 • ر 125',
  'ت 150 • ف ف 112 • ر 125',
  'ت 150 • ف ع 115 • ك 125',
  'ت 150 • ف ف 112 • ك 150',
  'د 250 • ف ف 112 • ت 150',
  'ك 150 • ف ف 112 • ك 125',
];

export function loadSavedMaterialAbbrs(): string[] {
  try {
    const raw = localStorage.getItem(PLAN_MAT_ABBR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from(new Set([...parsed.filter((x: any) => typeof x === 'string' && x.trim()), ...DEFAULT_MATERIAL_ABBR_PRESETS]));
      }
    }
  } catch {}
  return [...DEFAULT_MATERIAL_ABBR_PRESETS];
}

export function saveCustomMaterialAbbr(abbr: string): string[] {
  const clean = (abbr || '').trim();
  const current = loadSavedMaterialAbbrs();
  if (!clean) return current;
  const next = Array.from(new Set([clean, ...current]));
  try {
    localStorage.setItem(PLAN_MAT_ABBR_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/**
 * Converts a paper product name and GSM into a concise Arabic abbreviation
 * (without weight in kg), e.g.: "تيست لاينر 125" -> "ت 125", "فلوت فاخر 112" -> "ف ف 112".
 */
export function abbreviatePaperLayer(name: string, gsm?: number): string {
  const n = (name || '').toLowerCase();
  let abbr = '';

  if (n.includes('فلوت فاخر') || n.includes('فاخر')) {
    abbr = 'ف ف';
  } else if (n.includes('فلوت عادي')) {
    abbr = 'ف ع';
  } else if (n.includes('فلوت') || n.includes('flut')) {
    abbr = 'ف';
  } else if (n.includes('تيست') || n.includes('test')) {
    abbr = 'ت';
  } else if (n.includes('كرافت') || n.includes('kraft')) {
    abbr = 'ك';
  } else if (n.includes('دوبلكس') || n.includes('duplex')) {
    abbr = 'د';
  } else if (n.includes('رمادي') || n.includes('ظهر') || n.includes('grey') || n.includes('back')) {
    abbr = 'ر';
  } else if (n.includes('أبيض') || n.includes('ابيض') || n.includes('white')) {
    abbr = 'أ';
  } else {
    abbr = (name || '').trim().split(/\s+/).slice(0, 2).join(' ');
  }

  const g = Number(gsm) || 0;
  if (g > 0 && !abbr.includes(String(g))) {
    return `${abbr} ${g}`;
  }
  // Extract GSM from product name if not passed separately
  if (g <= 0) {
    const match = (name || '').match(/\b(\d{2,3})\b/);
    if (match && !abbr.includes(match[1])) {
      return `${abbr} ${match[1]}`;
    }
  }
  return abbr;
}

export function getPlanItemMaterialsSummary(
  item: ProductionPlanItem,
  bom: BillOfMaterials | undefined,
  products: Product[]
): string {
  if (item.materialsSummary && item.materialsSummary.trim()) {
    return item.materialsSummary.trim();
  }
  const ts = bom?.technicalSpecs;
  if (ts) {
    const parts: string[] = [];
    const addLayer = (prodId?: string, fallbackLabel?: string, gsm?: number) => {
      if (!gsm && !prodId) return;
      const prod = prodId ? products.find((p) => p.id === prodId) : undefined;
      const label = abbreviatePaperLayer(prod?.name || fallbackLabel || '', gsm);
      if (label) parts.push(label);
    };
    if (ts.showOuterTest !== false) {
      addLayer(ts.outerTestProductId, 'تيست', ts.outerTestGsm);
    }
    addLayer(ts.flute1ProductId, 'فلوت', ts.flute1Gsm);
    if (ts.layersCount === 5) {
      addLayer(ts.middleLinerProductId, 'كرافت', ts.middleLinerGsm);
      addLayer(ts.flute2ProductId, 'فلوت', ts.flute2Gsm);
    }
    addLayer(ts.backLinerProductId, 'رمادي', ts.backLinerGsm);
    if (parts.length > 0) return parts.join(' • ');
  }

  if (bom?.items?.length) {
    const paperParts = bom.items
      .filter((bi) => {
        const nm = (bi.productName || '').toLowerCase();
        return !nm.includes('نشا') && !nm.includes('غراء') && !nm.includes('دبوس') && !nm.includes('سلك');
      })
      .map((bi) => abbreviatePaperLayer(bi.productName));
    if (paperParts.length > 0) return paperParts.join(' • ');
  }

  return '—';
}

export interface EnrichedPlanScheduleRow {
  item: ProductionPlanItem;
  index: number;
  bom?: BillOfMaterials;
  reelWidthCm: number;
  sheetLengthCm: number;
  fluteType: string;
  sheetsCount: number;
  materialsSummary: string;
}

export interface ReelWidthGroup {
  reelWidthCm: number;
  label: string;
  totalQty: number;
  totalSheets: number;
  rows: EnrichedPlanScheduleRow[];
}

export function groupPlanItemsByReelWidth(
  items: ProductionPlanItem[],
  billsOfMaterials: BillOfMaterials[],
  products: Product[]
): ReelWidthGroup[] {
  const map = new Map<number, EnrichedPlanScheduleRow[]>();

  items.forEach((item, index) => {
    const bom =
      billsOfMaterials.find((b) => b.id === item.bomId) ||
      billsOfMaterials.find((b) => b.outputProductId === item.productId);
    const ts = bom?.technicalSpecs;

    const reelWidthCm = Number(item.reelWidthCm) || Number(ts?.sheetWidthCm) || 0;
    const sheetLengthCm = Number(item.sheetLengthCm) || Number(ts?.sheetLengthCm) || 0;
    const fluteType = item.fluteType || ts?.fluteType || '—';

    const ups = Math.max(1, Number(ts?.upsPerSheet) || 1);
    const waste = Math.max(0, Number(ts?.wastePercent) || 0);
    const sheetsCount =
      Number(item.sheetsCount) ||
      (item.quantity > 0 ? Math.ceil((item.quantity / ups) * (1 + waste / 100)) : 0);

    const materialsSummary = getPlanItemMaterialsSummary(item, bom, products);

    const row: EnrichedPlanScheduleRow = {
      item,
      index,
      bom,
      reelWidthCm,
      sheetLengthCm,
      fluteType,
      sheetsCount,
      materialsSummary,
    };

    const existing = map.get(reelWidthCm) || [];
    existing.push(row);
    map.set(reelWidthCm, existing);
  });

  // Sort ascending by reel width, putting 0 (unspecified) at the end
  const sortedWidths = Array.from(map.keys()).sort((a, b) => {
    if (a === 0) return 1;
    if (b === 0) return -1;
    return a - b;
  });

  return sortedWidths.map((w) => {
    const rows = map.get(w) || [];
    return {
      reelWidthCm: w,
      label: w > 0 ? `بكرة عرض: ${w} سم` : 'عرض البكرة غير محدد',
      totalQty: rows.reduce((s, r) => s + (Number(r.item.quantity) || 0), 0),
      totalSheets: rows.reduce((s, r) => s + (Number(r.sheetsCount) || 0), 0),
      rows,
    };
  });
}

export function buildPlanReelScheduleHtml(
  plan: ProductionPlan,
  billsOfMaterials: BillOfMaterials[],
  products: Product[],
  companyInfo?: Partial<CompanyInfo>
): string {
  const groups = groupPlanItemsByReelWidth(plan.items || [], billsOfMaterials, products);
  const compName = companyInfo?.name || 'MediaHive ERP';

  return `
    <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>جدول التشغيل حسب عرض البكرة - ${plan.code}</title>
        <style>
          body { font-family: 'Cairo', 'Tajawal', Tahoma, Arial, sans-serif; direction: rtl; color: #0f172a; }
          .head { display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #6b21a8; padding-bottom:10px; margin-bottom:14px; }
          .head h1 { margin:0; font-size:19px; color:#581c87; font-weight:900; }
          .head p { margin:3px 0 0; font-size:11.5px; color:#475569; font-weight:700; }
          .badge { background:#f3e8ff; border:1.5px solid #9333ea; color:#6b21a8; padding:4px 10px; border-radius:8px; font-family:monospace; font-weight:800; font-size:13px; }
          .meta { display:flex; flex-wrap:wrap; gap:16px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:8px 12px; margin-bottom:14px; font-size:12px; }
          .group-box { border:1.5px solid #cbd5e1; border-radius:10px; overflow:hidden; margin-bottom:14px; page-break-inside:avoid; }
          .group-head { background:#581c87; color:#ffffff; padding:7px 12px; display:flex; justify-content:space-between; align-items:center; font-size:13px; font-weight:800; }
          table { width:100%; border-collapse:collapse; font-size:12px; }
          th, td { border:1px solid #cbd5e1; padding:6px 8px; text-align:right; }
          th { background:#f1f5f9; color:#1e293b; font-weight:800; text-align:center; }
          td.c { text-align:center; font-weight:800; }
          .reel-pill { background:#fef3c7; color:#92400e; padding:2px 7px; border-radius:5px; font-weight:900; }
          .mat-pill { font-weight:800; color:#0f172a; }
        </style>
      </head>
      <body>
        <div class="head">
          <div><strong>${compName}</strong></div>
          <div style="text-align:center;">
            <h1>جدول خطة التشغيل والإنتاج (مقسّم حسب عرض البكرة)</h1>
            <p>${plan.name}</p>
          </div>
          <div style="text-align:left;">
            <div class="badge">${plan.code}</div>
            <div style="font-size:10.5px;color:#475569;margin-top:3px;">من ${plan.fromDate || plan.date} إلى ${plan.toDate || '—'}</div>
          </div>
        </div>

        <div class="meta">
          <div><span style="color:#64748b;">إجمالي المجموعات (عروض البكر):</span> <strong>${groups.length}</strong></div>
          <div><span style="color:#64748b;">إجمالي الأوردرات:</span> <strong>${(plan.items || []).length}</strong></div>
          ${plan.description ? `<div><span style="color:#64748b;">ملاحظات:</span> <strong>${plan.description}</strong></div>` : ''}
        </div>

        ${groups.map((g) => `
          <div class="group-box">
            <div class="group-head">
              <span>🎞️ ${g.label}</span>
              <span>عدد الأوردرات: ${g.rows.length} | إجمالي الكمية: ${g.totalQty.toLocaleString('en-US')} | إجمالي الشيتات: ${g.totalSheets.toLocaleString('en-US')}</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th style="width:32px;">#</th>
                  <th style="text-align:right;">المنتج / الأوردر</th>
                  <th>الكمية المطلوبة</th>
                  <th>عرض البكرة</th>
                  <th>طول الشيت</th>
                  <th>سنة التضليع</th>
                  <th style="text-align:right;">اختصار الخامات المستخدمة</th>
                  <th>إجمالي الشيت</th>
                </tr>
              </thead>
              <tbody>
                ${g.rows.map((r, i) => `
                  <tr>
                    <td class="c" style="color:#64748b;">${i + 1}</td>
                    <td><strong>${r.item.productName}</strong></td>
                    <td class="c" style="color:#1d4ed8;">${(Number(r.item.quantity) || 0).toLocaleString('en-US')}</td>
                    <td class="c"><span class="reel-pill">${r.reelWidthCm > 0 ? `${r.reelWidthCm} سم` : '—'}</span></td>
                    <td class="c">${r.sheetLengthCm > 0 ? `${r.sheetLengthCm} سم` : '—'}</td>
                    <td class="c">${r.fluteType}</td>
                    <td class="mat-pill">${r.materialsSummary}</td>
                    <td class="c" style="color:#065f46;">${(Number(r.sheetsCount) || 0).toLocaleString('en-US')} شيت</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `).join('')}
      </body>
    </html>
  `;
}

export function groupPlanItemsByMachine(
  items: ProductionPlanItem[],
  billsOfMaterials: BillOfMaterials[],
  products: Product[]
): Array<{ machineName: string; totalQty: number; totalSheets: number; rows: EnrichedPlanScheduleRow[] }> {
  const allGroups = groupPlanItemsByReelWidth(items, billsOfMaterials, products);
  const allRows = allGroups.flatMap((g) => g.rows).sort((a, b) => a.index - b.index);
  const map = new Map<string, EnrichedPlanScheduleRow[]>();

  allRows.forEach((r) => {
    const mName = (r.item.machineName || '').trim() || 'عام (بدون تحديد ماكينة)';
    const arr = map.get(mName) || [];
    arr.push(r);
    map.set(mName, arr);
  });

  return Array.from(map.entries()).map(([machineName, rows]) => ({
    machineName,
    totalQty: rows.reduce((s, r) => s + (Number(r.item.quantity) || 0), 0),
    totalSheets: rows.reduce((s, r) => s + (Number(r.sheetsCount) || 0), 0),
    rows,
  }));
}

export function buildPlanMachineScheduleHtml(
  plan: ProductionPlan,
  billsOfMaterials: BillOfMaterials[],
  products: Product[],
  companyInfo?: Partial<CompanyInfo>,
  onlyMachine?: string
): string {
  let groups = groupPlanItemsByMachine(plan.items || [], billsOfMaterials, products);
  if (onlyMachine) {
    groups = groups.filter((g) => g.machineName === onlyMachine);
  }
  const compName = companyInfo?.name || 'MediaHive ERP';

  return `
    <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>كشف تشغيل الماكينات - ${plan.code}</title>
        <style>
          body { font-family: 'Cairo', 'Tajawal', Tahoma, Arial, sans-serif; direction: rtl; color: #0f172a; }
          .machine-page { page-break-after: always; margin-bottom: 24px; }
          .machine-page:last-child { page-break-after: auto; }
          .head { display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #0f766e; padding-bottom:10px; margin-bottom:12px; }
          .head h1 { margin:0; font-size:19px; color:#115e59; font-weight:900; }
          .head p { margin:3px 0 0; font-size:12px; color:#475569; font-weight:700; }
          .badge { background:#ccfbf1; border:1.5px solid #0d9488; color:#115e59; padding:4px 10px; border-radius:8px; font-weight:900; font-size:13px; }
          table { width:100%; border-collapse:collapse; font-size:12.5px; }
          th, td { border:1px solid #cbd5e1; padding:7px 8px; text-align:right; }
          th { background:#f1f5f9; color:#1e293b; font-weight:800; text-align:center; }
          td.c { text-align:center; font-weight:800; }
          .reel-pill { background:#fef3c7; color:#92400e; padding:2px 7px; border-radius:5px; font-weight:900; }
          .sigs { display:flex; justify-content:space-between; margin-top:24px; padding-top:10px; border-top:1px dashed #cbd5e1; font-size:12px; font-weight:700; color:#475569; }
        </style>
      </head>
      <body>
        ${groups.map((g) => `
          <div class="machine-page">
            <div class="head">
              <div><strong>${compName}</strong></div>
              <div style="text-align:center;">
                <h1>كشف تشغيل يومي — ${g.machineName}</h1>
                <p>${plan.name} | التاريخ: ${plan.fromDate || plan.date}${plan.toDate ? ` إلى ${plan.toDate}` : ''}</p>
              </div>
              <div style="text-align:left;">
                <div class="badge">${plan.code}</div>
                <div style="font-size:11px;color:#475569;margin-top:3px;">عدد الأوردرات: ${g.rows.length}</div>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width:32px;">#</th>
                  <th style="text-align:right;">المنتج / الأوردر</th>
                  <th>الكمية المطلوبة</th>
                  <th>عرض البكرة</th>
                  <th>طول الشيت</th>
                  <th>التضليع</th>
                  <th style="text-align:right;">اختصار الخامات</th>
                  <th>إجمالي الشيت</th>
                  <th style="width:75px;">تم [✓]</th>
                </tr>
              </thead>
              <tbody>
                ${g.rows.map((r, i) => `
                  <tr>
                    <td class="c">${i + 1}</td>
                    <td><strong>${r.item.productName}</strong></td>
                    <td class="c" style="color:#1d4ed8;">${(Number(r.item.quantity) || 0).toLocaleString('en-US')}</td>
                    <td class="c"><span class="reel-pill">${r.reelWidthCm > 0 ? `${r.reelWidthCm} سم` : '—'}</span></td>
                    <td class="c">${r.sheetLengthCm > 0 ? `${r.sheetLengthCm} سم` : '—'}</td>
                    <td class="c">${r.fluteType}</td>
                    <td style="font-weight:800;">${r.materialsSummary}</td>
                    <td class="c" style="color:#065f46;">${(Number(r.sheetsCount) || 0).toLocaleString('en-US')}</td>
                    <td class="c" style="color:#94a3b8;">[ &nbsp; ]</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div class="sigs">
              <span>فني الماكينة المسؤول: ..............................</span>
              <span>مشرف الإنتاج: ..............................</span>
            </div>
          </div>
        `).join('')}
      </body>
    </html>
  `;
}
