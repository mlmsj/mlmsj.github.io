import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

describe("home category navigation", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  });

  afterEach(() => cleanup());

  it("removes the four stage cards while keeping the category page available", () => {
    const { container } = render(<App />);
    expect(container.querySelector(".entrance-grid")).not.toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        { name: "分类" },
      ),
    );

    expect(window.location.pathname).toBe("/categories");
    expect(screen.getByRole("heading", { name: "分类浏览" })).toBeVisible();
  });

  it("keeps skill growth in navigation without a duplicate homepage module", () => {
    const { container } = render(<App />);
    expect(container.querySelector(".entrance-grid")).not.toBeInTheDocument();

    expect(screen.queryByRole("button", { name: /浏览技能成长/ })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("navigation", { name: "主导航" })).getByRole("button", { name: "技能成长" }));

    expect(window.location.pathname).toBe("/skill-growth");
    expect(screen.getByRole("heading", { name: "技能成长" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "AI 与数字科技" })).toBeVisible();
  });

  it("keeps six high-intent hot-search entries and routes them correctly", () => {
    const { container } = render(<App />);
    const hotSearch = container.querySelector<HTMLElement>(".home-hot-search");
    expect(hotSearch).not.toBeNull();
    expect(within(hotSearch!).getAllByRole("button")).toHaveLength(6);

    fireEvent.click(within(hotSearch!).getByRole("button", { name: "高中课程" }));

    expect(window.location.pathname).toBe("/high-school/courses");
  });

  it.each([
    ["四六级", "?q=%E5%9B%9B%E7%BA%A7"],
    ["考研", "?q=%E8%80%83%E7%A0%94"],
    ["考公", "?q=%E8%80%83%E5%85%AC"],
  ])("routes hot-search %s to /resources search", (name, expectedSearch) => {
    const { container } = render(<App />);
    const hotSearch = container.querySelector<HTMLElement>(".home-hot-search");

    fireEvent.click(within(hotSearch!).getByRole("button", { name }));

    expect(window.location.pathname).toBe("/resources");
    expect(window.location.search).toBe(expectedSearch);
  });

  it("opens the postgraduate course pilot as a separate subject index", () => {
    window.history.replaceState({}, "", "/postgraduate/courses?subject=%E8%8B%B1%E8%AF%AD");
    render(<App />);

    expect(screen.getByTestId("postgraduate-courses-page")).toBeVisible();
    expect(screen.getByRole("heading", { name: "考研网课" })).toBeVisible();
    expect(screen.getByText("38 个已整理入口 · 127 个内容目录")).toBeVisible();
  });

  it("opens the junior-high teacher index as a separate course page", () => {
    window.history.replaceState({}, "", "/junior-high/courses");
    render(<App />);

    expect(screen.getByTestId("junior-high-courses-page")).toBeVisible();
    expect(screen.getByRole("heading", { name: "初中网课" })).toBeVisible();
    expect(screen.getByText("31 位老师 · 10 个机构与年级总目录")).toBeVisible();
  });

  it.each([
    ["大学教材", "?category=stage-university"],
    ["考试资料", "?category=purpose-certification"],
  ])("routes hot-search %s through an existing category", (name, expectedSearch) => {
    const { container } = render(<App />);
    const hotSearch = container.querySelector<HTMLElement>(".home-hot-search");

    fireEvent.click(within(hotSearch!).getByRole("button", { name: new RegExp(`^${name}$`) }));

    expect(window.location.pathname).toBe("/categories");
    expect(window.location.search).toBe(expectedSearch);
  });

  it.each([
    ["找学习资料", "/resources"],
    ["使用学习工具", "/tools"],
    ["OCR 文字识别", "/tools/ocr"],
    ["PDF 合并", "/tools/pdf-merge"],
    ["图片尺寸调整", "/tools/image-resize"],
  ])("opens the existing destination for homepage entry %s", (name, path) => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }));
    expect(window.location.pathname).toBe(path);
  });

  it.each([
    ["李政", "高中网课（高二 · 化学）", "/high-school/courses", "grade=%E9%AB%98%E4%BA%8C&subject=%E5%8C%96%E5%AD%A6&q=%E6%9D%8E%E6%94%BF"],
    ["数学", "高中网课（高一 · 数学）", "/high-school/courses", "grade=%E9%AB%98%E4%B8%80&subject=%E6%95%B0%E5%AD%A6&q=%E6%95%B0%E5%AD%A6"],
    ["英语", "高中网课（高一 · 英语）", "/high-school/courses", "grade=%E9%AB%98%E4%B8%80&subject=%E8%8B%B1%E8%AF%AD&q=%E8%8B%B1%E8%AF%AD"],
  ])("routes home search %s to /resources with a non-blocking shortcut to high-school courses", (query, shortcutLabel, targetPath, targetSearch) => {
    render(<App />);

    fireEvent.change(screen.getByRole("textbox", { name: "搜索学习资料" }), {
      target: { value: query },
    });
    const homeSearch = screen.getByRole("textbox", { name: "搜索学习资料" }).parentElement;
    fireEvent.click(within(homeSearch!).getByRole("button", { name: "搜索" }));

    expect(window.location.pathname).toBe("/resources");
    expect(window.location.search).toBe(`?q=${encodeURIComponent(query)}`);

    const shortcuts = screen.getByRole("complementary", { name: "相关网课专页入口" });
    fireEvent.click(within(shortcuts).getByRole("link", { name: new RegExp(shortcutLabel) }));

    expect(window.location.pathname).toBe(targetPath);
    expect(window.location.search).toBe(`?${targetSearch}`);
    expect(screen.getByRole("heading", { name: "高中网课" })).toBeVisible();
  });

  it("routes a postgraduate search to /resources and opens matching postgraduate courses via shortcut", () => {
    render(<App />);

    fireEvent.change(screen.getByRole("textbox", { name: "搜索学习资料" }), {
      target: { value: "田静" },
    });
    const homeSearch = screen.getByRole("textbox", { name: "搜索学习资料" }).parentElement;
    fireEvent.click(within(homeSearch!).getByRole("button", { name: "搜索" }));

    expect(window.location.pathname).toBe("/resources");
    expect(window.location.search).toBe("?q=%E7%94%B0%E9%9D%99");

    const shortcuts = screen.getByRole("complementary", { name: "相关网课专页入口" });
    fireEvent.click(within(shortcuts).getByRole("link", { name: /考研网课（英语）/ }));

    expect(window.location.pathname).toBe("/postgraduate/courses");
    expect(window.location.search).toBe(
      `?subject=${encodeURIComponent("英语")}&q=${encodeURIComponent("田静")}`,
    );
    expect(screen.getByRole("heading", { name: "考研网课" })).toBeVisible();
    expect(screen.getByRole("link", { name: /田静启航全程班/ })).toBeVisible();
  });

  it("routes a junior-high search to /resources and opens matching junior-high courses via shortcut", () => {
    render(<App />);

    fireEvent.change(screen.getByRole("textbox", { name: "搜索学习资料" }), {
      target: { value: "张笑" },
    });
    const homeSearch = screen.getByRole("textbox", { name: "搜索学习资料" }).parentElement;
    fireEvent.click(within(homeSearch!).getByRole("button", { name: "搜索" }));

    expect(window.location.pathname).toBe("/resources");
    expect(window.location.search).toBe("?q=%E5%BC%A0%E7%AC%91");

    const shortcuts = screen.getByRole("complementary", { name: "相关网课专页入口" });
    fireEvent.click(within(shortcuts).getByRole("link", { name: /初中网课（初三 · 语文）/ }));

    expect(window.location.pathname).toBe("/junior-high/courses");
    expect(window.location.search).toBe(
      `?grade=${encodeURIComponent("初三")}&subject=${encodeURIComponent("语文")}&q=${encodeURIComponent("张笑")}`,
    );
    expect(screen.getByRole("link", { name: /张笑/ })).toBeVisible();
  });

  it("routes child-folder keywords from the homepage into the global library search", () => {
    render(<App />);

    fireEvent.change(screen.getByRole("textbox", { name: "搜索学习资料" }), {
      target: { value: "作文素材" },
    });
    const homeSearch = screen.getByRole("textbox", { name: "搜索学习资料" }).parentElement;
    fireEvent.click(within(homeSearch!).getByRole("button", { name: "搜索" }));

    expect(window.location.pathname).toBe("/resources");
    expect(window.location.search).toBe("?q=%E4%BD%9C%E6%96%87%E7%B4%A0%E6%9D%90");
  });

  it("keeps searching within /resources without hijacking when category filter is active", () => {
    window.history.replaceState({}, "", "/resources?category=stage-university");
    render(<App />);

    fireEvent.change(screen.getByRole("textbox", { name: "关键词" }), {
      target: { value: "专业" },
    });
    const resourceSearch = screen.getByRole("textbox", { name: "关键词" }).parentElement;
    fireEvent.click(within(resourceSearch!).getByRole("button", { name: "搜索" }));

    expect(window.location.pathname).toBe("/resources");
    expect(window.location.search).toBe("?category=stage-university&q=%E4%B8%93%E4%B8%9A");
    const shortcuts = screen.getByRole("complementary", { name: "相关网课专页入口" });
    expect(within(shortcuts).getByRole("link", { name: /考研网课（专业课）/ })).toBeVisible();
    expect(within(shortcuts).queryByRole("link", { name: /初中网课/ })).not.toBeInTheDocument();
  });

  it("provides non-blocking shortcuts when library search matches teacher names", () => {
    window.history.replaceState({}, "", "/resources");
    render(<App />);

    fireEvent.change(screen.getByRole("textbox", { name: "关键词" }), {
      target: { value: "张笑" },
    });
    const resourceSearch = screen.getByRole("textbox", { name: "关键词" }).parentElement;
    fireEvent.click(within(resourceSearch!).getByRole("button", { name: "搜索" }));

    expect(window.location.pathname).toBe("/resources");
    expect(window.location.search).toBe("?q=%E5%BC%A0%E7%AC%91");
    const shortcuts = screen.getByRole("complementary", { name: "相关网课专页入口" });
    fireEvent.click(within(shortcuts).getByRole("link", { name: /初中网课（初三 · 语文）/ }));

    expect(window.location.pathname).toBe("/junior-high/courses");
    expect(window.location.search).toContain("q=%E5%BC%A0%E7%AC%91");
    expect(screen.getByRole("link", { name: /张笑/ })).toBeVisible();
  });

  it("removes dark theme toggle, highlights postgraduate nav, focuses header search, and updates document title", () => {
    render(<App />);
    expect(document.title).toBe("昭文馆 — 学习资料目录与本地学习工具");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(screen.queryByRole("button", { name: /切换为.*主题/ })).not.toBeInTheDocument();

    fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "搜索" }));
    expect(window.location.pathname).toBe("/resources");
    expect(document.title).toBe("找资料 — 昭文馆");
    expect(screen.getByRole("textbox", { name: "关键词" })).toHaveFocus();

    cleanup();
    window.history.replaceState({}, "", "/postgraduate/courses?subject=%E8%8B%B1%E8%AF%AD");
    render(<App />);
    expect(document.title).toBe("考研网课 — 昭文馆");
    expect(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole("button", { name: "找资料" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(screen.getByRole("navigation", { name: "移动底部导航" })).getByRole("button", { name: "找资料" }),
    ).toHaveAttribute("aria-current", "page");
  });
});
