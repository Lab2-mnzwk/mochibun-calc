import { describe, it, expect } from "vitest";
import { parseKouKuOwnersOcr, isCandidateName } from "./registry-parse-ocr";

const FIXTURE_1 = `権 利 部 ( 甲 区 ) (所 有 権 に 関 す る 事
順位 番号 登 記 の 目 的 受付 年 月 日 ・ 受 付 番号 権 利 者 そ の 他 の 事項
1 昭和 S$ 35 年 12 月 235 日 | 原因 昭和 SS 年 12 月 24 日 贈与
第 1678 号 共有 者
秋田 郡 五城目 町 関 口 字 仲 町 88 番地
持分 4 分 の 1
遠 謄 毅
埼玉 県 所沢 市 美原 町 六 丁目 613 番 地 124
4 分 の 1
森田 麻 子
順位 4 番 の 登記 を 移 記
遠 謄 俊郎 持分 全部 移転 平成 8 年 3 月 4 日 原因 平成 8 年 2 月 23 日 贈与
第 660 号 共有 者
秋田 郡 五 城目町 関 口 字 仲 町 88 番地
持分 2 0 分 の 1
遠 謄 毅
* 下線 の ある も の は 抹消 事項 で ある こと を 示す 。`;

const FIXTURE_2 = `2 番 登記 名 義人 住所 、 氏 名 変更 平成 24 年 8 月 22 日 | 原因 平成 14 年 3 月 3 日 氏名 変更
第 23294 号 平成 23 年 3 月 2 4 日 住所 移転
共有 者 遠 謄 順子 の 住所 氏名 広島 市 中 区 江 波 町
三 丁 目 4 番 5 号 サ ンラ イズ 江 波 20 2
松 本 順 子`;

const FIXTURE_3 = `権 利 部 ( 甲 区 ) (所 有 権 に 関 す る 事
1 所 有 権 保存 平成 9 年 2 月 10 日 所 有 者 秋田 郡 五城目 町 関 口 字 仲 町 88 番地
第 257 号 遠 藤 冬 美
順位 1 番 の 登記 を 移 記`;

const FIXTURE_4 = `共有 者
埼玉 県 所沢 市 美原 町 六 丁目 613 番 地 1242
持分 2 . 0 分 の 1
森田 麻 子`;

const FIXTURE_5 = `共有 者
秋田 県 北秋田 市 阿仁 町 中村 第 37 地割 104 ー 1 全部 事項 証明 書 ( 土地 ) 埼玉 県 所沢 市 美原 町 六 丁目 613 番 地 1242
持分 20 分 の 1
森田 麻 子`;

const FIXTURE_6 = `共有 者
秋田 郡 五城目 町 関 口 字 仲 町 88 番地
持分 2 0 分 の 2
遠 謄 道 子`;

describe("parseKouKuOwnersOcr", () => {
  it("フィクスチャ1: 複数の共有者・持分候補が正しく抽出されること", () => {
    const candidates = parseKouKuOwnersOcr([FIXTURE_1]);

    expect(candidates).toHaveLength(3);

    // 1件目
    expect(candidates[0]).toEqual({
      name: "遠謄毅",
      shareText: "4分の1",
      address: "秋田郡五城目町関口字仲町88番地",
      purposeGuess: null,
    });

    // 2件目
    expect(candidates[1]).toEqual({
      name: "森田麻子",
      shareText: "4分の1",
      address: "埼玉県所沢市美原町六丁目613番地124",
      purposeGuess: null,
    });

    // 3件目
    expect(candidates[2].name).toBe("遠謄毅");
    expect(candidates[2].shareText).toBe("20分の1");
    expect(candidates[2].address).toBe("秋田郡五城目町関口字仲町88番地");
    expect(candidates[2].purposeGuess).toContain("遠謄俊郎持分全部移転");
  });

  it("フィクスチャ2: 持分の行が存在しない付記行ブロックでは候補が0件になること", () => {
    const candidates = parseKouKuOwnersOcr([FIXTURE_2]);
    expect(candidates).toHaveLength(0);
  });

  it("フィクスチャ3: 単独所有者（所有権保存）で持分記載が無い場合は候補が0件になること", () => {
    const candidates = parseKouKuOwnersOcr([FIXTURE_3]);
    expect(candidates).toHaveLength(0);
  });

  it("1行の中に持分と氏名が同居している場合でも正しく抽出できること", () => {
    const text = `権利部（甲区）
共有者
東京都新宿区西新宿1-1-1
持分3分の1山田太郎
持分3分の2佐藤花子`;
    const candidates = parseKouKuOwnersOcr([text]);
    expect(candidates).toHaveLength(2);
    expect(candidates[0].name).toBe("山田太郎");
    expect(candidates[0].shareText).toBe("3分の1");
    expect(candidates[1].name).toBe("佐藤花子");
    expect(candidates[1].shareText).toBe("3分の2");
  });

  it("乙区が含まれる場合、乙区の前の甲区部分のみをパースすること", () => {
    const text = `権利部（甲区）
共有者
持分2分の1
田中次郎
権利部（乙区）
抵当権設定
持分4分の1
抵当太郎`;
    const candidates = parseKouKuOwnersOcr([text]);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].name).toBe("田中次郎");
    expect(candidates[0].shareText).toBe("2分の1");
  });

  it("フィクスチャ4: 持分の数字にOCRノイズの句読点（「20」の誤読「2.0」）が混入していても正しく認識されること", () => {
    const candidates = parseKouKuOwnersOcr([FIXTURE_4]);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toEqual({
      name: "森田麻子",
      shareText: "20分の1",
      address: "埼玉県所沢市美原町六丁目613番地1242",
      purposeGuess: null,
    });
  });

  it("フィクスチャ5: ページ境界で書類タイトル見出しが住所続きの文言と同じ行に連結されても、タイトル部分だけが除去されること", () => {
    const candidates = parseKouKuOwnersOcr([FIXTURE_5]);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].address).toBe("埼玉県所沢市美原町六丁目613番地1242");
    expect(candidates[0].address).not.toContain("全部事項証明書");
  });

  it("フィクスチャ6: 「道子」のように「道」を含む人名が住所と誤判定されず候補として抽出されること", () => {
    const candidates = parseKouKuOwnersOcr([FIXTURE_6]);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].name).toBe("遠謄道子");
    expect(candidates[0].shareText).toBe("20分の2");
  });
});

describe("isCandidateName", () => {
  it("一般的な日本人の氏名を true と判定すること", () => {
    expect(isCandidateName("山田太郎")).toBe(true);
    expect(isCandidateName("森田麻子")).toBe(true);
    expect(isCandidateName("遠謄毅")).toBe(true);
    expect(isCandidateName("田辺文吉")).toBe(true);
    expect(isCandidateName("町田一")).toBe(true);
  });

  it("住所や地名、数字、短すぎる・長すぎる文字列を false と判定すること", () => {
    expect(isCandidateName("東京都")).toBe(false); // 「都」を含む
    expect(isCandidateName("五城目町")).toBe(false); // 末尾が「町」
    expect(isCandidateName("北区")).toBe(false); // 末尾が「区」
    expect(isCandidateName("秋田郡")).toBe(false); // 「郡」を含む
    expect(isCandidateName("123番地")).toBe(false); // 数字・「番地」を含む
    expect(isCandidateName("六丁目")).toBe(false); // 「丁目」を含む
    expect(isCandidateName("あ")).toBe(false); // 1文字
    expect(isCandidateName("あいうえおかきくけ")).toBe(false); // 9文字以上
  });

  it("「道」を含むが行政区画ではない人名を true と判定すること", () => {
    expect(isCandidateName("遠藤道子")).toBe(true);
    expect(isCandidateName("道子")).toBe(true);
  });

  it("「北海道」は都道府県名として false と判定すること", () => {
    expect(isCandidateName("北海道")).toBe(false);
  });
});
