"use strict";

function detailList(label, values) {
  if (!values?.length) return "";
  return (
    '<section class="guide-block"><h3>' +
    esc(label) +
    "</h3>" +
    list(values) +
    "</section>"
  );
}
function modelGuide(p) {
  const g = p.modelGuide;
  if (!g?.plainSummary)
    return (
      '<p class="empty">Model documentation awaits verification against the current sources.</p>' +
      (p.evidenceWarnings || [])
        .map((s) => '<p class="warnings">' + esc(s) + "</p>")
        .join("")
    );
  return (
    '<article class="guide-lead"><div class="eyebrow">Model overview</div><h2>What the model does</h2><p>' +
    esc(g.plainSummary) +
    "</p></article>" +
    '<div class="panel flow"><h2>Technical summary</h2><p>' +
    esc(g.technicalSummary) +
    "</p></div>" +
    section("Modeling framework") +
    '<div class="pipeline">' +
    (g.steps || [])
      .map(
        (s, i) =>
          '<details class="pipeline-step" ' +
          (i === 0 ? "open" : "") +
          '><summary><span class="step-index">' +
          (i + 1) +
          "</span>" +
          esc(s.name) +
          "</summary><p>" +
          esc(s.description) +
          "</p></details>",
      )
      .join("") +
    "</div>" +
    section("Input datasets") +
    '<div class="panel tablewrap"><table class="evidence-table"><thead><tr><th>Dataset</th><th>Use in model</th><th>Coverage</th></tr></thead><tbody>' +
    (g.inputs || [])
      .map(
        (r) =>
          "<tr><td>" +
          esc(r.name) +
          "</td><td>" +
          esc(r.role) +
          "</td><td>" +
          esc(r.coverage) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div>" +
    '<div class="two guide-notes">' +
    detailList("Capabilities", g.capabilities) +
    detailList("Limitations", g.limitations) +
    "</div>" +
    (g.sources?.length
      ? '<details class="source-box"><summary>Model sources</summary>' +
        list(g.sources) +
        "</details>"
      : "")
  );
}
function selectList(label, attr, options) {
  return (
    '<label class="chart-select">' +
    esc(label) +
    "<select " +
    attr +
    ">" +
    options
      .map((v, i) => '<option value="' + i + '">' + esc(v) + "</option>")
      .join("") +
    "</select></label>"
  );
}
function barChart(chart) {
  const series = (chart.series || []).filter((v) => Number.isFinite(v.value));
  if (!series.length) return "";
  const lo = Math.min(0, ...series.map((v) => v.value)),
    hi = Math.max(0, ...series.map((v) => v.value));
  const pos = (v) => (100 * (v - lo)) / (hi - lo || 1);
  return (
    "<h3>" +
    esc(chart.title) +
    '</h3><p class="chart-caption">' +
    esc(chart.description || chart.metric) +
    '</p><div class="bar-plot" aria-label="' +
    esc(chart.metric) +
    '">' +
    series
      .map(
        (v) =>
          '<div class="bar-row"><span>' +
          esc(v.label) +
          '</span><div class="bar-field"><i class="bar-zero" style="left:' +
          pos(0) +
          '%"></i><b style="left:' +
          Math.min(pos(0), pos(v.value)) +
          "%;width:" +
          Math.abs(pos(v.value) - pos(0)) +
          '%"></b></div><strong>' +
          esc(v.value) +
          " " +
          esc(chart.unit) +
          "</strong></div>",
      )
      .join("") +
    "</div>" +
    provenance(chart.source)
  );
}
function mapLayers(points) {
  const layers = new Map();
  for (const p of points) {
    if (
      !Number.isFinite(p.lat) ||
      Math.abs(p.lat) > 90 ||
      !Number.isFinite(p.lon) ||
      Math.abs(p.lon) > 180
    )
      continue;
    const label =
      [p.metric, p.unit].filter(Boolean).join(" · ") || "Mapped sites";
    if (!layers.has(label)) layers.set(label, []);
    layers.get(label).push(p);
  }
  return [...layers].map(([label, sites]) => ({ label, sites }));
}
function mapPanel(points) {
  const metrics = mapLayers(points).map((layer) => layer.label);
  if (!metrics.length) return "";
  return (
    '<section class="atlas panel"><div class="eyebrow">Validation geography</div><h3>Sites and regional checks</h3>' +
    (metrics.length > 1 ? selectList("Layer", "data-map-layer", metrics) : "") +
    "<div data-map-body></div></section>"
  );
}
function mapLayer(points, selected = 0) {
  const p = points[selected],
    xs = points.map((v) => v.lon),
    ys = points.map((v) => -v.lat);
  if (!p) return "";
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const width = Math.max(
    16,
    (Math.max(...xs) - Math.min(...xs)) * 1.2,
    (Math.max(...ys) - Math.min(...ys)) * 2.7,
  );
  const height = width / 2.15,
    radius = width / 160;
  const hasValue = (i) => Number.isFinite(i.value);
  const low = Math.min(...points.filter(hasValue).map((i) => i.value)),
    high = Math.max(...points.filter(hasValue).map((i) => i.value));
  const shade = (f) => "hsl(166 48% " + Math.round(64 - 40 * f) + "%)";
  const col = (i) =>
    hasValue(i)
      ? shade(high > low ? (i.value - low) / (high - low) : 0.7)
      : "#737c7a";
  const units = p.unit ? " " + esc(p.unit) : "";
  const amount = (v) =>
    esc(v.toLocaleString("en-US", { maximumSignificantDigits: 5 })) + units;
  const legend =
    high > low
      ? '<div class="atlas-scale"><span>' +
        amount(low) +
        '</span><i aria-hidden="true"></i><span>' +
        amount(high) +
        "</span></div>"
      : '<div class="atlas-scale"><b aria-hidden="true" style="background:' +
        col(points.find(hasValue) || p) +
        '"></b><span>' +
        (Number.isFinite(low) ? amount(low) : "Locations only") +
        "</span></div>";
  const unknown =
    Number.isFinite(low) && points.some((i) => !hasValue(i))
      ? " · Gray markers have no numeric reading."
      : "";
  const circles = points
    .map(
      (v, i) =>
        '<circle data-point="' +
        i +
        '" cx="' +
        v.lon +
        '" cy="' +
        -v.lat +
        '" r="' +
        radius +
        '" fill="' +
        col(v) +
        '" stroke="white" stroke-width="' +
        radius / 4 +
        '"><title>' +
        esc(v.name) +
        " · " +
        esc(v.value ?? "") +
        " " +
        esc(v.unit) +
        "</title></circle>",
    )
    .join("");
  return (
    '<p class="chart-caption">' +
    esc(p.metric) +
    '</p><svg class="atlas-map" viewBox="' +
    [cx - width / 2, cy - height / 2, width, height].join(" ") +
    '" role="img" aria-label="' +
    esc(p.metric) +
    ' sites"><path d="' +
    worldBoundaries +
    '" fill="#e3ecdf" stroke="#92aba7" stroke-width="' +
    width / 1450 +
    '"/>' +
    circles +
    '<circle pointer-events="none" cx="' +
    p.lon +
    '" cy="' +
    -p.lat +
    '" r="' +
    radius * 1.65 +
    '" fill="none" stroke="#182e38" stroke-width="' +
    radius / 3 +
    '"/></svg>' +
    legend +
    '<p class="chart-caption">This layer shows ' +
    points.length +
    " mapped " +
    (points.length === 1 ? "record" : "records") +
    ". Markers locate the reported checks. Each result applies within the geographic scope described for that record." +
    unknown +
    "</p>" +
    '<label class="chart-select">Site<select data-map-site>' +
    points
      .map(
        (v, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === selected ? "selected" : "") +
          ">" +
          esc(v.name) +
          "</option>",
      )
      .join("") +
    "</select></label><p><strong>" +
    esc(p.name) +
    "</strong> · " +
    (hasValue(p) ? amount(p.value) : "Value unavailable") +
    '</p><p class="chart-caption">' +
    esc(p.scope) +
    "</p>" +
    provenance(p.source) +
    '<small class="source">Boundaries · Natural Earth</small>'
  );
}
function validationReport(p) {
  const g = p.modelGuide || {},
    rs = p.validation || [],
    charts = p.charts || [];
  return (
    '<div class="validation-report" data-model="' +
    esc(p.id) +
    '">' +
    (g.synthesis
      ? '<div class="interpretation"><h3>What the checks show</h3><p>' +
        esc(g.synthesis) +
        "</p></div>"
      : "") +
    (charts.length
      ? '<section class="plot-panel panel">' +
        selectList(
          "Comparison",
          "data-chart-choice",
          charts.map((c) => c.title),
        ) +
        "<div data-bars>" +
        barChart(charts[0]) +
        "</div></section>"
      : "") +
    (p.mapPoints?.length ? mapPanel(p.mapPoints) : "") +
    (rs.length
      ? '<div class="section-head"><h3>Validation evidence</h3><span class="meta">' +
        rs.length +
        ' results</span></div><div class="validation-records">' +
        rs
          .map(
            (r, i) =>
              '<details class="validation-row" ' +
              (i === 0 ? "open" : "") +
              "><summary><span>" +
              esc(r.metric) +
              "</span><strong>" +
              esc(r.value) +
              '</strong></summary><div class="validation-body"><p>' +
              esc(r.interpretation) +
              "</p><dl>" +
              [
                ["Comparison", r.baseline],
                ["Sample", r.sample],
                ["Coverage", r.scope],
                ["Geography", r.geography],
                ["Evidence type", r.evidenceType],
                ["Reported on", r.date],
                ["Limitation", r.limitation],
              ]
                .filter((x) => x[1])
                .map(([k, v]) => "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>")
                .join("") +
              "</dl>" +
              provenance(r.source) +
              (r.detailSource && r.detailSource !== r.source
                ? provenance(r.detailSource)
                : "") +
              "</div></details>",
          )
          .join("") +
        "</div>"
      : '<p class="empty">No verified validation reading in this snapshot.</p>') +
    "</div>"
  );
}
function wireResearchViews() {
  document.querySelectorAll("[data-model]").forEach((el) => {
    const p = rows("climatecheck").find((x) => x.id === el.dataset.model);
    if (!p) return;
    const selector = el.querySelector("[data-chart-choice]");
    if (selector)
      selector.onchange = () =>
        (el.querySelector("[data-bars]").innerHTML = barChart(
          p.charts[Number(selector.value)],
        ));
    const body = el.querySelector("[data-map-body]");
    if (!body) return;
    const layers = mapLayers(p.mapPoints),
      layer = el.querySelector("[data-map-layer]");
    const draw = (site = 0) => {
      body.innerHTML = mapLayer(
        layers[Number(layer?.value || 0)]?.sites || [],
        site,
      );
    };
    if (layer) layer.onchange = () => draw();
    body.onchange = (e) => {
      if (e.target.matches("[data-map-site]")) {
        draw(Number(e.target.value));
        body.querySelector("select")?.focus();
      }
    };
    body.onclick = (e) => {
      const node = e.target.closest("[data-point]");
      if (node) draw(Number(node.dataset.point));
    };
    draw();
  });
  document.querySelectorAll("[data-meter]").forEach((el) => {
    const account = data.usage?.accounts?.find(
      (a) => a.id === el.dataset.meter,
    );
    if (!account) return;
    const choice = el.querySelector("select"),
      target = el.querySelector("[data-meter-body]");
    const draw = () => {
      target.innerHTML = weeklyMeter(
        account.windows[Number(choice?.value || 0)],
      );
    };
    if (choice) choice.onchange = draw;
    draw();
  });
}
function usageHost(id) {
  return (
    { academic: "Academic laptop", climatecheck: "ClimateCheck Studio" }[id] ||
    "Observer unavailable"
  );
}
function usagePercent(value) {
  return Number.isFinite(value)
    ? value.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%"
    : "Unavailable";
}
function usageWindowLabel(w) {
  const kind =
    { weekly: "Weekly", session: "Session" }[w.kind] ||
    w.label ||
    "Provider window";
  return kind + " · " + (w.scope || "Scope unavailable");
}
function usagePoints(values) {
  return (values || [])
    .filter(
      (p) =>
        Number.isFinite(p.usedPercent) &&
        p.usedPercent >= 0 &&
        p.usedPercent <= 100 &&
        Number.isFinite(Date.parse(p.at)),
    )
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
function usageChart(points, start, end, title) {
  if (!points.length)
    return '<p class="empty">No readings with a verified reset are available for this window.</p>';
  if (points.length === 1 || !(end > start))
    return (
      '<p class="chart-caption">One recorded observation · ' +
      esc(time(points[0].at)) +
      "</p>"
    );
  const left = 53,
    right = 582,
    y = (v) => 146 - v * 1.22;
  const x = (t) => left + ((right - left) * (t - start)) / (end - start);
  const tick = (t) =>
    new Date(t).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "America/Denver",
    });
  const guides = [0, 25, 50, 75, 100]
    .map(
      (v) =>
        '<path d="M' +
        left +
        " " +
        y(v) +
        "H" +
        right +
        '" stroke="#cddbd7"/><text x="44" y="' +
        (y(v) + 4) +
        '" text-anchor="end">' +
        v +
        "%</text>",
    )
    .join("");
  const edges = [],
    dots = [],
    resets = new Set();
  let previous;
  for (const point of points) {
    const t = Date.parse(point.at),
      px = x(t),
      py = y(point.usedPercent),
      reset = Date.parse(point.resetAt);
    if (previous) {
      const other = Date.parse(previous.resetAt),
        previousTime = Date.parse(previous.at);
      const samePeriod =
        Number.isFinite(reset) &&
        Number.isFinite(other) &&
        Math.abs(reset - other) <= 60000;
      if (samePeriod && t - previousTime <= 6 * 3600000) {
        edges.push(
          '<path d="M' +
            x(previousTime).toFixed(1) +
            " " +
            y(previous.usedPercent).toFixed(1) +
            "L" +
            px.toFixed(1) +
            " " +
            py.toFixed(1) +
            '" stroke="#226d61" stroke-width="2.5" fill="none"/>',
        );
      } else if (!samePeriod && other > start && other < end && other <= t) {
        resets.add(Math.round(other / 60000) * 60000);
      }
    }
    const hint =
      time(point.at) +
      " · " +
      usagePercent(point.usedPercent) +
      " used · " +
      usageHost(point.observer);
    dots.push(
      '<circle cx="' +
        px.toFixed(1) +
        '" cy="' +
        py.toFixed(1) +
        '" r="3.5" fill="#176651" stroke="white" stroke-width="1"><title>' +
        esc(hint) +
        "</title></circle>",
    );
    previous = point;
  }
  const dividers = [...resets]
    .map(
      (t) =>
        '<path d="M' +
        x(t).toFixed(1) +
        ' 14v133" stroke="#916a29" stroke-dasharray="4 4"><title>Previous reset · ' +
        esc(time(new Date(t).toISOString())) +
        "</title></path>",
    )
    .join("");
  return (
    '<svg class="trend" viewBox="0 0 610 179" style="width:100%;height:auto;display:block" role="img" aria-label="' +
    esc(title) +
    '"><title>' +
    esc(title) +
    '</title><g fill="#415b55" font-size="14">' +
    guides +
    dividers +
    edges.join("") +
    dots.join("") +
    '<text x="' +
    left +
    '" y="170">' +
    esc(tick(start)) +
    '</text><text x="' +
    right +
    '" y="170" text-anchor="end">' +
    esc(tick(end)) +
    "</text></g></svg>"
  );
}
function usageReadings(points) {
  if (!points.length) return "";
  return (
    "<details><summary>Inspect " +
    points.length +
    " sampled reading" +
    (points.length === 1 ? "" : "s") +
    '</summary><div class="tablewrap"><table class="evidence-table"><thead><tr><th>Observed</th><th>Used</th><th>Read by</th><th>Provider reset</th></tr></thead><tbody>' +
    points
      .slice()
      .reverse()
      .map(
        (p) =>
          "<tr><td>" +
          esc(time(p.at)) +
          "</td><td>" +
          esc(usagePercent(p.usedPercent)) +
          "</td><td>" +
          esc(usageHost(p.observer)) +
          "</td><td>" +
          esc(time(p.resetAt) || "Unavailable") +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div></details>"
  );
}
function usageBudget(w) {
  const budgets = w.budgets || [];
  if (!budgets.length) return "";
  return (
    "<details><summary>AIW scheduling budgets</summary><p>Each scheduler reserves a share of the weekly allowance for its work. Remaining budget points are its own estimate.</p>" +
    '<div class="tablewrap"><table class="evidence-table"><thead><tr><th>Scheduler</th><th>Assigned share</th><th>Budget points left</th><th>Updated</th></tr></thead><tbody>' +
    budgets
      .map(
        (b) =>
          "<tr><td>" +
          esc(usageHost(b.workflow)) +
          "</td><td>" +
          esc(usagePercent(b.sharePercent)) +
          "</td><td>" +
          esc(
            Number.isFinite(b.remainingBudgetPoints)
              ? b.remainingBudgetPoints
              : "Unavailable",
          ) +
          "</td><td>" +
          esc(time(b.asOf) || "Unavailable") +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div></details>"
  );
}
function weeklyMeter(w) {
  if (!w)
    return '<p class="empty">No provider meter was available in this snapshot.</p>';
  const points = usagePoints(w.series),
    history = usagePoints(w.history);
  const kind =
    { weekly: "weekly allowance", session: "session allowance" }[w.kind] ||
    "allowance";
  const expired =
    w.expired === true ||
    (Number.isFinite(Date.parse(w.resetAt)) &&
      Date.now() >= Date.parse(w.resetAt));
  const title = (expired ? "Last recorded " : "") + kind + " used";
  const resetText = expired ? "This window reset" : "Scheduled reset";
  const age =
    "Observed " +
    (time(w.observedAt) || "at an unknown time") +
    " by " +
    usageHost(w.observer) +
    ".";
  let html =
    '<div class="meter-numbers"><strong>' +
    esc(usagePercent(w.usedPercent)) +
    "</strong><span>" +
    esc(title) +
    " · " +
    esc(usagePercent(w.remainingPercent)) +
    " remaining at observation</span></div>" +
    '<p class="chart-caption">' +
    esc(usageWindowLabel(w)) +
    "</p><p>" +
    esc(resetText) +
    " · " +
    esc(time(w.resetAt) || "Unavailable") +
    '</p><p class="source">' +
    esc(age) +
    "</p>";
  if (expired)
    html +=
      '<p class="reading-note">A reading for the new period is pending.</p>';
  const start = Date.parse(w.startAt),
    end = Date.parse(w.resetAt);
  if (points.length) {
    html +=
      usageChart(
        points,
        Number.isFinite(start) ? start : Date.parse(points[0].at),
        end,
        usageWindowLabel(w) + " · observed share used",
      ) + usageReadings(points);
  } else {
    html += '<p class="empty">A within-period series is unavailable.</p>';
  }
  if (w.kind === "weekly" && history.length > 1) {
    html +=
      "<details><summary>Recent readings across reset periods</summary>" +
      usageChart(
        history,
        Date.parse(history[0].at),
        Date.parse(history.at(-1).at),
        "Recorded account usage in the past seven days",
      ) +
      '<p class="chart-caption">Each dot is a sampled reading. A break can mark a new reset period or a gap longer than six hours.</p>' +
      usageReadings(history) +
      "</details>";
  }
  const observers = w.hostReadings || [];
  if (observers.length) {
    html +=
      '<details><summary>Latest observations by host</summary><div class="tablewrap"><table class="evidence-table"><thead><tr><th>Host</th><th>Observed</th><th>Used</th><th>Reset</th></tr></thead><tbody>' +
      observers
        .map(
          (p) =>
            "<tr><td>" +
            esc(usageHost(p.observer)) +
            "</td><td>" +
            esc(time(p.at) || "Unavailable") +
            "</td><td>" +
            esc(usagePercent(p.usedPercent)) +
            "</td><td>" +
            esc(time(p.resetAt) || "Unavailable") +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table></div></details>";
  }
  return html + usageBudget(w) + provenance(w.source);
}
function usagePage() {
  let html = heading(
    "Resources",
    "LLM usage",
    "Subscription balances and reset dates for the accounts used by both AIWs.",
  );
  if (!data) return html + lockline();
  const u = data.usage || {},
    accounts = u.accounts || [];
  if (!accounts.length)
    return html + '<p class="empty">No provider meter has been verified.</p>';
  html +=
    '<p class="reading-note">' +
    esc(
      u.note ||
        "Subscriptions are shared across the AIWs and interactive sessions.",
    ) +
    "</p>";
  for (const a of accounts) {
    const windows = a.windows || [];
    html +=
      '<section class="panel meter-card" data-meter="' +
      esc(a.id) +
      '"><div class="eyebrow">' +
      esc(a.provider) +
      "</div><h2>" +
      esc(a.label) +
      "</h2>" +
      (windows.length > 1
        ? selectList(
            "Allowance window",
            "data-window-choice",
            windows.map(usageWindowLabel),
          )
        : "") +
      "<div data-meter-body></div></section>";
  }
  const gaps = (u.hosts || []).flatMap((h) =>
    (h.accounts || [])
      .filter((a) => !a.available)
      .map(
        (a) =>
          usageHost(h.id) +
          " · " +
          (accounts.find((x) => x.id === a.id)?.label || a.id),
      ),
  );
  if (gaps.length)
    html +=
      '<div class="panel"><h3>Unavailable host readings</h3>' +
      list(gaps) +
      "</div>";
  if (u.coverage) html += '<p class="source">' + esc(u.coverage) + "</p>";
  return html;
}
function reviewText(text) {
  const inline = (value) =>
    esc(value)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  const lines = String(text || "").split(/\r?\n/),
    blocks = [];
  const isTable = (line) => /^\s*\|/.test(line);
  const cells = (line) =>
    line
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((v) => v.trim());
  for (let i = 0; i < lines.length; ) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }
    if (
      isTable(line) &&
      i + 1 < lines.length &&
      cells(lines[i + 1]).every((v) => /^:?-{2,}:?$/.test(v))
    ) {
      const heads = cells(line),
        rows = [];
      i += 2;
      while (i < lines.length && isTable(lines[i]))
        rows.push(cells(lines[i++]));
      blocks.push(
        '<div class="tablewrap"><table class="evidence-table"><thead><tr>' +
          heads.map((v) => "<th>" + inline(v) + "</th>").join("") +
          "</tr></thead><tbody>" +
          rows
            .map(
              (row) =>
                "<tr>" +
                row.map((v) => "<td>" + inline(v) + "</td>").join("") +
                "</tr>",
            )
            .join("") +
          "</tbody></table></div>",
      );
    } else if (/^#{1,6}\s/.test(line)) {
      blocks.push("<h4>" + inline(line.replace(/^#{1,6}\s+/, "")) + "</h4>");
      i++;
    } else if (/^(?:[-*]|\d+\.)\s/.test(line)) {
      const ordered = /^\d+\./.test(line),
        type = ordered ? "ol" : "ul",
        items = [];
      const marker = ordered ? /^\d+\.\s+/ : /^[-*]\s+/;
      while (i < lines.length && marker.test(lines[i].trim()))
        items.push(
          "<li>" + inline(lines[i++].trim().replace(marker, "")) + "</li>",
        );
      blocks.push("<" + type + ">" + items.join("") + "</" + type + ">");
    } else {
      const paragraph = [line];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(?:#{1,6}\s|[-*]\s|\d+\.\s|\|)/.test(lines[i].trim())
      )
        paragraph.push(lines[i++].trim());
      blocks.push("<p>" + inline(paragraph.join(" ")) + "</p>");
    }
  }
  return blocks.join("");
}
function reviewCard(r) {
  if (!r)
    return '<p class="empty">A verified review has yet to arrive for this project.</p>';
  const label = r.paired
    ? "Prompt used for this review"
    : "Prompt for the two-day review";
  return (
    '<article class="panel review-card"><div class="card-top">' +
    pill(r.kind || "Project review") +
    (r.date ? ' <span class="meta">' + esc(date(r.date)) + "</span>" : "") +
    "</div>" +
    (r.pendingSince
      ? '<p class="warnings">Awaiting the review for the window ending ' +
        esc(date(r.pendingSince)) +
        ".</p>"
      : "") +
    (r.nextReview
      ? '<p class="source">Next two-day review window closes ' +
        esc(time(r.nextReview)) +
        "</p>"
      : "") +
    (r.text
      ? '<div class="report-prose">' +
        reviewText(r.text) +
        "</div>" +
        provenance(r.source)
      : '<p class="empty">Waiting for an accepted review from this AIW.</p>') +
    (r.prompt
      ? '<details class="source-box"><summary>' +
        label +
        '</summary><div class="report-prose">' +
        reviewText(r.prompt) +
        "</div></details>"
      : "") +
    "</article>"
  );
}
function reviewsPage() {
  let h = heading(
    "Development",
    "AIW reviews",
    "Scientific direction, accomplishments, open questions and improvements from both AIWs.",
  );
  if (!data) return h + lockline();
  h +=
    '<p class="reading-note">Both AIWs review their work every other day. Open a project for its scientific direction, open questions and next test. The daily review is shown until the first two-day response is accepted.</p>';
  for (const g of ["climatecheck", "academic"]) {
    h += section(titles[g]);
    const portfolio = data.reviews?.[g]?.portfolio;
    if (portfolio)
      h +=
        '<details class="panel"><summary>Portfolio review · ' +
        esc(date(portfolio.date)) +
        "</summary>" +
        reviewCard(portfolio) +
        "</details>";
    h +=
      '<div class="review-index">' +
      rows(g)
        .map((p) => {
          const r = data.reviews?.[g]?.[p.id];
          return (
            '<a href="' +
            href(g, p.id, "review") +
            '"><strong>' +
            esc(p.name) +
            "</strong><span>" +
            esc(r?.kind || "Awaiting review") +
            "</span><small>" +
            esc(date(r?.date)) +
            "</small></a>"
          );
        })
        .join("") +
      "</div>";
  }
  const delivery = data.systems?.practiceDelivery || {},
    labels = data.systems?.practiceLabels || {};
  h += section("Practices shared between AIWs");
  for (const [from, to] of [
    ["academic", "climatecheck"],
    ["climatecheck", "academic"],
  ]) {
    const reports = Object.values(data.reviews?.[from] || {}).filter(
      (r) => r.paired,
    );
    const latest = reports
      .map((r) => r.date)
      .sort()
      .at(-1);
    const practices = [
      ...new Set(
        reports
          .filter((r) => r.date === latest)
          .flatMap((r) => r.practices || []),
      ),
    ];
    h +=
      '<div class="panel"><h3>' +
      esc(titles[from]) +
      " → " +
      esc(titles[to]) +
      "</h3>" +
      (practices.length
        ? list(practices.map((id) => labels[id] || id))
        : "<p>" +
          (latest
            ? "No shared practice was recommended in this review."
            : "Awaiting the first two-day recommendations.") +
          "</p>") +
      '<p class="source">Delivery channel · ' +
      (delivery[to] === "available"
        ? "verified at refresh"
        : "awaiting connection") +
      "</p></div>";
  }
  return h;
}
