"use client";

import { useState } from "react";
import { extractPdfText } from "@/lib/pdf-text";
import { extractPdfTextViaOcr, PSM_OPTIONS } from "@/lib/pdf-ocr";
import { parseKouKuOwnersOcr } from "@/lib/registry-parse-ocr";

interface ExecutedOcrConfig {
  scale: number;
  binarize: boolean;
  psm: string;
  executedAt: string;
}

export default function DebugPdfTextPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pages, setPages] = useState<string[]>([]);
  const [ocrPages, setOcrPages] = useState<string[]>([]);

  // OCR設定ステート（既定値: scale=3.0, binarize=true, psm="6"）
  const [scale, setScale] = useState<number>(3.0);
  const [binarize, setBinarize] = useState<boolean>(true);
  const [psm, setPsm] = useState<string>("6");
  const [lastExecutedConfig, setLastExecutedConfig] =
    useState<ExecutedOcrConfig | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setLoading(true);
    setError(null);
    setOcrError(null);
    setFileName(file.name);
    setPages([]);
    setOcrPages([]);
    setLastExecutedConfig(null);

    try {
      const extractedPages = await extractPdfText(file);
      setPages(extractedPages);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "PDFのテキスト抽出中にエラーが発生しました"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRunOcr = async () => {
    if (!selectedFile) return;

    const currentConfig: ExecutedOcrConfig = {
      scale,
      binarize,
      psm,
      executedAt: new Date().toLocaleTimeString("ja-JP"),
    };

    setOcrLoading(true);
    setOcrError(null);
    setOcrPages([]);

    try {
      const results = await extractPdfTextViaOcr(selectedFile, {
        scale,
        binarize,
        psm,
      });
      setOcrPages(results);
      setLastExecutedConfig(currentConfig);
    } catch (err) {
      console.error(err);
      setOcrError(
        err instanceof Error
          ? err.message
          : "OCR処理中にエラーが発生しました"
      );
    } finally {
      setOcrLoading(false);
    }
  };

  const hasEmptyPage = pages.some((text) => text.trim() === "");
  const psmLabel =
    PSM_OPTIONS.find((opt) => opt.value === lastExecutedConfig?.psm)?.label ??
    lastExecutedConfig?.psm;

  const ocrCandidates = ocrPages.length > 0 ? parseKouKuOwnersOcr(ocrPages) : [];

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <header className="border-b border-line pb-4">
        <h1 className="text-xl font-bold text-ink">
          [Debug] PDF テキスト抽出 &amp; OCR 比較
        </h1>
        <p className="text-sm text-ink-muted mt-1">
          PDFファイルを選択すると、pdf.js でテキストレイヤーを抽出してページごとに表示します。
          テキスト層が無い（スキャン等）場合はOCR（Tesseract.js）を実行して精度を検証・比較できます。
        </p>
      </header>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-ink mb-2">
            PDFファイルを選択:
          </label>
          <input
            type="file"
            accept="application/pdf"
            onChange={handleFileChange}
            className="block w-full text-sm text-ink-muted file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-zinc-100 file:text-ink hover:file:bg-zinc-200 cursor-pointer"
          />
        </div>

        {loading && (
          <div className="p-4 bg-zinc-50 border border-line rounded-md text-sm text-ink-muted">
            PDFを読み込み・テキスト抽出中...
          </div>
        )}

        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-700">
            <strong>エラー:</strong> {error}
          </div>
        )}

        {pages.length > 0 && (
          <div className="space-y-5">
            <div className="border border-line rounded-lg p-4 bg-zinc-50/70 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    テキストレイヤー抽出結果: {fileName}（全 {pages.length} ページ）
                  </h2>
                  {hasEmptyPage && (
                    <p className="text-xs text-amber-700 mt-0.5">
                      ※ 空白またはテキストのないページが検出されました。OCRでの読み取りをお試しください。
                    </p>
                  )}
                </div>
              </div>

              {/* OCR設定パネル */}
              <div className="pt-3 border-t border-line space-y-3">
                <div className="text-xs font-semibold text-ink">
                  OCR設定（前処理・パラメータ比較用）
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* 解像度 (scale) */}
                  <div>
                    <label className="block text-xs font-medium text-ink-muted mb-1">
                      解像度 (scale)
                    </label>
                    <select
                      value={scale}
                      onChange={(e) => setScale(parseFloat(e.target.value))}
                      disabled={ocrLoading}
                      className="w-full rounded-md border border-line bg-white px-2.5 py-1.5 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                    >
                      <option value={2.0}>2.0x (標準)</option>
                      <option value={3.0}>3.0x (高解像度 / 既定)</option>
                      <option value={4.0}>4.0x (超高解像度)</option>
                    </select>
                  </div>

                  {/* ページ分割モード (PSM) */}
                  <div>
                    <label className="block text-xs font-medium text-ink-muted mb-1">
                      ページ分割モード (PSM)
                    </label>
                    <select
                      value={psm}
                      onChange={(e) => setPsm(e.target.value)}
                      disabled={ocrLoading}
                      className="w-full rounded-md border border-line bg-white px-2.5 py-1.5 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                    >
                      {PSM_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 前処理 (二値化) */}
                  <div className="flex items-end pb-1.5">
                    <label className="flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={binarize}
                        onChange={(e) => setBinarize(e.target.checked)}
                        disabled={ocrLoading}
                        className="rounded border-line text-accent focus:ring-accent"
                      />
                      <span>グレースケール＋Otsu二値化</span>
                    </label>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleRunOcr}
                    disabled={ocrLoading}
                    className="rounded-md bg-accent text-white px-4 py-2 text-xs sm:text-sm font-medium hover:bg-accent-strong disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {ocrLoading
                      ? "OCR処理中（しばらくお待ちください）..."
                      : "OCRを試す（時間がかかります）"}
                  </button>
                </div>
              </div>
            </div>

            {ocrLoading && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-md text-sm text-amber-800">
                Tesseract.js で画像化（scale: {scale}x, 二値化: {binarize ? "ON" : "OFF"}, PSM: {psm}）および日本語 OCR を実行中です。しばらくお待ちください...
              </div>
            )}

            {ocrError && (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-700">
                <strong>OCRエラー:</strong> {ocrError}
              </div>
            )}

            {/* OCR候補の抽出結果一覧 */}
            {ocrPages.length > 0 && (
              <div className="border border-line rounded-lg p-5 bg-white space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-ink">
                      OCRテキストからの所有者・持分候補抽出（試作パーサー）
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      OCRテキストから罫線に頼らず「共有者・持分・氏名」のパターンで抽出した結果です。
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 bg-zinc-100 rounded border border-line text-ink">
                    抽出候補: {ocrCandidates.length} 件
                  </span>
                </div>

                {ocrCandidates.length === 0 ? (
                  <div className="text-xs text-ink-muted bg-zinc-50 p-4 rounded-md border border-line">
                    所有者・持分の候補は検出されませんでした（持分の記載が見当たらないか、文字認識の状態をご確認ください）。
                  </div>
                ) : (
                  <div className="space-y-3">
                    {ocrCandidates.map((candidate, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-lg border border-line bg-zinc-50/60 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-ink-muted font-medium">
                                氏名:
                              </span>
                              <span className="font-bold text-base text-ink">
                                {candidate.name}
                              </span>
                            </div>
                            <span className="inline-flex items-center text-[11px] font-semibold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
                              誤読の可能性あり・要確認
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="text-ink-muted font-medium">
                              持分:
                            </span>
                            <span className="font-bold text-sm text-ink bg-white px-2.5 py-0.5 rounded border border-line">
                              {candidate.shareText}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-ink-muted text-[11px]">
                          <div>
                            <span className="font-medium text-ink">住所: </span>
                            <span>{candidate.address || "（住所なし）"}</span>
                          </div>
                          <div>
                            <span className="font-medium text-ink">
                              登記の目的（推定）:{" "}
                            </span>
                            <span>{candidate.purposeGuess || "（なし）"}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 各ページの生テキスト & OCR生テキスト */}
            <div className="space-y-4">
              {pages.map((text, idx) => (
                <div
                  key={idx}
                  className="border border-line rounded-lg p-4 bg-white space-y-2 shadow-xs"
                >
                  <h3 className="text-sm font-semibold text-ink-muted">
                    Page {idx + 1}
                  </h3>
                  <pre className="p-3 bg-zinc-50 rounded border border-line text-xs font-mono whitespace-pre-wrap break-all text-ink">
                    {text || "（テキストなし、または画像のみのページ）"}
                  </pre>

                  {ocrPages[idx] !== undefined && (
                    <div className="mt-4 pt-4 border-t border-line space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-accent">
                          [OCR 認識結果] Page {idx + 1}
                        </h4>
                        {lastExecutedConfig && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                            <span className="bg-zinc-100 px-2 py-0.5 rounded border border-line">
                              解像度: {lastExecutedConfig.scale}x
                            </span>
                            <span className="bg-zinc-100 px-2 py-0.5 rounded border border-line">
                              二値化:{" "}
                              {lastExecutedConfig.binarize ? "ON (Otsu)" : "OFF"}
                            </span>
                            <span className="bg-zinc-100 px-2 py-0.5 rounded border border-line">
                              PSM: {psmLabel}
                            </span>
                            <span className="text-zinc-400">
                              ({lastExecutedConfig.executedAt})
                            </span>
                          </div>
                        )}
                      </div>
                      <pre className="p-3 bg-amber-50/50 rounded border border-amber-200 text-xs font-mono whitespace-pre-wrap break-all text-ink">
                        {ocrPages[idx] || "（OCRでもテキストが検出されませんでした）"}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
