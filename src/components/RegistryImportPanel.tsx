"use client";

import { useState, useRef } from "react";
import { extractPdfText } from "@/lib/pdf-text";
import { extractPdfTextViaOcr } from "@/lib/pdf-ocr";
import {
  parseKouKuEntries,
  classifyCurrentOwners,
  type ClassifiedOwner,
} from "@/lib/registry-parse";
import {
  parseKouKuOwnersOcr,
  type OcrOwnerCandidate,
} from "@/lib/registry-parse-ocr";

interface RegistryImportPanelProps {
  onImport: (
    rows: { name: string; value: string; address?: string }[]
  ) => void;
  /** 入力欄（下部のリスト）に既に内容のある行が存在するか。true の場合、反映は追記になる */
  hasExistingRows?: boolean;
}

export default function RegistryImportPanel({
  onImport,
  hasExistingRows = false,
}: RegistryImportPanelProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noResult, setNoResult] = useState(false);
  const [owners, setOwners] = useState<ClassifiedOwner[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<boolean[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrAttempted, setOcrAttempted] = useState(false);
  const [ocrCandidates, setOcrCandidates] = useState<OcrOwnerCandidate[]>([]);
  const [ocrSelectedIndices, setOcrSelectedIndices] = useState<boolean[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setOwners([]);
    setSelectedIndices([]);
    setNoResult(false);
    setError(null);
    setSelectedFile(null);
    setOcrLoading(false);
    setOcrError(null);
    setOcrAttempted(false);
    setOcrCandidates([]);
    setOcrSelectedIndices([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);
    setNoResult(false);
    setOwners([]);
    setSelectedIndices([]);
    setSelectedFile(file);
    setOcrLoading(false);
    setOcrError(null);
    setOcrAttempted(false);
    setOcrCandidates([]);
    setOcrSelectedIndices([]);

    try {
      const pageTexts = await extractPdfText(file);
      const entries = parseKouKuEntries(pageTexts);
      const classified = classifyCurrentOwners(entries);

      if (classified.length === 0) {
        setNoResult(true);
      } else {
        setOwners(classified);
        // 初期値: current が true の行はチェック済み、false の行はチェックなし
        setSelectedIndices(classified.map((owner) => owner.current));
      }
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "PDFの読み込み中にエラーが発生しました"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTryOcr = async () => {
    if (!selectedFile) return;

    setOcrLoading(true);
    setOcrError(null);
    setOcrAttempted(true);
    setOcrCandidates([]);
    setOcrSelectedIndices([]);

    try {
      const ocrPageTexts = await extractPdfTextViaOcr(selectedFile);
      const candidates = parseKouKuOwnersOcr(ocrPageTexts);
      setOcrCandidates(candidates);
      // OCRは現存・移転済みの判定を行わないため、既定はすべて未選択にする
      setOcrSelectedIndices(candidates.map(() => false));
    } catch (err) {
      console.error(err);
      setOcrError(
        err instanceof Error
          ? err.message
          : "OCRの処理中にエラーが発生しました"
      );
    } finally {
      setOcrLoading(false);
    }
  };

  const handleToggle = (index: number) => {
    setSelectedIndices((prev) => {
      const next = [...prev];
      next[index] = !next[index];
      return next;
    });
  };

  const handleToggleOcr = (index: number) => {
    setOcrSelectedIndices((prev) => {
      const next = [...prev];
      next[index] = !next[index];
      return next;
    });
  };

  const handleApply = () => {
    const rowsToImport = owners
      .filter((_, idx) => selectedIndices[idx])
      .map((owner) => ({
        name: owner.name,
        value: owner.shareText,
        address: owner.address || undefined,
      }));

    if (rowsToImport.length > 0) {
      onImport(rowsToImport);
    }
    // 候補一覧は維持する（合計を見ながら選択を変えて反映し直せるようにするため）。
    // 閉じるのは「閉じる」ボタン（resetState）で明示的に行う。
  };

  const handleApplyOcr = () => {
    const rowsToImport = ocrCandidates
      .filter((_, idx) => ocrSelectedIndices[idx])
      .map((c) => ({
        name: c.name,
        value: c.shareText,
        address: c.address || undefined,
      }));

    if (rowsToImport.length > 0) {
      onImport(rowsToImport);
    }
    // 候補一覧は維持する（合計を見ながら選択を変えて反映し直せるようにするため）。
    // 閉じるのは「閉じる」ボタン（resetState）で明示的に行う。
  };

  const selectedCount = selectedIndices.filter(Boolean).length;
  const ocrSelectedCount = ocrSelectedIndices.filter(Boolean).length;
  const applyButtonLabel = (count: number) =>
    hasExistingRows
      ? `選択した内容を入力欄に追加する（${count} 件）`
      : `選択した内容を入力欄に反映する（${count} 件）`;

  return (
    <div className="space-y-4 rounded-lg border border-line bg-panel p-4 text-sm">
      <div>
        <label className="block text-xs font-semibold text-ink-muted mb-1.5">
          登記事項証明書のPDFファイルを選択
        </label>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf"
          onChange={handleFileChange}
          disabled={loading}
          className="block w-full text-xs text-ink-muted file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-line file:text-xs file:font-medium file:bg-surface file:text-ink hover:file:bg-panel file:cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        />
      </div>

      {loading && (
        <div className="text-xs text-ink-muted py-2">
          PDFを解析して甲区の共有者情報を抽出しています...
        </div>
      )}

      {error && (
        <div className="text-xs text-danger bg-danger-subtle p-3 rounded-md border border-danger-subtle-border">
          {error}
        </div>
      )}

      {noResult && (
        <div className="text-xs text-ink-muted bg-surface p-3 rounded-md border border-line space-y-2">
          <p>
            共有者の情報を検出できませんでした。書式が対応外か、テキストを含まないPDF（スキャン画像など）の可能性があります。
          </p>
          {!ocrAttempted && (
            <button
              type="button"
              onClick={handleTryOcr}
              disabled={ocrLoading || !selectedFile}
              className="inline-flex items-center justify-center rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-panel disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              スキャン画像として読み取りを試す（OCR）
            </button>
          )}
        </div>
      )}

      {ocrLoading && (
        <div className="text-xs text-ink-muted py-2">
          OCRでスキャン画像を読み取っています。数十秒〜数分かかることがあります…
        </div>
      )}

      {ocrError && (
        <div className="text-xs text-danger bg-danger-subtle p-3 rounded-md border border-danger-subtle-border">
          {ocrError}
        </div>
      )}

      {ocrAttempted && !ocrLoading && !ocrError && ocrCandidates.length === 0 && (
        <div className="text-xs text-ink-muted bg-surface p-3 rounded-md border border-line">
          OCRでも所有者・持分の情報を検出できませんでした。
        </div>
      )}

      {owners.length > 0 && (
        <div className="space-y-3">
          <div className="text-xs font-semibold text-ink">
            抽出された共有者候補（全 {owners.length} 件）
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {owners.map((owner, idx) => {
              const isChecked = selectedIndices[idx] ?? false;
              return (
                <label
                  key={idx}
                  className={[
                    "flex items-start gap-3 p-3 rounded-md border text-xs cursor-pointer transition-colors",
                    isChecked
                      ? "bg-surface border-line shadow-xs"
                      : "bg-zinc-50/70 border-line/60 opacity-80",
                  ].join(" ")}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleToggle(idx)}
                    className="mt-0.5 rounded border-line text-accent focus:ring-accent"
                  />
                  <div className="flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-ink text-sm">
                          {owner.name}
                        </span>
                        <span className="font-medium text-ink bg-panel px-2 py-0.5 rounded border border-line/60">
                          {owner.shareText || "（持分表記なし）"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-ink-muted">
                          順位 {owner.entryNo}番
                        </span>
                        <span
                          className={[
                            "px-2 py-0.5 rounded font-medium",
                            owner.current
                              ? "bg-success text-success-fg"
                              : "bg-neutral-strong text-ink-muted",
                          ].join(" ")}
                        >
                          {owner.current ? "現存と推定" : "移転済みと推定"}
                        </span>
                      </div>
                    </div>

                    {owner.address && (
                      <p className="text-ink-muted text-xs break-all">
                        {owner.address}
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          <p className="text-xs text-ink-muted">
            PDFのテキストから所有者・持分の候補を抜き出したものです。機械的な推定なので、必ず内容を確認してから反映してください。
          </p>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={handleApply}
              disabled={selectedCount === 0}
              className="inline-flex items-center justify-center rounded-md bg-accent text-white px-4 py-2 text-xs sm:text-sm font-medium hover:bg-accent-strong disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {applyButtonLabel(selectedCount)}
            </button>

            <button
              type="button"
              onClick={resetState}
              className="text-xs text-ink-muted hover:text-ink underline-offset-4 hover:underline"
            >
              閉じる
            </button>
          </div>
        </div>
      )}

      {ocrCandidates.length > 0 && (
        <div className="space-y-3">
          <div className="text-xs font-semibold text-ink">
            OCRによる抽出候補（全 {ocrCandidates.length} 件）
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {ocrCandidates.map((candidate, idx) => {
              const isChecked = ocrSelectedIndices[idx] ?? false;
              return (
                <label
                  key={idx}
                  className={[
                    "flex items-start gap-3 p-3 rounded-md border text-xs cursor-pointer transition-colors",
                    isChecked
                      ? "bg-surface border-line shadow-xs"
                      : "bg-zinc-50/70 border-line/60 opacity-80",
                  ].join(" ")}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleToggleOcr(idx)}
                    className="mt-0.5 rounded border-line text-accent focus:ring-accent"
                  />
                  <div className="flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-ink text-sm">
                          {candidate.name}
                        </span>
                        <span className="text-[10px] font-medium text-warning-fg bg-warning px-1.5 py-0.5 rounded">
                          誤読の可能性あり・要確認
                        </span>
                        <span className="font-medium text-ink bg-panel px-2 py-0.5 rounded border border-line/60">
                          {candidate.shareText || "（持分表記なし）"}
                        </span>
                      </div>
                      {candidate.purposeGuess && (
                        <span className="text-xs text-ink-muted">
                          {candidate.purposeGuess}
                        </span>
                      )}
                    </div>

                    {candidate.address && (
                      <p className="text-ink-muted text-xs break-all">
                        {candidate.address}
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          <p className="text-xs text-ink-muted">
            スキャン・撮影したPDFをOCRで読み取った候補です。氏名は誤読の可能性があります。現存・移転済みの判定は行っていないため、登記の目的欄を参考にしつつ、必ずご自身で内容を確認してから選択してください。
          </p>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={handleApplyOcr}
              disabled={ocrSelectedCount === 0}
              className="inline-flex items-center justify-center rounded-md bg-accent text-white px-4 py-2 text-xs sm:text-sm font-medium hover:bg-accent-strong disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {applyButtonLabel(ocrSelectedCount)}
            </button>

            <button
              type="button"
              onClick={resetState}
              className="text-xs text-ink-muted hover:text-ink underline-offset-4 hover:underline"
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
