import { useEffect, type KeyboardEvent, type ReactNode, type RefObject } from "react";

const SEARCH_DELIMITER_PATTERN = /[,，、;；:：|｜/]+/gu;
const COMPACT_STRIP_PATTERN =
  /[\s|｜·/\\_()[\]【】（）《》「」“”‘’.,，。:：;；!?！？-]+/gu;
const CHINESE_ALIAS_PATTERN = /^[\u4e00-\u9fff]{2,}$/u;

/**
 * Normalize text with NFKC and case-insensitive Chinese-aware folding.
 */
export function normalizeSearchText(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("zh-CN").replace(/\s+/gu, " ");
}

const SEARCH_ALIAS_GROUPS: readonly (readonly string[])[] = [
  ["高数", "高等数学"],
  ["线代", "线性代数"],
  ["概统", "概率统计", "概率论与数理统计"],
  ["数分", "数学分析"],
  ["复变", "复变函数", "复变函数与积分变换"],
  ["高代", "高等代数"],
  ["常微", "常微分方程"],
  ["实变", "泛函", "实变函数与泛函分析"],
  ["数理方法", "数学物理方法"],
  ["马原", "马克思主义基本原理"],
  ["思修", "思法", "思想道德与法治"],
  ["毛概", "毛泽东思想"],
  ["习概", "新思想", "新时代中国特色社会主义"],
  ["近代史", "史纲", "中国近代史纲要"],
  ["形策", "形势与政策"],
  ["考公", "公务员"],
  ["计二", "计算机二级"],
  ["ielts", "雅思"],
  ["cet4", "cet-4", "四级"],
  ["cet6", "cet-6", "六级"],
  ["ps", "photoshop"],
  ["pr", "premiere"],
  ["b站", "bilibili", "哔哩"],
  ["cad", "autocad"],
  ["道法", "道德与法治"],
  ["五三", "53", "五年高考三年模拟"],
  ["管综", "管理类联考"],
  ["经综", "经济类联考"],
  ["法硕", "法律硕士"],
  ["翻硕", "翻译硕士"],
  ["西综", "西医"],
  ["中综", "中医"],
].map((group) => group.map((term) => normalizeSearchText(term)));

/**
 * Expand a normalized search token into synonym variants based on curated catalog aliases.
 */
export function expandSearchToken(token: string): string[] {
  const variants = new Set([token]);
  for (const group of SEARCH_ALIAS_GROUPS) {
    if (group.includes(token)) {
      group.forEach((alias) => variants.add(alias));
      continue;
    }

    for (const alias of group) {
      if (!CHINESE_ALIAS_PATTERN.test(alias) || !token.includes(alias)) continue;
      for (const target of group) {
        if (target !== alias) {
          variants.add(token.replaceAll(alias, target));
        }
      }
    }
  }
  return Array.from(variants);
}

/**
 * Split a search query into deduplicated normalized tokens.
 */
export function tokenizeSearchQuery(query: string): string[] {
  const normalized = normalizeSearchText(query)
    .replace(SEARCH_DELIMITER_PATTERN, " ")
    .replace(/\s+/gu, " ")
    .trim();
  if (!normalized) return [];

  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const token of normalized.split(" ")) {
    if (!token || seen.has(token)) continue;
    seen.add(token);
    tokens.push(token);
  }
  return tokens;
}

/**
 * Match all query tokens (AND) across candidate fields, with optional punctuation-stripped fallback.
 */
export function matchesSearchFields(
  fields: readonly (string | null | undefined)[],
  query: string,
  options?: { compactFallback?: boolean },
): boolean {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return true;

  const haystack = normalizeSearchText(fields.filter(Boolean).join(" "));
  if (!haystack) return false;

  const tokenVariants = tokens.map((token) => expandSearchToken(token));
  if (
    tokenVariants.every((variants) =>
      variants.some((variant) => haystack.includes(variant)),
    )
  ) {
    return true;
  }

  if (!options?.compactFallback) return false;

  const compactHaystack = haystack.replace(COMPACT_STRIP_PATTERN, "");
  if (!compactHaystack) return false;

  return tokenVariants.every((variants) =>
    variants.some((variant) => {
      const compactVariant = variant.replace(COMPACT_STRIP_PATTERN, "");
      return Boolean(compactVariant) && compactHaystack.includes(compactVariant);
    }),
  );
}

/**
 * Detect active IME composition so Enter confirms candidates without submitting search.
 */
export function isImeComposingKeyEvent(
  event: KeyboardEvent<HTMLInputElement>,
): boolean {
  return (
    event.nativeEvent.isComposing ||
    event.key === "Process" ||
    event.keyCode === 229
  );
}

/**
 * Push a history entry only when the target pathname + search + hash differs from current location.
 */
export function pushLocationIfChanged(
  nextLocation: string,
  options?: { dispatchPopState?: boolean },
): boolean {
  const currentLocation = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (currentLocation === nextLocation) return false;
  window.history.pushState({}, "", nextLocation);
  if (options?.dispatchPopState) {
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
  return true;
}

/**
 * Focus the target search input when pressing '/' outside editable controls.
 */
export function useSearchShortcut(
  inputRef: RefObject<HTMLInputElement | null>,
): void {
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      event.preventDefault();
      inputRef.current?.focus();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inputRef]);
}

type HighlightRange = { start: number; end: number };

const buildNormalizedOffsetMap = (text: string) => {
  let normalized = "";
  const charStartOffsets: number[] = [];
  const charEndOffsets: number[] = [];

  let utf16Offset = 0;
  for (const codePoint of text) {
    const nextOffset = utf16Offset + codePoint.length;
    const folded = codePoint.normalize("NFKC").toLocaleLowerCase("zh-CN");
    for (let index = 0; index < folded.length; index += 1) {
      normalized += folded[index];
      charStartOffsets.push(utf16Offset);
      charEndOffsets.push(nextOffset);
    }
    utf16Offset = nextOffset;
  }

  return { normalized, charStartOffsets, charEndOffsets };
};

/**
 * Highlight matched query tokens safely using React elements while preserving original text casing.
 */
export function HighlightText({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const tokens = tokenizeSearchQuery(query);
  if (!text || tokens.length === 0) {
    return <>{text}</>;
  }

  const { normalized, charStartOffsets, charEndOffsets } =
    buildNormalizedOffsetMap(text);
  const sortedTokens = Array.from(
    new Set(tokens.flatMap((token) => expandSearchToken(token))),
  ).sort((left, right) => right.length - left.length);
  const ranges: HighlightRange[] = [];

  for (const token of sortedTokens) {
    let searchFrom = 0;
    while (searchFrom < normalized.length) {
      const matchIndex = normalized.indexOf(token, searchFrom);
      if (matchIndex === -1) break;
      const start = charStartOffsets[matchIndex];
      const end = charEndOffsets[matchIndex + token.length - 1];
      if (start !== undefined && end !== undefined && end > start) {
        ranges.push({ start, end });
      }
      searchFrom = matchIndex + token.length;
    }
  }

  if (ranges.length === 0) {
    return <>{text}</>;
  }

  ranges.sort((left, right) =>
    left.start !== right.start ? left.start - right.start : left.end - right.end,
  );
  const merged: HighlightRange[] = [];
  for (const range of ranges) {
    const previous = merged.at(-1);
    if (!previous || range.start > previous.end) {
      merged.push({ ...range });
    } else if (range.end > previous.end) {
      previous.end = range.end;
    }
  }

  const nodes: ReactNode[] = [];
  let cursor = 0;
  merged.forEach((range, index) => {
    if (range.start > cursor) {
      nodes.push(text.slice(cursor, range.start));
    }
    nodes.push(
      <mark className="search-highlight" key={`${range.start}-${range.end}-${index}`}>
        {text.slice(range.start, range.end)}
      </mark>,
    );
    cursor = range.end;
  });
  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return <>{nodes}</>;
}
