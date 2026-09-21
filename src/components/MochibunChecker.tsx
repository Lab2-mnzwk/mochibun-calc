"use client";

import { useState } from "react";
import {
  Fraction,
  parseFraction,
  sumDifference,
  toCommonDenominator,
} from "@/lib/fraction";
import RegistryImportPanel from "@/components/RegistryImportPanel";
import ThemeToggle from "@/components/ThemeToggle";
import { buildMochibunCsv, type CsvRow } from "@/lib/csv-export";

interface MochibunRow {
  id: string;
  name: string;
  value: string;
  /** 登記簿PDF取込時にのみ設定される参考値。手入力では設定しない */
  address?: string;
}

interface ParsedRowResult {
  row: MochibunRow;
  status: "empty" | "valid" | "error";
  fraction?: Fraction;
  errorMessage?: string;
  commonFraction?: Fraction;
}

let nextRowId = 1;

function createEmptyRow(): MochibunRow {
  return {
    id: `row-${nextRowId++}`,
    name: "",
    value: "",
  };
}

export default function MochibunChecker() {
  const [rows, setRows] = useState<MochibunRow[]>(() => [
    createEmptyRow(),
    createEmptyRow(),
  ]);

  const updateRow = (id: string, field: "name" | "value", val: string) => {
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: val } : row))
    );
  };

  const addRow = () => {
    setRows((prev) => [...prev, createEmptyRow()]);
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((row) => row.id !== id));
  };

  const clearAll = () => {
    if (window.confirm("すべての入力をクリアして初期状態に戻しますか？")) {
      setRows([createEmptyRow(), createEmptyRow()]);
    }
  };

  const exportCsv = () => {
    const csvRows: CsvRow[] = parsedRows
      .filter((item) => item.status !== "empty")
      .map((item) => {
        const { row, status, fraction, errorMessage, commonFraction } = item;
        const reduced = fraction?.toReduced();
        const reducedKotoba =
          fraction && reduced && !reduced.equalsExact(fraction)
            ? reduced.toKotoba()
            : undefined;

        if (status === "valid") {
          return {
            name: row.name,
            address: row.address,
            rawValue: row.value,
            reducedKotoba,
            commonKotoba: commonFraction?.toKotoba(),
            status: "valid",
          };
        } else {
          return {
            name: row.name,
            address: row.address,
            rawValue: row.value,
            reducedKotoba,
            commonKotoba: undefined,
            status: "error",
            errorMessage,
          };
        }
      });

    const summary = resultSummary
      ? {
          sumKotoba: resultSummary.sumKotoba,
          statusMessage: resultSummary.statusMessage,
        }
      : undefined;

    const csvString = buildMochibunCsv(csvRows, summary);
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mochibun-kensan.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImport = (
    importedRows: { name: string; value: string; address?: string }[]
  ) => {
    const isAllEmpty = rows.every(
      (r) => r.name.trim() === "" && r.value.trim() === ""
    );

    // 既存の行と氏名・持分が完全に一致するものは、反映のやり直し等による
    // 重複追加を避けるためスキップする（住所は一致判定に使わない）
    const existingKeys = new Set(
      rows.map((r) => `${r.name.trim()}\u0000${r.value.trim()}`)
    );
    const dedupedImportedRows = importedRows.filter(
      (item) =>
        !existingKeys.has(`${item.name.trim()}\u0000${item.value.trim()}`)
    );

    const newRows: MochibunRow[] = dedupedImportedRows.map((item) => ({
      id: `row-${nextRowId++}`,
      name: item.name,
      value: item.value,
      address: item.address,
    }));

    if (isAllEmpty) {
      setRows(newRows.length > 0 ? newRows : [createEmptyRow(), createEmptyRow()]);
    } else if (newRows.length > 0) {
      setRows((prev) => [...prev, ...newRows]);
    }
  };

  // 各行をパース
  const rawParsedRows: ParsedRowResult[] = rows.map((row) => {
    const trimmed = row.value.trim();
    if (trimmed.length === 0) {
      return { row, status: "empty" };
    }
    try {
      const f = parseFraction(row.value);
      return { row, status: "valid", fraction: f };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "分数の形式として解釈できませんでした";
      return { row, status: "error", errorMessage: message };
    }
  });

  // 有効な行を抽出
  const validIndices: number[] = [];
  const validFractions: Fraction[] = [];
  rawParsedRows.forEach((item, index) => {
    if (item.status === "valid" && item.fraction) {
      validIndices.push(index);
      validFractions.push(item.fraction);
    }
  });

  // 有効行の通分
  const commonFractions =
    validFractions.length > 0 ? toCommonDenominator(validFractions) : [];

  const parsedRows: ParsedRowResult[] = rawParsedRows.map((item, index) => {
    const validPos = validIndices.indexOf(index);
    if (validPos !== -1) {
      return {
        ...item,
        commonFraction: commonFractions[validPos],
      };
    }
    return item;
  });

  const hasInvalidRow = parsedRows.some((r) => r.status === "error");
  const hasValidRows = validFractions.length > 0;
  const hasExistingRows = rows.some(
    (r) => r.name.trim() !== "" || r.value.trim() !== ""
  );

  // 検算結果の計算
  let resultSummary: {
    sumKotoba: string;
    sumReducedKotoba?: string;
    status: "equal" | "under" | "over";
    statusMessage: string;
    statusReducedMessage?: string;
  } | null = null;

  if (hasValidRows) {
    const commonDen = commonFractions[0].denominator;
    const sumNum = commonFractions.reduce(
      (acc, f) => acc + f.numerator,
      BigInt(0)
    );
    const sumFraction = new Fraction(sumNum, commonDen);
    const sumReduced = sumFraction.toReduced();

    const sumKotoba = sumFraction.toKotoba();
    const sumReducedKotoba = !sumReduced.equalsExact(sumFraction)
      ? sumReduced.toKotoba()
      : undefined;

    const diff = sumDifference(validFractions);

    if (diff.numerator === BigInt(0)) {
      resultSummary = {
        sumKotoba,
        sumReducedKotoba: undefined,
        status: "equal",
        statusMessage: "合計は1です。",
      };
    } else if (diff.numerator > BigInt(0)) {
      // 1未満（不足）
      const diffNum = commonDen - sumNum;
      const diffFraction = new Fraction(diffNum, commonDen);
      const diffReduced = diffFraction.toReduced();
      const diffKotoba = diffFraction.toKotoba();
      const diffReducedKotoba = !diffReduced.equalsExact(diffFraction)
        ? `（約分すると ${diffReduced.toKotoba()}）`
        : "";

      resultSummary = {
        sumKotoba,
        sumReducedKotoba,
        status: "under",
        statusMessage: `1に対して ${diffKotoba} 不足しています。`,
        statusReducedMessage: diffReducedKotoba || undefined,
      };
    } else {
      // 1超（超過）
      const diffNum = sumNum - commonDen;
      const diffFraction = new Fraction(diffNum, commonDen);
      const diffReduced = diffFraction.toReduced();
      const diffKotoba = diffFraction.toKotoba();
      const diffReducedKotoba = !diffReduced.equalsExact(diffFraction)
        ? `（約分すると ${diffReduced.toKotoba()}）`
        : "";

      resultSummary = {
        sumKotoba,
        sumReducedKotoba,
        status: "over",
        statusMessage: `1を ${diffKotoba} 超過しています。`,
        statusReducedMessage: diffReducedKotoba || undefined,
      };
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. タイトルと説明 */}
      <section className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">
            持分の検算
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            共有持分を入力すると、合計が1になるかを検算します。
          </p>
        </div>
        <ThemeToggle />
      </section>

      {/* 機能と使い方 */}
      <section>
        <details className="group rounded-lg border border-line bg-surface p-3 shadow-xs [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer items-center justify-between text-sm font-semibold text-ink select-none hover:text-accent transition-colors">
            <span>機能と使い方</span>
            <span className="text-xs text-ink-muted transition-transform group-open:rotate-180">
              ▼
            </span>
          </summary>
          <div className="mt-3 pt-3 border-t border-line space-y-4 text-sm text-ink-muted">
            <div>
              <p className="font-semibold text-ink mb-1">何のためのツールか</p>
              <p>
                相続を何代か重ねた不動産では、共有持分が「1000分の333」のように細かく分かれ、
                分母が十数桁に膨らむことがあります。このツールは分数を分数のまま（小数に直さずに）
                計算するため、桁が大きくなっても誤差なく、全員分の持分が合計1になっているかを
                検算できます。
              </p>
            </div>
            <div>
              <p className="font-semibold text-ink mb-1">使い方</p>
              <p>
                ① 共有者名と持分を入力するか、登記事項証明書のPDFから読み込みます<br />
                ② 合計が1になっているか、画面の表示で確認します<br />
                ③ 必要に応じて、結果をCSVでダウンロードします
              </p>
            </div>
            <div>
              <p className="font-semibold text-ink mb-1">持分の入力形式</p>
              <p>
                「3分の1」「1/3」のような表記のほか、全角の数字や「１／３」、「持分 3分の1」の
                ような前置きにも対応しています。入力した表記はそのまま残り、自動で約分・整形は
                しません（約分・通分した形は参考として別途表示します）。
              </p>
            </div>
            <div>
              <p className="font-semibold text-ink mb-1">登記事項証明書からの読み込みについて</p>
              <p>
                PDFのテキストが読み取れる場合はそこから、読み取れない紙面スキャンのPDFの場合は
                OCR（画像からの文字認識）で、共有者・持分の候補を抽出します。OCRでの抽出は誤読が
                起こりうるため、候補には「誤読の可能性あり・要確認」の注記を付け、初期状態では
                未選択にしています。抽出結果はあくまで候補であり、内容を確認したうえで反映して
                ください。
              </p>
            </div>
            <div>
              <p className="font-semibold text-ink mb-1">やらないこと</p>
              <p>
                相続分の算出や相続人の特定、権利関係の法的判断は行いません。入力・読み込みした
                持分の合計を検算するだけのツールです。現存・移転済みの判定も参考情報であり、
                最終的な確認は必ずご自身で行ってください。
              </p>
            </div>
            <div>
              <p className="font-semibold text-ink mb-1">データの扱い</p>
              <p>
                入力・読み込んだ内容はすべてブラウザの中だけで処理され、サーバーへの送信や保存は
                行いません。画面を閉じると内容は消えます。
              </p>
            </div>
          </div>
        </details>
      </section>

      {/* 不動産登記事項証明書から読み込む */}
      <section>
        <details className="group rounded-lg border border-line bg-surface p-3 shadow-xs [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer items-center justify-between text-sm font-semibold text-ink select-none hover:text-accent transition-colors">
            <span>不動産登記事項証明書から読み込む</span>
            <span className="text-xs text-ink-muted transition-transform group-open:rotate-180">
              ▼
            </span>
          </summary>
          <div className="mt-3 pt-3 border-t border-line">
            <RegistryImportPanel onImport={handleImport} hasExistingRows={hasExistingRows} />
          </div>
        </details>
      </section>

      {/* 2. 入力行の一覧 */}
      <section className="space-y-3">
        {parsedRows.map((item, index) => {
          const { row, status, fraction, errorMessage, commonFraction } = item;
          const reduced = fraction?.toReduced();
          const showReduced =
            status === "valid" && fraction && reduced && !reduced.equalsExact(fraction);
          const showCommon = status === "valid" && commonFraction;

          return (
            <div
              key={row.id}
              className="rounded-lg border border-line bg-surface p-3 space-y-2 shadow-xs"
            >
              <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                <span className="text-xs font-semibold text-ink-muted w-6 shrink-0">
                  #{index + 1}
                </span>

                <input
                  type="text"
                  value={row.name}
                  onChange={(e) => updateRow(row.id, "name", e.target.value)}
                  placeholder="共有者名（任意）"
                  className="w-full sm:w-1/3 rounded-md border border-line px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                />

                <input
                  type="text"
                  value={row.value}
                  onChange={(e) => updateRow(row.id, "value", e.target.value)}
                  placeholder="例：3分の1、1/3"
                  className={[
                    "flex-1 w-full rounded-md border px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-1",
                    status === "error"
                      ? "border-danger focus:border-danger focus:ring-danger"
                      : "border-line focus:border-accent focus:ring-accent",
                  ].join(" ")}
                />

                <button
                  type="button"
                  onClick={() => removeRow(row.id)}
                  className="shrink-0 px-3 py-1.5 text-sm font-medium rounded-md border border-line text-danger hover:bg-danger-subtle disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors"
                  aria-label={`行 ${index + 1} を削除`}
                >
                  削除
                </button>
              </div>

              {/* 参考表示エリア */}
              {status === "error" && errorMessage && (
                <div className="pl-0 sm:pl-8 text-xs text-danger font-medium">
                  {errorMessage}
                </div>
              )}

              {row.address && (
                <div className="pl-0 sm:pl-8 text-xs text-ink-muted break-all">
                  住所（参考）：{row.address}
                </div>
              )}

              {status === "valid" && (showReduced || showCommon) && (
                <div className="pl-0 sm:pl-8 text-xs text-ink-muted flex flex-wrap items-center gap-x-4 gap-y-1">
                  {showReduced && (
                    <span>
                      約分：<strong className="text-ink">{reduced.toKotoba()}</strong>
                    </span>
                  )}
                  {showCommon && (
                    <span>
                      通分：<strong className="text-ink">{commonFraction.toKotoba()}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* 3. ボタンエリア */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center justify-center rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-panel transition-colors"
          >
            ＋ 行を追加
          </button>

          <button
            type="button"
            onClick={exportCsv}
            disabled={!hasValidRows && !hasInvalidRow}
            className="inline-flex items-center justify-center rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-panel disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            CSVをダウンロード
          </button>
        </div>

        <button
          type="button"
          onClick={clearAll}
          className="text-sm text-ink-muted hover:text-danger transition-colors underline-offset-4 hover:underline"
        >
          すべてクリア
        </button>
      </section>

      {/* 4. 検算結果 */}
      {resultSummary && (
        <section
          className={[
            "rounded-lg border p-4 space-y-3",
            resultSummary.status === "equal"
              ? "border-success-border bg-success/70"
              : resultSummary.status === "under"
              ? "border-warning-border bg-warning/70"
              : "border-over-border bg-over/70",
          ].join(" ")}
          aria-live="polite"
        >
          <div className="text-sm font-medium text-ink">
            合計：{resultSummary.sumKotoba}
            {resultSummary.sumReducedKotoba && (
              <span className="ml-1 text-ink-muted font-normal">
                （約分すると {resultSummary.sumReducedKotoba}）
              </span>
            )}
          </div>

          <div
            className={[
              "text-base sm:text-lg font-bold tracking-tight",
              resultSummary.status === "equal"
                ? "text-success-fg"
                : resultSummary.status === "under"
                ? "text-warning-fg"
                : "text-over-fg",
            ].join(" ")}
          >
            {resultSummary.statusMessage}
            {resultSummary.statusReducedMessage && (
              <span className="ml-1.5 text-sm font-normal text-ink-muted inline-block">
                {resultSummary.statusReducedMessage}
              </span>
            )}
          </div>

          {hasInvalidRow && (
            <p className="border-t border-line/60 pt-2 text-xs text-ink-muted">
              読み取れない行があります。その行は合計に含めていません。
            </p>
          )}
        </section>
      )}

      {/* 5. ページ末尾の注記 */}
      <footer className="border-t border-line pt-4 space-y-1 text-xs text-ink-muted">
        <p>入力内容はブラウザ内でのみ処理され、サーバーには送信・保存されません。</p>
        <p>
          このツールは入力された持分の合計を検算するだけで、相続分の算出や権利関係の判断は行いません。
        </p>
        <p className="text-right">
          © 2026{" "}
          <a
            href="https://lab-2.jp"
            target="_blank"
            rel="noopener noreferrer"
            className="text-ink-muted hover:text-accent underline-offset-2 hover:underline transition-colors"
          >
            Lab_2
          </a>
        </p>
      </footer>
    </div>
  );
}
