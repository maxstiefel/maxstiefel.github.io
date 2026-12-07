"use strict";
// Typeset only the equation spans in the shared Markdown. Source stays available
// for passage edits, range comments, and redlines across manuscript revisions.
globalThis.ReviewMath = (() => {
  const cache = new Map();
  const environment = /^\\begin\{(equation\*?|align\*?|alignat\*?|gather\*?|multline\*?)\}/;
  function closing(text, from, delimiter) {
    for (let i = from; i < text.length; i++) {
      if (text.startsWith(delimiter, i)) return i;
      if (text[i] === "\\") i++;
    }
    return -1;
  }
  function* formulas(text) {
    const unavailable = new Set();
    let i = 0;
    while (i < text.length) {
      const start = i;
      if (text[i] === "`") {
        // Skip code spans, including spans that quote a literal dollar sign.
        while (text[i] === "`") i++;
        const fence = text.slice(start, i);
        let at = i;
        while ((at = text.indexOf(fence, at)) !== -1) {
          if (text[at - 1] !== "`" && text[at + fence.length] !== "`") {
            i = at + fence.length;
            break;
          }
          at += fence.length;
        }
        continue;
      }
      let delimiter, display, keepEnvironment = false;
      if (text[i] === "$") {
        display = text[i + 1] === "$";
        delimiter = display ? "$$" : "$";
        i += delimiter.length;
        if (!display && /\s/.test(text[i] || " ")) continue;
      } else if (text[i] === "\\") {
        display = text[i + 1] === "[";
        if (display || text[i + 1] === "(") {
          delimiter = display ? "\\]" : "\\)";
          i += 2;
        } else {
          const match = text.startsWith("\\begin{", i) && text.slice(i).match(environment);
          if (!match) { i += 2; continue; }
          display = keepEnvironment = true;
          delimiter = "\\end{" + match[1] + "}";
          i += match[0].length;
        }
      } else { i++; continue; }
      if (unavailable.has(delimiter)) continue;
      const end = closing(text, i, delimiter);
      if (end === -1) { unavailable.add(delimiter); continue; }
      if (end === i) continue;
      if (delimiter === "$" && (/\s/.test(text[end - 1]) || /[\d$]/.test(text[end + 1] || ""))) continue;
      const after = end + delimiter.length;
      const raw = text.slice(start, after);
      yield {start, end:after, raw, tex:keepEnvironment ? raw : text.slice(i, end), display};
      i = after;
    }
  }
  function element(formula) {
    const wrap = document.createElement("span");
    wrap.className = "review-math" + (formula.display ? " display-math" : "");
    wrap.dataset.source = formula.raw;
    wrap.contentEditable = "false";
    const cached = cache.get(formula.raw);
    if (cached) { wrap.append(cached.cloneNode(true)); return wrap; }
    try {
      if (formula.tex.length > 12000) throw new Error("Equation too long");
      katex.render(formula.tex, wrap, {
        output:"mathml", displayMode:formula.display, trust:false, strict:"ignore",
        maxSize:16, maxExpand:800, throwOnError:true
      });
      const math = wrap.querySelector("math");
      // The original TeX is already stored on the wrapper. Keep selections and
      // the accessibility tree free of a second copy of every expression.
      math.querySelector("annotation")?.remove();
      wrap.replaceChildren(math);
      if (cache.size >= 128) cache.delete(cache.keys().next().value);
      cache.set(formula.raw, math.cloneNode(true));
    } catch {
      wrap.textContent = formula.raw;
      wrap.classList.add("source-math");
      wrap.title = "Equation shown in its original notation";
    }
    return wrap;
  }
  return {formulas, element};
})();
