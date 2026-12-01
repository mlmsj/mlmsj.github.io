import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  expandSearchToken,
  HighlightText,
  matchesSearchFields,
  normalizeSearchText,
  pushLocationIfChanged,
  tokenizeSearchQuery,
} from "./searchUtils";

describe("searchUtils", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/resources?q=AI");
  });

  it("normalizes NFKC full-width text and splits Chinese/ASCII delimiters", () => {
    expect(normalizeSearchText("  ＡＩ　总目录  ")).toBe("ai 总目录");
    expect(tokenizeSearchQuery("AI：总目录，数字/科技｜AI")).toEqual([
      "ai",
      "总目录",
      "数字",
      "科技",
    ]);
  });

  it("matches out-of-order multi-word queries and regex/XSS strings safely", () => {
    const fields = ["AI 总目录", "数字科技合集 [2026].pdf", "<img src=x>"];
    expect(matchesSearchFields(fields, "数字科技 总目录")).toBe(true);
    expect(matchesSearchFields(fields, "ＡＩ：总目录")).toBe(true);
    expect(matchesSearchFields(fields, ".* [2026]")).toBe(false);
    expect(matchesSearchFields(fields, "[2026]")).toBe(true);
    expect(matchesSearchFields(fields, "<img src=x>")).toBe(true);
    expect(
      matchesSearchFields(["高二｜数学", "胡源"], "胡源 高二", {
        compactFallback: true,
      }),
    ).toBe(true);
    expect(
      matchesSearchFields(["高二｜数学", "胡源"], "高二数学", {
        compactFallback: true,
      }),
    ).toBe(true);
  });

  it("highlights matched tokens while preserving original casing and escaping", () => {
    const { container, rerender } = render(
      <HighlightText text="2027 AI 总目录 PDF" query="ａｉ pdf" />,
    );
    const marks = Array.from(container.querySelectorAll("mark.search-highlight"));
    expect(marks.map((node) => node.textContent)).toEqual(["AI", "PDF"]);
    expect(container.textContent).toBe("2027 AI 总目录 PDF");

    rerender(<HighlightText text="2027 AI 总目录 PDF" query="" />);
    expect(container.querySelectorAll("mark")).toHaveLength(0);
    expect(screen.getByText("2027 AI 总目录 PDF")).toBeVisible();
  });

  it("deduplicates identical history locations", () => {
    const initialLength = window.history.length;
    expect(pushLocationIfChanged("/resources?q=AI")).toBe(false);
    expect(window.history.length).toBe(initialLength);
    expect(pushLocationIfChanged("/resources?q=PDF")).toBe(true);
    expect(window.location.search).toBe("?q=PDF");
  });

  it("expands common catalog aliases such as 高数 -> 高等数学 without false positives", () => {
    expect(expandSearchToken("高数")).toContain("高等数学");
    expect(matchesSearchFields(["高等数学"], "高数")).toBe(true);
    expect(matchesSearchFields(["线性代数"], "线代")).toBe(true);
    expect(matchesSearchFields(["概率论与数理统计"], "概统")).toBe(true);
    expect(matchesSearchFields(["马克思主义基本原理"], "马原")).toBe(true);
    expect(matchesSearchFields(["思想道德与法治"], "思修")).toBe(true);
    expect(matchesSearchFields(["公务员考试"], "考公")).toBe(true);
    expect(matchesSearchFields(["雅思真题"], "IELTS")).toBe(true);
    expect(matchesSearchFields(["1.五三"], "53")).toBe(true);
    expect(matchesSearchFields(["考研线性代数"], "考研线代")).toBe(true);

    expect(matchesSearchFields(["Photoshop教程"], "wps")).toBe(false);
    expect(matchesSearchFields(["大学英语六级"], "四级")).toBe(false);

    const { container } = render(<HighlightText text="高等数学" query="高数" />);
    expect(container.querySelector("mark.search-highlight")?.textContent).toBe("高等数学");
  });
});
