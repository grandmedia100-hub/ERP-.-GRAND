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
  const logoSrc = company.logo || (company as any).logoUrl || '';
  const totalBundles = (note.items || []).reduce((sum, it) => sum + (Number(it.bundlesCount) || 0), 0);
  const totalDelivered = (note.items || []).reduce((sum, it) => sum + (Number(it.deliveredQuantity) || 0), 0);

  const rowsHtml = (note.items || [])
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:8px;border:1px solid #64748b;text-align:center;font-weight:800;color:#0f172a;">${idx + 1}</td>
        <td style="padding:8px;border:1px solid #64748b;">
          <div style="font-weight:800;color:#0f172a;font-size:13.5px;">${escapeHtml(item.productName)}</div>
          ${item.productCode ? `<div style="font-size:11.5px;font-weight:700;color:#1e293b;margin-top:2px;">كود: ${escapeHtml(item.productCode)}</div>` : ''}
        </td>
        <td style="padding:8px;border:1px solid #64748b;text-align:center;font-weight:700;color:#0f172a;">${escapeHtml(item.sizeLabel || '—')}</td>
        <td style="padding:8px;border:1px solid #64748b;text-align:center;font-weight:800;color:#0f172a;">${item.bundlesCount ? Number(item.bundlesCount).toLocaleString('en-US') : '—'}</td>
        <td style="padding:8px;border:1px solid #64748b;text-align:center;font-weight:700;color:#0f172a;">${item.unitsPerBundle ? Number(item.unitsPerBundle).toLocaleString('en-US') : '—'}</td>
        <td style="padding:8px;border:1px solid #64748b;text-align:center;font-weight:900;font-size:14.5px;color:#065f46;">
          ${Number(item.deliveredQuantity || 0).toLocaleString('en-US')} ${escapeHtml(item.unit || 'عدد')}
        </td>
        <td style="padding:8px;border:1px solid #64748b;font-weight:700;color:#0f172a;">${escapeHtml(item.notes || '')}</td>
      </tr>`
    )
    .join('');

  return `
    <div dir="rtl" style="font-family:'Cairo','Segoe UI',Tahoma,sans-serif;color:#0f172a;padding:24px;max-width:840px;margin:0 auto;background:#fff;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f766e;padding-bottom:14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" alt="Logo" style="height:64px;width:auto;object-fit:contain;border-radius:8px;" />` : ''}
          <div>
            <h1 style="margin:0;font-size:20px;font-weight:900;color:#0f172a;">${escapeHtml(company.name || 'الشركة')}</h1>
            ${company.address ? `<div style="font-size:12.5px;font-weight:700;color:#1e293b;margin-top:2px;">${escapeHtml(company.address)}</div>` : ''}
            ${company.phone ? `<div style="font-size:12.5px;font-weight:700;color:#1e293b;">هاتف: ${escapeHtml(company.phone)}</div>` : ''}
          </div>
        </div>
        <div style="text-align:left;background:#f0fdfa;border:1.5px solid #0d9488;border-radius:10px;padding:10px 16px;">
          <div style="font-size:16px;font-weight:900;color:#0f766e;">إذن تسليم بضاعة (منتج جاهز)</div>
          <div style="font-size:13.5px;font-weight:800;color:#0f172a;margin-top:4px;">رقم الإذن: ${escapeHtml(note.code || note.id)}</div>
          <div style="font-size:12.5px;font-weight:700;color:#1e293b;margin-top:2px;">التاريخ: ${escapeHtml(note.date)}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
        <div style="background:#f8fafc;border:1.5px solid #64748b;border-radius:8px;padding:10px 14px;">
          <div style="font-size:11.5px;color:#0f766e;font-weight:800;">بيانات العميل والمستلم</div>
          <div style="font-size:14.5px;font-weight:900;color:#0f172a;margin-top:4px;">العميل: ${escapeHtml(note.customerName)}</div>
          ${note.companyName ? `<div style="font-size:12.5px;font-weight:700;color:#0f172a;">الشركة: ${escapeHtml(note.companyName)}</div>` : ''}
          ${note.recipientName ? `<div style="font-size:12.5px;font-weight:700;color:#0f172a;">اسم المستلم: ${escapeHtml(note.recipientName)}</div>` : ''}
        </div>
        <div style="background:#f8fafc;border:1.5px solid #64748b;border-radius:8px;padding:10px 14px;">
          <div style="font-size:11.5px;color:#0f766e;font-weight:800;">بيانات الشحن والمرجع</div>
          <div style="font-size:12.5px;font-weight:700;color:#0f172a;margin-top:4px;">اسم السائق: <strong>${escapeHtml(note.driverName || '—')}</strong></div>
          <div style="font-size:12.5px;font-weight:700;color:#0f172a;margin-top:2px;">رقم السيارة: <strong>${escapeHtml(note.vehicleNumber || '—')}</strong></div>
          ${note.productionOrderCode ? `<div style="font-size:11.5px;font-weight:700;color:#0f766e;margin-top:3px;">مرجع أمر الشغل: <strong>${escapeHtml(note.productionOrderCode)}</strong>${note.quotationId ? ` | عرض سعر: <strong>${escapeHtml(note.quotationId)}</strong>` : ''}</div>` : ''}
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
        <thead>
          <tr style="background:#0f766e;color:#fff;">
            <th style="padding:8px;border:1px solid #0d9488;width:36px;font-weight:800;">#</th>
            <th style="padding:8px;border:1px solid #0d9488;text-align:right;font-weight:800;">الصنف / المنتج</th>
            <th style="padding:8px;border:1px solid #0d9488;font-weight:800;">المقاس</th>
            <th style="padding:8px;border:1px solid #0d9488;font-weight:800;">عدد اللفات</th>
            <th style="padding:8px;border:1px solid #0d9488;font-weight:800;">العدد باللفة</th>
            <th style="padding:8px;border:1px solid #0d9488;font-weight:800;">الكمية المسلمة</th>
            <th style="padding:8px;border:1px solid #0d9488;text-align:right;font-weight:800;">ملاحظات</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr style="background:#f0fdfa;font-weight:900;color:#0f172a;">
            <td colspan="3" style="padding:8px;border:1px solid #475569;text-align:left;">الإجمالي:</td>
            <td style="padding:8px;border:1px solid #475569;text-align:center;font-size:14px;">${totalBundles > 0 ? totalBundles.toLocaleString('en-US') : '—'}</td>
            <td style="padding:8px;border:1px solid #475569;text-align:center;">—</td>
            <td style="padding:8px;border:1px solid #475569;text-align:center;color:#065f46;font-size:15px;">${totalDelivered.toLocaleString('en-US')}</td>
            <td style="padding:8px;border:1px solid #475569;"></td>
          </tr>
        </tfoot>
      </table>

      ${note.notes ? `<div style="background:#fffbeb;border:1.5px solid #d97706;border-radius:8px;padding:8px 12px;font-size:12.5px;font-weight:700;color:#78350f;margin-bottom:20px;"><strong>ملاحظات التسليم:</strong> ${escapeHtml(note.notes)}</div>` : ''}

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin-top:28px;text-align:center;font-size:12.5px;">
        <div style="border-top:1.5px dashed #334155;padding-top:8px;">
          <div style="font-weight:800;color:#0f172a;">أمين المخزن / التسليم</div>
          <div style="font-weight:700;color:#1e293b;margin-top:18px;">التوقيع: ........................</div>
        </div>
        <div style="border-top:1.5px dashed #334155;padding-top:8px;">
          <div style="font-weight:800;color:#0f172a;">السائق</div>
          <div style="font-weight:700;color:#1e293b;margin-top:18px;">التوقيع: ........................</div>
        </div>
        <div style="border-top:1.5px dashed #334155;padding-top:8px;">
          <div style="font-weight:800;color:#0f172a;">توقيع المستلم (العميل)</div>
          <div style="font-weight:700;color:#1e293b;margin-top:18px;">الاسم والتوقيع: ................</div>
        </div>
      </div>
    </div>
  `;
}
