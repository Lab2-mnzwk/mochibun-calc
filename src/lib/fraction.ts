const ZERO = BigInt(0);
const ONE = BigInt(1);
const FIVE = BigInt(5);
const TEN = BigInt(10);

/**
 * 最大公約数（GCD: Greatest Common Divisor）をユークリッドの互除法で計算します。
 */
export function gcd(a: bigint, b: bigint): bigint {
  let x = a < ZERO ? -a : a;
  let y = b < ZERO ? -b : b;
  while (y !== ZERO) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

/**
 * 最小公倍数（LCM: Least Common Multiple）を計算します。
 */
function lcm(a: bigint, b: bigint): bigint {
  if (a === ZERO || b === ZERO) return ZERO;
  const absA = a < ZERO ? -a : a;
  const absB = b < ZERO ? -b : b;
  return (absA / gcd(absA, absB)) * absB;
}

/**
 * 全角英数・記号を半角に正規化します。
 */
export function normalizeFullWidth(str: string): string {
  return str
    .replace(/[０-９]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xfee0))
    .replace(/／/g, "/")
    .replace(/[＋]/g, "+")
    .replace(/[−ー―‐－]/g, "-")
    .replace(/[　]/g, " ");
}

/**
 * 引数を安全に BigInt へ変換します。小数や不正な形式の場合は例外を投げます。
 */
function toBigIntSafe(value: bigint | number | string, paramName: string): bigint {
  if (typeof value === "bigint") {
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`${paramName}に有限でない数値は指定できません: ${value}`);
    }
    if (!Number.isInteger(value)) {
      throw new Error(`${paramName}に小数は指定できません: ${value}`);
    }
    return BigInt(value);
  }
  if (typeof value === "string") {
    const trimmed = normalizeFullWidth(value.trim());
    if (!/^[+-]?\d+$/.test(trimmed)) {
      throw new Error(`${paramName}を整数として解釈できません: ${value}`);
    }
    return BigInt(trimmed);
  }
  throw new Error(`${paramName}に無効な型が指定されました`);
}

/**
 * BigIntベースの任意精度分数クラス。
 * 内部表現は常に分母が正整数（denominator > 0）で、符号は分子に寄せられます。
 * 呼び出し側が明示的に reduce() / toReduced() を呼ばない限り自動約分は行いません。
 */
export class Fraction {
  readonly numerator: bigint;
  readonly denominator: bigint;

  constructor(
    numerator: bigint | number | string,
    denominator: bigint | number | string = ONE
  ) {
    let num = toBigIntSafe(numerator, "分子");
    let den = toBigIntSafe(denominator, "分母");

    if (den === ZERO) {
      throw new Error("分母に0を指定することはできません");
    }

    if (den < ZERO) {
      num = -num;
      den = -den;
    }

    this.numerator = num;
    this.denominator = den;
  }

  /**
   * 各種入力から Fraction インスタンスを生成・変換します。
   */
  static from(value: Fraction | bigint | number | string): Fraction {
    if (value instanceof Fraction) {
      return value;
    }
    if (typeof value === "string") {
      return parseFraction(value);
    }
    return new Fraction(value);
  }

  /**
   * 加算: this + other
   * 同一分母の場合は分子を足し合わせ、異なる分母の場合はLCM（最小公倍数）で通分します。
   * 自動約分は行いません。
   */
  add(other: Fraction | bigint | number | string): Fraction {
    const o = Fraction.from(other);
    if (this.denominator === o.denominator) {
      return new Fraction(this.numerator + o.numerator, this.denominator);
    }
    const g = gcd(this.denominator, o.denominator);
    const mThis = o.denominator / g;
    const mOther = this.denominator / g;
    const newNumerator = this.numerator * mThis + o.numerator * mOther;
    const newDenominator = this.denominator * mThis;
    return new Fraction(newNumerator, newDenominator);
  }

  /**
   * 減算: this - other
   * 自動約分は行いません。
   */
  subtract(other: Fraction | bigint | number | string): Fraction {
    const o = Fraction.from(other);
    if (this.denominator === o.denominator) {
      return new Fraction(this.numerator - o.numerator, this.denominator);
    }
    const g = gcd(this.denominator, o.denominator);
    const mThis = o.denominator / g;
    const mOther = this.denominator / g;
    const newNumerator = this.numerator * mThis - o.numerator * mOther;
    const newDenominator = this.denominator * mThis;
    return new Fraction(newNumerator, newDenominator);
  }

  /**
   * 減算のエイリアス
   */
  sub(other: Fraction | bigint | number | string): Fraction {
    return this.subtract(other);
  }

  /**
   * 乗算: this * other
   * 自動約分は行いません。
   */
  multiply(other: Fraction | bigint | number | string): Fraction {
    const o = Fraction.from(other);
    return new Fraction(
      this.numerator * o.numerator,
      this.denominator * o.denominator
    );
  }

  /**
   * 乗算のエイリアス
   */
  mul(other: Fraction | bigint | number | string): Fraction {
    return this.multiply(other);
  }

  /**
   * 除算: this / other
   * 自動約分は行いません。
   */
  divide(other: Fraction | bigint | number | string): Fraction {
    const o = Fraction.from(other);
    if (o.numerator === ZERO) {
      throw new Error("0で除算することはできません");
    }
    return new Fraction(
      this.numerator * o.denominator,
      this.denominator * o.numerator
    );
  }

  /**
   * 除算のエイリアス
   */
  div(other: Fraction | bigint | number | string): Fraction {
    return this.divide(other);
  }

  /**
   * 数学的な等価判定（約分前の形が違っていても値が等しければ true）
   */
  equals(other: Fraction | bigint | number | string): boolean {
    try {
      const o = Fraction.from(other);
      return (
        this.numerator * o.denominator === this.denominator * o.numerator
      );
    } catch {
      return false;
    }
  }

  /**
   * 表記レベルでの完全一致判定（分子・分母がそのまま一致しているか）
   */
  equalsExact(other: Fraction): boolean {
    return (
      this.numerator === other.numerator &&
      this.denominator === other.denominator
    );
  }

  /**
   * 大小比較（this < other なら -1、this === other なら 0、this > other なら 1）
   */
  compare(other: Fraction | bigint | number | string): number {
    const o = Fraction.from(other);
    const diff =
      this.numerator * o.denominator - this.denominator * o.numerator;
    if (diff < ZERO) return -1;
    if (diff > ZERO) return 1;
    return 0;
  }

  /**
   * 既約分数を返します。元のインスタンスは変更しません（イミュータブル）。
   */
  toReduced(): Fraction {
    if (this.numerator === ZERO) {
      return new Fraction(ZERO, ONE);
    }
    const g = gcd(this.numerator, this.denominator);
    if (g === ONE) {
      return this;
    }
    return new Fraction(this.numerator / g, this.denominator / g);
  }

  /**
   * 約分メソッド（toReduced のエイリアス）
   */
  reduce(): Fraction {
    return this.toReduced();
  }

  /**
   * 登記表記（例: "1000分の333"）を返します。
   */
  toKotoba(): string {
    if (this.numerator < ZERO) {
      return `-${this.denominator}分の${-this.numerator}`;
    }
    return `${this.denominator}分の${this.numerator}`;
  }

  /**
   * スラッシュ表記（例: "333/1000"）を返します。
   */
  toSlash(): string {
    return `${this.numerator}/${this.denominator}`;
  }

  /**
   * デフォルト文字列表現（スラッシュ表記）
   */
  toString(): string {
    return this.toSlash();
  }

  /**
   * 小数近似文字列を四捨五入（round half-up）で返します（既定4桁）。
   */
  toDecimal(digits: number = 4): string {
    if (digits < 0 || !Number.isInteger(digits)) {
      throw new Error("小数点以下の桁数は0以上の整数で指定してください");
    }

    const sign = this.numerator < ZERO ? "-" : "";
    const absNum = this.numerator < ZERO ? -this.numerator : this.numerator;
    const den = this.denominator;

    const bigDigits = BigInt(digits);
    const factor = TEN ** bigDigits;

    // 次の桁（digits + 1 桁目）まで取得して +5 / 10 で四捨五入
    const scaled10 = (absNum * factor * TEN) / den;
    const rounded = (scaled10 + FIVE) / TEN;

    const intPart = rounded / factor;
    const fracPart = rounded % factor;

    if (digits === 0) {
      return `${sign}${intPart.toString()}`;
    }

    const fracStr = fracPart.toString().padStart(digits, "0");
    return `${sign}${intPart.toString()}.${fracStr}`;
  }

  /**
   * 自身のクローンを返します。
   */
  clone(): Fraction {
    return new Fraction(this.numerator, this.denominator);
  }
}

/**
 * 漢数字が含まれているかを判定します。
 */
const KANJI_NUMERALS_REGEX = /[一二三四五六七八九十百千万億兆]/;

/**
 * 入力文字列をパースして Fraction インスタンスを返します。
 *
 * 対応する表記ゆれ:
 * - "3分の1", "100分の33"（分母分の分子）
 * - "1/3", "33/100"（分子/分母）
 * - 全角数字（"３分の１"、"１/３"）
 * - 前後の空白・全角スペース
 * - 整数のみの入力（"1" -> 1/1）
 * - "持分 3分の1" などのプレフィックス付き入力
 *
 * 不正な入力には日本語で原因を明示した例外を投げます。
 */
export function parseFraction(input: string): Fraction {
  if (input === null || input === undefined) {
    throw new Error("入力が指定されていません");
  }

  if (typeof input !== "string") {
    throw new Error("入力は文字列である必要があります");
  }

  let text = input.trim();
  if (text.length === 0) {
    throw new Error("入力が空です");
  }

  // 全角英数・スペース・記号を正規化
  text = normalizeFullWidth(text);

  // 登記表記で付与されることのあるプレフィックス（持分、持分: など）を除去
  text = text.replace(/^持分[\s:：]*/, "").trim();

  if (text.length === 0) {
    throw new Error("持分の値が指定されていません");
  }

  // 漢数字チェック
  if (KANJI_NUMERALS_REGEX.test(text)) {
    throw new Error(
      `漢数字には対応していません。算用数字（1, 2, 3...）で入力してください: ${input}`
    );
  }

  // 小数チェック
  if (/\d+\.\d+/.test(text)) {
    throw new Error(
      `小数は入力できません。分数または整数で入力してください: ${input}`
    );
  }

  // 1. 「○分の○」パターン（日本の登記表記: 分母 分の 分子）
  // 例: "3分の1", "-3分の1", "3分の-1", "100 分の 33"
  const bunnoMatch = text.match(/^([+-]?\d+)\s*分の\s*([+-]?\d+)$/);
  if (bunnoMatch) {
    const rawDen = bunnoMatch[1];
    const rawNum = bunnoMatch[2];
    const den = BigInt(rawDen);
    const num = BigInt(rawNum);

    if (den === ZERO) {
      throw new Error(`分母に0を指定することはできません: ${input}`);
    }
    return new Fraction(num, den);
  }

  // 2. スラッシュパターン（分子 / 分母）
  // 例: "1/3", "-1/3", "1/-3", "33 / 100"
  const slashMatch = text.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);
  if (slashMatch) {
    const rawNum = slashMatch[1];
    const rawDen = slashMatch[2];
    const num = BigInt(rawNum);
    const den = BigInt(rawDen);

    if (den === ZERO) {
      throw new Error(`分母に0を指定することはできません: ${input}`);
    }
    return new Fraction(num, den);
  }

  // 3. 整数パターン
  // 例: "1", "0", "-5"
  const integerMatch = text.match(/^([+-]?\d+)$/);
  if (integerMatch) {
    const num = BigInt(integerMatch[1]);
    return new Fraction(num, ONE);
  }

  // 「分の」または「/」が含まれているが正規表現に合わなかった場合の詳細エラー
  if (text.includes("分の") || text.includes("/")) {
    throw new Error(`分数の形式が正しくありません: ${input}`);
  }

  // その他の不正入力
  throw new Error(`分数の形式として解釈できません: ${input}`);
}

/**
 * 複数の Fraction を合算します。
 */
export function sumFractions(fractions: Fraction[]): Fraction {
  return fractions.reduce((acc, f) => acc.add(f), new Fraction(ZERO, ONE));
}

/**
 * 複数の Fraction を合算して 1（分子=分母）との差（1 - sum）を返します。
 * 合計が 1 の場合は 0/1（または 0/分母）を返します。
 * 合計が 1 に満たない場合は正の分数（不足分）、1 を超える場合は負の分数（超過分）となります。
 */
export function sumDifference(fractions: Fraction[]): Fraction {
  const sum = sumFractions(fractions);
  return new Fraction(ONE, ONE).subtract(sum);
}

/**
 * 引数の全分数の分母の最小公倍数を共通分母とし、各分数をその分母に通分した
 * 新しい Fraction の配列を返します（イミュータブル。引数の Fraction は変更しません）。
 * 返り値は約分されず、全要素で同一の分母になります。
 *
 * - 空配列を渡した場合は空配列を返します。
 * - 要素が1つの場合はその分数と同値（同じ分子・分母）の新しいインスタンスを返します。
 */
export function toCommonDenominator(fractions: Fraction[]): Fraction[] {
  if (fractions.length === 0) {
    return [];
  }
  if (fractions.length === 1) {
    return [fractions[0].clone()];
  }

  // 全分数の分母の最小公倍数を算出
  let commonDen = fractions[0].denominator;
  for (let i = 1; i < fractions.length; i++) {
    commonDen = lcm(commonDen, fractions[i].denominator);
  }

  // 各分数を共通分母に通分
  return fractions.map((f) => {
    const factor = commonDen / f.denominator;
    return new Fraction(f.numerator * factor, commonDen);
  });
}

