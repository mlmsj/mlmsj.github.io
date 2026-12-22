import { lazy, Suspense, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import "./index.css";
import "./Home.css";
import { BookOpen, Files, Grid2X2, Image, ScanText, Search } from "lucide-react";
import { InfoPage, type InfoPageKey } from "./InfoPages";
import type { ToolKey } from "./Toolbox";
import { toolCatalog } from "./toolCatalog";

const Toolbox = lazy(() =>
  import("./Toolbox").then((module) => ({ default: module.Toolbox })),
);
const ToolDetail = lazy(() =>
  import("./Toolbox").then((module) => ({ default: module.ToolDetail })),
);
import { appPathFromLocation, locationPathForAppPath } from "./routing";
import { sortResourcesByUpdatedAt, type Resource } from "./resources";
import {
  getResourceDeliveries,
  usePublicCatalog,
  type PublicCatalogPhase,
} from "./publicCatalog";
import { categories } from "./categories";
import { getPublishedResourceCount, isPublishedPublicResource } from "./categoryCounts";
import {
  CATEGORY_FOLDER_SEARCH_RESOURCES,
  mergeAccessibleResourceEntries,
} from "./categoryFolderPilot";
import { PublicDeliveryPanel, PublicDetail } from "./PublicDetail";
import { CategoriesPage } from "./CategoriesPage";
import { categoryPathBrowseLocation } from "./categoryRouting";
import { ResourcesPage } from "./ResourcesPage";
import { HighSchoolCoursesPage } from "./HighSchoolCoursesPage";
import { JuniorHighCoursesPage } from "./JuniorHighCoursesPage";
import { PostgraduateCoursesPage } from "./PostgraduateCoursesPage";
import {
  isImeComposingKeyEvent,
  pushLocationIfChanged,
  useSearchShortcut,
} from "./searchUtils";
import { SkillGrowthPage } from "./SkillGrowthPage";
import { MyPage } from "./MyPage";
import { mySections, type MySection } from "./mySections";
import { loadMyData, recordRecent, saveMyData, toggleTimed, type MyData } from "./myData";

type Page =
  | "home"
  | "resources"
  | "detail"
  | "categories"
  | "juniorCourses"
  | "seniorCourses"
  | "postgraduateCourses"
  | "skill-growth"
  | "tools"
  | "profile"
  | ToolKey
  | InfoPageKey;
const nav = [
  { key: "home", label: "首页", art: "books" },
  { key: "resources", label: "找资料", art: "open-book" },
  { key: "categories", label: "分类", art: "graduate" },
  { key: "skill-growth", label: "技能成长", art: "sparkles" },
  { key: "tools", label: "学习工具", art: "scroll" },
  { key: "profile", label: "我的", art: "cat" },
] as const;
const paths: Record<Page, string> = {
  home: "/",
  resources: "/resources",
  detail: "/detail",
  categories: "/categories",
  juniorCourses: "/junior-high/courses",
  seniorCourses: "/high-school/courses",
  postgraduateCourses: "/postgraduate/courses",
  "skill-growth": "/skill-growth",
  tools: "/tools",
  profile: "/profile",
  nup: "/tools/pdf-nup",
  merge: "/tools/pdf-merge",
  split: "/tools/pdf-split",
  "images-to-pdf": "/tools/images-to-pdf",
  "image-compress": "/tools/image-compress",
  "print-page-adjust": "/tools/print-page-adjust",
  "image-sheet-layout": "/tools/image-sheet-layout",
  "pdf-page-organizer": "/tools/pdf-page-organizer",
  "pdf-to-images": "/tools/pdf-to-images",
  "pdf-compress": "/tools/pdf-compress",
  ocr: "/tools/ocr",
  "page-number": "/tools/page-number",
  watermark: "/tools/watermark",
  "image-format-convert": "/tools/image-format-convert",
  "image-resize": "/tools/image-resize",
  about: "/about",
  guide: "/guide",
  disclaimer: "/disclaimer",
  contact: "/contact",
};
const toolKeys: ToolKey[] = [
  "nup",
  "merge",
  "split",
  "images-to-pdf",
  "image-compress",
  "print-page-adjust",
  "image-sheet-layout",
  "pdf-page-organizer",
  "pdf-to-images",
  "pdf-compress",
  "ocr",
  "page-number",
  "watermark",
  "image-format-convert",
  "image-resize",
];
const pageFromPath = (): Page => {
  const appPath = appPathFromLocation(window.location.pathname);
  if (appPath.startsWith("/profile")) return "profile";
  return (Object.entries(paths).find(
    ([, path]) => path === appPath,
  )?.[0] as Page | undefined) ?? "home";
};
const profileSectionFromPath = (): MySection => {
  const segment = appPathFromLocation(window.location.pathname).split("/")[2];
  return mySections.includes(segment as MySection) ? segment as MySection : "overview";
};
const resourceFromLocation = () => new URLSearchParams(window.location.search).get("id");
const infoPages: InfoPageKey[] = ["about", "guide", "disclaimer", "contact"];
const SITE_NAME = "昭文馆";
const HOME_TITLE = "昭文馆 — 学习资料目录与本地学习工具";
const PAGE_TITLES: Partial<Record<Page, string>> = {
  home: HOME_TITLE,
  resources: "找资料",
  detail: "资料详情",
  categories: "分类浏览",
  juniorCourses: "初中网课",
  seniorCourses: "高中网课",
  postgraduateCourses: "考研网课",
  "skill-growth": "技能成长",
  tools: "学习工具",
  profile: "我的",
  about: "关于本站",
  guide: "使用说明",
  disclaimer: "免责声明",
  contact: "联系我们",
};
const getActiveNavPage = (page: Page): Page =>
  page === "detail" ||
  page === "juniorCourses" ||
  page === "seniorCourses" ||
  page === "postgraduateCourses"
    ? "resources"
    : toolKeys.includes(page as ToolKey)
      ? "tools"
      : page;

function App() {
  const [page, setPage] = useState<Page>(pageFromPath);
  const catalog = usePublicCatalog();
  const resources = catalog.items;
  const accessibleResources = useMemo(
    () => mergeAccessibleResourceEntries(resources),
    [resources],
  );
  const accessibleCounts = useMemo(
    () =>
      Object.fromEntries(
        categories.map((category) => [
          category.id,
          getPublishedResourceCount(
            category.id,
            categories,
            accessibleResources,
          ),
        ]),
      ),
    [accessibleResources],
  );
  const publicResources = sortResourcesByUpdatedAt(
    resources.filter((resource) => isPublishedPublicResource(resource)),
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchFocusToken, setSearchFocusToken] = useState(0);
  const [selected, setSelected] = useState(resourceFromLocation);
  const [myData, setMyData] = useState<MyData>(loadMyData);
  const [profileSection, setProfileSection] = useState<MySection>(profileSectionFromPath);
  const [storageError, setStorageError] = useState(false);
  const updateMyData = (updater: (current: MyData) => MyData) => setMyData(current => {
    const next = updater(current);
    try { saveMyData(next); setStorageError(false) } catch { setStorageError(true) }
    return next;
  });
  useEffect(() => {
    const onPopState = () => { setPage(pageFromPath()); setSelected(resourceFromLocation()); setProfileSection(profileSectionFromPath()) };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    document.documentElement.removeAttribute("data-theme");
  }, []);
  useEffect(() => {
    if (page === "home") {
      document.title = HOME_TITLE;
      return;
    }
    if (page === "detail" && selected) {
      const resource = resources.find((item) => item.id === selected);
      document.title = resource ? `${resource.title} — ${SITE_NAME}` : `资料详情 — ${SITE_NAME}`;
      return;
    }
    if (toolKeys.includes(page as ToolKey)) {
      const tool = toolCatalog.find((item) => item.id === page);
      document.title = tool ? `${tool.name} — ${SITE_NAME}` : `学习工具 — ${SITE_NAME}`;
      return;
    }
    const label = PAGE_TITLES[page];
    document.title = label ? `${label} — ${SITE_NAME}` : HOME_TITLE;
  }, [page, resources, selected]);
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === "zhaowenguan.my.v1") setMyData(loadMyData()) };
    window.addEventListener("storage", sync); return () => window.removeEventListener("storage", sync);
  }, []);
  const go = (next: Page) => {
    openLocation(next, locationPathForAppPath(paths[next]));
  };
  const openLocation = (next: Page, nextLocation: string) => {
    setPage(next);
    setMobileOpen(false);
    pushLocationIfChanged(nextLocation);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const search = (value: string) => {
    const query = value.trim();
    if (!query) return;
    openLocation("resources", locationPathForAppPath(`/resources?q=${encodeURIComponent(query)}`));
  };
  const detail = (resource: Resource) => {
    setSelected(resource.id);
    updateMyData(data => ({ ...data, recentViews: recordRecent(data.recentViews, resource.id) }));
    openLocation("detail", locationPathForAppPath(`/detail?id=${encodeURIComponent(resource.id)}`));
  };
  const toggleFavorite = (id: string) => updateMyData(data => ({ ...data, favorites: toggleTimed(data.favorites, id) }));
  const toggleTool = (id: string) => updateMyData(data => ({ ...data, favoriteTools: toggleTimed(data.favoriteTools, id) }));
  const openProfile = (section: MySection) => { setProfileSection(section); openLocation("profile", locationPathForAppPath(`/profile/${section}`)) };
  const isInfoPage = infoPages.includes(page as InfoPageKey);
  const isToolDetail = toolKeys.includes(page as ToolKey);
  return (
    <div className="app-shell">
      <Header
        page={page}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        go={go}
        onSearchClick={() => {
          setSearchFocusToken((count) => count + 1);
          go("resources");
        }}
      />
      <main id="main-content">
        {catalog.phase === "error" && catalog.status && ["home","categories","skill-growth","profile"].includes(page) && <p className="catalog-status-global" role="status">{catalog.status}</p>}
        {page === "home" && (
          <Home
            go={go}
            resources={publicResources}
            catalogPhase={catalog.phase}
            detail={detail}
            onSearch={search}
            openCategoryPath={(categoryIds) =>
              openLocation("categories", categoryPathBrowseLocation(categoryIds))
            }
          />
        )}
        {page === "resources" && (
          <ResourcesPage
            resourceValues={resources}
            folderResourceValues={CATEGORY_FOLDER_SEARCH_RESOURCES}
            catalogPhase={catalog.phase}
            catalogStatus={catalog.status}
            detail={detail}
            favoriteIds={myData.favorites.map((item) => item.id)}
            onToggleFavorite={toggleFavorite}
            onOpenHighSchoolCourses={(location) =>
              openLocation("seniorCourses", locationPathForAppPath(location))
            }
            onOpenJuniorHighCourses={(location) =>
              openLocation("juniorCourses", locationPathForAppPath(location))
            }
            onOpenPostgraduateCourses={(location) =>
              openLocation("postgraduateCourses", locationPathForAppPath(location))
            }
            focusSearchToken={searchFocusToken}
          />
        )}
        {page === "juniorCourses" && <JuniorHighCoursesPage />}
        {page === "seniorCourses" && (
          <HighSchoolCoursesPage
            onSearch={search}
          />
        )}
        {page === "postgraduateCourses" && <PostgraduateCoursesPage />}
        {page === "categories" && (
          <CategoriesPage
            counts={accessibleCounts}
            catalogPhase={catalog.phase}
            resourceValues={resources}
            onHome={() => go("home")}
            onOpenResources={(location) => openLocation("resources", location)}
            onOpenJuniorHighCourses={(location) => openLocation("juniorCourses", location)}
            onOpenHighSchoolCourses={(location) => openLocation("seniorCourses", location)}
            onOpenPostgraduateCourses={(location) => openLocation("postgraduateCourses", locationPathForAppPath(location))}
            onProfile={() => openProfile("favorites")}
            onTools={() => go("tools")}
          />
        )}
        {page === "skill-growth" && (
          <SkillGrowthPage
            counts={accessibleCounts}
            resourceValues={resources}
            onHome={() => go("home")}
            onOpenCategories={(location) => openLocation("categories", location)}
            onOpenResources={(location) => openLocation("resources", location)}
          />
        )}
        {page === "detail" && <PublicDetail id={selected} resourceValues={resources} catalogPhase={catalog.phase} catalogStatus={catalog.status} onBack={() => go("resources")} render={resource => <Detail resource={resource} go={go} favorite={myData.favorites.some(item => item.id === resource.id)} onToggleFavorite={() => toggleFavorite(resource.id)} />} />}
        {page === "tools" && (
          <Suspense fallback={<section className="page-section"><p className="page-lead">正在加载学习工具…</p></section>}>
            <Toolbox openTool={(tool) => go(tool ?? "tools")} favoriteToolIds={myData.favoriteTools.map(item => item.id)} onToggleFavorite={toggleTool} />
          </Suspense>
        )}
        {isToolDetail && (
          <Suspense fallback={<section className="page-section"><p className="page-lead">正在加载学习工具…</p></section>}>
            <ToolDetail tool={page as ToolKey} back={() => go("tools")} />
          </Suspense>
        )}
        {isInfoPage && <InfoPage page={page as InfoPageKey} go={go} />}
        {page === "profile" && <><MyPage section={profileSection} data={myData} setData={updateMyData} resources={resources} onSection={openProfile} onResource={detail} onTool={(id) => id ? go(id as ToolKey) : go("tools")} onHome={() => go("resources")}/>{storageError && <p className="storage-warning" role="alert">浏览器存储不可用或空间不足，本次更改可能无法在刷新后保留。</p>}</>}
        {!isInfoPage &&
          !isToolDetail &&
          page !== "home" &&
          page !== "resources" &&
          page !== "juniorCourses" &&
          page !== "seniorCourses" &&
          page !== "postgraduateCourses" &&
          page !== "categories" &&
          page !== "skill-growth" &&
          page !== "detail" &&
          page !== "tools" &&
          page !== "profile" && <Placeholder page={page} />}
      </main>
      <Footer go={go} />
      <MobileBottomNav page={page} go={go} />
    </div>
  );
}
function Header({
  page,
  mobileOpen,
  setMobileOpen,
  go,
  onSearchClick,
}: {
  page: Page;
  mobileOpen: boolean;
  setMobileOpen: Dispatch<SetStateAction<boolean>>;
  go: (p: Page) => void;
  onSearchClick: () => void;
}) {
  const activePage = getActiveNavPage(page);
  return (
    <header className="site-header">
      <div className="header-inner">
        <button className="brand" onClick={() => go("home")}>
          <span className="brand-leaf">⌁</span>
          <b>昭文馆</b>
        </button>
        <nav className="desktop-nav" aria-label="主导航">
          {nav.map((item) => (
            <button
              className={activePage === item.key ? "active" : ""}
              aria-current={activePage === item.key ? "page" : undefined}
              key={item.key}
              onClick={() => go(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button className="round-button" aria-label="搜索" onClick={onSearchClick}>
            <span />
          </button>
          <button
            type="button"
            className="menu-button"
            aria-label={mobileOpen ? "关闭菜单" : "打开菜单"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileOpen(open => !open)}
          >
            ☰
          </button>
        </div>
      </div>
      {mobileOpen && (
        <nav id="mobile-navigation" className="mobile-menu" aria-label="移动主导航">
          {nav.map((item) => (
            <button
              type="button"
              key={item.key}
              className={activePage === item.key ? "active" : ""}
              aria-current={activePage === item.key ? "page" : undefined}
              onClick={() => go(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}
function Home({
  go,
  detail,
  onSearch,
  openCategoryPath,
  resources,
  catalogPhase,
}: {
  go: (p: Page) => void;
  detail: (r: Resource) => void;
  onSearch: (query: string) => void;
  openCategoryPath: (categoryIds: readonly string[]) => void;
  resources: readonly Resource[];
  catalogPhase: PublicCatalogPhase;
}) {
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  useSearchShortcut(searchInputRef);
  const shortcuts = [
    { key: "ocr", title: "OCR 文字识别", description: "从图片和扫描件提取文字", Icon: ScanText },
    { key: "merge", title: "PDF 合并", description: "把零散资料整理成一份", Icon: Files },
    { key: "image-resize", title: "图片尺寸调整", description: "批量修改宽度和高度", Icon: Image },
  ] as const;
  const submitSearch = (q = query) => onSearch(q);
  return (
    <div className="home-page">
      <section className="home-intro" aria-labelledby="home-title">
        <p className="home-eyebrow">LEARNING STARTS HERE</p>
        <h1 id="home-title">让学习，从这里开始</h1>
        <ul className="home-trust-pills" aria-label="站点特色">
          <li>无需登录</li>
          <li>免费整理</li>
          <li>网盘直接转存</li>
        </ul>
        <div className="home-search">
          <Search size={22} aria-hidden="true" />
          <input
            ref={searchInputRef}
            aria-label="搜索学习资料"
            placeholder="搜索课程或资料"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !isImeComposingKeyEvent(event)) {
                submitSearch();
              } else if (event.key === "Escape") {
                if (query) setQuery("");
                else event.currentTarget.blur();
              }
            }}
          />
          {query.length > 0 && (
            <button
              type="button"
              className="search-clear-button"
              aria-label="清空搜索"
              onClick={() => {
                setQuery("");
                searchInputRef.current?.focus();
              }}
            >
              ×
            </button>
          )}
          <button type="button" onClick={() => submitSearch()}>搜索</button>
        </div>
        <div className="home-hot-search" aria-label="热门搜索">
          <span>热门搜索</span>
          <button type="button" onClick={() => go("seniorCourses")}>高中课程</button>
          <button type="button" onClick={() => onSearch("四级")}>四六级</button>
          <button type="button" onClick={() => onSearch("考研")}>考研</button>
          <button type="button" onClick={() => onSearch("考公")}>考公</button>
          <button type="button" onClick={() => openCategoryPath(["stage-university"])}>大学教材</button>
          <button type="button" onClick={() => openCategoryPath(["purpose-certification"])}>考试资料</button>
        </div>
      </section>

      <section className="home-primary" aria-label="首页主要入口">
        <button className="home-primary-card" type="button" onClick={() => go("resources")}>
          <span className="home-icon"><BookOpen size={30} aria-hidden="true" /></span>
          <div className="home-primary-copy">
            <h2>找学习资料</h2>
            <p>课程、教材与学习材料</p>
            <div className="home-tags"><span>初中</span><span>高中</span><span>大学</span></div>
            <span className="home-cta">去找资料 <span aria-hidden="true">→</span></span>
          </div>
        </button>
        <button className="home-primary-card" type="button" onClick={() => go("tools")}>
          <span className="home-icon"><Grid2X2 size={30} aria-hidden="true" /></span>
          <div className="home-primary-copy">
            <h2>使用学习工具</h2>
            <p>识别文字、整理文件、打印分享</p>
            <div className="home-tags"><span>文字识别</span><span>PDF 处理</span><span>图片工具</span></div>
            <span className="home-cta">打开工具箱 <span aria-hidden="true">→</span></span>
          </div>
        </button>
      </section>

        <section className="home-updates" aria-labelledby="home-updates-title">
          <div className="home-section-heading">
            <h2 id="home-updates-title">最近更新</h2>
            <button type="button" onClick={() => go("resources")}>查看全部 <span aria-hidden="true">→</span></button>
          </div>
          <div
            className="home-update-list"
            aria-busy={catalogPhase === "loading" && resources.length === 0 ? "true" : undefined}
          >
            {catalogPhase === "loading" && resources.length === 0
              ? [1, 2, 3, 4, 5].map((n) => (
                  <div className="home-update-skeleton" aria-hidden="true" key={n}>
                    <span className="home-skeleton-num" />
                    <span className="home-skeleton-lines">
                      <span className="home-skeleton-title" />
                      <span className="home-skeleton-meta" />
                    </span>
                    <span className="home-skeleton-date" />
                  </div>
                ))
              : resources.slice(0, 5).map((resource, index) => {
                  const stageLabel = resource.tag.split(" / ")[0]?.trim() ?? "";
                  const providers = Array.from(
                    new Set(
                      getResourceDeliveries(resource).map((d) =>
                        d.provider === "baidu" ? "百度" : "夸克",
                      ),
                    ),
                  );
                  const channelLabel =
                    providers.length > 1 ? providers.join(" + ") : (providers[0] ?? "");
                  return (
                    <button
                      className="home-update-row"
                      key={resource.id}
                      onClick={() => detail(resource)}
                    >
                      <span className="home-update-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                      <span className="home-update-main">
                        <span className="home-update-title">{resource.title.replace(/^\d+[.、\s]+(?=\S)/, "")}</span>
                        {(stageLabel || channelLabel) && (
                          <span className="home-update-badges">
                            {stageLabel && <span className="home-update-stage">{stageLabel}</span>}
                            {channelLabel && <span className="home-update-channel">{channelLabel}网盘</span>}
                          </span>
                        )}
                      </span>
                      <time dateTime={resource.meta}>{resource.meta}</time>
                      <span className="home-update-arrow" aria-hidden="true">→</span>
                    </button>
                  );
                })}
          </div>
        </section>
        <section className="home-tools" aria-labelledby="home-tools-title">
          <div className="home-section-heading">
            <h2 id="home-tools-title">顺手的学习工具</h2>
            <button type="button" onClick={() => go("tools")}>查看全部工具 <span aria-hidden="true">→</span></button>
          </div>
          <div className="home-tool-grid">
            {shortcuts.map(({ key, title, description, Icon }) => (
              <button className="home-tool-card" type="button" key={key} onClick={() => go(key)}>
                <span className="home-icon"><Icon size={25} aria-hidden="true" /></span>
                <span><strong>{title}</strong><small>{description}</small></span>
              </button>
            ))}
          </div>
        </section>
    </div>
  );
}
function Detail({
  resource,
  go,
  favorite,
  onToggleFavorite,
}: {
  resource: Resource;
  go: (p: Page) => void;
  favorite: boolean;
  onToggleFavorite: () => void;
}) {
  return (
    <section className="page-section detail-page">
      <button className="back-button" onClick={() => go("resources")}>
        ← 返回资料
      </button>
      <span className="tag">{resource.tag}</span>
      <h1>{resource.title}</h1>
      <div className="detail-meta-row">
        <p className="detail-date">{resource.meta}</p>
        <button className="detail-favorite" aria-pressed={favorite} onClick={onToggleFavorite}>{favorite ? "★ 已收藏" : "☆ 收藏资料"}</button>
      </div>
      <article>
        <p>{resource.description || "暂无公开描述。"}</p>
        <PublicDeliveryPanel resource={resource} onReportIssue={() => go("contact")} />
      </article>
    </section>
  );
}
function Placeholder({ page }: { page: Page }) {
  const item = nav.find((n) => n.key === page);
  return (
    <section className="placeholder page-section">
      <span
        className={`placeholder-icon nav-art nav-art-${item?.art}`}
        aria-hidden="true"
      />
      <p className="kicker">COMING SOON</p>
      <h1>{item?.label}</h1>
      <p className="page-lead">这个空间正在整理中，后续会逐步开放。</p>
    </section>
  );
}
function Footer({ go }: { go: (p: Page) => void }) {
  return (
    <footer>
      <div className="footer-brand">
        <span className="brand-leaf">⌁</span>
        <b>昭文馆</b>
        <span>整理知识，让学习更简单。</span>
      </div>
      <nav>
        <button onClick={() => go("about")}>关于本站</button>
        <button onClick={() => go("guide")}>使用说明</button>
        <button onClick={() => go("disclaimer")}>免责声明</button>
        <button onClick={() => go("contact")}>联系我们</button>
      </nav>
    </footer>
  );
}
function MobileBottomNav({ page, go }: { page: Page; go: (p: Page) => void }) {
  const activePage = getActiveNavPage(page);
  return (
    <nav className="mobile-bottom-nav" aria-label="移动底部导航">
      {nav.filter((item) => item.key !== "skill-growth").map((item) => (
        <button
          key={item.key}
          className={activePage === item.key ? "active" : ""}
          aria-current={activePage === item.key ? "page" : undefined}
          onClick={() => go(item.key)}
        >
          <span>{item.key === "tools" ? "工具" : item.label}</span>
        </button>
      ))}
    </nav>
  );
}
export default App;
