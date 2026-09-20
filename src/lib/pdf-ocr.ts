// ブラウザでのみ動作するため、クライアントコンポーネントから呼び出す。
import type { PDFDocumentProxy } from "pdfjs-dist";
import Tesseract from "tesseract.js";

type PdfjsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let modPromise: Promise<PdfjsModule> | null = null;

async function getPdfjs(): Promise<PdfjsModule> {
  if (!modPromise) {
    modPromise = import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => {
      m.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      return m;
    });
  }
  return modPromise;
}

export interface OcrOptions {
  /** pdf.jsのレンダリングscale（既定値: 3.0） */
  scale?: number;
  /** グレースケール＋大津の二値化を適用するか（既定値: true） */
  binarize?: boolean;
  /** Tesseractのページ分割モード（既定値: '6' / SINGLE_BLOCK） */
  psm?: string;
}

export const PSM_OPTIONS = [
  { value: "6", label: "6: SINGLE_BLOCK（単一ブロック・表向け / 既定）" },
  { value: "3", label: "3: AUTO（自動ページ分割）" },
  { value: "11", label: "11: SPARSE_TEXT（まばらなテキスト）" },
  { value: "4", label: "4: SINGLE_COLUMN（単一カラム）" },
] as const;

/**
 * 大津の二値化アルゴリズムにより、0〜255のヒストグラムから最適なしきい値を算出します。
 */
export function computeOtsuThreshold(
  histogram: Uint32Array | number[],
  totalPixels: number
): number {
  if (totalPixels <= 0) return 128;

  let sumAll = 0;
  for (let i = 0; i < 256; i++) {
    sumAll += i * (histogram[i] ?? 0);
  }

  let sumBackground = 0;
  let weightBackground = 0;
  let maxVariance = -1;
  let bestThreshold = 128;

  for (let t = 0; t < 256; t++) {
    const count = histogram[t] ?? 0;
    weightBackground += count;
    if (weightBackground === 0) continue;

    const weightForeground = totalPixels - weightBackground;
    if (weightForeground === 0) break;

    sumBackground += t * count;

    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sumAll - sumBackground) / weightForeground;

    // クラス間分散 (Between-class variance)
    const variance =
      weightBackground *
      weightForeground *
      Math.pow(meanBackground - meanForeground, 2);

    if (variance > maxVariance) {
      maxVariance = variance;
      bestThreshold = t;
    }
  }

  return bestThreshold;
}

/**
 * Canvas の各ピクセルをグレースケール化し、大津法で求めたしきい値で二値化した新しい Canvas を返します。
 */
export function binarizeCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas context の取得に失敗しました");
  }

  const width = canvas.width;
  const height = canvas.height;
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const totalPixels = width * height;

  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = width;
  outputCanvas.height = height;

  if (totalPixels === 0) {
    return outputCanvas;
  }

  // 1. グレースケール値（NTSC加重平均: 0.299*R + 0.587*G + 0.114*B）の算出とヒストグラム集計
  const grayData = new Uint8Array(totalPixels);
  const histogram = new Uint32Array(256);

  for (let i = 0; i < totalPixels; i++) {
    const offset = i * 4;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    grayData[i] = gray;
    histogram[gray]++;
  }

  // 2. 大津法によるしきい値算出
  const threshold = computeOtsuThreshold(histogram, totalPixels);

  // 3. しきい値以上を白（255）、未満を黒（0）にして出力 Canvas に書き込み
  const outCtx = outputCanvas.getContext("2d");
  if (!outCtx) {
    throw new Error("Output canvas context の取得に失敗しました");
  }

  const outImageData = outCtx.createImageData(width, height);
  const outData = outImageData.data;

  for (let i = 0; i < totalPixels; i++) {
    const val = grayData[i] >= threshold ? 255 : 0;
    const offset = i * 4;
    outData[offset] = val;
    outData[offset + 1] = val;
    outData[offset + 2] = val;
    outData[offset + 3] = 255;
  }

  outCtx.putImageData(outImageData, 0, 0);
  return outputCanvas;
}

/**
 * PDFの各ページを画像化し、Tesseract.js による OCR でテキストを抽出します。
 */
export async function extractPdfTextViaOcr(
  file: File,
  options?: OcrOptions
): Promise<string[]> {
  const scale = options?.scale ?? 3.0;
  const binarize = options?.binarize ?? true;
  const psm = options?.psm ?? "6";

  const m = await getPdfjs();
  const arrayBuffer = await file.arrayBuffer();
  const data = new Uint8Array(arrayBuffer);

  const task = m.getDocument({
    data: data.slice(),
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  });

  const pdf: PDFDocumentProxy = await task.promise;
  const numPages = pdf.numPages;
  const ocrResults: string[] = [];

  const worker = await Tesseract.createWorker("jpn");
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: psm as Tesseract.PSM,
    });

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Canvas context の取得に失敗しました");
      }

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport,
      }).promise;

      const targetCanvas = binarize ? binarizeCanvas(canvas) : canvas;

      const result = await worker.recognize(targetCanvas);
      ocrResults.push(result.data.text);
    }
  } finally {
    await worker.terminate();
  }

  return ocrResults;
}
