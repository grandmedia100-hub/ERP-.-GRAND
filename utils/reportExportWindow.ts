/**
 * Shared Export Preview Window for Reports & Statements
 * Matches the exact Sales Invoice export bar (PDF / Print / High-Res PNG / JPEG)
 * using the local `html-to-image.js` engine for crisp, properly shaped Arabic text.
 */

export interface ReportExportOptions {
  /** Window / document title */
  title?: string;
  /** Default filename (without extension) when saving as PNG/JPEG */
  fileName?: string;
  /** Optional auto-action when the preview window finishes loading */
  autoAction?: 'none' | 'print' | 'png' | 'jpeg';
  /** Capture scale / pixelRatio (default: 3) */
  scale?: number;
}

function sanitizeFileName(name: string): string {
  return (name || 'report')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 120);
}

/**
 * Wraps any standalone HTML report string with the unified non-printable
 * toolbar (Print/PDF, Save PNG, Save JPEG, Close) and `html-to-image` capture logic.
 */
export function enhanceReportHtml(rawHtml: string, options: ReportExportOptions = {}): string {
  const title = options.title || 'تقرير مالي';
  const safeFileName = sanitizeFileName(options.fileName || title);
  const scale = options.scale || 2.5;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const safeTitleHtml = title.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const injectedStyles = `
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'" crossorigin="anonymous">
    <style data-report-export-styles="true">
      *, *::before, *::after {
        box-sizing: border-box;
        letter-spacing: normal !important;
        word-spacing: normal !important;
      }
      html, body {
        direction: rtl;
        font-family: 'Cairo', 'Tajawal', Tahoma, Arial, sans-serif;
      }
      body {
        margin: 0 !important;
        padding: 0 !important;
        background-color: #525659 !important;
        min-height: 100vh;
      }
      .no-print-bar {
        position: sticky;
        top: 0;
        left: 0;
        right: 0;
        z-index: 99999;
        background: #0f172a;
        color: #ffffff;
        padding: 10px 18px;
        box-shadow: 0 4px 15px rgba(0, 0, 0, 0.35);
        font-family: 'Cairo', 'Tajawal', Tahoma, Arial, sans-serif;
        direction: rtl;
      }
      .no-print-bar-inner {
        max-width: 1100px;
        margin: 0 auto;
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }
      .no-print-bar-title {
        font-size: 13.5px;
        font-weight: 700;
        color: #f8fafc;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .no-print-bar-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .np-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 14px;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 700;
        font-family: inherit;
        cursor: pointer;
        border: none;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .np-btn:disabled { opacity: 0.65; cursor: not-allowed; }
      .np-btn-print { background: #2563eb; color: #ffffff; }
      .np-btn-print:hover { background: #1d4ed8; }
      .np-btn-png { background: #059669; color: #ffffff; }
      .np-btn-png:hover { background: #047857; }
      .np-btn-jpeg { background: #475569; color: #ffffff; }
      .np-btn-jpeg:hover { background: #334155; }
      .np-btn-close { background: rgba(255, 255, 255, 0.14); color: #e2e8f0; }
      .np-btn-close:hover { background: rgba(255, 255, 255, 0.24); }
      .report-page-capture {
        max-width: 960px;
        width: calc(100% - 32px);
        margin: 18px auto 32px auto;
        background: #ffffff;
        padding: 24px 28px;
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
        border-radius: 4px;
        color: #0f172a;
      }
      @media print {
        .no-print-bar,
        .no-print-bar *,
        .no-print {
          display: none !important;
          visibility: hidden !important;
          height: 0 !important;
          max-height: 0 !important;
          padding: 0 !important;
          margin: 0 !important;
          overflow: hidden !important;
        }
        body {
          background: #ffffff !important;
        }
        .report-page-capture {
          max-width: 100% !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 8mm 10mm !important;
          box-shadow: none !important;
          border-radius: 0 !important;
        }
      }
    </style>
  `;

  const toolbarHtml = `
    <div class="no-print-bar">
      <div class="no-print-bar-inner">
        <div class="no-print-bar-title">
          <span>📊</span>
          <span>${safeTitleHtml}</span>
        </div>
        <div class="no-print-bar-actions">
          <button type="button" onclick="window.print()" class="np-btn np-btn-print">
            <span>🖨️</span>
            <span>طباعة / حفظ PDF</span>
          </button>
          <button type="button" onclick="downloadReportImage('png', this)" class="np-btn np-btn-png">
            <span>🖼️</span>
            <span>حفظ كصورة (PNG)</span>
          </button>
          <button type="button" onclick="downloadReportImage('jpeg', this)" class="np-btn np-btn-jpeg">
            <span>📷</span>
            <span>حفظ صورة (JPEG)</span>
          </button>
          <button type="button" onclick="closeReportPreview()" class="np-btn np-btn-close">
            <span>✕ إغلاق</span>
          </button>
        </div>
      </div>
    </div>
  `;

  const exportScript = `
    <script async src="${origin}/html-to-image.js"></script>
    <script>
      function waitReportFonts(ms) {
        if (!document.fonts || !document.fonts.ready) return Promise.resolve();
        return Promise.race([
          document.fonts.ready.catch(function () {}),
          new Promise(function (resolve) { setTimeout(resolve, ms || 1000); })
        ]);
      }

      function closeReportPreview() {
        if (window.self !== window.top && window.parent) {
          window.parent.postMessage({ type: 'erp:close-report-preview' }, '*');
        } else {
          window.close();
        }
      }

      function downloadReportImage(format, btn) {
        format = format || 'png';
        var area = document.getElementById('report-capture-area');
        if (!area) {
          alert('لم يتم العثور على محتوى التقرير!');
          return;
        }
        if (typeof htmlToImage === 'undefined') {
          alert('جاري تحميل مكتبة تصدير الصور، يرجى المحاولة مرة أخرى بعد لحظة.');
          return;
        }

        var originalHtml = btn ? btn.innerHTML : '';
        if (btn) {
          btn.disabled = true;
          btn.innerHTML = '<span>⏳</span><span>جاري تجهيز الصورة...</span>';
        }

        waitReportFonts(1000).then(function () {
          setTimeout(function () {
            var captureOpts = {
              pixelRatio: ${scale},
              backgroundColor: '#ffffff',
              width: area.offsetWidth,
              height: area.scrollHeight,
              style: {
                margin: '0',
                boxShadow: 'none',
                borderRadius: '0'
              }
            };

            var downloadBlob = function (blob) {
              var url = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.download = ${JSON.stringify(safeFileName)} + '.' + format;
              a.href = url;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
            };

            var capturePromise = (format === 'png' && typeof htmlToImage.toBlob === 'function')
              ? htmlToImage.toBlob(area, captureOpts).then(function (blob) {
                  if (!blob) throw new Error('صورة فارغة');
                  downloadBlob(blob);
                })
              : (format === 'jpeg'
                  ? htmlToImage.toJpeg(area, Object.assign({}, captureOpts, { quality: 0.94 }))
                  : htmlToImage.toPng(area, captureOpts)
                ).then(function (dataUrl) {
                  var a = document.createElement('a');
                  a.download = ${JSON.stringify(safeFileName)} + '.' + format;
                  a.href = dataUrl;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                });

            capturePromise.then(function () {
              if (btn) {
                btn.innerHTML = '<span>✓</span><span>تم الحفظ</span>';
                setTimeout(function () {
                  btn.innerHTML = originalHtml;
                  btn.disabled = false;
                }, 1800);
              }
            }).catch(function (err) {
              console.error('Report image export error:', err);
              alert('حدث خطأ أثناء حفظ الصورة: ' + (err && err.message ? err.message : err));
              if (btn) {
                btn.innerHTML = originalHtml;
                btn.disabled = false;
              }
            });
          }, 80);
        });
      }

      window.addEventListener('load', function () {
        var auto = ${JSON.stringify(options.autoAction || 'none')};
        if (auto === 'png' || auto === 'jpeg') {
          var sel = auto === 'png' ? '.np-btn-png' : '.np-btn-jpeg';
          setTimeout(function () {
            downloadReportImage(auto, document.querySelector(sel));
          }, 350);
        } else if (auto === 'print') {
          setTimeout(function () {
            window.focus();
            window.print();
          }, 350);
        }
      });
    </script>
  `;

  let html = rawHtml || '';

  // Remove legacy auto-print / auto-close inline scripts so the toolbar stays usable
  html = html.replace(/<script>\s*window\.onload\s*=\s*function\(\)\s*\{[\s\S]*?\}\s*;?\s*<\/script>/gi, '');

  // If rawHtml is a fragment (no <body> tag), wrap it in a full HTML document first
  if (!/<body[\s>]/i.test(html)) {
    html = `<!DOCTYPE html>\n<html dir="rtl" lang="ar">\n<head><meta charset="UTF-8"><title>${safeTitleHtml}</title></head>\n<body>\n${html}\n</body>\n</html>`;
  }

  // Ensure DOCTYPE & rtl/ar html tag if missing
  if (!/<!DOCTYPE\s+html>/i.test(html)) {
    html = `<!DOCTYPE html>\n${html}`;
  }

  // Inject styles inside <head>
  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `${injectedStyles}\n</head>`);
  } else {
    html = html.replace(/<body/i, `<head><meta charset="UTF-8"><title>${safeTitleHtml}</title>${injectedStyles}</head><body`);
  }

  // Ensure UTF-8 charset
  if (!/charset=/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n<meta charset="UTF-8">`);
  }

  // Wrap body inner content with toolbar + capture area
  const bodyMatch = html.match(/<body([^>]*)>([\s\S]*?)<\/body>/i);
  if (bodyMatch) {
    const bodyAttrs = bodyMatch[1] || '';
    const bodyInner = bodyMatch[2] || '';
    html = html.replace(
      bodyMatch[0],
      `<body${bodyAttrs}>\n${toolbarHtml}\n<div class="report-page-capture" id="report-capture-area">\n${bodyInner}\n</div>\n${exportScript}\n</body>`
    );
  } else {
    html += `\n${toolbarHtml}\n<div class="report-page-capture" id="report-capture-area"></div>\n${exportScript}`;
  }

  return html;
}

let overlayMessageListenerAttached = false;

function removeInPageReportOverlay() {
  const existing = document.getElementById('erp-report-preview-overlay');
  if (existing) existing.remove();
}

function openInPageReportOverlay(enhancedHtml: string) {
  removeInPageReportOverlay();

  if (!overlayMessageListenerAttached) {
    overlayMessageListenerAttached = true;
    window.addEventListener('message', (ev) => {
      if (ev?.data?.type === 'erp:close-report-preview') {
        removeInPageReportOverlay();
      }
    });
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        removeInPageReportOverlay();
      }
    });
  }

  const overlay = document.createElement('div');
  overlay.id = 'erp-report-preview-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:999999;background:#525659;display:flex;flex-direction:column;';

  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;background:#525659;';
  iframe.srcdoc = enhancedHtml;

  overlay.appendChild(iframe);
  document.body.appendChild(overlay);
}

/**
 * Opens any standalone HTML document in a popup window, falling back to the
 * full-screen in-page iframe overlay if the browser blocks pop-ups.
 */
export function openHtmlWithPopupFallback(fullHtml: string): Window | null {
  let win: Window | null = null;
  try {
    if (typeof window.open === 'function') {
      win = window.open('', '_blank');
    }
  } catch {
    win = null;
  }
  if (!win) {
    openInPageReportOverlay(fullHtml);
    return null;
  }
  try {
    win.document.open();
    win.document.write(fullHtml);
    win.document.close();
    return win;
  } catch {
    openInPageReportOverlay(fullHtml);
    return null;
  }
}

/**
 * Opens the report with the unified Print / PDF / PNG / JPEG export toolbar.
 * Uses a popup window if allowed, and automatically falls back to a full-screen
 * in-page preview overlay if the browser blocks pop-ups (never fails silently).
 */
export function openReportExportWindow(rawHtml: string, options: ReportExportOptions = {}): Window | null {
  const enhancedHtml = enhanceReportHtml(rawHtml, options);
  return openHtmlWithPopupFallback(enhancedHtml);
}
