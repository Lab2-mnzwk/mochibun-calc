"use client";

import { useState } from "react";
import {
  Fraction,
  parseFraction,
  sumDifference,
  toCommonDenominator,
} from "@/lib/fraction";

interface MochibunRow {
  id: string;
  name: string;
  value: string;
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
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((row) => row.id !== id));
  };

  const clearAll = () => {
    if (window.confirm("すべての入力をクリアして初期状態に戻しますか？")) {
      setRows([createEmptyRow(), createEmptyRow()]);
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
      <section>
        <h1 className="text-xl font-bold tracking-tight text-ink">
          持分の検算
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          共有持分を入力すると、合計が1になるかを検算します。
        </p>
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
              className="rounded-lg border border-line bg-white p-3 space-y-2 shadow-xs"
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
                  disabled={rows.length <= 1}
                  className="shrink-0 px-3 py-1.5 text-sm font-medium rounded-md border border-line text-danger hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors"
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
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-panel transition-colors"
        >
          ＋ 行を追加
        </button>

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
              ? "border-emerald-200 bg-emerald-50/70"
              : resultSummary.status === "under"
              ? "border-amber-200 bg-amber-50/70"
              : "border-rose-200 bg-rose-50/70",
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
                ? "text-emerald-800"
                : resultSummary.status === "under"
                ? "text-amber-800"
                : "text-rose-800",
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
      </footer>
    </div>
  );
}
