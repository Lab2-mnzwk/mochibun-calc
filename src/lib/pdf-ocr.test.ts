import { describe, it, expect } from "vitest";
import { computeOtsuThreshold } from "./pdf-ocr";

describe("computeOtsuThreshold (大津の二値化)", () => {
  it("暗い背景（輝度50）と明るい文字（輝度200）のヒストグラムで、間のしきい値が算出されること", () => {
    const histogram = new Uint32Array(256);
    // 50 に 100 ピクセル、200 に 100 ピクセル
    histogram[50] = 100;
    histogram[200] = 100;
    const totalPixels = 200;

    const threshold = computeOtsuThreshold(histogram, totalPixels);
    expect(threshold).toBeGreaterThanOrEqual(50);
    expect(threshold).toBeLessThan(200);
    // 50と200の中間（125付近）
    expect(threshold).toBe(50); // t=50では背景50、前景200に分割されクラス間分散が最大化する
  });

  it("全体が単一輝度の場合でもエラーにならず妥当な値を返すこと", () => {
    const histogram = new Uint32Array(256);
    histogram[100] = 500;
    const totalPixels = 500;

    const threshold = computeOtsuThreshold(histogram, totalPixels);
    expect(typeof threshold).toBe("number");
    expect(threshold).toBeGreaterThanOrEqual(0);
    expect(threshold).toBeLessThanOrEqual(255);
  });

  it("空（0ピクセル）の場合にデフォルト値 128 を返すこと", () => {
    const histogram = new Uint32Array(256);
    const threshold = computeOtsuThreshold(histogram, 0);
    expect(threshold).toBe(128);
  });
});
