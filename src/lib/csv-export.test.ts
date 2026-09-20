import { describe, it, expect } from "vitest";
import { buildMochibunCsv, type CsvRow } from "./csv-export";

describe("buildMochibunCsv", () => {
  it("出力文字列の先頭が UTF-8 の BOM (\\uFEFF) であること", () => {
    const csv = buildMochibunCsv([]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });

  it("通常の行（カンマや改行を含まない）が正しく出力されること", () => {
    const rows: CsvRow[] = [
      {
        name: "遠藤健二",
        rawValue: "3分の1",
        reducedKotoba: undefined,
        commonKotoba: "6分の2",
        status: "valid",
      },
      {
        name: "田辺文吉",
        rawValue: "6分の2",
        reducedKotoba: "3分の1",
        commonKotoba: "6分の2",
        status: "valid",
      },
    ];

    const csv = buildMochibunCsv(rows);
    const expected =
      "\uFEFF共有者名,住所（参考）,入力した持分,約分,通分,備考\r\n" +
      "遠藤健二,,3分の1,,6分の2,\r\n" +
      "田辺文吉,,6分の2,3分の1,6分の2,";

    expect(csv).toBe(expected);
  });

  it("住所が設定されている行では、住所（参考）列に値が出力されること", () => {
    const rows: CsvRow[] = [
      {
        name: "遠藤健二",
        address: "長野県松本市中央二丁目4番5号",
        rawValue: "22分の1",
        commonKotoba: "22分の1",
        status: "valid",
      },
      {
        name: "山中太郎",
        rawValue: "22分の1",
        commonKotoba: "22分の1",
        status: "valid",
      },
    ];

    const csv = buildMochibunCsv(rows);
    const lines = csv.replace("\uFEFF", "").split("\r\n");

    expect(lines[1]).toBe(
      "遠藤健二,長野県松本市中央二丁目4番5号,22分の1,,22分の1,"
    );
    expect(lines[2]).toBe("山中太郎,,22分の1,,22分の1,");
  });

  it("共有者名にカンマを含む行が、ダブルクォートで囲まれて出力されること", () => {
    const rows: CsvRow[] = [
      {
        name: "山田, 太郎",
        rawValue: "2分の1",
        status: "valid",
        commonKotoba: "2分の1",
      },
    ];

    const csv = buildMochibunCsv(rows);
    const lines = csv.replace("\uFEFF", "").split("\r\n");

    expect(lines[1]).toBe('"山田, 太郎",,2分の1,,2分の1,');
  });

  it("ダブルクォートを含むフィールドが適切にエスケープされること", () => {
    const rows: CsvRow[] = [
      {
        name: '山田 "太郎"',
        rawValue: "1/2",
        status: "valid",
      },
    ];

    const csv = buildMochibunCsv(rows);
    const lines = csv.replace("\uFEFF", "").split("\r\n");

    expect(lines[1]).toBe('"山田 ""太郎""",,1/2,,,');
  });

  it("エラー行の備考にエラーメッセージが入ること", () => {
    const rows: CsvRow[] = [
      {
        name: "鈴木一郎",
        rawValue: "無効な持分",
        status: "error",
        errorMessage: "分数の形式として解釈できません",
      },
    ];

    const csv = buildMochibunCsv(rows);
    const lines = csv.replace("\uFEFF", "").split("\r\n");

    expect(lines[1]).toBe(
      "鈴木一郎,,無効な持分,,,分数の形式として解釈できません"
    );
  });

  it("summary を渡した場合、末尾に空行を挟んで合計行が追加されること", () => {
    const rows: CsvRow[] = [
      {
        name: "遠藤健二",
        rawValue: "2分の1",
        commonKotoba: "2分の1",
        status: "valid",
      },
      {
        name: "山中太郎",
        rawValue: "2分の1",
        commonKotoba: "2分の1",
        status: "valid",
      },
    ];

    const summary = {
      sumKotoba: "2分の2",
      statusMessage: "合計は1です。",
    };

    const csv = buildMochibunCsv(rows, summary);
    const expected =
      "\uFEFF共有者名,住所（参考）,入力した持分,約分,通分,備考\r\n" +
      "遠藤健二,,2分の1,,2分の1,\r\n" +
      "山中太郎,,2分の1,,2分の1,\r\n" +
      "\r\n" +
      "合計,,2分の2,,,合計は1です。";

    expect(csv).toBe(expected);
  });
});
