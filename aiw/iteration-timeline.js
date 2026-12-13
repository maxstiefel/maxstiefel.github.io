"use strict";

const IterationTimeline = (() => {
  const day = 86400000;
  const portfolio = {climatecheck: "ClimateCheck", academic: "Academic"};
  let controller;

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function unmount() {
    controller?.abort();
    controller = null;
  }

  function mount(root, history, projects = []) {
    unmount();
    if (!root) return;
    const heading = node("h2", "", "AIW activity this week");
    heading.id = "iteration-title";
    const lead = node("div", "iteration-intro");
    lead.append(heading);
    const header = node("div", "iteration-header");
    header.append(lead);
    root.replaceChildren(header);
    const start = Date.parse(history?.start);
    const end = Date.parse(history?.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || !Array.isArray(history?.projects)) {
      lead.append(node("p", "meta", "Iteration history is unavailable in this snapshot."));
      return;
    }

    controller = new AbortController();
    const {signal} = controller;
    const timezone = history.timezone || "America/Denver";
    const fmt = options => new Intl.DateTimeFormat("en-US", {timeZone: timezone, ...options});
    const dayKey = fmt({year:"numeric", month:"2-digit", day:"2-digit"});
    const dateLabel = fmt({month:"short", day:"numeric", year:"numeric"});
    const weekday = fmt({weekday:"short"});
    const dayNumber = fmt({day:"numeric"});
    const clock = new Intl.DateTimeFormat("en-GB", {timeZone:timezone, hourCycle:"h23", hour:"2-digit", minute:"2-digit", second:"2-digit"});
    const when = fmt({month:"short", day:"numeric", hour:"numeric", minute:"2-digit", timeZoneName:"short"});
    const range = dateLabel.formatRange(start, end);
    const summary = node("p", "iteration-range", range + " · Mountain Time");
    lead.append(summary);

    if (!history.projects.length) {
      lead.append(node("p", "meta", "No projects are indexed for these dates."));
      return;
    }
    const days = Array.from({length:7}, (_, i) => start + (i + 0.5) * day);
    const dayIndex = new Map(days.map((at, i) => [dayKey.format(at), i]));
    const picker = node("select", "iteration-picker");
    picker.id = "iteration-focus";
    picker.append(new Option("All projects", ""));
    const pickerLabel = node("label", "iteration-picker-label", "Focus project");
    pickerLabel.htmlFor = picker.id;
    pickerLabel.append(picker);
    header.append(pickerLabel);
    const help = node("p", "iteration-help", "Each dot marks a workflow turn, including waits and maintenance. Hover or tap to read its receipt, or select a project to see its history.");
    const keyboardHelp = node("span", "iteration-visually-hidden", " Use the left and right arrow keys to move between a project's dots.");
    help.append(keyboardHelp);
    root.append(help);

    const axis = node("div", "iteration-axis");
    axis.setAttribute("aria-hidden", "true");
    axis.append(node("span", "iteration-axis-project", "Project"));
    for (const at of days) {
      const tick = node("span", "iteration-date");
      tick.append(node("span", "", weekday.format(at)), node("b", "", dayNumber.format(at)));
      axis.append(tick);
    }
    const lanes = node("div", "iteration-lanes");
    const pop = node("div", "iteration-popover");
    pop.id = "iteration-step-preview";
    pop.setAttribute("role", "tooltip");
    pop.hidden = true;
    root.append(axis, lanes, pop);

    const rows = new Map();
    const markers = new WeakMap();
    const groups = new Map();
    const columns = new Map();
    let interrupted = false;
    const fragment = document.createDocumentFragment();
    function coverageNote(project) {
      if (project.coverage === "cached") {
        return project.observedAt && Number.isFinite(Date.parse(project.observedAt))
          ? "Last read " + when.format(new Date(project.observedAt))
          : "Last available history";
      }
      if (project.coverage === "partial") return "Partial history";
      if (project.coverage === "unavailable") return "History unavailable";
      return "";
    }
    for (const project of history.projects) {
      const key = project.group + "/" + project.id;
      const groupName = portfolio[project.group] || project.group;
      const lane = node("div", "iteration-lane");
      lane.dataset.project = key;
      lane.dataset.portfolio = project.group;
      const button = node("button", "iteration-project");
      button.type = "button";
      button.setAttribute("aria-expanded", "false");
      button.title = "Show all steps for " + project.name;
      const events = (project.events || []).map((event, index) => ({event, index, at:Date.parse(event.at)}))
        .filter(({at}) => Number.isFinite(at) && at >= start && at <= end)
        .sort((a, b) => a.at - b.at || a.index - b.index);
      const count = events.length + (events.length === 1 ? " step" : " steps");
      const coverage = coverageNote(project);
      button.append(node("strong", "", project.name), node("small", "", [groupName, count, coverage].filter(Boolean).join(" · ")));
      lane.append(button);
      const dates = days.map(() => node("div", "iteration-day"));
      const positions = dates.map(cell => ({cell, points:[]}));
      for (const column of positions) columns.set(column.cell, column);
      const dots = [];
      for (const entry of events) {
        const {event, at} = entry;
        const column = dayIndex.get(dayKey.format(at));
        if (column === undefined) continue;
        const dot = node("button", "iteration-dot");
        dot.type = "button";
        dot.tabIndex = dots.length ? -1 : 0;
        if (/^(interrupted|failed)$/i.test(event.status)) {
          dot.classList.add("iteration-interrupted");
          interrupted = true;
        }
        dot.setAttribute("aria-label", project.name + ", " + when.format(at) + ". " + event.title);
        const [hour, minute, second] = clock.format(at).split(":").map(Number);
        const fraction = (hour * 3600 + minute * 60 + second) / 86400;
        positions[column].points.push({dot, fraction});
        markers.set(dot, {entry, project, dots, index:dots.length});
        dots.push(dot);
        dates[column].append(dot);
      }
      lane.append(...dates);
      rows.set(key, {project, lane, button, events, coverage});
      if (!groups.has(groupName)) {
        const group = document.createElement("optgroup");
        group.label = groupName;
        picker.append(group);
        groups.set(groupName, group);
      }
      groups.get(groupName).append(new Option(project.name, key));
      fragment.append(lane);
    }
    lanes.append(fragment);
    if (interrupted) {
      const legend = node("span", "iteration-legend", "Interrupted turn");
      legend.prepend(node("i"));
      help.append(legend);
    }

    // Preserve the start time on x wherever the dots fit. Reduce their size
    // in busy periods, then separate coincident marks in nearby time slots.
    function arrange(points, width, hitSize, budget) {
      for (const size of [hitSize, 10, 8, 6, 5]) {
        const ends = [], locations = [];
        for (const {fraction} of points) {
          const x = Math.max(size/2, Math.min(width-size/2, fraction*width));
          let row = ends.findIndex(prior => prior + size <= x);
          if (row < 0) row = ends.length;
          ends[row] = x;
          locations.push({x, y:row*size});
        }
        const height = ends.length * size;
        if (height <= budget) {
          const middle = (height-size)/2;
          for (const pt of locations) pt.y -= middle;
          return {size, height, locations};
        }
      }
      // A burst can outnumber the tracks available at its exact time. Fill
      // neighboring columns in chronological order while keeping all targets.
      let size = 5;
      while (size > 1 && Math.floor(width/size)*Math.floor(budget/size) < points.length) size--;
      const slots = Math.max(1, Math.floor(width/size));
      const tracks = Math.max(Math.floor(budget/size), Math.ceil(points.length/slots));
      const used = Array(slots).fill(0), locations = [];
      let last = -1;
      points.forEach(({fraction}, i) => {
        const ideal = Math.round(fraction*(slots-1))*tracks;
        const reserved = slots*tracks - (points.length-i);
        last = Math.max(last+1, Math.min(ideal, reserved));
        const column = Math.floor(last/tracks);
        locations.push({column, row:used[column]++});
      });
      const height = Math.max(...used) * size;
      return {size, height, locations:locations.map(({column, row}) => ({
        x:(column+.5)*width/slots, y:(row-(used[column]-1)/2)*size
      }))};
    }
    let lastWidth = 0;
    function pack() {
      const width = axis.querySelector(".iteration-date").getBoundingClientRect().width - 1;
      if (width <= 0 || Math.abs(width - lastWidth) < .1) return;
      lastWidth = width;
      const normalSize = parseFloat(getComputedStyle(root).getPropertyValue("--iteration-dot-size"));
      for (const column of columns.values()) {
        const {cell, points} = column;
        if (!points.length) continue;
        const {size, height, locations} = arrange(points, width, normalSize, 54);
        cell.style.setProperty("--iteration-hit", size + "px");
        cell.style.setProperty("--iteration-mark", Math.min(7, Math.max(2,size-1)) + "px");
        cell.style.setProperty("--iteration-height", (height + 6) + "px");
        locations.forEach(({x, y}, i) => {
          const point = points[i];
          point.dot.style.setProperty("--iteration-x", x/width*100 + "%");
          point.dot.style.setProperty("--iteration-y", y + "px");
          point.x = x;
          point.y = y;
        });
      }
    }
    function nearest(event, radius) {
      const direct = event.target.closest(".iteration-dot");
      if (direct) return direct;
      const column = columns.get(event.target.closest(".iteration-day"));
      if (!column?.points.length) return null;
      const rect = column.cell.getBoundingClientRect();
      const x = event.clientX - rect.left - 1, y = event.clientY - rect.top - rect.height/2;
      let best = null, distance = radius;
      for (const point of column.points) {
        const gap = Math.hypot(x-point.x, y-point.y);
        if (gap <= distance) { distance = gap; best = point.dot; }
      }
      return best;
    }
    pack();
    const sizing = new ResizeObserver(pack);
    sizing.observe(axis);

    let active, anchor, pinned = false, closeTimer;
    function hidePreview() {
      clearTimeout(closeTimer);
      anchor?.removeAttribute("aria-describedby");
      anchor = null;
      pinned = false;
      pop.hidden = true;
    }
    function positionPreview() {
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= innerHeight) { hidePreview(); return; }
      const {width, height} = pop.getBoundingClientRect();
      const left = Math.max(8, Math.min(innerWidth - width - 8, (r.left + r.right - width) / 2));
      const top = r.bottom + height + 12 <= innerHeight ? r.bottom + 6 : Math.max(8, r.top - height - 6);
      pop.style.left = left + "px";
      pop.style.top = top + "px";
    }
    function describe(entry, project, inPreview) {
      const {event, at} = entry;
      const body = document.createDocumentFragment();
      const label = node("div", "iteration-event-meta");
      const time = node("time", "", when.format(at));
      time.dateTime = event.at;
      if (inPreview) label.append(node("span", "", project.name));
      label.append(time);
      if (event.status) {
        const status = project.group === "climatecheck" && event.status === "Completed" ? "Turn filed" : event.status.replaceAll("_", " ");
        label.append(node("span", "iteration-status", status));
      }
      body.append(label, node("strong", "iteration-event-title", event.title));
      if (event.detail && event.detail !== event.title) body.append(node("p", "iteration-detail", event.detail));
      return body;
    }
    function showPreview(dot) {
      clearTimeout(closeTimer);
      if (anchor === dot) return;
      hidePreview();
      anchor = dot;
      const {entry, project} = markers.get(dot);
      pop.replaceChildren(describe(entry, project, true));
      pop.hidden = false;
      dot.setAttribute("aria-describedby", pop.id);
      positionPreview();
    }
    function maybeHide() {
      clearTimeout(closeTimer);
      if (!pinned) closeTimer = setTimeout(hidePreview, 180);
    }
    function focusProject(key, fromLane = false) {
      hidePreview();
      if (active) {
        active.lane.classList.remove("iteration-focused");
        active.button.setAttribute("aria-expanded", "false");
        active.button.title = "Show all steps for " + active.project.name;
        active.lane.querySelector(".iteration-expanded")?.remove();
        // Restore the previous lane to the position it had in the portfolio.
        const original = [...rows.values()];
        lanes.insertBefore(active.lane, original[original.indexOf(active) + 1]?.lane || null);
      }
      active = rows.get(key);
      picker.value = key;
      if (!active) return;
      const {lane, button, events, project, coverage} = active;
      lane.classList.add("iteration-focused");
      button.setAttribute("aria-expanded", "true");
      button.title = "Return to all projects";
      lanes.prepend(lane);
      const expanded = node("section", "iteration-expanded");
      const top = node("div", "iteration-expanded-head");
      const label = node("h3", "", "Iteration history");
      const link = node("a", "", "Open project");
      link.href = "#" + [project.group, project.id].map(encodeURIComponent).join("/");
      top.append(label, link);
      expanded.append(top);
      if (project.group === "climatecheck") {
        const model = projects.find(p => p.group === project.group && p.id === project.id);
        const finding = model?.verifiedFinding || model?.scienceReview?.finding;
        if (finding) {
          const stamp = dateLabel.format(new Date(finding.date+"T12:00:00Z"));
          expanded.append(node("strong", "", "Last verified model finding · "+stamp), node("p", "iteration-detail", finding.text));
        }
      }
      if (events.length) {
        const list = node("ol", "iteration-step-list");
        list.setAttribute("aria-label", project.name + " iterations, newest first");
        for (const entry of [...events].reverse()) {
          const item = node("li");
          item.append(describe(entry, project, false));
          list.append(item);
        }
        expanded.append(list);
      } else {
        expanded.append(node("p", "meta", coverage ? "No recorded steps are available for this period." : "No recorded iterations during this period."));
      }
      lane.append(expanded);
      if (fromLane) {
        button.focus({preventScroll:true});
        root.scrollIntoView({block:"start"});
      }
    }

    picker.addEventListener("change", () => focusProject(picker.value));
    root.addEventListener("click", e => {
      const projectButton = e.target.closest(".iteration-project");
      if (projectButton) {
        const key = projectButton.parentElement.dataset.project;
        if (picker.value === key) {
          focusProject("");
          picker.focus({preventScroll:true});
          root.scrollIntoView({block:"start"});
        } else focusProject(key, true);
        return;
      }
      const dot = nearest(e, 16);
      if (dot) {
        if (pinned && dot === anchor) hidePreview();
        else { showPreview(dot); pinned = true; }
      }
    });
    root.addEventListener("pointermove", e => {
      if (e.pointerType === "touch" || pinned || !columns.has(e.target)) return;
      const dot = nearest(e, 8);
      if (dot) showPreview(dot);
      else if (anchor) maybeHide();
    });
    root.addEventListener("pointerover", e => {
      if (e.pointerType === "touch") return;
      const dot = e.target.closest(".iteration-dot");
      if (dot) showPreview(dot);
      if (pop.contains(e.target)) clearTimeout(closeTimer);
    });
    root.addEventListener("pointerout", e => {
      if (!anchor || e.pointerType === "touch") return;
      if (e.target === anchor || pop.contains(e.target)) {
        if (!pop.contains(e.relatedTarget) && e.relatedTarget !== anchor) maybeHide();
      }
    });
    function selectDot(dot) {
      const {dots} = markers.get(dot);
      const previous = dots.find(dot => dot.tabIndex === 0);
      if (previous && previous !== dot) previous.tabIndex = -1;
      dot.tabIndex = 0;
      showPreview(dot);
    }
    root.addEventListener("focusin", e => {
      if (markers.has(e.target)) selectDot(e.target);
    });
    root.addEventListener("focusout", e => {
      if (e.target === anchor) hidePreview();
    });
    root.addEventListener("keydown", e => {
      if (e.key === "Escape" && anchor) { hidePreview(); return; }
      const data = markers.get(e.target);
      if (!data) return;
      const {dots, index} = data;
      const moves = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:dots.length-1};
      if (Object.hasOwn(moves, e.key)) {
        e.preventDefault();
        const next = dots[Math.max(0, Math.min(dots.length-1, moves[e.key]))];
        next.focus();
        selectDot(next);
      }
    });
    document.addEventListener("pointerdown", e => {
      if (anchor && !anchor.contains(e.target) && !pop.contains(e.target)) hidePreview();
    }, {signal});
    window.addEventListener("scroll", positionPreview, {signal, passive:true});
    window.addEventListener("resize", positionPreview, {signal, passive:true});
    signal.addEventListener("abort", () => { clearTimeout(closeTimer); sizing.disconnect(); pop.hidden = true; }, {once:true});
  }
  return {mount, unmount};
})();
