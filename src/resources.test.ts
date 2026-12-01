import { describe, expect, it } from "vitest";
import { matchesResourceQuery, resources, sortResourcesByUpdatedAt } from "./resources";

describe("resource migration contract", () => {
  it("preserves all ten resource IDs and leaves them explicitly unclassified", () => {
    expect(resources.map(({ id }) => id)).toEqual([
      "01",
      "02",
      "03",
      "04",
      "05",
      "06",
      "07",
      "08",
      "09",
      "10",
    ]);
    expect(
      resources.every(
        ({ categoryId, classificationStatus }) =>
          categoryId === null && classificationStatus === "pending",
      ),
    ).toBe(true);
  });

  it("preserves every legacy title, date, tag, and description", () => {
    expect(
      resources.map(({ id, title, meta, tag, description }) => ({
        id,
        title,
        meta,
        tag,
        description,
      })),
    ).toEqual([
      { id: "01", title: "2026高考数学真题及答案（全国卷）", meta: "2024-12-10", tag: "高中", description: "全国卷高考数学真题与答案整理。" },
      { id: "02", title: "大学英语四级高频词汇整理", meta: "2024-12-09", tag: "大学", description: "适合备考四级的高频词汇资料。" },
      { id: "03", title: "计算机二级Office操作题合集", meta: "2024-12-08", tag: "考证", description: "Office 计算机二级操作题练习合集。" },
      { id: "04", title: "初中数学知识点总结（全册）", meta: "2024-12-06", tag: "初中", description: "初中数学全册知识点梳理。" },
      { id: "05", title: "高中物理必修一重点知识整理", meta: "2024-12-05", tag: "高中", description: "高中物理必修一重点知识整理。" },
      { id: "06", title: "考研英语历年真题及解析", meta: "2024-12-04", tag: "考证", description: "考研英语历年真题与解析。" },
      { id: "07", title: "公务员考试行测资料合集", meta: "2024-12-03", tag: "考证", description: "公务员行测备考资料合集。" },
      { id: "08", title: "大学专业课笔记（计算机类）", meta: "2024-12-02", tag: "大学", description: "计算机专业课程笔记整理。" },
      { id: "09", title: "高中化学实验题专项训练", meta: "2024-12-01", tag: "高中", description: "高中化学实验题专项练习。" },
      { id: "10", title: "中考英语真题汇总（近五年）", meta: "2024-11-30", tag: "初中", description: "近五年中考英语真题汇总。" },
    ]);
  });

  it("sorts effective published timestamps newest first with stable tie-breakers", () => {
    const values = [
      { ...resources[0], id: "older", title: "旧资料", meta: "2026-10-01", publishedAt: "2026-10-01T00:00:00Z" },
      { ...resources[0], id: "newer", title: "新资料", meta: "2026-11-02", publishedAt: "2026-11-02T00:00:00Z" },
      { ...resources[0], id: "same-b", title: "乙资料", meta: "2026-11-01", publishedAt: "2026-11-01T00:00:00Z" },
      { ...resources[0], id: "same-a", title: "甲资料", meta: "2026-11-01", publishedAt: "2026-11-01T00:00:00Z" },
    ];

    expect(sortResourcesByUpdatedAt(values).map(({ id }) => id)).toEqual([
      "newer",
      "same-a",
      "same-b",
      "older",
    ]);
  });

  it("matches maintained aliases and combines multiple keyword terms", () => {
    const resource = {
      ...resources[1],
      title: "四六级资料",
      description: "大学英语考试资料",
      tag: "大学 / 大学考证 / 四六级",
      keywords: ["刘晓燕", "冲刺班", "四级", "CET-4"],
    };

    expect(matchesResourceQuery(resource, "晓燕")).toBe(true);
    expect(matchesResourceQuery(resource, "四级 / 冲刺班")).toBe(true);
    expect(matchesResourceQuery(resource, "阅读 冲刺班")).toBe(false);
  });

  it("indexes fileType, delivery providers, full-width text, and Chinese colons", () => {
    const resource = {
      ...resources[1],
      title: "AI：总目录",
      description: "数字科技学习资料",
      tag: "技能成长 / AI 与数字科技",
      fileType: "PDF",
      delivery: {
        provider: "baidu" as const,
        shareUrl: "https://pan.baidu.com/s/test",
        accessStatus: "verified" as const,
      },
      deliveries: [
        {
          provider: "quark" as const,
          shareUrl: "https://pan.quark.cn/s/test",
          accessStatus: "verified" as const,
        },
      ],
    };

    expect(matchesResourceQuery(resource, "ＡＩ：总目录")).toBe(true);
    expect(matchesResourceQuery(resource, "pdf")).toBe(true);
    expect(matchesResourceQuery(resource, "百度")).toBe(true);
    expect(matchesResourceQuery(resource, "夸克")).toBe(true);
  });
});
