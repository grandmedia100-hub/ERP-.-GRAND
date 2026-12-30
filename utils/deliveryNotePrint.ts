import type { DeliveryNote } from '../types.ts';
import { getActiveCompanyInfo } from './companyInfoHelper.ts';

const escapeHtml = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function buildDeliveryNoteHtml(note: DeliveryNote): string {
  const company = getActiveCompanyInfo();
  const totalBundles = (note.items || []).reduce((sum, it) => sum + (Number(it.bundlesCount) || 0), 0);
  const totalDelivered = (note.items || []).reduce((sum, it) => sum + (Number(it.deliveredQuantity) || 0), 0);

  const rowsHtml = (note.items || [])
    .map(
      (item, idx) => `
      <tr>
        <td style="text-align:center;font-weight:700;">${idx + 1}</td>
        <td>
          <div style="font-weight:700;color:#0f172a;">${escapeHtml(item.productName)}</div>
          ${item.productCode ? `<div style="font-size:11px;color:#64748b;">كود: ${escapeHtml(item.productCode)}</div>` : ''}
        </td>
        <td style="text-align:center;">${escapeHtml(item.sizeLabel || '—')}</td>
        <td style="text-align:center;font-weight:700;">${item.bundlesCount ? Number(item.bundlesCount).toLocaleString('en-US') : '—'}</td>
        <td style="text-align:center;">${item.unitsPerBundle ? Number(item.unitsPerBundle).toLocaleString('en-US') : '—'}</td>
        <td style="text-align:center;font-weight:800;font-size:14px;color:#065f46;">
          ${Number(item.deliveredQuantity || 0).toLocaleString('en-US')} ${escapeHtml(item.unit || 'عدد')}
        </td>
        <td>${escapeHtml(item.notes || '')}</td>
      </tr>`
    )
    .join('');

  return `
    <div dir="rtl" style="font-family:'Cairo','Segoe UI',Tahoma,sans-serif;color:#1e293b;padding:24px;max-width:840px;margin:0 auto;background:#fff;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f766e;padding-bottom:14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${company.logoUrl ? `<img src="${escapeHtml(company.logoUrl)}" alt="Logo" style="height:64px;width:auto;object-fit:contain;border-radius:8px;" />` : ''}
          <div>
            <h1 style="margin:0;font-size:20px;font-weight:800;color:#0f172a;">${escapeHtml(company.name || 'الشركة')}</h1>
            ${company.address ? `<div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(company.address)}</div>` : ''}
            ${company.phone ? `<div style="font-size:12px;color:#475569;">هاتف: ${escapeHtml(company.phone)}</div>` : ''}
          </div>
        </div>
        <div style="text-align:left;background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:10px 16px;">
          <div style="font-size:16px;font-weight:800;color:#0f766e;">إذن تسليم بضاعة (منتج جاهز)</div>
          <div style="font-size:13px;font-weight:700;color:#0f172a;margin-top:4px;">رقم الإذن: ${escapeHtml(note.code || note.id)}</div>
          <div style="font-size:12px;color:#475569;margin-top:2px;">التاريخ: ${escapeHtml(note.date)}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;">
          <div style="font-size:11px;color:#64748b;font-weight:700;">بيانات العميل والمستلم</div>
          <div style="font-size:14px;font-weight:800;color:#0f172a;margin-top:4px;">العميل: ${escapeHtml(note.customerName)}</div>
          ${note.companyName ? `<div style="font-size:12px;color:#334155;">الشركة: ${escapeHtml(note.companyName)}</div>` : ''}
          ${note.recipientName ? `<div style="font-size:12px;color:#334155;">اسم المستلم: ${escapeHtml(note.recipientName)}</div>` : ''}
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;">
          <div style="font-size:11px;color:#64748b;font-weight:700;">بيانات الشحن والمرجع</div>
          <div style="font-size:12px;color:#0f172a;margin-top:4px;">اسم السائق: <strong>${escapeHtml(note.driverName || '—')}</strong></div>
          <div style="font-size:12px;color:#0f172a;margin-top:2px;">رقم السيارة: <strong>${escapeHtml(note.vehicleNumber || '—')}</strong></div>
          ${note.productionOrderCode ? `<div style="font-size:11px;color:#0f766e;margin-top:3px;">مرجع أمر الشغل: <strong>${escapeHtml(note.productionOrderCode)}</strong>${note.quotationId ? ` | عرض سعر: <strong>${escapeHtml(note.quotationId)}</strong>` : ''}</div>` : ''}
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
        <thead>
          <tr style="background:#0f766e;color:#fff;">
            <th style="padding:8px;border:1px solid #0d9488;width:36px;">#</th>
            <th style="padding:8px;border:1px solid #0d9488;text-align:right;">الصنف / المنتج</th>
            <th style="padding:8px;border:1px solid #0d9488;">المقاس</th>
            <th style="padding:8px;border:1px solid #0d9488;">عدد اللفات</th>
            <th style="padding:8px;border:1px solid #0d9488;">العدد باللفة</th>
            <th style="padding:8px;border:1px solid #0d9488;">الكمية المسلمة</th>
            <th style="padding:8px;border:1px solid #0d9488;text-align:right;">ملاحظات</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr style="background:#f0fdfa;font-weight:800;">
            <td colspan="3" style="padding:8px;border:1px solid #cbd5e1;text-align:left;">الإجمالي:</td>
            <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;">${totalBundles > 0 ? totalBundles.toLocaleString('en-US') : '—'}</td>
            <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;">—</td>
            <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;color:#065f46;font-size:14px;">${totalDelivered.toLocaleString('en-US')}</td>
            <td style="padding:8px;border:1px solid #cbd5e1;">بدون أسعار</td>
          </tr>
        </tfoot>
      </table>

      ${note.notes ? `<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 12px;font-size:12px;color:#92400e;margin-bottom:20px;"><strong>ملاحظات التسليم:</strong> ${escapeHtml(note.notes)}</div>` : ''}

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin-top:28px;text-align:center;font-size:12px;">
        <div style="border-top:1px dashed #94a3b8;padding-top:8px;">
          <div style="font-weight:700;color:#334155;">أمين المخزن / التسليم</div>
          <div style="color:#94a3b8;margin-top:18px;">التوقيع: ........................</div>
        </div>
        <div style="border-top:1px dashed #94a3b8;padding-top:8px;">
          <div style="font-weight:700;color:#334155;">السائق</div>
          <div style="color:#94a3b8;margin-top:18px;">التوقيع: ........................</div>
        </div>
        <div style="border-top:1px dashed #94a3b8;padding-top:8px;">
          <div style="font-weight:700;color:#334155;">توقيع المستلم (العميل)</div>
          <div style="color:#94a3b8;margin-top:18px;">الاسم والتوقيع: ................</div>
        </div>
      </div>
    </div>
  `;
}
