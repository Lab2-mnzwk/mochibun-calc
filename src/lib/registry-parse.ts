export interface KoukuOwner {
  name: string; // 氏名（文字間の空白は除去したもの。例: "山中太郎"）
  shareText: string; // 持分の生テキスト（例: "持分１１分の１" や "３３分の１"。正規化はしない）
  address: string; // 住所の生テキスト（複数行にまたがる場合は空白を挟まず連結）
}

export interface KoukuEntry {
  entryNo: string; // 順位番号（例: "２２"。全角のままでよい）。付記行の場合は "付記１号" のような生テキスト
  purpose: string; // 登記の目的の生テキスト（例: "遠藤毅持分全部移転"、付記行なら "２３番登記名義人表示変更" 等）
  owners: KoukuOwner[]; // 付記行の場合は常に空配列
  /**
   * 付記行（登記名義人の住所・氏名変更など）かどうか。現存・移転済みの自動判定には使わない
   * （同一人物かどうかの確定は行わないという方針のため）。true のときのみ note に意味がある。
   */
  isFuki?: boolean;
  /** 付記行の「権利者その他の事項」欄を生テキストのまま連結したもの（参考情報）。isFuki が true のときのみ設定される */
  note?: string;
}

export interface ClassifiedOwner extends KoukuOwner {
  entryNo: string; // この共有者が登場した順位番号
  current: boolean; // true: 後の順位番号で移転された記録が無い（現存すると推定）/ false: 後の順位番号で「本人の氏名+持分全部移転」が登記の目的に現れる（移転済みと推定）
}

function cleanHeaderLine(line: string): string {
  return line.replace(
    /[\s　┏━┃┠─┼┨┗┷┛│├┬┤┴┼┌┬┐└┴┘├┼┤═║╔╦╗╚╩╝╠╬╣\(\)（）]/g,
    ""
  );
}

function isKouKuHeader(line: string): boolean {
  return cleanHeaderLine(line).includes("権利部甲区");
}

function isOtsuKuHeader(line: string): boolean {
  return cleanHeaderLine(line).includes("権利部乙区");
}

function isEntryNo(text: string): boolean {
  return /^[0-9０-９]+$/.test(text);
}

function isFuki(text: string): boolean {
  return text.includes("付記");
}

function isIgnoredLine(text: string): boolean {
  return text.startsWith("原因") || text.includes("番の登記を移記");
}

function isOwnerStartLine(text: string): boolean {
  return text.includes("共有者");
}

function isShareLine(text: string): boolean {
  return text.startsWith("持分") || /[0-9０-９]+分の[0-9０-９]+/.test(text);
}

function isNameLine(text: string): boolean {
  const parts = text.split(/[\s　]+/);
  return parts.length >= 2 && parts.every((p) => p.length === 1);
}

/**
 * 登記簿PDFから抽出したテキストから、甲区（所有権に関する事項）の
 * 各順位番号ごとの登記目的および共有者情報（氏名・持分・住所）を機械的に抽出します。
 */
export function parseKouKuEntries(pageTexts: string[]): KoukuEntry[] {
  const allText = pageTexts.join("\n");
  const lines = allText.split(/\r?\n/);

  let startIndex = -1;
  let endIndex = -1;

  for (let i = 0; i < lines.length; i++) {
    if (startIndex === -1) {
      if (isKouKuHeader(lines[i])) {
        startIndex = i;
      }
    } else {
      if (isOtsuKuHeader(lines[i])) {
        endIndex = i;
        break;
      }
    }
  }

  if (startIndex === -1) {
    return [];
  }

  const targetLines =
    endIndex !== -1
      ? lines.slice(startIndex + 1, endIndex)
      : lines.slice(startIndex + 1);

  const entries: KoukuEntry[] = [];
  let currentEntry: KoukuEntry | null = null;
  let currentAddress = "";
  let currentShareText = "";

  for (const line of targetLines) {
    const cols = line.split(/[┃│]/);
    if (cols.length > 0 && cols[0].trim() === "") {
      cols.shift();
    }
    if (cols.length > 0 && cols[cols.length - 1].trim() === "") {
      cols.pop();
    }
    if (cols.length < 4) {
      continue;
    }

    const col1 = cols[0].trim();
    const col2 = cols[1].trim();
    const col4 = cols[3].trim();

    if (isEntryNo(col1)) {
      currentAddress = "";
      currentShareText = "";
      currentEntry = {
        entryNo: col1,
        purpose: col2,
        owners: [],
      };
      entries.push(currentEntry);
    } else if (isFuki(col1)) {
      // 付記行（名義人の住所・氏名変更など）は現存・移転済み判定の対象にはしないが、
      // 参考情報として note に生テキストを蓄積するため、独立したエントリとして保持する。
      currentAddress = "";
      currentShareText = "";
      currentEntry = {
        entryNo: col1,
        purpose: col2,
        owners: [],
        isFuki: true,
        note: "",
      };
      entries.push(currentEntry);
    } else if (col1 === "" && col2 === "") {
      if (!currentEntry) {
        continue;
      }
    } else {
      // 見出し行など、順位番号でも空でもない行は読み飛ばす
      continue;
    }

    // 列4の処理
    if (!col4 || !currentEntry) {
      continue;
    }

    if (isIgnoredLine(col4)) {
      continue;
    }

    if (currentEntry.isFuki) {
      // 付記行の内容は構造化せず、生テキストをそのまま連結して参考情報として残す
      currentEntry.note = (currentEntry.note ?? "") + col4;
      continue;
    }

    if (isOwnerStartLine(col4)) {
      const match = col4.match(/共有者[\s:：]*(.*)$/);
      currentAddress = match ? match[1].trim() : "";
      currentShareText = "";
    } else if (isShareLine(col4)) {
      currentShareText = col4;
    } else if (isNameLine(col4)) {
      const parts = col4.split(/[\s　]+/);
      const name = parts.join("");
      currentEntry.owners.push({
        name,
        shareText: currentShareText,
        address: currentAddress,
      });
      currentAddress = "";
      currentShareText = "";
    } else {
      // それ以外の行は住所の続きとしてそのまま連結
      currentAddress += col4;
    }
  }

  return entries;
}

/**
 * 甲区エントリ一覧から、各共有者が現在も持分を有しているか（current: true）、
 * 後の順位番号で持分全部移転により移転済みか（current: false）を機械的に判定します。
 */
export function classifyCurrentOwners(entries: KoukuEntry[]): ClassifiedOwner[] {
  const supersededNames = new Set<string>();

  for (const entry of entries) {
    const match = entry.purpose.match(/^(.+)持分全部移転$/);
    if (match) {
      const name = match[1].trim();
      if (name.length > 0) {
        supersededNames.add(name);
      }
    }
  }

  const result: ClassifiedOwner[] = [];

  for (const entry of entries) {
    for (const owner of entry.owners) {
      result.push({
        ...owner,
        entryNo: entry.entryNo,
        current: !supersededNames.has(owner.name),
      });
    }
  }

  return result;
}

