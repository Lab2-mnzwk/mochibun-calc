export interface OcrOwnerCandidate {
  name: string; // 氏名候補（空白除去済み）。OCRの誤読が起こりやすいため、常に「要確認」として扱う前提
  shareText: string; // "N分のM" の形に正規化した持分（例: "20分の1"）
  address: string; // 住所候補（空になることもある）
  purposeGuess: string | null; // 登記の目的の推定文字列。取れないこともある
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

function normalizeDigits(str: string): string {
  return str.replace(/[０-９]/g, (s) =>
    String.fromCharCode(s.charCodeAt(0) - 0xfee0)
  );
}

/**
 * 漢字・ひらがな・カタカナ・長音符のみで構成され、2〜8文字程度で、
 * 住所・地名特有の文字を含まない氏名らしい文字列かどうかを判定します。
 */
export function isCandidateName(text: string): boolean {
  if (text.length < 2 || text.length > 8) {
    return false;
  }
  // 漢字・ひらがな・カタカナ・長音符のみで構成されているか
  if (
    !/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(text)
  ) {
    return false;
  }
  // 「郡」「県」「府」「都」「号」「番地」「丁目」「地割」「大字」「北海道」を含まず、
  // 「町」「村」「区」で終わらない（「木村」「町田」「遠藤道子」などの氏名を許容しつつ
  // 行政区画・住所を除外。単独の「道」は「道子」等の人名と衝突するため、
  // 都道府県名としては「北海道」の形でのみ判定する）
  if (/[郡県府都号]|北海道|番地|丁目|地割|大字|[町村区]$/.test(text)) {
    return false;
  }
  return true;
}

function isIgnoredLineOcr(text: string): boolean {
  if (text.includes("原因")) return true;
  if (text.includes("番の登記を移記")) return true;
  if (
    text.includes("順位番号") ||
    text.includes("登記の目的") ||
    text.includes("受付年月日") ||
    text.includes("権利者その他の事項")
  ) {
    return true;
  }
  if (text.includes("下線のあるものは抹消事項")) return true;
  if (/^[＊*]/.test(text)) return true;
  if (/^[0-9０-９]+$/.test(text)) return true;
  if (/^第[0-9０-９]+号$/.test(text)) return true;
  return false;
}

/**
 * OCRで得られたテキストから、甲区の共有者氏名・持分・住所・登記目的の候補を抽出します。
 */
export function parseKouKuOwnersOcr(pageTexts: string[]): OcrOwnerCandidate[] {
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

  const targetLines =
    startIndex !== -1
      ? endIndex !== -1
        ? lines.slice(startIndex + 1, endIndex)
        : lines.slice(startIndex + 1)
      : endIndex !== -1
        ? lines.slice(0, endIndex)
        : lines;

  const candidates: OcrOwnerCandidate[] = [];
  let purposeGuess: string | null = null;
  let currentAddress = "";
  let pendingShareText: string | null = null;

  for (const rawLine of targetLines) {
    // 3. 空白（半角・全角スペース）をすべて除去
    let cleanLine = rawLine.replace(/[\s\u3000]+/g, "");
    // 3a. 数字と数字の間に紛れ込んだOCRノイズの句読点を除去（例:「20」の誤読「2.0」対策）
    cleanLine = cleanLine.replace(/(?<=[0-9０-９])[.,](?=[0-9０-９])/g, "");
    // 3b. ページごとに繰り返される書類タイトル（所在地番＋全部事項証明書(...)）を除去。
    //     pageTextsの結合部で、前ページ末尾の住所続きの行に次ページ冒頭の見出しが
    //     連結されてしまうことがあるため、タイトル部分だけを取り除き、
    //     もし同じ行に続く実際の住所文言があればそれは残す。
    cleanLine = cleanLine.replace(/^.*?全部事項証明書[（(][^）)]*[）)]/, "");
    if (!cleanLine) continue;

    // 4a. 「共有者」または「所有者」を含む行
    const ownerMatch = cleanLine.match(/(?:共有者|所有者)(.*)$/);
    if (ownerMatch) {
      currentAddress = ownerMatch[1];
      // pendingShareText はクリアしない（既存の値があれば保持）
      continue;
    }

    // 4b. 数字の持分パターン（正規表現 /([0-9０-９]+)分の([0-9０-９]+)/ に一致）
    const shareMatch = cleanLine.match(
      /(?:持分)?([0-9０-９]+)分の([0-9０-９]+)/
    );
    if (shareMatch && shareMatch.index !== undefined) {
      const denom = normalizeDigits(shareMatch[1]);
      const numer = normalizeDigits(shareMatch[2]);
      const shareText = `${denom}分の${numer}`;

      const beforeText = cleanLine.slice(0, shareMatch.index);
      const afterText = cleanLine.slice(
        shareMatch.index + shareMatch[0].length
      );

      if (beforeText) {
        currentAddress += beforeText;
      }

      if (afterText && isCandidateName(afterText)) {
        // 一致箇所の後ろに氏名らしき文字列がある場合、その場で1件確定
        candidates.push({
          name: afterText,
          shareText,
          address: currentAddress,
          purposeGuess,
        });
        currentAddress = "";
        pendingShareText = null;
      } else {
        pendingShareText = shareText;
      }
      continue;
    }

    // 4c. pendingShareText がセットされており、かつこの行が氏名らしい文字列の場合
    if (pendingShareText !== null && isCandidateName(cleanLine)) {
      candidates.push({
        name: cleanLine,
        shareText: pendingShareText,
        address: currentAddress,
        purposeGuess,
      });
      pendingShareText = null;
      currentAddress = "";
      continue;
    }

    // 4d. 「持分全部移転」「持分一部移転」または「所有権保存」「所有権移転」を含む文字列
    const purposeMatch = cleanLine.match(
      /([^|│┃\s]*?(?:持分全部移転|持分一部移転|所有権保存|所有権移転))/
    );
    if (purposeMatch) {
      purposeGuess = purposeMatch[1].replace(/^[0-9０-９]+/, "");
      continue;
    }

    // 4e. 「原因」を含む行、「番の登記を移記」を含む行、見出し・注記らしい行
    if (isIgnoredLineOcr(cleanLine)) {
      continue;
    }

    // 4f. 上記いずれにも当てはまらない行 → 住所の続きとして蓄積
    currentAddress += cleanLine;
  }

  return candidates;
}
