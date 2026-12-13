/**
 * 画面の「崩れ」を、目で見る前に、数で見つける（shoot.ts が、写真を撮った後に、ページの中で走らせる）。
 *
 *   崩れ … 直す物（横にはみ出す・字が切れる・押す所が小さい・短い言葉が折れる・1〜2 字だけ次の行に落ちる・字が小さい）
 *   気配 … 見て決める物（箱の中の箱の中の箱・黄のボタンがいくつも見える・字の大きさの種類が多い）
 *
 * 見つからなくても、「良い画面」とは限らない（並び・余白・言葉は、写真を見て確かめる）。
 * ページの中へ、文字にして送る関数なので、外の物（import・ほかの関数）は使えない。
 */

export type Finding = {
  level: "崩れ" | "気配";
  kind: string;
  /** どの物か（タグと、その言葉の頭）。 */
  where: string;
  note: string;
};

export type Inspection = {
  findings: Finding[];
  /** 統一の目安（その画面に、いま見えている物の種類の数）。 */
  stats: { fontSizes: number[]; radii: number[] };
};

export function inspectLayout(options: { minTouch: number; minFont: number }): Inspection {
  const { minTouch, minFont } = options;
  // ダイアログが開いていれば、その中だけを見る（後ろの画面は、押せない）
  const root: Element =
    [...document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]')]
      .filter((el) => el.getClientRects().length > 0)
      .at(-1) ?? document.body;
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const findings: Finding[] = [];
  const seen = new Set<string>();

  const nameOf = (el: Element) => {
    const label =
      el.getAttribute("aria-label") ?? (el.textContent ?? "").replace(/\s+/g, " ").trim();
    return `<${el.tagName.toLowerCase()}> 「${label.slice(0, 26)}」`;
  };
  const add = (level: Finding["level"], kind: string, el: Element, note: string) => {
    const where = nameOf(el);
    const key = `${kind}|${where}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({ level, kind, where, note });
  };
  const shown = (el: Element) => {
    if (!(el as HTMLElement).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    // 読み上げだけの物（1px に畳んである）は、見えていない
    return rect.width > 1 && rect.height > 1;
  };
  const px = (n: number) => `${Math.round(n)}px`;
  /** 中身（言葉か絵）のある物。飾り（つや・紙ふぶき）は、崩れに数えない。 */
  const meaningful = (el: Element) =>
    el.closest("[aria-hidden=true]") === null &&
    ((el.textContent ?? "").trim() !== "" || el.matches("img, video, canvas, svg"));

  const PRESSABLE =
    "button, a[href], select, textarea, summary, [role=button], [role=tab], [role=switch], " +
    "input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file])";

  // --- 横にはみ出している物（切り取る・送れる親の中は、字の所で見る） ---
  const out = new Set<Element>();
  for (const el of root.querySelectorAll("*")) {
    if (!shown(el) || !meaningful(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.right <= vw + 1 && rect.left >= -1) continue;
    let parent = el.parentElement;
    let clipped = false;
    while (parent && parent !== document.body) {
      if (getComputedStyle(parent).overflowX !== "visible") {
        clipped = true;
        break;
      }
      parent = parent.parentElement;
    }
    if (clipped) continue;
    const inside = el.parentElement !== null && out.has(el.parentElement);
    out.add(el);
    // 親が出ていれば、子は言わない
    if (!inside) {
      add("崩れ", "横にはみ出す", el, `右の端 ${px(rect.right)}（画面の幅 ${px(vw)}）`);
    }
  }

  // --- 押す所の大きさ ---
  for (const el of root.querySelectorAll(PRESSABLE)) {
    if (!shown(el)) continue;
    const rect = el.getBoundingClientRect();
    if (Math.min(rect.width, rect.height) < minTouch - 0.5) {
      add(
        "崩れ",
        "押す所が小さい",
        el,
        `${px(rect.width)} × ${px(rect.height)}（${minTouch}px 以上）`,
      );
    }
  }

  // --- 字（切れる・折れる・落ちる・小さい） ---
  const fontSizes = new Set<number>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = (node.textContent ?? "").trim();
    const el = node.parentElement;
    if (text === "" || el === null || !shown(el)) continue;
    const style = getComputedStyle(el);
    const size = Number.parseFloat(style.fontSize);
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (rects.length === 0) continue;
    fontSizes.add(Math.round(size));

    if (size < minFont - 0.1) add("崩れ", "字が小さい", el, `${px(size)}（${minFont}px 以上）`);

    // 行に分ける（同じ高さの物を 1 行に）
    const lines: { top: number; left: number; right: number }[] = [];
    for (const r of rects) {
      const line = lines.find((l) => Math.abs(l.top - r.top) < size * 0.5);
      if (line) {
        line.left = Math.min(line.left, r.left);
        line.right = Math.max(line.right, r.right);
      } else lines.push({ top: r.top, left: r.left, right: r.right });
    }

    // 切り取る親から、字がはみ出していないか（「…」と行数の指定は、わざと）
    const left = Math.min(...rects.map((r) => r.left));
    const right = Math.max(...rects.map((r) => r.right));
    const bottom = Math.max(...rects.map((r) => r.bottom));
    for (let box: Element | null = el; box && box !== document.body; box = box.parentElement) {
      const s = getComputedStyle(box);
      const hidesX = s.overflowX === "hidden" || s.overflowX === "clip";
      const hidesY = s.overflowY === "hidden" || s.overflowY === "clip";
      if (!hidesX && !hidesY) {
        // 送れる所の中は、送れば見える
        if (s.overflowX !== "visible" || s.overflowY !== "visible") break;
        continue;
      }
      const b = box.getBoundingClientRect();
      // 読み上げだけの字（`sr-only`。1px の箱に切り取って、わざと隠してある）は、数えない
      if (b.width <= 1.5 && b.height <= 1.5) break;
      const ellipsis = s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none";
      if (hidesX && !ellipsis && (right > b.right + 1.5 || left < b.left - 1.5)) {
        add("崩れ", "字が横で切れる", el, `「${text.slice(0, 20)}」`);
      }
      if (hidesY && !ellipsis && bottom > b.bottom + size * 0.3) {
        add("崩れ", "字が下で切れる", el, `「${text.slice(0, 20)}」`);
      }
      break;
    }

    if (lines.length < 2) continue;
    const pressable = el.closest(PRESSABLE);
    if (pressable && text.length <= 12) {
      add("崩れ", "押す所の言葉が折れる", pressable, `「${text}」が ${lines.length} 行`);
    }
    // 終わりの 1〜2 字だけが、次の行に落ちている（その字だけの物の時だけ見る）
    const last = lines[lines.length - 1];
    if (el.childNodes.length === 1 && last && last.right - last.left < size * 2.2) {
      add("崩れ", "1〜2 字だけ次の行に落ちる", el, `「${text.slice(0, 20)}」`);
    }
  }

  // --- 気配: 箱の中の箱の中の箱 ---
  const radii = new Set<number>();
  const isBox = (el: Element) => {
    if (el.matches(PRESSABLE)) return false;
    const s = getComputedStyle(el);
    const radius = Number.parseFloat(s.borderTopLeftRadius);
    if (!(radius >= 8)) return false;
    const filled = s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "transparent";
    const edged = Number.parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== "none";
    return filled || edged;
  };
  for (const el of root.querySelectorAll("*")) {
    if (!shown(el) || !isBox(el) || !meaningful(el)) continue;
    const rect = el.getBoundingClientRect();
    // 丸（灯り・印）は、箱に数えない
    if (rect.width < 120 || rect.height < 48) continue;
    radii.add(
      Math.min(999, Math.round(Number.parseFloat(getComputedStyle(el).borderTopLeftRadius))),
    );
    let depth = 1;
    for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
      if (isBox(p)) depth++;
    }
    if (depth >= 3) add("気配", "箱の中の箱の中の箱", el, `${depth} 重`);
  }

  // --- 気配: 黄（いちばんしてほしい事）が、いくつも見えている ---
  const suns = [...root.querySelectorAll(":is(button, a, [role=button]).bg-sun")].filter((el) => {
    if (!shown(el)) return false;
    const rect = el.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < vh;
  });
  if (suns.length >= 2 && suns[0]) {
    add("気配", "黄のボタンが、いくつも見える", suns[0], `${suns.length} 個`);
  }

  const sizes = [...fontSizes].sort((a, b) => a - b);
  if (sizes.length >= 7) {
    findings.push({
      level: "気配",
      kind: "字の大きさの種類が多い",
      where: "画面の全体",
      note: `${sizes.length} 種（${sizes.join("・")}px）`,
    });
  }

  return { findings, stats: { fontSizes: sizes, radii: [...radii].sort((a, b) => a - b) } };
}
