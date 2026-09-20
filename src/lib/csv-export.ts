export interface CsvRow {
  name: string; // 共有者名
  address?: string; // 住所（参考値。登記簿PDF取込時のみ設定されることがある）
  rawValue: string; // 入力した持分（原文のまま）
  reducedKotoba?: string; // 約分表記（原文と異なる場合のみ設定。同じなら未設定）
  commonKotoba?: string; // 通分表記（有効な行のみ）
  status: "valid" | "error";
  errorMessage?: string; // status が "error" のときのみ
}

/**
 * フィールド値を RFC4180 に準拠してエスケープします。
 * カンマ、ダブルクォート、改行を含む場合はダブルクォートで囲み、内部の " は "" に置換します。
 */
function escapeCsvField(value: string): string {
  if (value.includes('"') || value.includes(",") || value.includes("\r") || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * 検算画面の入力行およびサマリー情報から、RFC4180準拠・UTF-8 BOM付きのCSV文字列を生成します。
 */
export function buildMochibunCsv(
  rows: CsvRow[],
  summary?: { sumKotoba: string; statusMessage: string }
): string {
  const lines: string[] = [];

  // ヘッダー行
  lines.push(
    ["共有者名", "住所（参考）", "入力した持分", "約分", "通分", "備考"]
      .map(escapeCsvField)
      .join(",")
  );

  // データ行
  for (const row of rows) {
    const name = row.name ?? "";
    const address = row.address ?? "";
    const rawValue = row.rawValue ?? "";
    const reduced = row.reducedKotoba ?? "";
    const common = row.commonKotoba ?? "";
    const remark = row.status === "error" ? row.errorMessage ?? "" : "";

    lines.push(
      [name, address, rawValue, reduced, common, remark]
        .map(escapeCsvField)
        .join(",")
    );
  }

  // サマリー行（指定がある場合）
  if (summary) {
    // 空行を1行挟む
    lines.push("");
    // 合計行: 「合計」「」「summary.sumKotoba」「」「」「summary.statusMessage」
    lines.push(
      ["合計", "", summary.sumKotoba, "", "", summary.statusMessage]
        .map(escapeCsvField)
        .join(",")
    );
  }

  // UTF-8 BOM付き、\r\n 区切りで結合
  return "\uFEFF" + lines.join("\r\n");
}
