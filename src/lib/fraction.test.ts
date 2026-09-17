import { describe, expect, it } from "vitest";
import {
  Fraction,
  gcd,
  parseFraction,
  sumDifference,
  sumFractions,
  toCommonDenominator,
} from "./fraction";

const b = (n: number | string) => BigInt(n);

describe("ユーティリティ関数（gcd, sumFractions）", () => {
  it("gcd（最大公約数）が正しく計算できる", () => {
    expect(gcd(b(12), b(18))).toBe(b(6));
    expect(gcd(b(-12), b(18))).toBe(b(6));
    expect(gcd(b(7), b(13))).toBe(b(1));
    expect(gcd(b(0), b(5))).toBe(b(5));
  });

  it("sumFractions で複数の分数の合計が計算できる", () => {
    const fractions = [
      new Fraction(b(1), b(6)),
      new Fraction(b(1), b(3)),
      new Fraction(b(1), b(2)),
    ];
    const sum = sumFractions(fractions);
    expect(sum.toReduced().equals(new Fraction(b(1), b(1)))).toBe(true);
  });
});

describe("Fraction クラス", () => {
  describe("基本機能・内部表現", () => {
    it("分子と分母を正しく保持できる", () => {
      const f = new Fraction(b(1), b(3));
      expect(f.numerator).toBe(b(1));
      expect(f.denominator).toBe(b(3));
    });

    it("number や string からも初期化できる", () => {
      const f1 = new Fraction(1, 3);
      expect(f1.numerator).toBe(b(1));
      expect(f1.denominator).toBe(b(3));

      const f2 = new Fraction("2", "5");
      expect(f2.numerator).toBe(b(2));
      expect(f2.denominator).toBe(b(5));
    });

    it("分母が負の場合は分子側に符号を寄せる", () => {
      const f1 = new Fraction(b(1), b(-3));
      expect(f1.numerator).toBe(b(-1));
      expect(f1.denominator).toBe(b(3));

      const f2 = new Fraction(b(-1), b(-3));
      expect(f2.numerator).toBe(b(1));
      expect(f2.denominator).toBe(b(3));
    });

    it("分母が0の場合は日本語でエラーを投げる", () => {
      expect(() => new Fraction(b(1), b(0))).toThrowError(
        "分母に0を指定することはできません"
      );
    });

    it("小数を渡した場合はエラーを投げる", () => {
      expect(() => new Fraction(1.5, 3)).toThrowError("小数は指定できません");
    });
  });

  describe("演算（加算・減算・乗算・除算）", () => {
    it("同分母の加算・減算ができる", () => {
      const f1 = new Fraction(b(1), b(5));
      const f2 = new Fraction(b(2), b(5));

      const sum = f1.add(f2);
      expect(sum.numerator).toBe(b(3));
      expect(sum.denominator).toBe(b(5));

      const diff = f2.subtract(f1);
      expect(diff.numerator).toBe(b(1));
      expect(diff.denominator).toBe(b(5));
    });

    it("異分母の加算・減算（LCM通分）ができる", () => {
      const f1 = new Fraction(b(1), b(4));
      const f2 = new Fraction(b(1), b(6));

      const sum = f1.add(f2);
      // LCM(4, 6) = 12, 1/4 + 1/6 = 3/12 + 2/12 = 5/12
      expect(sum.numerator).toBe(b(5));
      expect(sum.denominator).toBe(b(12));

      const diff = f1.subtract(f2);
      // 3/12 - 2/12 = 1/12
      expect(diff.numerator).toBe(b(1));
      expect(diff.denominator).toBe(b(12));
    });

    it("乗算・除算ができる", () => {
      const f1 = new Fraction(b(2), b(3));
      const f2 = new Fraction(b(3), b(4));

      const prod = f1.multiply(f2);
      expect(prod.numerator).toBe(b(6));
      expect(prod.denominator).toBe(b(12));

      const div = f1.divide(f2);
      expect(div.numerator).toBe(b(8));
      expect(div.denominator).toBe(b(9));
    });

    it("0での除算はエラーを投げる", () => {
      const f1 = new Fraction(b(1), b(3));
      const f0 = new Fraction(b(0), b(1));
      expect(() => f1.divide(f0)).toThrowError("0で除算することはできません");
    });
  });

  describe("比較（等価判定）", () => {
    it("数学的に等価な分数を判定できる（equals）", () => {
      const f1 = new Fraction(b(1), b(2));
      const f2 = new Fraction(b(2), b(4));
      const f3 = new Fraction(b(2), b(3));

      expect(f1.equals(f2)).toBe(true);
      expect(f1.equals(f3)).toBe(false);
    });

    it("表記レベルでの完全一致を判定できる（equalsExact）", () => {
      const f1 = new Fraction(b(1), b(2));
      const f2 = new Fraction(b(2), b(4));
      const f3 = new Fraction(b(1), b(2));

      expect(f1.equalsExact(f2)).toBe(false);
      expect(f1.equalsExact(f3)).toBe(true);
    });

    it("大小比較ができる（compare）", () => {
      const f1 = new Fraction(b(1), b(3));
      const f2 = new Fraction(b(1), b(2));
      const f3 = new Fraction(b(2), b(6));

      expect(f1.compare(f2)).toBe(-1);
      expect(f2.compare(f1)).toBe(1);
      expect(f1.compare(f3)).toBe(0);
    });
  });

  describe("約分（reduce / toReduced）とイミュータブル性", () => {
    it("明示的に約分を呼ぶまで元の表記が保たれること", () => {
      const f = new Fraction(b(2), b(4));
      expect(f.numerator).toBe(b(2));
      expect(f.denominator).toBe(b(4));
      expect(f.toKotoba()).toBe("4分の2");
      expect(f.toSlash()).toBe("2/4");

      const added = new Fraction(b(1), b(6)).add(new Fraction(b(1), b(6)));
      expect(added.numerator).toBe(b(2));
      expect(added.denominator).toBe(b(6));
      expect(added.toKotoba()).toBe("6分の2");
      expect(added.toSlash()).toBe("2/6");
    });

    it("toReduced() / reduce() で既約分数が返り、元のオブジェクトは変更されないこと", () => {
      const original = new Fraction(b(100), b(300));
      const reduced = original.toReduced();

      expect(reduced.numerator).toBe(b(1));
      expect(reduced.denominator).toBe(b(3));
      expect(reduced.toKotoba()).toBe("3分の1");

      // 元のインスタンスは変更されていない
      expect(original.numerator).toBe(b(100));
      expect(original.denominator).toBe(b(300));
      expect(original.toKotoba()).toBe("300分の100");
    });
  });

  describe("表示関数（toKotoba, toDecimal）", () => {
    it("toKotoba() が日本の登記表記（分母分の分子）を返す", () => {
      expect(new Fraction(b(333), b(1000)).toKotoba()).toBe("1000分の333");
      expect(new Fraction(b(1), b(3)).toKotoba()).toBe("3分の1");
      expect(new Fraction(b(-1), b(3)).toKotoba()).toBe("-3分の1");
    });

    it("toDecimal() が指定桁数で四捨五入した小数を返す（既定4桁）", () => {
      expect(new Fraction(b(1), b(3)).toDecimal()).toBe("0.3333");
      expect(new Fraction(b(2), b(3)).toDecimal()).toBe("0.6667");
      expect(new Fraction(b(1), b(2)).toDecimal()).toBe("0.5000");
      expect(new Fraction(b(1), b(1)).toDecimal()).toBe("1.0000");
      expect(new Fraction(b(5), b(2)).toDecimal()).toBe("2.5000");
      expect(new Fraction(b(1), b(8)).toDecimal(3)).toBe("0.125");
      expect(new Fraction(b(1), b(8)).toDecimal(2)).toBe("0.13");
      expect(new Fraction(b(99999), b(100000)).toDecimal(4)).toBe("1.0000");
      expect(new Fraction(b(-1), b(3)).toDecimal()).toBe("-0.3333");
    });
  });

  describe("18桁級の分母同士の計算精度（Number(double)で壊れるケース）", () => {
    it("18桁の分母で正確に加算・合算できること", () => {
      // 10^18 - 1 = 999999999999999999
      // 分母: 1000000000000000000 (10^18)
      // 999999999999999999 / 10^18 は Number(double) だと 1.0 に丸められてしまう
      const num1 = BigInt("999999999999999999");
      const den = BigInt("1000000000000000000");
      const num2 = BigInt(1);

      // JavaScriptのNumber(double)で計算すると精度落ちすることを確認
      const doubleNum1 = Number(num1);
      const doubleDen = Number(den);
      const doubleVal1 = doubleNum1 / doubleDen;
      // 浮動小数点数では 999999999999999999 / 1e18 は 1 になってしまい、区別できない
      expect(doubleVal1).toBe(1);

      // Fraction（BigInt）では正確に区別・加算できる
      const f1 = new Fraction(num1, den);
      const f2 = new Fraction(num2, den);

      expect(f1.numerator).toBe(BigInt("999999999999999999"));
      expect(f1.equals(new Fraction(b(1), b(1)))).toBe(false);

      const sum = f1.add(f2);
      expect(sum.numerator).toBe(BigInt("1000000000000000000"));
      expect(sum.denominator).toBe(BigInt("1000000000000000000"));
      expect(sum.equals(new Fraction(b(1), b(1)))).toBe(true);
      expect(sum.toReduced().numerator).toBe(b(1));
      expect(sum.toReduced().denominator).toBe(b(1));
    });

    it("18桁級の異なる素数分母の通分加算で誤差が出ないこと", () => {
      // 18桁の大きな数
      const den1 = BigInt("100000000000000003");
      const den2 = BigInt("100000000000000019");

      const f1 = new Fraction(b(1), den1);
      const f2 = new Fraction(b(1), den2);

      const sum = f1.add(f2);
      const expectedNum = den2 + den1;
      const expectedDen = den1 * den2;

      expect(sum.numerator).toBe(expectedNum);
      expect(sum.denominator).toBe(expectedDen);

      const diff = sum.subtract(f2);
      expect(diff.toReduced().equals(f1)).toBe(true);
    });
  });
});

describe("parseFraction 関数", () => {
  describe("正常系のパース（表記ゆれ対応）", () => {
    it("「○分の○」表記（登記表記）を正しくパースできる", () => {
      const f1 = parseFraction("3分の1");
      expect(f1.numerator).toBe(b(1));
      expect(f1.denominator).toBe(b(3));

      const f2 = parseFraction("100分の33");
      expect(f2.numerator).toBe(b(33));
      expect(f2.denominator).toBe(b(100));
    });

    it("スラッシュ表記を正しくパースできる", () => {
      const f1 = parseFraction("1/3");
      expect(f1.numerator).toBe(b(1));
      expect(f1.denominator).toBe(b(3));

      const f2 = parseFraction("33/100");
      expect(f2.numerator).toBe(b(33));
      expect(f2.denominator).toBe(b(100));
    });

    it("全角数字および全角スラッシュを正しくパースできる", () => {
      const f1 = parseFraction("３分の１");
      expect(f1.numerator).toBe(b(1));
      expect(f1.denominator).toBe(b(3));

      const f2 = parseFraction("１００分の３３");
      expect(f2.numerator).toBe(b(33));
      expect(f2.denominator).toBe(b(100));

      const f3 = parseFraction("１／３");
      expect(f3.numerator).toBe(b(1));
      expect(f3.denominator).toBe(b(3));
    });

    it("前後の半角・全角空白、中間の空白があってもパースできる", () => {
      const f1 = parseFraction("  3分の1  ");
      expect(f1.numerator).toBe(b(1));
      expect(f1.denominator).toBe(b(3));

      const f2 = parseFraction("　1 / 3　");
      expect(f2.numerator).toBe(b(1));
      expect(f2.denominator).toBe(b(3));

      const f3 = parseFraction(" 100　分の　33 ");
      expect(f3.numerator).toBe(b(33));
      expect(f3.denominator).toBe(b(100));
    });

    it("整数のみの入力を 1/1 としてパースできる", () => {
      const f1 = parseFraction("1");
      expect(f1.numerator).toBe(b(1));
      expect(f1.denominator).toBe(b(1));

      const f0 = parseFraction("0");
      expect(f0.numerator).toBe(b(0));
      expect(f0.denominator).toBe(b(1));

      const fZen = parseFraction("２");
      expect(fZen.numerator).toBe(b(2));
      expect(fZen.denominator).toBe(b(1));
    });

    it("「持分」プレフィックス付きの入力をパースできる", () => {
      const f1 = parseFraction("持分 3分の1");
      expect(f1.numerator).toBe(b(1));
      expect(f1.denominator).toBe(b(3));

      const f2 = parseFraction("持分: 1/3");
      expect(f2.numerator).toBe(b(1));
      expect(f2.denominator).toBe(b(3));
    });

    it("負の分数をパースできる", () => {
      const f1 = parseFraction("-3分の1");
      expect(f1.numerator).toBe(b(-1));
      expect(f1.denominator).toBe(b(3));

      const f2 = parseFraction("-1/3");
      expect(f2.numerator).toBe(b(-1));
      expect(f2.denominator).toBe(b(3));
    });
  });

  describe("異常系のパース（エラーハンドリング）", () => {
    it("空文字・空白のみの入力でエラーを投げる", () => {
      expect(() => parseFraction("")).toThrowError("入力が空です");
      expect(() => parseFraction("   ")).toThrowError("入力が空です");
      expect(() => parseFraction("　")).toThrowError("入力が空です");
    });

    it("分母が0の場合にエラーを投げる", () => {
      expect(() => parseFraction("0分の1")).toThrowError(
        "分母に0を指定することはできません"
      );
      expect(() => parseFraction("1/0")).toThrowError(
        "分母に0を指定することはできません"
      );
    });

    it("漢数字が入力された場合に具体的な日本語エラーを投げる", () => {
      expect(() => parseFraction("三分の一")).toThrowError(
        "漢数字には対応していません。算用数字（1, 2, 3...）で入力してください"
      );
      expect(() => parseFraction("百分の三十三")).toThrowError(
        "漢数字には対応していません"
      );
    });

    it("小数が入力された場合にエラーを投げる", () => {
      expect(() => parseFraction("0.33")).toThrowError(
        "小数は入力できません。分数または整数で入力してください"
      );
      expect(() => parseFraction("1.5/3")).toThrowError("小数は入力できません");
    });

    it("無効な文字列形式の場合にエラーを投げる", () => {
      expect(() => parseFraction("abc")).toThrowError(
        "分数の形式として解釈できません"
      );
      expect(() => parseFraction("1//3")).toThrowError(
        "分数の形式が正しくありません"
      );
      expect(() => parseFraction("分の1")).toThrowError(
        "分数の形式が正しくありません"
      );
      expect(() => parseFraction("3分の")).toThrowError(
        "分数の形式が正しくありません"
      );
    });
  });
});

describe("sumDifference 関数", () => {
  it("合計が 1 になる場合は差が 0 になる", () => {
    const fractions = [
      new Fraction(b(1), b(3)),
      new Fraction(b(1), b(3)),
      new Fraction(b(1), b(3)),
    ];
    const diff = sumDifference(fractions);
    expect(diff.numerator).toBe(b(0));
    expect(diff.equals(new Fraction(b(0), b(1)))).toBe(true);
  });

  it("合計が 1 に満たない場合は不足分の正の分数を返す", () => {
    const fractions = [new Fraction(b(1), b(3)), new Fraction(b(1), b(3))];
    const diff = sumDifference(fractions);
    // 1 - 2/3 = 1/3
    expect(diff.numerator).toBe(b(1));
    expect(diff.denominator).toBe(b(3));
    expect(diff.toKotoba()).toBe("3分の1");
  });

  it("合計が 1 を超える場合は超過分の負の分数を返す", () => {
    const fractions = [new Fraction(b(2), b(3)), new Fraction(b(2), b(3))];
    const diff = sumDifference(fractions);
    // 1 - 4/3 = -1/3
    expect(diff.numerator).toBe(b(-1));
    expect(diff.denominator).toBe(b(3));
    expect(diff.toKotoba()).toBe("-3分の1");
  });

  it("18桁級の持分の合算と差分計算が正確に行える", () => {
    const den = BigInt("1000000000000000000"); // 10^18
    const f1 = new Fraction(BigInt("500000000000000000"), den); // 0.5
    const f2 = new Fraction(BigInt("499999999999999999"), den); // 0.499999999999999999

    const diff = sumDifference([f1, f2]);
    // 1 - (500000000000000000 + 499999999999999999)/10^18 = 1/10^18
    expect(diff.numerator).toBe(b(1));
    expect(diff.denominator).toBe(den);
  });

  it("空配列を渡した場合は 1/1 を返す", () => {
    const diff = sumDifference([]);
    expect(diff.numerator).toBe(b(1));
    expect(diff.denominator).toBe(b(1));
  });
});

describe("toCommonDenominator 関数", () => {
  it("「3分の1」「6分の1」を共通分母6で「6分の2」「6分の1」に通分できる", () => {
    const f1 = new Fraction(b(1), b(3));
    const f2 = new Fraction(b(1), b(6));
    const result = toCommonDenominator([f1, f2]);

    expect(result).toHaveLength(2);
    expect(result[0].numerator).toBe(b(2));
    expect(result[0].denominator).toBe(b(6));
    expect(result[0].toKotoba()).toBe("6分の2");

    expect(result[1].numerator).toBe(b(1));
    expect(result[1].denominator).toBe(b(6));
    expect(result[1].toKotoba()).toBe("6分の1");
  });

  it("既に同じ分母のものは変化しないこと（通分後も同じ分母）", () => {
    const f1 = new Fraction(b(1), b(5));
    const f2 = new Fraction(b(3), b(5));
    const f3 = new Fraction(b(4), b(5));
    const result = toCommonDenominator([f1, f2, f3]);

    expect(result).toHaveLength(3);
    expect(result[0].numerator).toBe(b(1));
    expect(result[0].denominator).toBe(b(5));
    expect(result[1].numerator).toBe(b(3));
    expect(result[1].denominator).toBe(b(5));
    expect(result[2].numerator).toBe(b(4));
    expect(result[2].denominator).toBe(b(5));
  });

  it("18桁級の分母同士（互いに素なもの）で分母が積になり、分子が正しく計算されること", () => {
    const den1 = BigInt("100000000000000003");
    const den2 = BigInt("100000000000000019");

    const f1 = new Fraction(b(2), den1);
    const f2 = new Fraction(b(3), den2);

    const result = toCommonDenominator([f1, f2]);
    const commonDen = den1 * den2;

    expect(result).toHaveLength(2);
    expect(result[0].numerator).toBe(b(2) * den2);
    expect(result[0].denominator).toBe(commonDen);

    expect(result[1].numerator).toBe(b(3) * den1);
    expect(result[1].denominator).toBe(commonDen);

    expect(result[0].equals(f1)).toBe(true);
    expect(result[1].equals(f2)).toBe(true);
  });

  it("空配列を渡した場合は空配列を返す", () => {
    const result = toCommonDenominator([]);
    expect(result).toEqual([]);
  });

  it("要素が1つの場合はその分数と同値（同じ分子・分母）の新しいインスタンスを返す", () => {
    const f = new Fraction(b(2), b(4));
    const result = toCommonDenominator([f]);

    expect(result).toHaveLength(1);
    expect(result[0]).not.toBe(f); // 新しいインスタンス
    expect(result[0].numerator).toBe(b(2));
    expect(result[0].denominator).toBe(b(4));
    expect(result[0].equalsExact(f)).toBe(true);
  });

  it("引数の Fraction が変更されていないこと（イミュータブル）", () => {
    const f1 = new Fraction(b(1), b(3));
    const f2 = new Fraction(b(1), b(4));
    const f3 = new Fraction(b(1), b(6));

    const result = toCommonDenominator([f1, f2, f3]);

    // 返り値は共通分母12に通分されている
    expect(result[0].denominator).toBe(b(12));
    expect(result[1].denominator).toBe(b(12));
    expect(result[2].denominator).toBe(b(12));

    // 引数のインスタンスは元のまま
    expect(f1.numerator).toBe(b(1));
    expect(f1.denominator).toBe(b(3));
    expect(f2.numerator).toBe(b(1));
    expect(f2.denominator).toBe(b(4));
    expect(f3.numerator).toBe(b(1));
    expect(f3.denominator).toBe(b(6));
  });

  it("3つ以上の異なる分母でも最小公倍数に通分できる", () => {
    const f1 = new Fraction(b(1), b(2));
    const f2 = new Fraction(b(1), b(3));
    const f3 = new Fraction(b(1), b(4));

    // LCM(2, 3, 4) = 12
    const result = toCommonDenominator([f1, f2, f3]);
    expect(result[0].toKotoba()).toBe("12分の6");
    expect(result[1].toKotoba()).toBe("12分の4");
    expect(result[2].toKotoba()).toBe("12分の3");
  });
});

