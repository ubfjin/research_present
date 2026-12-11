/// <reference types="vite/client" />
import { MAX_IMAGE_DATA_URL, MAX_PDF_BYTES, MAX_PDF_PAGES, pdfPageMode } from './materialUtils.mjs';

export type PdfPageStatus = { page: number; mode: 'text' | 'ocr' | 'unreadable'; characters: number };
export type PdfImport = { text: string; name: string; pages: number; statuses: PdfPageStatus[]; document: any };

async function pdfLibrary() {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs;
}

export async function renderPdfPage(document: any, pageNumber: number, width = 1600) {
  const page = await document.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(2, width / base.width) });
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('PDF 페이지를 그릴 수 없습니다.');
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  return canvas;
}

export async function importPdf(file: File, onProgress: (message: string) => void): Promise<PdfImport> {
  if (file.size > MAX_PDF_BYTES) throw new Error('PDF는 15MB 이하 파일을 선택해 주세요.');
  const pdfjs = await pdfLibrary();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await task.promise;
  if (document.numPages > MAX_PDF_PAGES) { await task.destroy(); throw new Error('PDF는 20쪽 이하로 나누어 올려 주세요.'); }
  const statuses: PdfPageStatus[] = [];
  const sections: string[] = [];
  let worker: any;
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      onProgress(`${file.name} · ${pageNumber}/${document.numPages}쪽 읽는 중`);
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      let text = content.items.map(item => 'str' in item ? item.str : '').join(' ').replace(/\s+/g, ' ').trim();
      let mode: PdfPageStatus['mode'] = pdfPageMode(text);
      if (mode === 'ocr') {
        onProgress(`${file.name} · ${pageNumber}쪽은 그림/스캔 페이지여서 OCR 중`);
        try {
          if (!worker) { const { createWorker } = await import('tesseract.js'); worker = await createWorker('eng+kor'); }
          const canvas = await renderPdfPage(document, pageNumber, 1500);
          const result = await worker.recognize(canvas);
          text = result.data.text.replace(/\s+/g, ' ').trim();
          if (!text) mode = 'unreadable';
        } catch { mode = 'unreadable'; text = ''; }
      }
      statuses.push({ page: pageNumber, mode, characters: text.length });
      sections.push(`[${file.name} · ${pageNumber}쪽 · ${mode === 'text' ? 'PDF 텍스트' : mode === 'ocr' ? 'OCR 추출, 오탈자 확인 필요' : '읽지 못함'}]\n${text || '[이 페이지의 내용은 자동으로 읽지 못했습니다.]'}`);
    }
  } finally { if (worker) await worker.terminate(); }
  return { text: sections.join('\n\n'), name: file.name, pages: document.numPages, statuses, document };
}

export async function canvasToStoredImage(canvas: HTMLCanvasElement) {
  let width = canvas.width;
  let height = canvas.height;
  for (let attempt = 0; attempt < 6; attempt++) {
    const scaled = globalThis.document.createElement('canvas');
    scaled.width = width; scaled.height = height;
    const context = scaled.getContext('2d');
    if (!context) throw new Error('이미지를 처리할 수 없습니다.');
    context.fillStyle = '#fff'; context.fillRect(0, 0, width, height);
    context.drawImage(canvas, 0, 0, width, height);
    const data = scaled.toDataURL('image/jpeg', Math.max(.55, .83 - attempt * .05));
    if (data.length <= MAX_IMAGE_DATA_URL) return data;
    width = Math.max(1, Math.round(width * .8));
    height = Math.max(1, Math.round(height * .8));
  }
  throw new Error('이 그림은 저장용 미리보기로 줄일 수 없습니다. 다른 이미지를 선택해 주세요.');
}

export async function imageFileToStoredImage(file: File) {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('PNG, JPG, WEBP 또는 GIF 그림을 선택해 주세요.');
  if (file.size > 12 * 1024 * 1024) throw new Error('그림 파일은 12MB 이하로 선택해 주세요.');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = globalThis.document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('그림을 처리할 수 없습니다.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await canvasToStoredImage(canvas);
  } finally { bitmap.close(); }
}
