import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  categories,
  getCategoryPath,
  SKILL_GROWTH_ROOT_IDS,
  type Category,
} from "./categories";
import {
  getPublishedResourceCount,
  getPublishedResourcesForCategory,
  isPublishedPublicResource,
} from "./categoryCounts";
import {
  isCategoryFolderSearchResource,
  mergeAccessibleResourceEntries,
} from "./categoryFolderPilot";
import {
  canOpenPublicShare,
  getResourceAccessLabel,
  getResourceDeliveries,
  type PublicCatalogPhase,
} from "./publicCatalog";
import { categoryPathBrowseLocation, resourceFilterLocation } from "./categoryRouting";
import {
  HIGH_SCHOOL_GRADES,
  HIGH_SCHOOL_INDEX_META,
} from "./highSchoolCourseIndex";
import { getHighSchoolSearchTarget, searchHighSchoolIndex } from "./highSchoolSearch";
import {
  getJuniorHighSearchTarget,
  JUNIOR_HIGH_GRADES,
  JUNIOR_HIGH_INDEX_META,
} from "./juniorHighCourseIndex";
import {
  getPostgraduateSearchTarget,
  POSTGRADUATE_COURSES_BY_SUBJECT,
  POSTGRADUATE_INDEX_META,
  POSTGRADUATE_SUBJECTS,
  postgraduateCourseDisplayName,
  searchPostgraduateCourses,
} from "./postgraduateCourseIndex";
import { parseResourceFilterState } from "./resourceFiltering";
import {
  compareCategoryPaths,
  getAggregateResourceRank,
  getLeadingSequenceNumber,
  NUMERIC_WORKBOOK_CATEGORY_IDS,
} from "./resourceOrdering";
import {
  getResourceMetadataLabel,
  matchesResourceQuery,
  sortResourcesByUpdatedAt,
  type Resource,
} from "./resources";
import { locationPathForAppPath } from "./routing";
import {
  HighlightText,
  isImeComposingKeyEvent,
  pushLocationIfChanged,
  useSearchShortcut,
} from "./searchUtils";

const PAGE_SIZE = 20;
const RESOURCE_STAGE_IDS = [
  "stage-junior",
  "stage-senior",
  "stage-university",
  "purpose-certification",
] as const;
const RESOURCE_GROUP_PARENT_IDS = new Set([
  "stage-junior",
  "stage-senior",
  "stage-university",
  "purpose-certification",
]);
const RESOURCE_PROVIDER_LABELS = {
  quark: "夸克",
  baidu: "百度",
} as const;

type ResourceListEntry =
  | {
      kind: "resource";
      resource: Resource;
      nested: boolean;
      order: number;
    }
  | {
      kind: "group";
      id: string;
      category: Category;
      parent: Resource;
      children: Resource[];
      order: number;
    };

type ResourceGroupToggle = {
  id: string;
  isExpanded: boolean;
  childCount: number;
  onToggle: () => void;
};

const getResourceGroupCategory = (
  resource: Resource,
  categoryValues: readonly Category[],
) => {
  if (!resource.categoryId) return null;
  return (
    getCategoryPath(resource.categoryId, categoryValues).find(
      (category) =>
        category.level === 2 &&
        category.parentId !== null &&
        RESOURCE_GROUP_PARENT_IDS.has(category.parentId) &&
        (category.id.startsWith("domain-junior-") ||
          category.id.startsWith("domain-senior-") ||
          category.id.startsWith("domain-university-") ||
          category.id.startsWith("purpose-certification-")),
    ) ?? null
  );
};

const buildResourceListEntries = (
  resources: readonly Resource[],
  categoryValues: readonly Category[],
  enableGrouping: boolean,
): ResourceListEntry[] => {
  if (!enableGrouping) {
    return resources.map((resource, order) => ({
      kind: "resource",
      resource,
      nested: false,
      order,
    }));
  }

  const directEntries: ResourceListEntry[] = [];
  const groups = new Map<
    string,
    {
      category: Category;
      parents: { resource: Resource; order: number }[];
      children: { resource: Resource; order: number }[];
      order: number;
    }
  >();

  resources.forEach((resource, order) => {
    const category = getResourceGroupCategory(resource, categoryValues);
    if (!category) {
      directEntries.push({ kind: "resource", resource, nested: false, order });
      return;
    }

    const existing = groups.get(category.id) ?? {
      category,
      parents: [],
      children: [],
      order,
    };
    if (resource.categoryId === category.id) {
      existing.parents.push({ resource, order });
    } else {
      existing.children.push({ resource, order });
    }
    groups.set(category.id, existing);
  });

  const groupedEntries: ResourceListEntry[] = [...directEntries];
  for (const [id, group] of groups) {
    if (group.parents.length === 1 && group.children.length > 0) {
      groupedEntries.push({
        kind: "group",
        id,
        category: group.category,
        parent: group.parents[0].resource,
        children: group.children
          .sort((left, right) => left.order - right.order)
          .map(({ resource }) => resource),
        order: group.order,
      });
      continue;
    }

    for (const parent of group.parents) {
      groupedEntries.push({
        kind: "resource",
        resource: parent.resource,
        nested: false,
        order: parent.order,
      });
    }
    for (const child of group.children) {
      groupedEntries.push({
        kind: "resource",
        resource: child.resource,
        nested: false,
        order: child.order,
      });
    }
  }

  return groupedEntries.sort((left, right) => left.order - right.order);
};

const shouldShowResults = (search: string) => {
  const params = new URLSearchParams(search);
  return params.has("q") || params.has("category") || params.get("view") === "all";
};

const parsePageParam = (search: string) => {
  const raw = new URLSearchParams(search).get("page");
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
};

const navigateWithinApp = (location: string) => {
  pushLocationIfChanged(location, { dispatchPopState: true });
};

type CourseShortcut = {
  id: "high-school" | "junior-high" | "postgraduate";
  label: string;
  countText: string;
  location: string;
  onNavigate?: (location: string) => void;
};

type CourseDetailShortcut = {
  id: string;
  stageLabel: string;
  label: string;
  detailText: string;
  location: string;
  onNavigate?: (location: string) => void;
};

const handleLinkClick = (
  event: MouseEvent<HTMLAnchorElement>,
  location: string,
  navigate: (nextLocation: string) => void = navigateWithinApp,
) => {
  if (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  ) {
    event.preventDefault();
    navigate(location);
  }
};

export function ResourcesPage({
  detail,
  categoryValues = categories,
  resourceValues = [],
  folderResourceValues = [],
  catalogPhase = "ready",
  catalogStatus = "",
  favoriteIds = [],
  onToggleFavorite,
  onOpenHighSchoolCourses,
  onOpenJuniorHighCourses,
  onOpenPostgraduateCourses,
  focusSearchToken = 0,
}: {
  detail: (resource: Resource) => void;
  categoryValues?: readonly Category[];
  resourceValues?: readonly Resource[];
  folderResourceValues?: readonly Resource[];
  catalogPhase?: PublicCatalogPhase;
  catalogStatus?: string;
  favoriteIds?: string[];
  onToggleFavorite?: (id: string) => void;
  onOpenHighSchoolCourses?: (location: string) => void;
  onOpenJuniorHighCourses?: (location: string) => void;
  onOpenPostgraduateCourses?: (location: string) => void;
  focusSearchToken?: number;
}) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsSectionRef = useRef<HTMLElement>(null);
  useSearchShortcut(searchInputRef);
  const [query, setQuery] = useState(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
  );
  useEffect(() => {
    if (focusSearchToken > 0) {
      searchInputRef.current?.focus();
    }
  }, [focusSearchToken]);
  const [searchTerm, setSearchTerm] = useState(query);
  const [page, setPage] = useState(() => parsePageParam(window.location.search));
  const [resourceGroupExpansion, setResourceGroupExpansion] = useState<{
    key: string;
    ids: ReadonlySet<string>;
  }>(() => ({ key: "", ids: new Set() }));
  const [showResults, setShowResults] = useState(() =>
    shouldShowResults(window.location.search),
  );
  const [filterState, setFilterState] = useState(() =>
    parseResourceFilterState(window.location.search, categoryValues),
  );

  const syncFromLocation = useCallback(() => {
    setFilterState(parseResourceFilterState(window.location.search, categoryValues));
    const params = new URLSearchParams(window.location.search);
    const nextQuery = params.get("q") ?? "";
    setQuery(nextQuery);
    setSearchTerm(nextQuery);
    setPage(parsePageParam(window.location.search));
    setShowResults(shouldShowResults(window.location.search));
  }, [categoryValues]);

  useEffect(() => {
    window.addEventListener("popstate", syncFromLocation);
    return () => window.removeEventListener("popstate", syncFromLocation);
  }, [syncFromLocation]);

  const clearFilter = () => {
    navigateWithinApp(locationPathForAppPath("/resources"));
  };

  const showAllResources = () => {
    navigateWithinApp(locationPathForAppPath("/resources?view=all"));
    requestAnimationFrame(() => {
      if (typeof resultsSectionRef.current?.scrollIntoView === "function") {
        resultsSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  };

  const selectQuickStage = (stageId: string | null) => {
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    if (stageId) {
      params.set("category", stageId);
      params.delete("view");
    } else {
      params.delete("category");
      if (!params.get("q")?.trim()) {
        params.set("view", "all");
      }
    }
    const suffix = params.toString() ? `?${params.toString()}` : "";
    navigateWithinApp(locationPathForAppPath(`/resources${suffix}`));
  };

  const submitSearch = () => {
    const params = new URLSearchParams(window.location.search);
    const hadQuery = params.has("q");
    const value = query.trim();
    params.delete("page");
    if (value) {
      params.set("q", value);
      params.delete("view");
    } else {
      params.delete("q");
      if (hadQuery && !params.has("category")) {
        params.set("view", "all");
      }
    }
    const suffix = params.toString() ? `?${params.toString()}` : "";
    navigateWithinApp(locationPathForAppPath(`/resources${suffix}`));
  };

  const handleClearSearch = () => {
    setQuery("");
    const params = new URLSearchParams(window.location.search);
    if (params.has("q") || params.has("page")) {
      params.delete("q");
      params.delete("page");
      if (!params.has("category")) {
        params.set("view", "all");
      }
      const suffix = params.toString() ? `?${params.toString()}` : "";
      navigateWithinApp(locationPathForAppPath(`/resources${suffix}`));
    }
    searchInputRef.current?.focus();
  };

  const goToPage = (nextPage: number) => {
    const params = new URLSearchParams(window.location.search);
    if (nextPage <= 1) params.delete("page");
    else params.set("page", String(nextPage));
    const suffix = params.toString() ? `?${params.toString()}` : "";
    navigateWithinApp(locationPathForAppPath(`/resources${suffix}`));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const publicValues = useMemo(
    () =>
      sortResourcesByUpdatedAt(
        resourceValues.filter((resource) =>
          isPublishedPublicResource(resource, categoryValues),
        ),
      ),
    [categoryValues, resourceValues],
  );

  const accessibleValues = useMemo(
    () =>
      mergeAccessibleResourceEntries(publicValues, folderResourceValues).filter((resource) =>
        isPublishedPublicResource(resource, categoryValues),
      ),
    [categoryValues, folderResourceValues, publicValues],
  );

  const stageCategories = useMemo(
    () =>
      RESOURCE_STAGE_IDS.map((id) =>
        categoryValues.find((category) => category.id === id),
      ).filter((category): category is Category => Boolean(category)),
    [categoryValues],
  );

  const topicCategories = useMemo(
    () =>
      SKILL_GROWTH_ROOT_IDS.map((id) =>
        categoryValues.find((category) => category.id === id),
      ).filter((category): category is Category => Boolean(category)),
    [categoryValues],
  );

  const scopedAccessibleValues = useMemo(
    () =>
      filterState.category
        ? getPublishedResourcesForCategory(
            filterState.category.id,
            categoryValues,
            accessibleValues,
          )
        : filterState.hasCategoryParameter
          ? []
          : accessibleValues,
    [
      accessibleValues,
      categoryValues,
      filterState.category,
      filterState.hasCategoryParameter,
    ],
  );

  const filteredResources = useMemo(
    () =>
      scopedAccessibleValues.filter((resource) =>
        matchesResourceQuery(resource, searchTerm),
      ),
    [scopedAccessibleValues, searchTerm],
  );

  const categoryPath = useMemo(
    () =>
      filterState.category
        ? getCategoryPath(filterState.category.id, categoryValues)
        : [],
    [categoryValues, filterState.category],
  );
  const orderedResources = useMemo(() => {
    if (!filterState.category) return filteredResources;
    const shouldSortNumberedWorkbooks = NUMERIC_WORKBOOK_CATEGORY_IDS.has(
      filterState.category.id,
    );

    return filteredResources
      .map((resource, index) => ({
        resource,
        index,
        path: resource.categoryId
          ? getCategoryPath(resource.categoryId, categoryValues)
          : [],
      }))
      .sort((left, right) => {
        const categoryComparison = compareCategoryPaths(left.path, right.path);
        if (categoryComparison !== 0) return categoryComparison;
        const aggregateComparison =
          getAggregateResourceRank(left.resource) -
          getAggregateResourceRank(right.resource);
        if (aggregateComparison !== 0) return aggregateComparison;
        if (shouldSortNumberedWorkbooks) {
          const sequenceComparison =
            getLeadingSequenceNumber(left.resource.title) -
            getLeadingSequenceNumber(right.resource.title);
          if (sequenceComparison !== 0) return sequenceComparison;
        }
        return left.index - right.index;
      })
      .map(({ resource }) => resource);
  }, [categoryValues, filterState.category, filteredResources]);
  const total = orderedResources.length;
  const resourceListEntries = useMemo(
    () =>
      buildResourceListEntries(
        orderedResources,
        categoryValues,
        true,
      ),
    [categoryValues, orderedResources],
  );
  const listTotal = resourceListEntries.length;
  const totalPages = Math.max(1, Math.ceil(listTotal / PAGE_SIZE));
  const effectivePage = Math.min(page, totalPages);
  const visibleResourceEntries = useMemo(
    () =>
      resourceListEntries.slice(
        (effectivePage - 1) * PAGE_SIZE,
        effectivePage * PAGE_SIZE,
      ),
    [effectivePage, resourceListEntries],
  );
  const expandableResourceGroupIds = useMemo(
    () =>
      visibleResourceEntries.flatMap((entry) =>
        entry.kind === "group" ? [entry.id] : [],
      ),
    [visibleResourceEntries],
  );
  const selectedCategoryId = filterState.category?.id;
  const defaultExpandedResourceGroupKey = useMemo(() => {
    const defaultExpanded = new Set<string>();
    if (searchTerm.trim()) {
      expandableResourceGroupIds.forEach((id) => defaultExpanded.add(id));
    }
    if (selectedCategoryId && expandableResourceGroupIds.includes(selectedCategoryId)) {
      defaultExpanded.add(selectedCategoryId);
    }
    return [...defaultExpanded].sort().join("|");
  }, [expandableResourceGroupIds, searchTerm, selectedCategoryId]);
  const resourceGroupContextKey = `${selectedCategoryId ?? ""}::${searchTerm.trim()}::${expandableResourceGroupIds.join("|")}`;
  const defaultExpandedResourceGroups = useMemo(
    () =>
      new Set(
        defaultExpandedResourceGroupKey
          ? defaultExpandedResourceGroupKey.split("|")
          : [],
      ),
    [defaultExpandedResourceGroupKey],
  );
  const expandedResourceGroups =
    resourceGroupExpansion.key === resourceGroupContextKey
      ? resourceGroupExpansion.ids
      : defaultExpandedResourceGroups;
  const hasDirectFilter =
    filterState.hasCategoryParameter || searchTerm.trim().length > 0;
  const showBrowseOverview = !hasDirectFilter;
  const showCatalogStatus = catalogPhase !== "ready";
  const emptyTitle = filterState.category
    ? "该分类暂无公开资料"
    : searchTerm.trim()
      ? "没有匹配的公开资料"
      : "暂无正式发布资料";
  const emptyDescription = filterState.category
    ? "当前分类没有已发布且公开可访问的资料。"
    : searchTerm.trim()
      ? "可以更换关键词，或清除筛选后重新浏览。"
      : "当前公开清单尚无正式发布记录，不代表网盘内没有资料。";

  const topicLocation = (category: Category) =>
    category.id === "skill-ai-digital-tech"
      ? locationPathForAppPath("/skill-growth")
      : categoryPathBrowseLocation([category.id], categoryValues);

  const highSchoolCourseLocation = resourceFilterLocation(
    HIGH_SCHOOL_INDEX_META.formalCategoryId,
    categoryValues,
  );

  const {
    courseShortcuts,
    courseDetailShortcuts,
    courseMatchTotalCount,
  } = useMemo(() => {
    const trimmed = searchTerm.trim();
    if (!trimmed) {
      return {
        courseShortcuts: [] as CourseShortcut[],
        courseDetailShortcuts: [] as CourseDetailShortcut[],
        courseMatchTotalCount: 0,
      };
    }

    const stageIds = new Set(categoryPath.map((category) => category.id));
    const hasStageScope = filterState.hasCategoryParameter;
    const allowJunior = !hasStageScope || stageIds.has("stage-junior");
    const allowSenior = !hasStageScope || stageIds.has("stage-senior");
    const allowPostgraduate =
      !hasStageScope ||
      stageIds.has("stage-university") ||
      stageIds.has("purpose-certification");

    const shortcuts: CourseShortcut[] = [];
    const detailShortcuts: CourseDetailShortcut[] = [];
    let totalCount = 0;

    if (allowSenior) {
      const highSchoolTarget = getHighSchoolSearchTarget(trimmed);
      if (highSchoolTarget) {
        const result = searchHighSchoolIndex(trimmed);
        const teacherMap = new Map(
          [...result.teacherMatches, ...result.resourceTeacherMatches].map((teacher) => [
            teacher.teacherKey,
            teacher,
          ]),
        );
        const teachers = Array.from(teacherMap.values());
        const count = teachers.length > 0 ? teachers.length : result.courseMatches.length;
        totalCount += count;

        const params = new URLSearchParams({
          grade: highSchoolTarget.grade,
          subject: highSchoolTarget.subject,
          q: trimmed,
        });
        const summaryLocation = locationPathForAppPath(
          `${HIGH_SCHOOL_INDEX_META.canonicalRoute}?${params.toString()}`,
        );
        shortcuts.push({
          id: "high-school",
          label: `高中网课（${highSchoolTarget.grade} · ${highSchoolTarget.subject}）`,
          countText: `${count} 个入口`,
          location: summaryLocation,
          onNavigate: onOpenHighSchoolCourses,
        });

        const grouped = new Map<string, { grade: string; subject: string; names: string[] }>();
        for (const teacher of teachers) {
          const key = `${teacher.grade}::${teacher.subject}`;
          const existing = grouped.get(key) ?? {
            grade: teacher.grade,
            subject: teacher.subject,
            names: [],
          };
          existing.names.push(teacher.displayName);
          grouped.set(key, existing);
        }
        const groups = Array.from(grouped.entries()).sort(([, left], [, right]) => {
          const gradeDiff =
            HIGH_SCHOOL_GRADES.indexOf(left.grade as (typeof HIGH_SCHOOL_GRADES)[number]) -
            HIGH_SCHOOL_GRADES.indexOf(right.grade as (typeof HIGH_SCHOOL_GRADES)[number]);
          return gradeDiff !== 0 ? gradeDiff : left.subject.localeCompare(right.subject, "zh-CN");
        });

        if (groups.length > 0 && groups.length <= 6) {
          for (const [key, group] of groups) {
            const groupParams = new URLSearchParams({
              grade: group.grade,
              subject: group.subject,
              q: trimmed,
            });
            detailShortcuts.push({
              id: `hs-${key}`,
              stageLabel: "高中网课",
              label: `高中网课（${group.grade} · ${group.subject}）`,
              detailText:
                group.names.length <= 2
                  ? group.names.join("、")
                  : `${group.names.length} 位老师入口`,
              location: locationPathForAppPath(
                `${HIGH_SCHOOL_INDEX_META.canonicalRoute}?${groupParams.toString()}`,
              ),
              onNavigate: onOpenHighSchoolCourses,
            });
          }
        } else {
          detailShortcuts.push({
            id: "hs-summary",
            stageLabel: "高中网课",
            label: `高中网课（${highSchoolTarget.grade} · ${highSchoolTarget.subject}）`,
            detailText: `${count} 个课程与教师入口`,
            location: summaryLocation,
            onNavigate: onOpenHighSchoolCourses,
          });
        }
      }
    }

    if (allowJunior) {
      const juniorTarget = getJuniorHighSearchTarget(trimmed);
      if (juniorTarget) {
        totalCount += juniorTarget.matches.length;
        const params = new URLSearchParams({
          grade: juniorTarget.grade,
          subject: juniorTarget.subject,
          q: trimmed,
        });
        const summaryLocation = locationPathForAppPath(
          `${JUNIOR_HIGH_INDEX_META.canonicalRoute}?${params.toString()}`,
        );
        shortcuts.push({
          id: "junior-high",
          label: `初中网课（${juniorTarget.grade} · ${juniorTarget.subject}）`,
          countText: `${juniorTarget.matches.length} 位老师`,
          location: summaryLocation,
          onNavigate: onOpenJuniorHighCourses,
        });

        const grouped = new Map<string, { grade: string; subject: string; names: string[] }>();
        for (const teacher of juniorTarget.matches) {
          const key = `${teacher.grade}::${teacher.subject}`;
          const existing = grouped.get(key) ?? {
            grade: teacher.grade,
            subject: teacher.subject,
            names: [],
          };
          existing.names.push(teacher.teacher);
          grouped.set(key, existing);
        }
        const groups = Array.from(grouped.entries()).sort(([, left], [, right]) => {
          const gradeDiff =
            JUNIOR_HIGH_GRADES.indexOf(left.grade as (typeof JUNIOR_HIGH_GRADES)[number]) -
            JUNIOR_HIGH_GRADES.indexOf(right.grade as (typeof JUNIOR_HIGH_GRADES)[number]);
          return gradeDiff !== 0 ? gradeDiff : left.subject.localeCompare(right.subject, "zh-CN");
        });

        if (groups.length > 0 && groups.length <= 6) {
          for (const [key, group] of groups) {
            const groupParams = new URLSearchParams({
              grade: group.grade,
              subject: group.subject,
              q: trimmed,
            });
            detailShortcuts.push({
              id: `jh-${key}`,
              stageLabel: "初中网课",
              label: `初中网课（${group.grade} · ${group.subject}）`,
              detailText:
                group.names.length <= 2
                  ? group.names.join("、")
                  : `${group.names.length} 位老师`,
              location: locationPathForAppPath(
                `${JUNIOR_HIGH_INDEX_META.canonicalRoute}?${groupParams.toString()}`,
              ),
              onNavigate: onOpenJuniorHighCourses,
            });
          }
        } else {
          detailShortcuts.push({
            id: "jh-summary",
            stageLabel: "初中网课",
            label: `初中网课（${juniorTarget.grade} · ${juniorTarget.subject}）`,
            detailText: `${juniorTarget.matches.length} 位老师`,
            location: summaryLocation,
            onNavigate: onOpenJuniorHighCourses,
          });
        }
      }
    }

    if (allowPostgraduate) {
      const postgraduateTarget = getPostgraduateSearchTarget(trimmed);
      if (postgraduateTarget) {
        const subjectGroups = POSTGRADUATE_SUBJECTS.map((subject) => ({
          subject,
          matches: searchPostgraduateCourses(POSTGRADUATE_COURSES_BY_SUBJECT[subject], trimmed),
        })).filter((group) => group.matches.length > 0);
        const totalMatches = subjectGroups.reduce((sum, group) => sum + group.matches.length, 0);
        totalCount += totalMatches;

        const params = new URLSearchParams({
          subject: postgraduateTarget.subject,
          q: trimmed,
        });
        shortcuts.push({
          id: "postgraduate",
          label: `考研网课（${postgraduateTarget.subject}）`,
          countText: `${totalMatches} 个入口`,
          location: locationPathForAppPath(
            `${POSTGRADUATE_INDEX_META.canonicalRoute}?${params.toString()}`,
          ),
          onNavigate: onOpenPostgraduateCourses,
        });

        for (const group of subjectGroups) {
          const groupParams = new URLSearchParams({
            subject: group.subject,
            q: trimmed,
          });
          detailShortcuts.push({
            id: `pg-${group.subject}`,
            stageLabel: "考研网课",
            label: `考研网课（${group.subject}）`,
            detailText:
              group.matches.length <= 2
                ? group.matches.map(postgraduateCourseDisplayName).join("、")
                : `${group.matches.length} 个入口`,
            location: locationPathForAppPath(
              `${POSTGRADUATE_INDEX_META.canonicalRoute}?${groupParams.toString()}`,
            ),
            onNavigate: onOpenPostgraduateCourses,
          });
        }
      }
    }

    return {
      courseShortcuts: shortcuts,
      courseDetailShortcuts: detailShortcuts,
      courseMatchTotalCount: totalCount,
    };
  }, [
    categoryPath,
    filterState.hasCategoryParameter,
    onOpenHighSchoolCourses,
    onOpenJuniorHighCourses,
    onOpenPostgraduateCourses,
    searchTerm,
  ]);

  const isCourseOnlyMatch =
    catalogPhase === "ready" &&
    total === 0 &&
    searchTerm.trim().length > 0 &&
    courseDetailShortcuts.length > 0;

  const toggleResourceGroup = (groupId: string) => {
    setResourceGroupExpansion((current) => {
      const base =
        current.key === resourceGroupContextKey
          ? current.ids
          : defaultExpandedResourceGroups;
      const next = new Set(base);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return { key: resourceGroupContextKey, ids: next };
    });
  };

  const renderResourceItem = (
    resource: Resource,
    displayIndex: string,
    nested: boolean,
    groupToggle?: ResourceGroupToggle,
  ) => {
    const accessLabel = getResourceAccessLabel(resource);
    const deliveryProviders = Array.from(
      new Set(
        getResourceDeliveries(resource).map(
          (delivery) => RESOURCE_PROVIDER_LABELS[delivery.provider],
        ),
      ),
    );
    const deliveryChannelLabel =
      deliveryProviders.length > 1
        ? `双渠道 · ${deliveryProviders.join(" + ")}`
        : deliveryProviders[0]
          ? `渠道 · ${deliveryProviders[0]}`
          : null;
    const metadataLabel = getResourceMetadataLabel(resource);
    const resourcePath = resource.categoryId
      ? getCategoryPath(resource.categoryId, categoryValues)
      : [];
    const isNestedResource =
      nested ||
      (Boolean(filterState.category) &&
        resourcePath.length > categoryPath.length + 1);
    const groupShareUrl =
      groupToggle &&
      canOpenPublicShare(resource) &&
      resource.delivery?.shareUrl
        ? resource.delivery.shareUrl
        : null;
    const folderShareUrl =
      !groupToggle &&
      isCategoryFolderSearchResource(resource) &&
      canOpenPublicShare(resource) &&
      resource.delivery?.shareUrl
        ? resource.delivery.shareUrl
        : null;

    const resourceCopy = (
      <span className="resource-item-copy">
        <span className="resource-item-labels">
          <small>{resource.tag}</small>
          {accessLabel && (
            <small
              className={`resource-access-status resource-access-status-${resource.delivery?.accessStatus}`}
            >
              {accessLabel}
            </small>
          )}
          {deliveryChannelLabel && (
            <small
              className={`resource-delivery-channels${deliveryProviders.length > 1 ? " is-dual" : ""}`}
              aria-label={`资料渠道：${deliveryChannelLabel}`}
            >
              {deliveryChannelLabel}
            </small>
          )}
        </span>
        <span className="resource-item-title-row">
          <strong>
            <HighlightText text={resource.title} query={searchTerm} />
          </strong>
          {metadataLabel && (
            <small className="resource-metadata" aria-label={`文件信息：${metadataLabel}`}>
              {metadataLabel}
            </small>
          )}
        </span>
        <em>
          <HighlightText text={resource.description} query={searchTerm} />
        </em>
      </span>
    );
    const resourceTime = groupToggle ? (
      <time className="resource-item-time resource-item-time--group-parent">
        {groupShareUrl && (
          <a
            className="resource-group-open-link"
            href={groupShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`打开总资料：${resource.title}`}
          >
            打开总资料 ↗
          </a>
        )}
        <span>{resource.meta}</span>
      </time>
    ) : (
      <time className="resource-item-time">{resource.meta}　→</time>
    );
    const resourceBody = groupToggle ? (
      <div className="resource-item resource-item--group-parent-body">
        <b>{displayIndex}</b>
        {resourceCopy}
        {resourceTime}
      </div>
    ) : folderShareUrl ? (
      <a
        className="resource-item"
        href={folderShareUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`打开资料：${resource.title}`}
      >
        <b>{displayIndex}</b>
        {resourceCopy}
        {resourceTime}
      </a>
    ) : (
      <button className="resource-item" onClick={() => detail(resource)}>
        <b>{displayIndex}</b>
        {resourceCopy}
        {resourceTime}
      </button>
    );

    return (
      <article
        className={`resource-item-shell${isNestedResource ? " resource-item-shell--nested" : ""}${groupToggle ? " resource-item-shell--group-parent" : ""}${onToggleFavorite ? " resource-item-shell--with-favorite" : ""}`}
        key={resource.id}
      >
        {resourceBody}
        {groupToggle && (
          <button
            type="button"
            className="resource-group-toggle"
            aria-label={`${groupToggle.isExpanded ? "收起" : "展开"}下级资料（${groupToggle.childCount}项）`}
            aria-expanded={groupToggle.isExpanded}
            aria-controls={groupToggle.isExpanded ? `resource-group-${groupToggle.id}` : undefined}
            title={`${groupToggle.isExpanded ? "收起" : "展开"} ${groupToggle.childCount} 个下级资料`}
            onClick={groupToggle.onToggle}
          >
            <span
              className={`resource-group-toggle-icon${groupToggle.isExpanded ? " is-expanded" : ""}`}
              aria-hidden="true"
            />
            <span aria-hidden="true">{groupToggle.childCount}项</span>
          </button>
        )}
        {onToggleFavorite && (
          <button
            className="resource-favorite-button"
            aria-label={`${favoriteIds.includes(resource.id) ? "取消收藏" : "收藏"}：${resource.title}`}
            aria-pressed={favoriteIds.includes(resource.id)}
            onClick={() => onToggleFavorite(resource.id)}
          >
            {favoriteIds.includes(resource.id) ? "★" : "☆"}
          </button>
        )}
      </article>
    );
  };

  const renderedResourceItems = visibleResourceEntries.reduce<{
    items: ReactNode[];
    nextIndex: number;
  }>((accumulator, entry) => {
    if (entry.kind === "resource") {
      const displayIndex = String((effectivePage - 1) * PAGE_SIZE + accumulator.nextIndex + 1).padStart(2, "0");
      return {
        items: [
          ...accumulator.items,
          renderResourceItem(entry.resource, displayIndex, entry.nested),
        ],
        nextIndex: accumulator.nextIndex + 1,
      };
    }

    const isExpanded = expandedResourceGroups.has(entry.id);
    const parentPosition = accumulator.nextIndex + 1;
    const parentIndex = String((effectivePage - 1) * PAGE_SIZE + parentPosition).padStart(2, "0");
    const children = isExpanded
      ? entry.children.map((resource, childIndex) =>
          renderResourceItem(
            resource,
            `${parentIndex}-${String(childIndex + 1).padStart(2, "0")}`,
            true,
          ),
        )
      : [];
    const group = (
      <div className="resource-group-shell" key={`group-${entry.id}`}>
        {renderResourceItem(entry.parent, parentIndex, false, {
          id: entry.id,
          isExpanded,
          childCount: entry.children.length,
          onToggle: () => toggleResourceGroup(entry.id),
        })}
        {isExpanded && (
          <div
            className="resource-group-children"
            id={`resource-group-${entry.id}`}
            role="group"
            aria-label={`${entry.category.name}下级资料`}
          >
            {children}
          </div>
        )}
      </div>
    );
    return {
      items: [...accumulator.items, group],
      nextIndex: parentPosition,
    };
  }, { items: [], nextIndex: 0 }).items;

  return (
    <section className="page-section resource-page">
      <div className="resource-page-head">
        <p className="kicker">LIBRARY</p>
        <h1>资料查找</h1>
        <p className="page-lead">按学习阶段或主题浏览，或直接搜索公开资料。</p>
      </div>

      <div className="resource-search" aria-label="关键词搜索">
        <span aria-hidden="true">⌕</span>
        <input
          ref={searchInputRef}
          placeholder="搜索你需要的学习资料..."
          aria-label="关键词"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !isImeComposingKeyEvent(event)) {
              submitSearch();
            } else if (event.key === "Escape") {
              if (query || searchTerm) handleClearSearch();
              else event.currentTarget.blur();
            }
          }}
        />
        {query.length > 0 && (
          <button
            type="button"
            className="search-clear-button"
            aria-label="清空搜索"
            onClick={handleClearSearch}
          >
            ×
          </button>
        )}
        <button type="button" onClick={submitSearch}>搜索</button>
      </div>

      {filterState.issues.length > 0 && (
        <div className="resource-filter-notice" role="status">
          分类链接无效或已停用，未展示任何筛选结果。
          <button type="button" onClick={clearFilter}>清除筛选</button>
        </div>
      )}

      {filterState.category?.id === "stage-senior" && highSchoolCourseLocation && (
        <div className="resource-category-entry" aria-label="高中网课课程索引入口">
          <span>高中 → 网课</span>
          <a
            href={highSchoolCourseLocation}
            onClick={(event) => handleLinkClick(event, highSchoolCourseLocation)}
          >
            打开 2027 课程索引
          </a>
        </div>
      )}

      {showBrowseOverview && (
        <div className="resource-overview">
          <section className="resource-overview-section" aria-labelledby="resource-stages-title">
            <div className="resource-section-heading">
              <div>
                <p className="kicker">BROWSE BY STAGE</p>
                <h2 id="resource-stages-title">按学习阶段浏览</h2>
              </div>
              <p>从熟悉的学习阶段开始</p>
            </div>
            <div className="resource-stage-grid">
              {stageCategories.map((category, index) => {
                const location = resourceFilterLocation(category.id, categoryValues);
                if (!location) return null;
                const count = getPublishedResourceCount(
                  category.id,
                  categoryValues,
                  accessibleValues,
                );
                return (
                  <a
                    className="resource-stage-card"
                    href={location}
                    key={category.id}
                    onClick={(event) => handleLinkClick(event, location)}
                  >
                    <span className="resource-card-index">{String(index + 1).padStart(2, "0")}</span>
                    <span className="resource-card-copy">
                      <strong>{category.name}</strong>
                      <small>{catalogPhase === "loading" ? "资料统计中…" : `${count} 份公开资料`}</small>
                    </span>
                    <span className="resource-card-arrow" aria-hidden="true">→</span>
                  </a>
                );
              })}
            </div>
          </section>

          <section className="resource-overview-section resource-topic-section" aria-labelledby="resource-topics-title">
            <div className="resource-section-heading">
              <div>
                <p className="kicker">RECOMMENDED TOPICS</p>
                <h2 id="resource-topics-title">推荐主题</h2>
              </div>
              <p>技能成长专区与主题分类</p>
            </div>
            <div className="resource-topic-grid">
              {topicCategories.map((category) => {
                const location = topicLocation(category);
                const isFeatured = category.id === "skill-ai-digital-tech";
                const count = getPublishedResourceCount(
                  category.id,
                  categoryValues,
                  accessibleValues,
                );
                return (
                  <a
                    className={`resource-topic-card ${isFeatured ? "is-featured" : ""}`}
                    href={location}
                    key={category.id}
                    onClick={(event) => handleLinkClick(event, location)}
                  >
                    <span className="resource-topic-badge">{isFeatured ? "重点推荐" : "技能主题"}</span>
                    <strong>{category.name}</strong>
                    <span className="resource-topic-description">{category.description}</span>
                    <small>{count} 份公开资料　↗</small>
                  </a>
                );
              })}
            </div>
          </section>
        </div>
      )}

      <section
        ref={resultsSectionRef}
        className={`resource-all-section ${showResults ? "is-open" : "is-gated"}`}
        aria-labelledby={
          showResults && (Boolean(searchTerm.trim()) || Boolean(filterState.category))
            ? undefined
            : "resource-all-title"
        }
        aria-label={
          showResults && (Boolean(searchTerm.trim()) || Boolean(filterState.category))
            ? "筛选与搜索结果"
            : undefined
        }
      >
        {!(showResults && (Boolean(searchTerm.trim()) || Boolean(filterState.category))) && (
          <div className="resource-all-section-head">
            <div>
              <p className="kicker">PUBLIC RESOURCES</p>
              <h2 id="resource-all-title">全部公开资料</h2>
            </div>
            <div className="resource-all-count">
              <span>
                {showResults
                  ? !filterState.category && !searchTerm.trim() && catalogPhase === "ready"
                    ? `共 ${total} 条`
                    : ""
                  : catalogPhase === "loading"
                    ? "资料统计中…"
                    : `${accessibleValues.length} 条公开资料`}
              </span>
              {showResults &&
                !filterState.category &&
                !searchTerm.trim() &&
                catalogPhase === "ready" &&
                listTotal < total && (
                  <small className="resource-group-count-note">（含 {listTotal} 个分组入口）</small>
                )}
            </div>
          </div>
        )}

        {!showResults ? (
          <div className="resource-all-gate">
            <p>分类与推荐入口已优先整理；打开完整清单后，可以继续搜索、筛选、收藏和分页浏览。</p>
            <button type="button" onClick={showAllResources}>查看全部公开资料　→</button>
          </div>
        ) : (
          <div className="resource-results">
            <div className="resource-stage-quick-filter" role="group" aria-label="按学段快速筛选">
              <button
                type="button"
                className={!filterState.category ? "active" : ""}
                aria-pressed={!filterState.category}
                onClick={() => selectQuickStage(null)}
              >
                全部
              </button>
              {stageCategories.map((stage) => {
                const isActive = categoryPath[0]?.id === stage.id;
                return (
                  <button
                    type="button"
                    key={stage.id}
                    className={isActive ? "active" : ""}
                    aria-pressed={isActive}
                    onClick={() => selectQuickStage(stage.id)}
                  >
                    {stage.name}
                  </button>
                );
              })}
            </div>

            {filterState.category ? (
              <div className="filter-row resource-filter-summary">
                <span>当前分类：{categoryPath.map(({ name }) => name).join(" / ")}</span>
                <button type="button" onClick={clearFilter}>清除筛选</button>
              </div>
            ) : null}

            {courseShortcuts.length > 0 && !isCourseOnlyMatch && (
              <aside className="resource-course-shortcuts" aria-label="相关网课专页入口">
                <span>相关网课专页直达：</span>
                <div className="resource-course-shortcut-list">
                  {courseShortcuts.map((shortcut) => (
                    <a
                      key={shortcut.id}
                      className="resource-course-shortcut-link"
                      href={shortcut.location}
                      onClick={(event) =>
                        handleLinkClick(
                          event,
                          shortcut.location,
                          shortcut.onNavigate ?? navigateWithinApp,
                        )
                      }
                    >
                      <strong>{shortcut.label}</strong>
                      <small>{shortcut.countText} →</small>
                    </a>
                  ))}
                </div>
              </aside>
            )}

            <div className="resource-results-head">
              <div>
                <p className="kicker">
                  {isCourseOnlyMatch
                    ? "COURSE INDEX MATCHES"
                    : searchTerm.trim() || filterState.category
                      ? "SEARCH RESULTS"
                      : "COLLECTION"}
                </p>
                <h3>
                  {isCourseOnlyMatch
                    ? `在网课专页中找到「${searchTerm.trim()}」相关入口（${courseMatchTotalCount}）`
                    : searchTerm.trim()
                      ? catalogPhase === "ready"
                        ? `搜索结果：${searchTerm.trim()}（${total}）`
                        : `搜索结果：${searchTerm.trim()}`
                      : filterState.category
                        ? catalogPhase === "ready"
                          ? `${categoryPath.at(-1)?.name ?? "当前分类"}（${total}）`
                          : (categoryPath.at(-1)?.name ?? "当前分类")
                        : "全部资料"}
                </h3>
              </div>
              {isCourseOnlyMatch && (
                <button
                  type="button"
                  className="resource-course-clear-btn"
                  onClick={clearFilter}
                >
                  清除筛选
                </button>
              )}
            </div>

            {showCatalogStatus && (
              <p className="resource-status" role={catalogPhase === "error" ? "alert" : "status"}>
                {catalogStatus || (catalogPhase === "loading" ? "正在加载公开资料清单…" : "公开资料清单暂不可用，请重试。")}
              </p>
            )}

            {catalogPhase === "ready" && visibleResourceEntries.length > 0 ? (
              <div className="resource-list">
                {renderedResourceItems}
              </div>
            ) : isCourseOnlyMatch ? (
              <aside className="resource-course-match-panel" aria-label="相关网课专页入口">
                <p>普通资料库暂无独立文件，以下为已整理好的网课专页直达入口：</p>
                <div className="resource-course-match-grid">
                  {courseDetailShortcuts.map((item) => (
                    <a
                      key={item.id}
                      className="resource-course-match-card"
                      href={item.location}
                      onClick={(event) =>
                        handleLinkClick(
                          event,
                          item.location,
                          item.onNavigate ?? navigateWithinApp,
                        )
                      }
                    >
                      <span className="resource-course-match-copy">
                        <span className="resource-course-match-stage">{item.stageLabel}</span>
                        <strong>{item.label}</strong>
                        <span className="resource-course-match-detail">
                          <HighlightText text={item.detailText} query={searchTerm} />
                        </span>
                      </span>
                      <small>进入 →</small>
                    </a>
                  ))}
                </div>
              </aside>
            ) : catalogPhase === "ready" ? (
              <div className="resource-empty" role="status">
                <strong>{emptyTitle}</strong>
                <p>{emptyDescription}</p>
                {(filterState.category || searchTerm.trim()) && (
                  <button type="button" onClick={clearFilter}>清除筛选</button>
                )}
              </div>
            ) : null}

            {catalogPhase === "ready" && listTotal > PAGE_SIZE && (
              <nav className="resource-pagination" aria-label="公开资料分页">
                <button
                  disabled={effectivePage <= 1}
                  onClick={() => goToPage(effectivePage - 1)}
                >
                  上一页
                </button>
                <span>第 {effectivePage} 页 · 共 {listTotal} 个入口</span>
                <button
                  disabled={effectivePage * PAGE_SIZE >= listTotal}
                  onClick={() => goToPage(effectivePage + 1)}
                >
                  下一页
                </button>
              </nav>
            )}
          </div>
        )}
      </section>
    </section>
  );
}
