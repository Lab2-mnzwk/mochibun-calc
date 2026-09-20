import { describe, it, expect } from "vitest";
import {
  parseKouKuEntries,
  classifyCurrentOwners,
  type KoukuEntry,
} from "./registry-parse";

describe("parseKouKuEntries", () => {
  const FIXTURE_1 = `
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 権 利 部 （ 甲 区 ） （所 有 権 に 関 す る 事 項） ┃
┠─────┬────────────────┬───────────┬─────────────────────┨
┃順位番号 │ 登 記 の 目 的 │受付年月日・受付番号 │ 権 利 者 そ の 他 の 事 項 ┃
┠─────┼────────────────┼───────────┼─────────────────────┨
┃１ │山本源右エ門持分全部移転 │昭和２５年１月１０日 │原因 昭和２５年１月１０日売買 ┃
┃ │ │第４号 │共有者 岩手郡雫石町大字南畑第１８地割字境┃
┃ │ │ │ 田４８番地 ┃
┃ │ │ │ 持分１１分の１ ┃
┃ │ │ │ 山 中 太 郎 ┃
┃ │ │ │順位１８番の登記を移記 ┃
┠─────┼────────────────┼───────────┼─────────────────────┨
┃２ │岡田清三郎持分全部移転 │昭和３９年１月９日 │原因 昭和３９年１月９日売買 ┃
┃ │ │第４０号 │共有者 ┃
┃ │ │ │ 長野郡池田村大字桜井第６地割３２番地２ ┃
┃ │ │ │ 持分３３分の１ ┃
┃ │ │ │ 田 辺 文 吉 ┃
┃ │ │ │ 長野郡池田村大字桧木田第１１地割７４番地┃
┃ │ │ │ １ ┃
┃ │ │ │ ３３分の１ ┃
┃ │ │ │ 村 上 光 雄 ┃
┃ │ │ │順位３３番の登記を移記 ┃
`;

  const FIXTURE_2 = `
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 権 利 部 （ 甲 区 ） （所 有 権 に 関 す る 事 項） ┃
┠─────┬────────────────┬───────────┬─────────────────────┨
┃順位番号 │ 登 記 の 目 的 │受付年月日・受付番号 │ 権 利 者 そ の 他 の 事 項 ┃
┠─────┼────────────────┼───────────┼─────────────────────┨
┃２２ │遠藤毅持分全部移転 │令和３年４月１３日 │原因 令和２年４月７日相続 ┃
┃ │ │第２７４９号 │共有者 長野県松本市中央二丁目４番５号グリ┃
┃ │ │ │ ーンハイツＢ２０２号室 ┃
┃ │ │ │ 持分２２分の１ ┃
┃ │ │ │ 遠 藤 健 二 ┃
┠─────┼────────────────┼───────────┼─────────────────────┨
┃２３ │遠藤冬美持分全部移転 │令和７年１２月８日 │原因 令和５年５月６日相続 ┃
┃ │ │第６５７７号 │共有者 長野県塩尻市大字堀内字北原１２番地┃
┃ │ │ │ １ｍａｐｌｅｃｏｕｒｔＢ－２０２号 ┃
┃ │ │ │ 持分２２分の１ ┃
┃ │ │ │ 高 木 健 二 ┃
┃ ├────────────────┼───────────┼─────────────────────┨
┃付記１号 │２３番登記名義人表示変更 │令和８年３月１３日 │原因 令和８年３月１３日申出 ┃
┃ │ │第１１４６号 │氏名 高木健二（遠藤健二） ┃
┗━━━━━┷━━━━━━━━━━━━━━━━┷━━━━━━━━━━━┷━━━━━━━━━━━━━━━━━━━━━┛
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 権 利 部 （ 乙 区 ） （所 有 権 以 外 の 権 利 に 関 す る 事 項） ┃
`;

  it("フィクスチャ1: 単独の共有者と複数の共有者・住所の行またぎを抽出できる", () => {
    const entries = parseKouKuEntries([FIXTURE_1]);

    expect(entries.length).toBe(2);

    // entry 1
    expect(entries[0].entryNo).toBe("１");
    expect(entries[0].purpose).toBe("山本源右エ門持分全部移転");
    expect(entries[0].owners).toHaveLength(1);
    expect(entries[0].owners[0]).toEqual({
      name: "山中太郎",
      shareText: "持分１１分の１",
      address: "岩手郡雫石町大字南畑第１８地割字境田４８番地",
    });

    // entry 2
    expect(entries[1].entryNo).toBe("２");
    expect(entries[1].purpose).toBe("岡田清三郎持分全部移転");
    expect(entries[1].owners).toHaveLength(2);
    expect(entries[1].owners[0]).toEqual({
      name: "田辺文吉",
      shareText: "持分３３分の１",
      address: "長野郡池田村大字桜井第６地割３２番地２",
    });
    expect(entries[1].owners[1]).toEqual({
      name: "村上光雄",
      shareText: "３３分の１",
      address: "長野郡池田村大字桧木田第１１地割７４番地１",
    });
  });

  it("フィクスチャ2: 付記行が参考情報（note）付きの独立エントリとして保持され、乙区より後ろが対象範囲外になることを確認する", () => {
    const entries = parseKouKuEntries([FIXTURE_2]);

    expect(entries.length).toBe(3);

    // entry 22
    expect(entries[0].entryNo).toBe("２２");
    expect(entries[0].purpose).toBe("遠藤毅持分全部移転");
    expect(entries[0].owners).toHaveLength(1);
    expect(entries[0].owners[0]).toEqual({
      name: "遠藤健二",
      shareText: "持分２２分の１",
      address: "長野県松本市中央二丁目４番５号グリーンハイツＢ２０２号室",
    });
    expect(entries[0].isFuki).toBeUndefined();

    // entry 23
    expect(entries[1].entryNo).toBe("２３");
    expect(entries[1].purpose).toBe("遠藤冬美持分全部移転");
    expect(entries[1].owners).toHaveLength(1);
    expect(entries[1].owners[0]).toEqual({
      name: "高木健二",
      shareText: "持分２２分の１",
      address: "長野県塩尻市大字堀内字北原１２番地１ｍａｐｌｅｃｏｕｒｔＢ－２０２号",
    });

    // 付記１号：現存・移転済み判定の対象にはしないが、参考情報として note に保持する
    expect(entries[2].entryNo).toBe("付記１号");
    expect(entries[2].purpose).toBe("２３番登記名義人表示変更");
    expect(entries[2].owners).toEqual([]);
    expect(entries[2].isFuki).toBe(true);
    expect(entries[2].note).toBe("氏名 高木健二（遠藤健二）");
  });

  it("付記エントリはclassifyCurrentOwnersの対象に含まれないこと（回帰確認）", () => {
    const entries = parseKouKuEntries([FIXTURE_2]);
    const classified = classifyCurrentOwners(entries);
    expect(classified).toHaveLength(2);
    expect(classified.every((o) => o.entryNo !== "付記１号")).toBe(true);
  });

  it("複数ページに分割されている場合も正しく結合して抽出できる", () => {
    const page1 = `
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ 権 利 部 （ 甲 区 ） （所 有 権 に 関 す る 事 項） ┃
┠─────┬────────────────┬───────────┬─────────────────────┨
┃順位番号 │ 登 記 の 目 的 │受付年月日・受付番号 │ 権 利 者 そ の 他 の 事 項 ┃
┠─────┼────────────────┼───────────┼─────────────────────┨
┃１ │山本源右エ門持分全部移転 │昭和２５年１月１０日 │原因 昭和２５年１月１０日売買 ┃
┃ │ │第４号 │共有者 岩手郡雫石町大字南畑第１８地割字境┃
┃ │ │ │ 田４８番地 ┃
┃ │ │ │ 持分１１分の１ ┃
┃ │ │ │ 山 中 太 郎 ┃
`;
    const page2 = `
┠─────┼────────────────┼───────────┼─────────────────────┨
┃２ │岡田清三郎持分全部移転 │昭和３９年１月９日 │原因 昭和３９年１月９日売買 ┃
┃ │ │第４０号 │共有者 ┃
┃ │ │ │ 長野郡池田村大字桜井第６地割３２番地２ ┃
┃ │ │ │ 持分３３分の１ ┃
┃ │ │ │ 田 辺 文 吉 ┃
`;
    const entries = parseKouKuEntries([page1, page2]);
    expect(entries).toHaveLength(2);
    expect(entries[0].entryNo).toBe("１");
    expect(entries[1].entryNo).toBe("２");
  });

  it("甲区が存在しないテキストの場合は空配列を返す", () => {
    const text = `
表 示 部 （土 地 の 表 示）
所在 岩手県岩手郡雫石町
`;
    expect(parseKouKuEntries([text])).toEqual([]);
  });
});

describe("classifyCurrentOwners", () => {
  it("持分の現存・移転済みを正しく判定できる", () => {
    const entries: KoukuEntry[] = [
      {
        entryNo: "1",
        purpose: "山本源右エ門持分全部移転",
        owners: [
          {
            name: "山中太郎",
            shareText: "持分１１分の１",
            address: "岩手郡雫石町大字南畑第１８地割字境田４８番地",
          },
        ],
      },
      {
        entryNo: "2",
        purpose: "岡田清三郎持分全部移転",
        owners: [
          {
            name: "田辺文吉",
            shareText: "持分３３分の１",
            address: "長野郡池田村大字桜井第６地割３２番地２",
          },
          {
            name: "村上光雄",
            shareText: "３３分の１",
            address: "長野郡池田村大字桧木田第１１地割７４番地１",
          },
        ],
      },
      {
        entryNo: "16",
        purpose: "田辺文吉持分全部移転",
        owners: [
          {
            name: "田辺京子",
            shareText: "持分３３分の１",
            address: "長野郡池田村大字桜井第６地割３２番地２",
          },
        ],
      },
      {
        entryNo: "20",
        purpose: "山中太郎持分全部移転",
        owners: [
          {
            name: "山中勝徳",
            shareText: "持分１１分の１",
            address: "岩手郡雫石町大字南畑第１８地割字境田４８番地",
          },
        ],
      },
      {
        entryNo: "21",
        purpose: "所有権保存",
        owners: [
          {
            name: "テスト所有者",
            shareText: "持分１分の１",
            address: "テスト住所",
          },
        ],
      },
    ];

    const classified = classifyCurrentOwners(entries);

    expect(classified).toHaveLength(6);

    // 山中太郎（entryNo "1"）: 後の entry "20" で「山中太郎持分全部移転」があるため false
    expect(classified[0]).toEqual({
      name: "山中太郎",
      shareText: "持分１１分の１",
      address: "岩手郡雫石町大字南畑第１８地割字境田４８番地",
      entryNo: "1",
      current: false,
    });

    // 田辺文吉（entryNo "2"）: 後の entry "16" で「田辺文吉持分全部移転」があるため false
    expect(classified[1]).toEqual({
      name: "田辺文吉",
      shareText: "持分３３分の１",
      address: "長野郡池田村大字桜井第６地割３２番地２",
      entryNo: "2",
      current: false,
    });

    // 村上光雄（entryNo "2"）: 移転記録がないため true
    expect(classified[2]).toEqual({
      name: "村上光雄",
      shareText: "３３分の１",
      address: "長野郡池田村大字桧木田第１１地割７４番地１",
      entryNo: "2",
      current: true,
    });

    // 田辺京子（entryNo "16"）: 移転記録がないため true
    expect(classified[3]).toEqual({
      name: "田辺京子",
      shareText: "持分３３分の１",
      address: "長野郡池田村大字桜井第６地割３２番地２",
      entryNo: "16",
      current: true,
    });

    // 山中勝徳（entryNo "20"）: 移転記録がないため true
    expect(classified[4]).toEqual({
      name: "山中勝徳",
      shareText: "持分１１分の１",
      address: "岩手郡雫石町大字南畑第１８地割字境田４８番地",
      entryNo: "20",
      current: true,
    });

    // テスト所有者（entryNo "21", purpose: "所有権保存"）: エラーにならず current: true
    expect(classified[5]).toEqual({
      name: "テスト所有者",
      shareText: "持分１分の１",
      address: "テスト住所",
      entryNo: "21",
      current: true,
    });
  });
});
