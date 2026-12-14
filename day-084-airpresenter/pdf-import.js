const PDF_ROOT = new URL('vendor/pdfjs/', import.meta.url);
const MAX_INPUT = 25 * 1024 * 1024;
const MAX_PAGES = 100;
const MAX_EDGE = 1920;
const MAX_OUTPUT = 120 * 1024 * 1024;
const MAX_THUMBNAIL = 20 * 1024;
function fault(status, message) {return Object.assign(new Error(message), {status});}
function checkAbort(signal) {if (signal?.aborted) throw new DOMException('資料の読込を取り消しました。', 'AbortError');}
function canvasBlob(canvas, type, quality) {
  return new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(fault(422,'ページ画像を作成できませんでした。別のPDFを選んでください。')),type,quality));
}

/** One selection produces one candidate. Only the current PDF needs a live worker. */
export async function importPdf(input, {signal, onProgress = () => {}, maxInputBytes = MAX_INPUT, appendTo} = {}) {
  checkAbort(signal);
  const files = Array.isArray(input) ? [...input] : [input];
  if (!files.length || files.some(file => !(file instanceof Blob))) throw fault(400, 'PDFファイルを選んでください。');
  if (files.some(file => !/\.pdf$/i.test(file.name || ''))) {
    throw fault(415, files.length > 1 ? 'まとめて選べるのはPDFだけです。PowerPointは1件ずつ選んでください。' : 'PDF形式の資料を選んでください。');
  }
  if ((appendTo?.total ?? 0) + files.length > MAX_PAGES) throw fault(413, '合計100ページ以内になるようにPDFを選んでください。');
  const inputBytes = files.reduce((sum, file) => sum + file.size, appendTo?.inputBytes ?? 0);
  if (inputBytes > Math.min(64*1024*1024,maxInputBytes)) {
    throw fault(413, 'PDFを合計25 MiB以下にしてください。');
  }
  if (files.length > 1) {
    const order = new Intl.Collator('ja', {numeric:true});
    files.sort((a,b) => order.compare(a.name,b.name));
  }
  // Share immutable PNGs, but allow either candidate to be discarded independently.
  const pages = appendTo ? [...appendTo.pages] : [];
  const pdfFiles = appendTo ? [...appendTo.pdfFiles] : [];
  let bytes = pages.reduce((sum, page) => sum + page.size, 0), fileIndex = 0;
  try {
    for (const file of files) {
      checkAbort(signal);
      fileIndex++;
      if (!file.size) throw fault(422, '空のPDFは読み込めません。別のPDFを選んでください。');
      // Until the last PDF opens we know the page count so far, not the final total.
      let total = null;
      const report = stage => onProgress({stage, fileIndex, fileCount:files.length, completed:pages.length, total});
      report('preparing');
      await renderFile(file, {signal,
        onStart(count) {
          const end = pages.length + count;
          if (end > MAX_PAGES) throw fault(413, '合計100ページ以内になるようにPDFを選んでください。');
          pdfFiles.push({name:file.name, count});
          if (fileIndex === files.length) total = end;
          report('rendering');
        },
        onPage(png) {
          bytes += png.size;
          if (bytes > MAX_OUTPUT) throw fault(413,'ページ画像の合計が120 MiBを超えました。PDFを分けるか、画像を軽くして選び直してください。');
          pages.push(png);
          report('rendering');
        }
      });
    }
    checkAbort(signal);
    const total = pages.length;
    onProgress({stage:'finalizing',completed:total,total});
    const id = [...crypto.getRandomValues(new Uint8Array(12))].map(n => n.toString(16).padStart(2,'0')).join('');
    return {id,total,pages,pdfFiles,inputBytes,dispose(){pages.length = 0;pdfFiles.length = 0;}};
  } catch (error) {
    pages.length = 0;
    if (files.length > 1 && error.status === 422) throw fault(422, `ファイル名順で${fileIndex}件目のPDFを確認してください。${error.message}`);
    throw error;
  }
}

async function renderFile(file, {signal, onStart, onPage}) {
  const canvas = document.createElement('canvas');
  let loadingTask, renderTask, destroyPromise, password = false;
  const destroy = () => {if (loadingTask) destroyPromise ||= loadingTask.destroy(); return destroyPromise;};
  const abort = () => {renderTask?.cancel(); void destroy()?.catch(() => {});};
  signal?.addEventListener('abort',abort,{once:true});
  try {
    const pdfjs = await import('./vendor/pdfjs/pdf.min.mjs'); checkAbort(signal);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs',PDF_ROOT).href;
    const data = new Uint8Array(await file.arrayBuffer()); checkAbort(signal);
    loadingTask = pdfjs.getDocument({data,cMapUrl:new URL('cmaps/',PDF_ROOT).href,cMapPacked:true,
      standardFontDataUrl:new URL('standard_fonts/',PDF_ROOT).href,wasmUrl:new URL('wasm/',PDF_ROOT).href,iccUrl:new URL('iccs/',PDF_ROOT).href,
      disableWorkerRendering:true,enableXfa:false,stopAtErrors:true,verbosity:0});
    loadingTask.onPassword = () => {password = true; void destroy()?.catch(() => {});};
    const documentProxy = await loadingTask.promise; checkAbort(signal);
    const total = documentProxy.numPages;
    if (!Number.isInteger(total) || total < 1) throw fault(422, 'ページのあるPDFを選んでください。');
    onStart(total);
    for (let index = 0; index < total; index++) {
      checkAbort(signal);
      const page = await documentProxy.getPage(index + 1); checkAbort(signal);
      const original = page.getViewport({scale:1});
      if (![original.width,original.height].every(value => Number.isFinite(value) && value > 0)) throw fault(422,'ページの大きさを確認できませんでした。');
      const viewport = page.getViewport({scale:MAX_EDGE/Math.max(original.width,original.height)});
      canvas.width = Math.max(1, Math.floor(viewport.width)); canvas.height = Math.max(1, Math.floor(viewport.height));
      renderTask = page.render({canvas,viewport}); await renderTask.promise; renderTask = null; checkAbort(signal);
      const png = await canvasBlob(canvas,'image/png'); checkAbort(signal);
      page.cleanup();
      onPage(png); checkAbort(signal);
    }
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') throw new DOMException('資料の読込を取り消しました。', 'AbortError');
    if (error?.status) throw error;
    throw fault(422, password ? 'パスワードを解除したPDFを選んでください。' : 'PDFを読み込めませんでした。元のアプリからPDFに書き出し直して選んでください。');
  } finally {
    signal?.removeEventListener('abort',abort); renderTask?.cancel();
    try {await destroy();} catch { /* Rendering errors retain their actionable message. */ }
    canvas.width = canvas.height = 0;
  }
}

/** The wire budget can further shrink JPEGs when JSON escaping makes a note larger. */
export async function createThumbnail(png, {maxBytes = MAX_THUMBNAIL} = {}) {
  const limit = Math.min(MAX_THUMBNAIL,maxBytes);
  if (!Number.isFinite(limit) || limit < 1024) throw fault(413,'通信する内容が大きすぎます。カンペを短くしてください。');
  const bitmap = await createImageBitmap(png), canvas = document.createElement('canvas');
  try {
    for (let edge = 480; edge >= 48; edge = Math.floor(edge * 0.75)) {
      const scale = Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
      canvas.width = Math.max(1,Math.floor(bitmap.width*scale)); canvas.height = Math.max(1,Math.floor(bitmap.height*scale));
      const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for (const quality of [0.72,0.52,0.34,0.18]) {
        const jpeg = await canvasBlob(canvas,'image/jpeg',quality);
        if (jpeg.size <= limit) return jpeg;
      }
    }
    throw fault(413,'ページのプレビュー画像を小さくできませんでした。');
  } finally {bitmap.close(); canvas.width = canvas.height = 0;}
}
