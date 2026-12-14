/* Display the issued PDF locally. Only the current page has a backing canvas. */
"use strict";
window.ObservatoryPDF = (() => {
  const assetRoot = new URL(".", document.currentScript.src);
  function element(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function button(text, label, action) {
    const el = element("button", text);
    el.type = "button";
    el.setAttribute("aria-label", label);
    el.title = label;
    el.addEventListener("click", action);
    return el;
  }
  function safeLink(url) {
    try {
      const parsed = new URL(url);
      return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : "";
    } catch { return ""; }
  }
  function mount(host, {title = "Document", filename = "Document.pdf", bytes, layout, onPassage}) {
    const data = typeof bytes === "string" ? Uint8Array.from(atob(bytes), c => c.charCodeAt(0)) : new Uint8Array(bytes);
    if (!data.length) throw Error("The PDF is unavailable for this edition.");
    const objectUrl = URL.createObjectURL(new Blob([data], {type: "application/pdf"}));
    const shell = element("section", undefined, "pdf-viewer"), toolbar = element("div", undefined, "pdf-toolbar");
    shell.setAttribute("aria-label", title + " PDF");
    const stage = element("div", undefined, "pdf-stage"), sheet = element("div", undefined, "pdf-page");
    stage.tabIndex = 0; stage.setAttribute("aria-label", title + " pages");
    const message = element("p", "Opening document pages…", "pdf-message");
    message.setAttribute("role", "status");
    const pager = element("div", undefined, "pdf-control-group"), zoomer = element("div", undefined, "pdf-control-group");
    const prev = button("‹", "Previous PDF page", () => navigate(number - 1));
    const next = button("›", "Next PDF page", () => navigate(number + 1));
    const numberBox = element("input"), count = element("span");
    numberBox.type = "number"; numberBox.min = 1; numberBox.value = 1; numberBox.inputMode = "numeric";
    numberBox.setAttribute("aria-label", "PDF page number");
    numberBox.onchange = () => navigate(Number(numberBox.value));
    numberBox.onkeydown = event => {
      if (event.key === "Enter") { event.preventDefault(); navigate(Number(numberBox.value)); numberBox.select(); }
    };
    pager.append(prev, element("span", "Page"), numberBox, count, next);
    const shrink = button("−", "Zoom out", () => setZoom(zoom / 1.25));
    const fit = button("Fit width", "Fit PDF page to width", () => setZoom(1));
    const grow = button("+", "Zoom in", () => setZoom(zoom * 1.25));
    const whole = button("Fit page", "Fit entire PDF page", () => { setZoom(1,true); });
    zoomer.append(shrink, fit, whole, grow);
    const actions = element("div", undefined, "pdf-control-group pdf-files");
    const open = element("a", "Open PDF"), save = element("a", "Download PDF");
    open.href = save.href = objectUrl; open.target = "_blank"; open.rel = "noopener noreferrer"; save.download = filename;
    actions.append(open, save);
    const selectionAction = button("Comment on selection", "Comment on selected PDF text", () => {
      if (selection) onPassage?.(selection.block, selection.quote);
      clearSelectionAction();
    });
    selectionAction.className = "pdf-selection"; selectionAction.hidden = true;
    selectionAction.onmousedown = event => event.preventDefault();
    toolbar.append(pager, zoomer, actions);
    const footer = element("div", undefined, "pdf-page-footer");
    function turnFromFooter(delta) {
      navigate(number+delta); shell.scrollIntoView({block:"start"});
    }
    const backPage = button("‹ Previous", "Previous page", () => turnFromFooter(-1));
    const pageLabel = element("span"), forwardPage = button("Next ›", "Next page", () => turnFromFooter(1));
    footer.append(backPage,pageLabel,forwardPage);footer.hidden=true;
    stage.append(sheet); shell.append(toolbar, message, stage, selectionAction, footer); host.replaceChildren(shell);
    const listeners = new AbortController();
    let lib, loading, doc, renderTask, textTask, pageTotal = 0, number = 1, zoom = 1, fitPage = false, width = 0, stamp = 0, destroyed = false;
    let visiblePage = 0, selectedBlock = "", hoverBlock = "", selection, redraw, native = false, marks, feedback = new Set();
    let pendingScroll = false;
    function controls() {
      shell.dataset.zoomed = String(zoom > 1);
      footer.hidden = pageTotal < 2 || native;
      backPage.disabled = number <= 1; forwardPage.disabled = number >= pageTotal; pageLabel.textContent = "Page "+number+" of "+pageTotal;
      numberBox.max = pageTotal || 1; numberBox.value = number; numberBox.disabled = !doc;
      count.textContent = "of " + (pageTotal || "…");
      prev.disabled = !doc || number <= 1; next.disabled = !doc || number >= pageTotal;
      shrink.disabled = !doc || zoom <= .5; grow.disabled = !doc || zoom >= 4; fit.disabled = whole.disabled = !doc;
      fit.setAttribute("aria-pressed",String(zoom===1&&!fitPage));
      whole.setAttribute("aria-pressed",String(fitPage));
      fit.textContent = zoom === 1 ? "Fit width" : Math.round(zoom * 100) + "%";
      fit.title = zoom === 1 ? "Page fits the available width" : "Fit PDF page to width";
    }
    function clearSelectionAction() { selection = null; selectionAction.hidden = true; }
    function navigate(value) {
      if (!doc) return;
      if (!Number.isInteger(value) || value < 1 || value > pageTotal) { controls(); return; }
      if (number === value && visiblePage === value) return;
      number = value; stage.scrollTop = stage.scrollLeft = 0; clearSelectionAction(); controls(); void draw();
    }
    function setZoom(val, entire=false) {
      fitPage = entire;
      zoom = Math.max(.5, Math.min(4, Math.round(val * 100) / 100));
      controls(); clearSelectionAction(); void draw();
    }
    const pageInfo = () => layout?.pages?.[visiblePage - 1];
    function hit(x, y) {
      const page = pageInfo(); if (!page || !onPassage || !visiblePage) return;
      const box = sheet.getBoundingClientRect();
      const left = (x - box.left) / box.width * page.width, top = (y - box.top) / box.height * page.height;
      return page.regions.find(({rect: [x0,y0,x1,y1]}) => x0 <= left && left <= x1 && y0 <= top && top <= y1);
    }
    function paint() {
      if (!marks) return;
      marks.replaceChildren();
      const page = pageInfo(); if (!page) return;
      let first;
      for (const {block,rect:[x0,y0,x1,y1]} of page.regions) {
        const role = block === selectedBlock ? "selected" : block === hoverBlock ? "hover" : feedback.has(block) ? "feedback" : "";
        if (!role) continue;
        const mark = element("i", undefined, "pdf-mark " + role);
        mark.style.left = (100*x0/page.width) + "%"; mark.style.top = (100*y0/page.height) + "%";
        mark.style.width = (100*(x1-x0)/page.width) + "%"; mark.style.height = (100*(y1-y0)/page.height) + "%";
        marks.append(mark); if (!first && block === selectedBlock) first = mark;
      }
      if (first && pendingScroll) {
        pendingScroll = false;
        const r = first.getBoundingClientRect(), s = stage.getBoundingClientRect();
        if(stage.scrollHeight > stage.clientHeight+2)stage.scrollTop += r.top - s.top - Math.min(75, s.height/5);
        else first.scrollIntoView({block:"center"});
      }
    }
    sheet.onpointermove = event => {
      if (!onPassage || event.pointerType === "touch") return;
      const block = hit(event.clientX,event.clientY)?.block || "";
      if (block !== hoverBlock) { hoverBlock = block; paint(); }
    };
    sheet.onpointerleave = () => { if (hoverBlock) {hoverBlock = ""; paint();} };
    sheet.onclick = event => {
      if (!onPassage || event.target.closest("a") || !window.getSelection()?.isCollapsed) return;
      const region = hit(event.clientX,event.clientY);
      if (region) { selectedBlock = region.block; paint(); onPassage(region.block); }
    };
    function watchSelection() {
      if (!onPassage) return;
      const selected = window.getSelection();
      if (!selected?.rangeCount || selected.isCollapsed || !sheet.contains(selected.anchorNode) || !sheet.contains(selected.focusNode)) {
        clearSelectionAction(); return;
      }
      const range = selected.getRangeAt(0);
      const rects = Array.from(range.getClientRects()).filter(r => r.width > .5 && r.height > 0);
      const first = rects[0], last = rects.at(-1);
      const region = first && hit(first.left + Math.min(1,first.width/2), first.top + first.height/2);
      const end = last && hit(last.right - Math.min(1,last.width/2), last.top + last.height/2);
      if (!region || region.block !== end?.block) { clearSelectionAction(); return; }
      selection = {block:region.block, quote:selected.toString().trim().slice(0,300)};
      selectionAction.hidden = !selection.quote;
      const hostBox = shell.getBoundingClientRect();
      selectionAction.style.left = Math.max(4, Math.min(hostBox.width - selectionAction.offsetWidth - 4, first.left-hostBox.left)) + "px";
      selectionAction.style.top = Math.max(toolbar.offsetHeight, first.top - hostBox.top - selectionAction.offsetHeight - 5) + "px";
    }
    if (onPassage) document.addEventListener("selectionchange", watchSelection, {signal:listeners.signal});
    stage.onscroll = () => { if (selection) watchSelection(); };
    stage.onkeydown = event => {
      if (event.target !== stage) return;
      if (["ArrowLeft","ArrowRight"].includes(event.key)) {
        event.preventDefault(); navigate(number + (event.key === "ArrowLeft" ? -1 : 1));
      }
    };
    function showNative() {
      if (destroyed || native) return;
      native = true; pager.hidden = zoomer.hidden = footer.hidden = true; stage.hidden = true;
      message.hidden = false;
      message.textContent = "Use Open PDF to read this edition in your device’s PDF viewer.";
      const frame = element("iframe", undefined, "pdf-native");
      frame.title = title; frame.src = objectUrl; shell.append(frame);
    }
    async function linksFor(page,viewport,layer,run) {
      const annotations = await page.getAnnotations({intent:"display"});
      if (destroyed || run !== stamp) return;
      for (const a of annotations) {
        if (a.subtype !== "Link" || !Array.isArray(a.rect)) continue;
        const href = safeLink(a.url);
        if (!href && !a.dest) continue;
        const [x0,y0,x1,y1] = viewport.convertToViewportRectangle(a.rect);
        const link = element("a");
        link.style.left = Math.min(x0,x1)/viewport.width*100+"%"; link.style.top = Math.min(y0,y1)/viewport.height*100+"%";
        link.style.width = Math.abs(x1-x0)/viewport.width*100+"%"; link.style.height = Math.abs(y1-y0)/viewport.height*100+"%";
        if (href) {
          link.href = href; link.rel = "noopener noreferrer"; link.target = "_blank"; link.title = href;
          link.setAttribute("aria-label", a.contentsObj?.str || "Open " + new URL(href).hostname);
        } else {
          link.href = "#"; link.setAttribute("aria-label", "Go to linked PDF page");
          link.onclick = async event => {
            event.preventDefault();
            try {
              const dest = typeof a.dest === "string" ? await doc.getDestination(a.dest) : a.dest;
              if (Array.isArray(dest)) navigate((Number.isInteger(dest[0]) ? dest[0] : await doc.getPageIndex(dest[0])) + 1);
            } catch { /* The native PDF link remains available for unsupported destinations. */ }
          };
        }
        layer.append(link);
      }
    }
    async function draw() {
      if (!doc || destroyed || native) return;
      width = stage.clientWidth; if (width < 2) return;
      const run = ++stamp; renderTask?.cancel(); textTask?.cancel();
      const target = number;
      try {
        const page = await doc.getPage(target);
        if (destroyed || run !== stamp) return;
        const inset = parseFloat(getComputedStyle(stage).paddingLeft) * 2;
        const base = page.getViewport({scale:1});
        const fitWidth = (width-inset-2)/base.width;
        const screen = window.visualViewport?.height || window.innerHeight;
        const fitHeight = Math.max(90,Math.min(screen*.75,screen-toolbar.offsetHeight-footer.offsetHeight-14)-inset-3)/base.height;
        const scale = Math.max(.05, (fitPage ? Math.min(fitWidth,fitHeight) : fitWidth) * zoom);
        const vp = page.getViewport({scale});
        const ratio = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(8000000/(vp.width*vp.height)),8192/vp.width,8192/vp.height);
        const canvas = element("canvas"); canvas.width = Math.max(1,Math.floor(vp.width*ratio)); canvas.height = Math.max(1,Math.floor(vp.height*ratio));
        canvas.setAttribute("aria-hidden","true");
        renderTask = page.render({canvas, viewport:vp, transform:[canvas.width/vp.width,0,0,canvas.height/vp.height,0,0], background:"white"});
        await renderTask.promise;
        if (destroyed || run !== stamp) return;
        const text = element("div",undefined,"pdf-text-layer"), links = element("div",undefined,"pdf-links");
        marks = element("div",undefined,"pdf-marks"); marks.setAttribute("aria-hidden","true");
        sheet.style.width = vp.width + "px"; sheet.style.height = vp.height + "px";
        sheet.style.setProperty("--total-scale-factor", String(scale * page.userUnit));
        sheet.setAttribute("aria-label", "Page " + target + " of " + pageTotal);
        sheet.replaceChildren(canvas,marks,text,links);
        visiblePage = target; shell.dataset.page = target; hoverBlock = "";
        message.hidden = true; paint(); controls();
        textTask = new lib.TextLayer({textContentSource:page.streamTextContent(),container:text,viewport:vp});
        await Promise.allSettled([textTask.render(),linksFor(page,vp,links,run)]);
      } catch (err) {
        if (run === stamp && !destroyed && err?.name !== "RenderingCancelledException") showNative();
      }
    }
    controls();
    const resize = new ResizeObserver(() => {
      if (!doc || native || !stage.clientWidth || stage.clientWidth === width) return;
      clearTimeout(redraw); redraw = setTimeout(draw,100);
    });
    resize.observe(stage);
    window.addEventListener("resize",()=>{
      if(fitPage && doc && !native){clearTimeout(redraw);redraw=setTimeout(draw,100);}
    },{signal:listeners.signal});
    const ready = (async () => {
      try {
        lib = await import(new URL("pdfjs-5.6.205.min.mjs",assetRoot).href);
        if (destroyed) return false;
        lib.GlobalWorkerOptions.workerSrc = new URL("pdfjs-5.6.205.worker.min.mjs",assetRoot).href;
        loading = lib.getDocument({data:data.slice(),isEvalSupported:false,useWasm:false,useSystemFonts:true,enableXfa:false});
        doc = await loading.promise; if (destroyed) return false;
        pageTotal = doc.numPages; controls(); await draw(); return !native;
      } catch { showNative(); return false; }
    })();
    return {
      ready,
      goToPassage(id) {
        const index = layout?.pages?.findIndex(p => p.regions.some(r => r.block === id)) ?? -1;
        if (index < 0 || !doc || native || destroyed) return false;
        selectedBlock = id; pendingScroll = true;
        if (visiblePage !== index+1) navigate(index+1); else paint();
        return true;
      },
      setFeedback(ids) {feedback = new Set(ids); paint();},
      destroy() {
        if (destroyed) return; destroyed = true; stamp++;
        resize.disconnect(); clearTimeout(redraw); listeners.abort(); renderTask?.cancel(); textTask?.cancel();
        loading?.destroy().catch(()=>{}); URL.revokeObjectURL(objectUrl); shell.remove();
      },
    };
  }
  return {mount};
})();
