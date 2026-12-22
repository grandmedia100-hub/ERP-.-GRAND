/**
 * Renders the first page of a PDF file or an image file into a lightweight
 * miniature JPEG Data URL (max 420px wide) so it embeds cleanly in JSONB,
 * prints reliably, and exports properly in html-to-image PNG/JPEG snapshots.
 */

const PDFJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_WORKER_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

let pdfJsPromise: Promise<any> | null = null;

function loadPdfJs(): Promise<any> {
  const w = window as any;
  if (w.pdfjsLib) {
    w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
    return Promise.resolve(w.pdfjsLib);
  }
  if (!pdfJsPromise) {
    pdfJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PDFJS_CDN;
      script.async = true;
      script.onload = () => {
        if (w.pdfjsLib) {
          w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
          resolve(w.pdfjsLib);
        } else {
          reject(new Error('تعذر تهيئة مكتبة قراءة PDF'));
        }
      };
      script.onerror = () => {
        pdfJsPromise = null;
        reject(new Error('تعذر تحميل مكتبة قراءة PDF من الإنترنت'));
      };
      document.head.appendChild(script);
    });
  }
  return pdfJsPromise;
}

function resizeImageToMiniature(dataUrl: string, maxWidth = 420): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * ratio));
      canvas.height = Math.max(1, Math.round(img.height * ratio));
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas context unavailable'));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('تعذر قراءة الصورة'));
    img.src = dataUrl;
  });
}

export async function renderFileToMiniaturePreview(
  file: File
): Promise<{ fileName: string; previewDataUrl?: string; error?: string }> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

  if (isPdf) {
    try {
      const pdfjsLib = await loadPdfJs();
      const buffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
      const page = await pdf.getPage(1);
      const unscaled = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 420 / Math.max(1, unscaled.width));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;
      return {
        fileName: file.name,
        previewDataUrl: canvas.toDataURL('image/jpeg', 0.85),
      };
    } catch (err: any) {
      return {
        fileName: file.name,
        error: err?.message || 'تعذر تحويل PDF إلى معاينة مصغرة',
      };
    }
  }

  if (file.type.startsWith('image/')) {
    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('تعذر قراءة الملف'));
      reader.readAsDataURL(file);
    });
    const previewDataUrl = await resizeImageToMiniature(rawUrl, 420);
    return { fileName: file.name, previewDataUrl };
  }

  return { fileName: file.name, error: 'يرجى اختيار ملف PDF أو صورة (PNG / JPG)' };
}
