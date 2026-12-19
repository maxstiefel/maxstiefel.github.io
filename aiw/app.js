"use strict";
const $ = (s, root = document) => root.querySelector(s);
const main = $("#main");
const titles = {
  overview: "Overview",
  "shared-research": "Shared research",
  "article-workflow": "Article workflow",
  "model-workflow": "Modeling workflow",
  "project-intake": "Project intake",
  cv: "Academic CV",
  compute: "Compute usage",
  restart: "Restart readiness",
  maintenance: "Fix AIW",
  "token-requests": "Token requests",
  previews: "Preview views",
  products: "Product library",
  methods: "Methods document",
  inbox: "Decision inbox",
  reading: "Reading inbox",
  deliveries: "Deliverables",
  watchlist: "Product watchlist",
  tasks: "Task inbox",
  usage: "LLM usage",
  reviews: "AIW reviews",
  reviewers: "External review",
  climatecheck: "ClimateCheck",
  academic: "Academic",
};
const descriptions = {
  climatecheck:
    "Model development, validation evidence, and global processing time.",
  academic: "Article development, research findings, and manuscript abstracts.",
};
const shapes = {
  deliveries:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M8 15l3 3 5-5"/>',
  watchlist:'<path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  reading: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M5 9h4m-4 4h4m6-4h4m-4 4h4"/>',
  "article-workflow": '<path d="M14 3H4v18h16v-8M7 8h5m-5 4h3m-3 4h4m2-5 6-7 2 2-6 7-3 1z"/>',
  "shared-research": '<circle cx="5" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8 11 7-5M8 13l7 5"/>',
  "model-workflow": '<path d="M4 4h5v5H4zm11 5h5v5h-5zM4 16h5v5H4zM9 6h3v5h3m2 3v4H9"/>',
  "project-intake": '<path d="M5 3h9l5 5v13H5zM14 3v5h5m-11 7h8m-4-4v8"/>',
  tasks: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zm-1 9 2 2 5-5m-6 8h6"/>',
  "token-requests": '<path d="M3 5h14v10H9l-4 4v-4H3z"/><circle cx="17" cy="15" r="4"/><path d="M17 13v4"/>',
  maintenance: '<path d="M20 4a5 5 0 0 1-6 7L7 19a2 2 0 0 1-3-3l8-7a5 5 0 0 1 6-6l-3 3 2 2z"/>',
  restart: '<path d="M12 2v9m-5-7a8 8 0 1 0 10 0"/>',
  compute: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  products: '<path d="m3 7 9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5"/>',
  reviewers: '<circle cx="8" cy="8" r="3"/><path d="M2 20v-2a6 6 0 0 1 12 0v2M14 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 5 5"/>',
  methods: '<path d="M5 2h9l5 5v15H5zM14 2v6h5M8 12h8m-8 4h6"/>',
  cv: '<rect x="2" y="5" width="20" height="15" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 17a3 3 0 0 1 6 0m3-7h5m-5 4h4"/>',
  usage: '<path d="M3 3v17h18"/><path d="m5 15 5-6 4 2 6-7"/>',
  reviews:
    '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 2v4m8-4v4M7 10h10m-10 4h8"/>',
  overview:
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  inbox: '<path d="M3 14l3-9h12l3 9v5H3z"/><path d="M3 14h5l2 3h4l2-3h5"/>',
  climatecheck:
    '<path d="M2 17l6-11 5 8 3-5 6 10H2z"/><path d="M6 10l2 1 2-1"/>',
  academic:
    '<path d="M12 6Q7 2 2 5v14q5-3 10 1 5-4 10-1V5q-5-3-10 1zM12 6v14"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3m-4 5v2"/>',
  key: '<circle cx="8" cy="9" r="4"/><path d="m11 12 9 9m-5-5 3-3m-1 5 3-3"/>',
  check: '<path d="m3 12 6 6L21 6"/>',
};
const icon = (k) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">' +
  (shapes[k] || "") +
  "</svg>";
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const enc = new TextEncoder(),
  dec = new TextDecoder();
const b64 = (bytes) => {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};
const un64 = (s) =>
  Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
const href = (...parts) =>
  "#" + parts.filter(Boolean).map(encodeURIComponent).join("/");
let data = null,
  secret = null,
  filterGroup = "",
  filterProject = "",
  filterText = "",
  pending = new Map();
const records = () => data?.projects || [];
const rows = (g) => records().filter((p) => p.group === g);
const acceptedAnswers = new Set(["queued","written","already_written","archived"]);
function questions(p) {
  const receipts = Object.values(data?.delivery || {}).filter(r => r.group===p.group && r.project===p.id && acceptedAnswers.has(r.status));
  return (p.questions || []).filter(q => {
    const item=pending.get(qkey(p,q));
    const localStatus=data?.delivery?.[item?.packet?.ticket]?.status || item?.status;
    return !acceptedAnswers.has(localStatus) && !receipts.some(r => r.id===q.id && r.revision===q.revision);
  });
}
function refreshInboxCounts() {
  if (climateGuest) return;
  if($("#reading-count"))$("#reading-count").textContent=data?ReadingInbox.count(data.readingInbox):"";
  $("#inbox-count").textContent = data ? allQuestions().length : "";
  $("#task-count").textContent = data ? TaskInbox.collect({projects:records(),questions,reviewDocuments:data.reviewDocuments,reviewActivity:data.reviewActivity,board:data.deliveryBoard,href}).length : "";
}
const allQuestions = () =>
  records().flatMap((p) => questions(p).filter(q => !TaskInbox.isOwnerTask(q)).map((q) => ({ p, q })));
const date = (s) => {
  if (!s) return "Date unavailable";
  const d = new Date(s.length === 10 ? s + "T12:00:00Z" : s);
  return isNaN(d)
    ? s
    : d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "America/Denver",
      });
};
const time = (s) =>
  s
    ? new Date(s).toLocaleString("en-US", {
        timeZone: "America/Denver",
        dateStyle: "medium",
        timeStyle: "short",
      }) + " MT"
    : "";
const pill = (s, c = "") =>
  '<span class="pill ' + c + '">' + esc(s) + "</span>";
function evidenceNotice(value) {
  return /^(?:source|evidence file|evidence unavailable)\b/i.test(value)
    ? "Some results are awaiting a fresh verification." : value;
}
const list = (items) =>
  "<ul>" +
  (items || []).map((s) => "<li>" + esc(s) + "</li>").join("") +
  "</ul>";
const section = (s, extra = "") =>
  '<div class="section-head"><h2>' + esc(s) + "</h2>" + extra + "</div>";
function announce(msg) {
  $("#notice").textContent = msg;
  clearTimeout(announce.t);
  announce.t = setTimeout(() => ($("#notice").textContent = ""), 6000);
}
function hero(label, title, sub) {
  return (
    '<section class="hero"><div class="eyebrow">' +
    esc(label) +
    "</div><h1>" +
    esc(title) +
    "</h1><p>" +
    esc(sub) +
    "</p></section>"
  );
}
function portfolioCard(g) {
  let ps = rows(g),
    setup = g==="climatecheck" ? ps.filter(p=>p.setup).length : 0,
    n = ps.length,
    q = ps.reduce((v, p) => v + questions(p).length, 0);
  return (
    '<a class="card portfolio-card" href="' +
    href(g) +
    '"><div class="card-top"><span class="tile-icon ' +
    (g === "academic" ? "violet" : "teal") +
    '">' +
    icon(g) +
    "</span>" +
    pill(
      data
        ? g === "academic"
          ? ps.reduce((v, p) => v + p.papers.length, 0) + " articles"
          : n + " models" + (setup ? " · "+setup+" in setup" : "")
        : "Private portfolio",
      "neutral",
    ) +
    "</div><h2>" +
    titles[g] +
    "</h2><p>" +
    descriptions[g] +
    '</p><div class="card-foot"><b>Open portfolio</b><span>' +
    (data ? q + " open questions" : "Key required") +
    "</span></div></a>"
  );
}
function lockline() {
  return (
    '<div class="lockline"><span class="tile-icon teal">' +
    icon("key") +
    '</span><div><h3>Open your private workspace</h3><p>Unlock project reports and pending decisions with your dashboard key.</p></div><button class="primary" data-unlock>Unlock workspace</button></div>'
  );
}
function metrics() {
  const ps = records(),
    items = [
      [rows("climatecheck").length, "ClimateCheck models"],
      [rows("academic").length, "Academic projects"],
      [ps.reduce((n, p) => n + p.papers.length, 0), "Articles tracked"],
      [allQuestions().length, "Open questions"],
    ];
  return (
    '<div class="metrics">' +
    items
      .map(
        ([n, s]) =>
          '<div class="metric"><strong>' +
          n +
          "</strong><span>" +
          s +
          "</span></div>",
      )
      .join("") +
    "</div>"
  );
}
function overview() {
  let h = hero(
    "Portfolio dashboard",
    "Research overview",
    "Track model development, follow papers, and respond to decisions across both AIWs.",
  );
  h += data ? metrics() : lockline();
  h +=
    section("Portfolios") +
    '<div class="two">' +
    portfolioCard("climatecheck") +
    portfolioCard("academic") +
    "</div>";
  if (data) {
    h += window.DeliveryBoard?.summary(data.deliveryBoard)||"";
    h += pacingPanel(data.usage?.pacing);
    h += '<section id="iteration-timeline" class="panel" aria-labelledby="iteration-title"></section>';
    h +=
      '<div class="utility-links"><a href="#usage">' +
      icon("usage") +
      '<div><strong>LLM usage</strong><span>Weekly allowance and reset windows</span></div></a><a href="#reviews">' +
      icon("reviews") +
      "<div><strong>AIW reviews</strong><span>Direction and follow-up by project</span></div></a></div>";
    const sample = records()
      .filter((p) => questions(p).length)
      .slice(0, 4);
    h +=
      section(
        "Awaiting your input",
        '<a href="#inbox">View decision inbox</a>',
      ) +
      '<div class="panel">' +
      (sample
        .map((p) => {
          let q = questions(p)[0];
          return (
            '<a class="inbox-row" href="' +
            href(p.group, p.id, "questions", q.id) +
            '"><span><strong>' +
            esc(p.name) +
            "</strong><small>" +
            titles[p.group] +
            '</small></span><span class="short">' +
            esc(q.text) +
            "</span></a>"
          );
        })
        .join("") || "No open questions in this snapshot.") +
      "</div>";
    h += connections();
  }
  return h;
}
function connections() {
  const s = data?.systems;
  if (!s) return "";
  const cell = (name, value) =>
    "<div><dt>" + esc(name) + "</dt><dd>" + esc(value) + "</dd></div>";
  return (
    section("Laptop and Studio") +
    '<dl class="connections panel">' +
    cell(
      "Academic laptop",
      s.laptopObservedAt
        ? "Controller reported " + time(s.laptopObservedAt)
        : "Research reports read for this snapshot",
    ) +
    cell(
      "ClimateCheck Studio",
      s.studioRead
        ? s.studioObservedAt
          ? "Controller reported " + time(s.studioObservedAt)
          : "Model reports read from the Studio"
        : "Showing the last available model reports",
    ) +
    cell(
      "PROJECT_DATA from the laptop",
      s.ssdReachable ? "Studio share verified at snapshot time" :
        s.studioDiskVerifiedOverSsh ? "Share unavailable · Studio verified its physical SSD over SSH" :
        "Share unavailable · physical SSD status unverified",
    ) +
    (s.modelReceiptsCheckedAt ? cell("Model run receipts", "All models checked " + time(s.modelReceiptsCheckedAt)) : "") +
    cell(
      "Studio decision receiver",
      s.receiverSeenAt
        ? (s.receiverState && s.receiverState !== "ready"
            ? "Waiting for verified storage · "
            : "Last seen ") + time(s.receiverSeenAt)
        : "Awaiting its first check-in",
    ) +
    "</dl>"
  );
}
function heading(label, title, desc) {
  return (
    '<div class="heading"><div class="eyebrow">' +
    esc(label) +
    "</div><h1>" +
    esc(title) +
    "</h1>" +
    (desc ? "<p>" + esc(desc) + "</p>" : "") +
    "</div>"
  );
}
function bindQuestionContexts(group, id, tab) {
  function add(target, text, context, placement = "afterend") {
    if (!target) return;
    const catalog = ObservatoryQuestions.catalog(data, climateGuest);
    if (!ObservatoryQuestions.scopeRows(catalog, context).length) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ask-context";
    button.textContent = text;
    button.addEventListener("click", () =>
      ObservatoryQuestions.askWorkspace(data, climateGuest, location.hash, context));
    target.insertAdjacentElement(placement, button);
  }
  const project = records().find(p => p.group === group && p.id === id);
  if (project) {
    const base = href(group, id);
    const nav = main.querySelector("nav.tabs");
    add(nav, group === "climatecheck" ? "Ask about this model" : "Ask about this project", {route: base}, "beforebegin");
    const current = climateGuest && tab !== "validation" ? "guide" : (tab || "progress");
    const labels = {progress:"progress", review:"the AIW review", guide:"the model guide", validation:"validation", timing:"processing time", articles:"these articles"};
    if (Object.hasOwn(labels, current))
      add(nav, "Ask about " + labels[current], {route: href(group, id, current)});
    for (const paper of main.querySelectorAll(".paper > h3"))
      add(paper, "Ask about this paper", {route: href(group, id, "articles"), subject: paper.textContent});
  } else if (group === "products") {
    const version = main.querySelector("#brief-version");
    if (version)
      add(version.closest(".version-choice"), "Ask about this version", {route: href("products", id, version.value)});
  } else if (group === "methods") {
    for (const title of main.querySelectorAll(".methods-reading > h2, .methods-reading > details > summary")) {
      if (title.parentElement.matches("article, details"))
        add(title, "Ask about this chapter", {route:"#methods", subject:title.textContent});
    }
  }
}
function tabs(opts, selected, path) {
  return (
    '<nav class="tabs" aria-label="Report views">' +
    opts
      .map(
        ([k, s]) =>
          '<a class="' +
          (k === selected ? "active" : "") +
          '" ' +
          (k === selected ? 'aria-current="page"' : "") +
          ' href="' +
          href(...path, k) +
          '">' +
          esc(s) +
          "</a>",
      )
      .join("") +
    "</nav>"
  );
}
function grid(ps) {
  return (
    '<div class="project-grid">' +
    ps
      .map(
        (p) =>
          '<article class="card"><div>' +
          pill(p.status, p.group === "academic" ? "plum" : "") +
          '</div><h3><a href="' +
          href(p.group, p.id) +
          '">' +
          esc(p.name) +
          '</a></h3><p class="preview-text">' +
          esc(p.summary) +
          '</p><div class="meta">' +
          esc(date(p.updatedAt)) +
          " · " +
          questions(p).length +
          ' open questions</div><div><a href="' +
          href(p.group, p.id) +
          '">View project</a></div></article>',
      )
      .join("") +
    "</div>"
  );
}
function groupView(g, tab) {
  const isCC = g === "climatecheck",
    ps = rows(g);
  let opts = isCC
    ? [
        ["projects", "Models"],
        ["validation", "Validation"],
        ["timing", "Processing time"],
      ]
    : [
        ["projects", "Projects"],
        ["articles", "Articles"],
      ];
  if (!opts.some(([k]) => k === tab)) tab = "projects";
  let h = heading("Portfolio", titles[g], descriptions[g]);
  if (!data) return h + lockline();
  h += tabs(opts, tab, [g, "all"]);
  if (isCC && tab === "projects") return h+modelDirectory(ps);
  if (tab === "projects") return h + (isCC ? '<p><a href="#products">Compare served products and development versions</a> · <a href="#methods">Read the methods document</a></p>' : "") + grid(ps);
  return (
    h +
    ps
      .map(
        (p) =>
          '<section class="panel flow"><h2><a href="' +
          href(g, p.id, tab) +
          '">' +
          esc(p.name) +
          "</a></h2>" +
          (tab === "articles"
            ? p.papers.map(a=>paper(a,p)).join("")
            : evidence(p, tab)) +
          "</section>",
      )
      .join("")
  );
}
// Academic exhibits (Max, 2026-12-18): shared working documents with the manuscript review room's suggestions,
// comments and replies. No AIW turn edits them. "Related progress" lists advancing turns in related projects.
function exhibitsFor(p) {
  return (data?.academicExhibits||[]).filter(x=>x.project===p.id);
}
function exhibitCard(x) {
  const doc=data?.reviewDocuments?.find(d=>d.id===x.document);
  const progress=(x.progress||[]).map(r=>'<li><strong>'+esc(r.name)+'</strong> · '+esc(date(r.at))+'<br>'+esc(r.finding)+'</li>').join("");
  const versions=(x.codebook||[]).map(v=>'<li>'+esc(v.version)+' · frozen '+esc(v.frozen)+' · '+esc(v.change)+'</li>').join("");
  return '<article class="panel flow exhibit"><div class="eyebrow">Exhibit</div><h2>'+esc(x.title)+'</h2><p class="plain">'+esc(x.purpose)+'</p>'+
    (doc?'<div><button type="button" data-review-document="'+esc(doc.id)+'">Open exhibit</button> <button type="button" data-prepare-academic="'+esc(doc.id)+'">Prepare or manage reviewers</button></div>'
      :'<p class="warnings">The exhibit document is unavailable at this refresh.</p>')+
    '<p class="meta">Reviewers can suggest wording, comment on a passage and reply to each other. No AIW turn edits this exhibit; agreed wording is copied into the codebook by hand.</p>'+
    '<h3>Codebook versions</h3>'+(versions?'<ul>'+versions+'</ul>':'<p>No frozen codebook version is recorded.</p>')+
    '<h3>Related progress in the academic projects</h3>'+(progress?'<ul>'+progress+'</ul>':'<p>No related advancing turn in the last 120 days.</p>')+
    '<p class="meta">Completed turns that advanced and mention the codebook, the strategy definitions or a relabelling, newest first. Check each before relying on it.</p></article>';
}
function paper(a,p) {
  const doc=data?.reviewDocuments?.find(d=>d.id==="article/"+p.id+"/"+a.id);
  return (
    '<article class="paper flow"><h3>' +
    esc(a.title) +
    "</h3>" +
    (articleMetadata(doc?.articleMetadata)?.outerHTML || "") +
    '<p><a href="'+href("reading",p.id+"/"+a.id)+'">Reading inbox for this paper</a></p>'+
    '<p><a href="'+href("article-workflow",p.id+"/"+a.id)+'">Article workflow and new passes</a></p>' +
    (doc?'<div><button type="button" data-review-document="'+esc(doc.id)+'">Open working manuscript</button> <button type="button" data-prepare-academic="'+esc(doc.id)+'">Prepare or manage reviewers</button></div>':"") +
    (ReviewerOwner.editionCheck?.(doc,data?.discussionChecks)||"") +
    pill(a.abstractKind || "Abstract", "plum") +
    '<p class="plain">' +
    esc(a.abstract || "Abstract unavailable.") +
    "</p><h4>Main findings</h4>" +
    ((a.findings || []).length
      ? list(a.findings)
      : "<p>Findings await a verified research record.</p>") +
    ((a.limitations || []).length
      ? "<h4>Limits of the evidence</h4>" + list(a.limitations)
      : "") +
    (a.reviewDraft?.abstract
      ? "<details><summary>Author-review manuscript abstract</summary><h4>" +
        esc(a.reviewDraft.title) +
        "</h4><p>" +
        esc(a.reviewDraft.abstract) +
        "</p>" +
        "</details>"
      : "") +
    "</article>"
  );
}
function timingTable(rs) {
  return (
    '<div class="tablewrap"><table class="evidence-table"><thead><tr><th>Workflow step</th><th>Processing time</th><th>Coverage</th></tr></thead><tbody>' +
    rs
      .map(
        (r) =>
          "<tr><td>" +
          esc(r.step) +
          "</td><td>" +
          esc(r.duration) +
          "<small>" +
          esc(r.kind) +
          "</small></td><td>" +
          esc(r.scope) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function validationTable(p) {
  const results = p.validation || [];
  if (!results.length) return "";
  const label = (r) => [r.scope, r.geography].filter(Boolean).join(" · ");
  return (
    '<details class="validation-table"><summary>Compare all ' +
    results.length +
    ' reported results in a table</summary><div class="tablewrap"><table class="evidence-table"><thead><tr>' +
    "<th>Measure</th><th>Result</th><th>Reference and coverage</th><th>Evidence date</th></tr></thead><tbody>" +
    results
      .map(
        (r) =>
          '<tr><th scope="row">' +
          esc(r.metric) +
          "</th><td>" +
          esc(r.value) +
          "</td><td>" +
          esc(r.baseline) +
          "<small>" +
          esc(label(r)) +
          "</small></td><td>" +
          esc(r.date || r.asOf || "Date unavailable") +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div></details>"
  );
}
function processingTimes(records) {
  if (!records.length)
    return '<p class="empty">Global workflow timing is unavailable.</p>';
  // Older snapshots and project-owned records may lack a geographic class.
  if (!records.some((r) => r.extent)) return timingTable(records);
  const groups = [
    ["global", "Global workflow steps"],
    ["pilot", "Pilot and regional benchmarks"],
    ["other", "Additional timing records"],
  ];
  return groups
    .map(([key, title]) => {
      const subset = records.filter(
        (r) =>
          (["global", "pilot"].includes(r.extent) ? r.extent : "other") === key,
      );
      return subset.length
        ? "<h3>" + title + "</h3>" + timingTable(subset)
        : "";
    })
    .join("");
}
function evidence(p, t) {
  let content = "";
  if (t === "validation") {
    content = validationReport(p) + validationTable(p);
  } else {
    content = processingTimes(p.timing || []);
    if (p.controllerTiming?.length)
      content +=
        '<details><summary>AIW processing and wait time</summary><p class="muted">Time spent running the development controller in its reporting window.</p>' +
        timingTable(p.controllerTiming) +
        "</details>";
  }
  return (
    content +
    [...new Set((p.evidenceWarnings || []).map(evidenceNotice))]
      .map((s) => '<p class="warnings">' + esc(s) + "</p>")
      .join("")
  );
}
// Every model and project shows its latest progress on the left and its next work on the right.
function progressPair(p, left) {
  return '<div class="two"><section class="panel flow">' + left +
    '</section><section class="panel flow"><div class="eyebrow">Direction</div><h2>Next work</h2><p class="plain">' +
    esc(p.next || "Next step pending.") +
    "</p>" +
    (p.group === "climatecheck" && p.roadmapStatus && p.roadmapStatus!==p.status ? modelStageBadge(p) : (p.gate ? pill("Next gate · " + p.gate) : "")) +
    "</section></div>";
}
function projectView(p, tab, ref) {
  const cc = p.group === "climatecheck",
    opts = [
      ...(cc ? [["guide", "Model guide"]] : []),
      ["progress", "Progress"],
      ["review", "AIW review"],
      ["reviewers", cc ? "Reviewer workspace" : "Working manuscripts"],
      ...(cc
        ? [
            ...(p.explanation?[["explainability","Explainability"]]:[]),
            ["workflow", "Modeling workflow"],
            ["validation", "Validation"],
            ["timing", "Processing time"],
          ]
        : [["articles", "Articles"],...(exhibitsFor(p).length?[["exhibits","Exhibits"]]:[]),["workflow", "Article workflow"]]),
      ["questions", "Questions (" + questions(p).length + ")"],
      ["messages", "Message project"],
    ];
  if (!opts.some(([k]) => k === tab)) tab = cc?"guide":"progress";
  let h =
    '<a class="back" href="' +
    href(p.group) +
    '">' +
    titles[p.group] +
    ' portfolio</a><select class="model-jump" id="jump" aria-label="Switch project">' +
    rows(p.group)
      .map(
        (x) =>
          '<option value="' +
          esc(x.id) +
          '" ' +
          (x.id === p.id ? "selected" : "") +
          ">" +
          esc(x.name) +
          "</option>",
      )
      .join("") +
    "</select>" +
    heading(titles[p.group], p.name, p.setup?p.phase:date(p.updatedAt) + " · " + p.status) +
    tabs(opts, tab, [p.group, p.id]);
  if (cc && tab==="progress") h+=window.ModelStudy?.link(p) || "";
  if (cc && tab==="explainability") return h+explanationPage(p);
  if (p.setup && ["progress","guide","validation","timing"].includes(tab)) {
    if(tab==="timing")return h+evidence(p,"timing");
    if(tab!=="progress")return h+setupScope(p,tab);
    const events=data.iterationTimeline?.projects.find(r=>r.group===p.group && r.id===p.id)?.events||[];
    const stage=data.modelDevelopmentWorkflow?.models[p.id]?.steps?.["4a"];
    const latest='<div class="eyebrow">Development</div><h2>Latest progress</h2><p class="plain">'+esc(stage?.note||"Awaiting the next project check.")+'</p>'+
      '<a href="'+href("model-workflow",p.id)+'">Open workflow</a><h3>This week</h3>'+
      ([...events].reverse().map(e=>'<p><strong>'+esc(e.title)+'</strong> · '+esc(time(e.at))+'</p><p>'+esc(e.detail)+'</p>').join("")||'<p>No activity recorded yet.</p>');
    return h+progressPair(p,latest)+setupScope(p,tab);
  }
  if (tab === "workflow") return h + ProjectDevelopment.workflow(data,cc?p.id:p.id+"/"+p.papers[0]?.id,p.group);
  if (tab === "messages") return h + ProjectMessages.panel(p) + '<p><a href="#project-intake/'+encodeURIComponent(p.id)+'">Prepare a project prompt</a></p>';
  if (tab === "reviewers") return h + ReviewerOwner.panel(data.reviewDocuments||[],p.group,p.id);
  if (tab === "exhibits") return h + exhibitsFor(p).map(exhibitCard).join("");
  if (tab === "guide") {
    return h+guideBriefLinks(p)+modelGuide(p);
  }
  if (tab === "review") return h + projectReviewCard(data.reviews?.[p.group]?.[p.id], ref);
  if (tab === "questions")
    return (
      h +
      (p.questionWarning
        ? '<p class="warnings">' + esc(p.questionWarning) + "</p>"
        : "") +
      (questions(p).length
        ? questions(p)
            .map((q) => question(p, q))
            .join("")
        : '<p class="empty">No open questions in this project snapshot.</p>')
    );
  if (tab === "articles")
    return (
      h +
      p.papers.map((a) => '<div class="panel">' + paper(a,p) + "</div>").join("")
    );
  if (tab === "validation" || tab === "timing")
    return (
      h +
      '<div class="panel flow"><h2>' +
      (tab === "timing"
        ? "Global processing and step benchmarks"
        : "Validation results") +
      "</h2>" +
      evidence(p, tab) +
      "</div>"
    );
  const finding = cc ? (p.verifiedFinding || p.scienceReview?.finding) : null;
  const progress = cc
    ? '<div class="eyebrow">Science</div><h2>Last verified model finding</h2>' +
      (finding ? '<p class="plain">' + esc(finding.text) + '</p><div class="meta">Finding dated ' +
        esc(date(finding.date)) + (finding.acceptedAt ? ' · Assessment accepted ' + esc(time(finding.acceptedAt)) : ' · Reviewed ' + esc(date(finding.reviewedAt))) + '</div>'
        : '<p class="plain">This edition has no separately verified finding. See the scientific review and validation results for the available evidence.</p>')
    : '<div class="eyebrow">Development</div><h2>Latest progress</h2><p class="plain">' + esc(p.summary) + '</p>';
  h += progressPair(p, progress);
  if (cc) {
    h += '<section class="panel flow"><h2>Current project task</h2><p class="plain">'+esc(p.summary)+'</p>' +
      '<div class="meta">Task updated '+esc(date(p.updatedAt))+'</div></section>' + modelScope(p);
  }
  if (cc && p.modelGuide?.plainSummary)
    h +=
      '<div class="guide-preview"><div><h3>About this model</h3><p>' +
      esc(p.modelGuide.plainSummary) +
      '</p></div><a class="button" href="' +
      href(p.group, p.id, "guide") +
      '">Explore model guide</a></div>';
  if (p.scienceReview?.text)
    h +=
      section("Scientific review") +
      '<div class="panel flow"><div class="meta">' +
      esc(date(p.scienceReview.date)) +
      '</div><p class="plain">' +
      esc(p.scienceReview.text) +
      "</p>" +
      "</div>";
  if (p.iterationSummary && p.iterationSummary !== p.summary)
    h +=
      section("Latest development turn") +
      '<div class="panel flow"><div class="meta">' +
      esc(date(p.iterationAt)) +
      '</div><p class="plain">' +
      esc(p.iterationSummary) +
      "</p>" +
      "</div>";
  if (!cc && p.papers.length)
    h +=
      section("Articles") +
      '<div class="panel flow">' +
      p.papers
        .map(
          (a) =>
            '<h3><a href="' +
            href(p.group, p.id, "articles") +
            '">' +
            esc(a.title) +
            "</a></h3>",
        )
        .join("") +
      "</div>";
  return h;
}
function qkey(p, q) {
  return [p.group, p.id, q.id, q.revision].join("/");
}
function question(p, q) {
  const k = qkey(p, q),
    item = pending.get(k),
    showAnswers = !!(q.choices?.length || item || location.hash.endsWith("/" + encodeURIComponent(q.id))),
    ticket = item?.packet?.ticket,
    receipt = data.delivery?.[ticket],
    delivery = receipt?.status || item?.status,
    desc = {
      prepared: "Encrypted reply prepared. Finish submission on GitHub.",
      queued: "Queued for the Mac Studio.",
      written: "Recorded in the project ledger.",
      archived: "Archived by the controller.",
      already_written: "Already recorded in the project ledger.",
      conflict:
        "The question changed. Reopen the current question before replying.",
    };
  return (
    '<article class="panel question flow" data-group="' +
    esc(p.group) +
    '" data-project="' +
    esc(p.id) +
    '" data-ref="' +
    esc(q.id) +
    '"><div class="question-head"><a href="' +
    href(p.group, p.id, "questions", q.id) +
    '">' +
    esc(p.name) +
    '</a><span class="ref">' +
    esc(q.id) +
    '</span></div>' + DecisionControls.questionText(q) +
    DownloadHandoff.panel(q) +
    DecisionControls.toggles(showAnswers) +
    '<form class="answer-form flow"' + (showAnswers ? '' : ' hidden') + '>' +
    DecisionControls.answerFields(q, item?.packet?.answer || "") +
    '<div class="actions"><button class="primary" type="submit">Send answer</button><span class="meta">Uses the project’s current question reference.</span></div><div class="reply-status state" role="status">' +
    esc(desc[delivery] || "") +
    '</div><div class="relay-actions"></div></form></article>'
  );
}
function deliveries() {
  const combined = {...data.delivery};
  for (const item of pending.values()) {
    if (acceptedAnswers.has(item.status) && !combined[item.packet.ticket])
      combined[item.packet.ticket]={...item.packet,status:item.status,updatedAt:item.updatedAt};
  }
  const items = Object.values(combined).sort((a, b) =>
    String(b.updatedAt).localeCompare(String(a.updatedAt)),
  );
  if (!items.length) return "";
  const labels = {
    written: "Recorded in ledger",
    already_written: "Already in ledger",
    archived: "Archived by AIW",
    conflict: "Needs review",
    queued: "Queued for Studio",
  };
  return (
    '<details class="panel"><summary>Response receipts (' +
    items.length +
    ')</summary><ul class="receipt-list">' +
    items
      .map(
        (r) =>
          "<li><strong>" +
          esc(
            records().find((p) => p.id === r.project && p.group === r.group)
              ?.name || r.project,
          ) +
          "</strong> · " +
          esc(r.id) +
          " · " +
          esc(labels[r.status] || r.status) +
          '<small class="source"> · ' +
          esc(time(r.updatedAt)) +
          "</small></li>",
      )
      .join("") +
    "</ul></details>"
  );
}
function inbox() {
  let h = heading(
    "Workspace",
    "Decision inbox",
    "Review open questions and return decisions to the owning projects.",
  );
  if (!data) return h + lockline();
  h +=
    deliveries() + DownloadHandoff.history() +
    '<p><a href="#reviewers">Review manuscripts, models, and returned suggestions</a></p>'+
    '<div class="filters"><label>Portfolio<select id="fg"><option value="">Both portfolios</option>' +
    ["climatecheck", "academic"]
      .map(
        (g) =>
          '<option value="' +
          g +
          '" ' +
          (filterGroup === g ? "selected" : "") +
          ">" +
          titles[g] +
          "</option>",
      )
      .join("") +
    '</select></label><label>Project<select id="fp"><option value="">All projects</option>' +
    records()
      .filter((p) => !filterGroup || p.group === filterGroup)
      .map(
        (p) =>
          '<option value="' +
          esc(p.group + "/" + p.id) +
          '" ' +
          (filterProject === p.group + "/" + p.id ? "selected" : "") +
          ">" +
          esc(p.name) +
          "</option>",
      )
      .join("") +
    '</select></label><label>Search questions<input id="fq" type="search" value="' +
    esc(filterText) +
    '" placeholder="Find a question or reference"></label></div><div id="answers"></div>';
  return h;
}
function inboxRows() {
  const el = $("#answers");
  if (!el) return;
  const qq = allQuestions().filter(
    ({ p, q }) =>
      (!filterGroup || p.group === filterGroup) &&
      (!filterProject || p.group + "/" + p.id === filterProject) &&
      (q.text + " " + q.id + " " + p.name)
        .toLowerCase()
        .includes(filterText.toLowerCase()),
  );
  el.innerHTML =
    '<p class="meta" style="margin:12px 0">' +
    qq.length +
    " matching questions</p>" +
    qq.map(({ p, q }) => question(p, q)).join("") +
    (!qq.length ? '<p class="empty">No matching questions.</p>' : "");
}
function wireModelAnnotations(group,id,tab,ref) {
  if (group === "climatecheck" && /^scope-\d+$/.test(ref || "")) {
    const target = document.getElementById(ref);
    if (target) {
      target.closest("details").open = true;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"center"});
    }
  }
  let docId, page, title, edition, scope=main;
  if(group==="climatecheck" && id){
    const model=rows("climatecheck").find(row=>row.id===id);
    if(!model)return;
    const section=climateGuest?(tab==="validation"?"validation":"guide"):tab;
    if(!["guide","validation"].includes(section))return;
    docId="model/"+id;page="climatecheck/"+id+"/"+section;title=model.name;
    edition=model.updatedAt;
  }else if(group==="products" && id){
    const product=data.productCatalog?.products?.find(row=>row.id===id);
    const version=product?.versions.find(row=>row.id===tab)||product?.versions[0];
    const productRoom=data.reviewDocuments?.some(row=>row.id==="product/"+id);
    const modelId=version?.modelId || (!productRoom && product?.developmentIds?.length===1?product.developmentIds[0]:null);
    if(!version)return;
    docId=modelId?"model/"+modelId:"product/"+id;
    page="products/"+id+"/"+version.id;title=product.name;edition=version.asOf;
  }else return;
  const doc=data.reviewDocuments?.find(row=>row.id===docId);
  const askQuestion=(anchor,draft)=>{
    const context={route:"#"+page};
    const passages=ObservatoryQuestions.scopeRows(ObservatoryQuestions.catalog(data,climateGuest),context);
    const exact=passages.filter(r=>r.label===anchor.section || r.subject===anchor.section);
    const matches=exact.length?exact:passages.filter(r=>anchor.quote && r.text.includes(anchor.quote));
    if(matches.length){
      if(matches.every(r=>r.subject===matches[0].subject))context.subject=matches[0].subject;
      if(matches.every(r=>r.label===matches[0].label))context.label=matches[0].label;
    }
    ObservatoryQuestions.askWorkspace(data,climateGuest,location.hash,context,draft);
  };
  ModelAnnotations.bind({main:scope,doc,askQuestion,route:page,title,edition:(edition||data.generatedAt).slice(0,100),pick:ref==="discuss",owner:!climateGuest});
}
function route() {
  IterationTimeline.unmount();
  window.ComputeUsage?.unmount?.();
  window.AIMaintenance?.unmount?.();
  ModelAnnotations.clear();
  closeBriefPreview();
  clearMethodsPreview();
  clearCVPreview();
  let parts;
  try {
    parts = location.hash.slice(1).split("/").map(decodeURIComponent);
  } catch {
    parts = [];
  }
  let [g, id, tab, ref] = parts;
  if (g==="climatecheck" && id && !tab) tab="guide";
  window.ModelStudy?.navigate(!!data);
  const nav=document.querySelector('aside nav');
  nav.hidden=!data;
  $("#ask-workspace").hidden=!data;
  $("#preview-views").hidden=!data||climateGuest;
  if(!data)ObservatoryQuestions.close();
  $("#mobile-menu").hidden=!data;
  $("#lock").hidden=$("#refresh").hidden=!data;
  if(climateGuest){
    const brand=document.querySelector(".brand");
    if(!brand.classList.contains("climate-brand")){
      brand.classList.add("climate-brand");
      brand.innerHTML='<span class="climate-wordmark"><img src="./climatecheck-review-logo.svg" alt="ClimateCheck" width="240" height="30"><sup>™</sup></span><span class="brand-sub">observatory</span>';
      brand.href="#climatecheck";
    }
    nav.innerHTML='<div class="nav-title">Workspace</div><a data-nav="climatecheck" href="#climatecheck">'+icon("climatecheck")+'Models</a><a data-nav="products" href="#products">'+icon("products")+'Product library</a><a data-nav="methods" href="#methods">'+icon("methods")+'Methods document</a>';
    document.querySelector(".rail-end").hidden=true;
    document.querySelector("#unlock-form p").textContent="Use the ClimateCheck access key supplied with your invitation.";
    document.querySelector(".breadcrumb").firstChild.textContent="ClimateCheck ";
    document.querySelector("footer span").textContent="ClimateCheck Observatory";
  }
  if(!data){
    const title=climateGuest?"ClimateCheck Observatory":"AIW Observatory";
    document.title=title;$("#crumb").textContent=title;$("#access").textContent="Locked";$("#asof").textContent="";
    main.innerHTML='<section class="workspace-gate"><h1>'+esc(title)+'</h1><button type="button" class="primary" data-unlock>Unlock workspace</button></section>';return;
  }
  if(climateGuest){
    g=guestRoute(g,id,tab);bindQuestionContexts(g,id,tab);wireModelAnnotations(g,id,tab,ref);$("#crumb").textContent=g==="climatecheck"?"Models":titles[g];
    window.ReviewerGuide?.workspace(nav,g==="climatecheck"&&!id?main.querySelector(".heading"):null);
    document.title=$("#crumb").textContent+" · ClimateCheck Observatory";$("#access").textContent="ClimateCheck access";
    $("#asof").textContent=time(data.generatedAt);nav.querySelector('[data-nav="'+g+'"]')?.classList.add("active");return;
  }
  if (!Object.hasOwn(titles, g)) g = "overview";
  const p = records().find((x) => x.group === g && x.id === id);
  main.innerHTML =
    g === "deliveries" || g === "watchlist" ? '<div id="owner-board" class="delivery-ui"></div>'
    : g === "project-intake" ? ProjectDevelopment.intake()
    : g === "shared-research" ? ProjectDevelopment.knowledge(data)
    : g === "article-workflow" ? ProjectDevelopment.workflow(data,id,"academic")
    : g === "model-workflow" ? ProjectDevelopment.workflow(data,id)
    : g === "token-requests" ? '<section id="token-requests"></section>'
    : g === "restart" ? '<section id="restart-controls"></section>'
    : g === "compute" ? '<section id="compute-usage"></section>'
    : g === "maintenance" ? AIMaintenance.panel()
    : g === "reading" ? heading("Workspace","Reading inbox","Papers from the past ten years are ranked by topic, recency, and citations per year. A new search starts when fewer than five papers remain unread. Citation counts vary by index.")+'<section class="panel" id="reading-inbox"></section>'
    : g === "tasks" ? TaskInbox.render({projects: records(), questions, reviewDocuments: data.reviewDocuments, reviewActivity: data.reviewActivity, board: data.deliveryBoard, systems: data.systems, group: id, href})
    : g === "previews" ? AudiencePreviews.panel(data)
    : g === "cv" ? cvPage() : g === "reviewers" ? heading("Workspace","External review","Choose a working document to prepare a reviewer copy or decide on returned suggestions.")+(data?inviteExamples()+ReviewerOwner.directory(data.reviewDocuments||[],data.reviewActivity||{},records(),data.discussionChecks):lockline())
    : g === "products" ? productsPage(id,tab) : g === "methods" ? (data ? methodsPage() : heading("ClimateCheck","Methods document","")+lockline()) : g === "usage"
      ? usagePage()+'<section id="subscription-throttle"></section>'
      : g === "reviews"
        ? reviewsPage()
        : g === "overview"
          ? overview()
          : g === "inbox"
            ? inbox()
            : p
              ? projectView(p, tab, ref)
              : groupView(g, tab);
  if(p && g==="climatecheck" && ["progress","guide","explainability","validation","workflow","timing","review",undefined].includes(tab))ReadingInbox.place(main,p,tab||"guide");
  $("#crumb").textContent = p ? p.name : titles[g];
  document.title = (p ? p.name : titles[g]) + " · AIW Observatory";
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const on = a.dataset.nav === g;
    a.classList.toggle("active", on);
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  $("#access").innerHTML =
    icon(secret ? "check" : "lock") +
    (secret ? "Unlocked" : "Private workspace");
  $("#lock").hidden = !secret;
  $("#refresh").hidden = !secret;
  $("#asof").textContent = data
    ? "Snapshot · " + time(data.generatedAt)
    : "Private research workspace";
  refreshInboxCounts();
  if (data?.warnings?.length)
    main.insertAdjacentHTML(
      "afterbegin",
      '<p class="warnings">' + data.warnings.map(esc).join(" ") + "</p>",
    );
  if ($("#jump"))
    $("#jump").onchange = (e) => (location.hash = href(g, e.target.value, tab));
  if ($("#fg")) {
    $("#fg").onchange = (e) => {
      filterGroup = e.target.value;
      filterProject = "";
      route();
    };
    $("#fp").onchange = (e) => {
      filterProject = e.target.value;
      inboxRows();
    };
    $("#fq").oninput = (e) => {
      filterText = e.target.value;
      inboxRows();
    };
    inboxRows();
  }
  if(g==="project-intake")ProjectDevelopment.bindIntake(data,id,tab,ObservatoryOwnerCommand);
  if(g==="shared-research")ProjectDevelopment.bindKnowledge(data,ObservatoryOwnerCommand);
  if(document.querySelector("#wf-form"))ProjectDevelopment.bindWorkflow(data,ObservatoryOwnerCommand);
  wireModelDirectory();
  if(g==="usage"){
    const panel=$("#subscription-throttle");
    SubscriptionThrottle.mount(panel,async packet=>{
      let reading;
      try{
        reading=await ObservatoryOwnerCommand(packet);
        return reading;
      }finally{
        if(panel?.isConnected){
          panel.routing=reading;
          panel.dispatchEvent(new Event("routingchange"));
        }
      }
    });
  }
  if(g==="reading")ReadingInbox.mount($("#reading-inbox"),data.readingInbox||{},id,ObservatoryOwnerCommand,refreshInboxCounts);
  if(data&&!climateGuest&&window.DeliveryBoard){
    DeliveryBoard.badge(data.deliveryBoard);
    if(g==="deliveries"||g==="watchlist")DeliveryBoard.mount($("#owner-board"),data,g,id,ObservatoryOwnerCommand);
  }
  if(g==="token-requests")TokenRequests.mount($("#token-requests"),ObservatoryOwnerCommand);
  if(g==="restart")RestartControls.mount($("#restart-controls"),ObservatoryOwnerCommand);
  if(g==="compute")ComputeUsage.mount($("#compute-usage"));
  if(g==="maintenance")AIMaintenance.bind(ObservatoryOwnerCommand,data.combinedReviewPrompt);
  if(g==="previews")AudiencePreviews.bind(data);
  if(g==="cv")wireCV();
  for(const b of main.querySelectorAll("[data-climate-invite]"))b.onclick=async()=>{
    if(!data.climateAccess)return announce("Refresh the Observatory to load its ClimateCheck invitation.");
    const url=new URL("https://maxstiefel.github.io/aiw/");url.search="?access=climatecheck";url.hash="key="+data.climateAccess;
    try{await navigator.clipboard.writeText(url.href);announce("ClimateCheck access link copied.");}
    catch{window.prompt("Copy the ClimateCheck access link",url.href);}
  };
  if(g==="products")wireProducts(id);
  ReviewerOwner.bind({docs:data?.reviewDocuments||[],key:secret,crypt,decrypt});
  if(p && tab==="messages")ProjectMessages.bind(p);
  if(g==="overview")IterationTimeline.mount($("#iteration-timeline"),data.iterationTimeline,data.projects);
  if(g==="reviewers" && data)ReviewerOwner.refreshDirectory();
  if(g==="methods" && data)wireMethods();
  wireResearchViews();
  bindQuestionContexts(g,id,tab);
  wireModelAnnotations(g,id,tab,ref);
  if (ref) {
    Array.from(main.querySelectorAll("[data-ref]"))
      .find((e) => e.dataset.ref === ref)
      ?.scrollIntoView({ block: "center" });
  }
}
async function crypt(key, payload, purpose) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    cipher = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: enc.encode("aiw:" + purpose + ":v1"),
      },
      key,
      enc.encode(JSON.stringify(payload)),
    );
  return { v: 1, iv: b64(iv), data: b64(cipher) };
}
async function decrypt(key, box, purpose) {
  if (box.v !== 1) throw Error("Unsupported snapshot version");
  const raw = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: un64(box.iv),
      additionalData: enc.encode("aiw:" + purpose + ":v1"),
    },
    key,
    un64(box.data),
  );
  return JSON.parse(dec.decode(raw));
}
const draftKey = "aiw-observatory-v1-drafts";
let draftVersion = 0;
async function persist() {
  if (!secret) return;
  const version = ++draftVersion;
  const saved = await crypt(secret, [...pending], "drafts");
  if (version !== draftVersion) return;
  try {
    localStorage.setItem(draftKey, JSON.stringify(saved));
  } catch {
    announce("This browser could not save the encrypted reply draft.");
  }
}
async function refreshAnswerReceipts(snapshot) {
  const key = secret;
  try {
    const {delivery}=await ObservatoryOwnerCommand({action:"answer.receipts"});
    if (secret!==key || data!==snapshot) return false;
    const openRevisions=()=>allQuestions().map(({p,q})=>qkey(p,q)).join("\n");
    const previous=openRevisions();
    Object.assign(snapshot.delivery ||= {},delivery);
    return previous!==openRevisions();
  } catch { return false; }
}
async function unlock(s) {
  s = s.trim();
  if (!/^[A-Za-z0-9_-]{43}$/.test(s))
    throw Error("Choose the 32-byte dashboard access key.");
  const key = await crypto.subtle.importKey("raw", un64(s), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  const snapshot = await readSnapshot(key);
  tabKey(s);
  secret = key;
  data = snapshot;
  pending = new Map();
  try {
    const stored = localStorage.getItem(draftKey);
    if (stored)
      pending = new Map(await decrypt(key, JSON.parse(stored), "drafts"));
  } catch {}
  $("#unlock").close();
  $("#unlock-form").reset();
  route();
  if (!climateGuest) void refreshAnswerReceipts(snapshot).then(changed=>{
    if (!changed || data!==snapshot) return;
    refreshInboxCounts();
    if (["","#overview","#inbox","#academic","#climatecheck"].includes(location.hash) || location.hash.split("/")[0]==="#tasks" || location.hash.includes("/questions")) route();
  });
}
async function decryptSnapshot(key, box) {
  if (box?.v === 1) return decrypt(key, box, "snapshot");
  if (box?.v !== 2 || Object.keys(box).sort().join(",") !== "chunks,manifest,v" ||
      !box.chunks || typeof box.chunks !== "object" || Array.isArray(box.chunks)) {
    throw Error("Unrecognized snapshot envelope.");
  }
  function decodeUrl(s) {
    if (typeof s !== "string" || !/^[A-Za-z0-9_-]+$/.test(s)) throw Error("Invalid ciphertext encoding.");
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s, { alphabet: "base64url" });
    const binary = atob(s.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = new Uint8Array(binary.length);
    for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  async function openPart(part, aad) {
    if (!part || typeof part !== "object" || Object.keys(part).sort().join(",") !== "data,iv") {
      throw Error("Invalid encrypted snapshot component.");
    }
    const iv = decodeUrl(part.iv), ciphertext = decodeUrl(part.data);
    if (iv.length !== 12 || ciphertext.length < 16) throw Error("Invalid snapshot component length.");
    return crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: enc.encode(aad) }, key, ciphertext);
  }
  function standardBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes.toBase64) return bytes.toBase64();
    const pieces = [];
    // Full groups are multiples of three. Only the last piece can have padding.
    for (let i=0; i<bytes.length; i+=24576) {
      pieces.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
    }
    return pieces.join("");
  }
  const plaintext = await openPart(box.manifest, "aiw:snapshot:v2:manifest");
  const inflated = new Blob([plaintext]).stream().pipeThrough(new DecompressionStream("gzip"));
  const snapshot = await new Response(inflated).json();
  const opened = new Map();
  const referenced = new Set();
  async function restore(record, field, defer = false) {
    const ref = record[field];
    if (!ref || typeof ref !== "object" || !Object.hasOwn(ref, "$aiwChunk")) return;
    const id = ref.$aiwChunk;
    if (Object.keys(ref).length !== 1 || typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id) ||
        !Object.hasOwn(box.chunks, id)) throw Error("A required snapshot chunk is unavailable.");
    referenced.add(id);
    if (defer) {
      const part = box.chunks[id];
      record[field] = () => openPart(part, "aiw:snapshot:v2:chunk:" + id);
      return;
    }
    if (!opened.has(id)) {
      // Both the reference and the ciphertext's AAD authenticate this opaque ID.
      const raw = await openPart(box.chunks[id], "aiw:snapshot:v2:chunk:" + id);
      opened.set(id, standardBase64(raw));
    }
    record[field] = opened.get(id);
  }
  for (const model of snapshot.projects || []) await restore(model, "validationPdf", true);
  for (const product of snapshot.productCatalog?.products || []) {
    for (const version of product.versions || []) {
      await restore(version, "pdf", true);
      await restore(version, "briefWord", true);
    }
  }
  if(snapshot.cv)await restore(snapshot.cv,"pdf");
  if(snapshot.methods)await restore(snapshot.methods,"previewPdf");
  for (const doc of snapshot.reviewDocuments || []) {
    await restore(doc, "content");
    await restore(doc, "sources");
  }
  if (referenced.size !== Object.keys(box.chunks).length) throw Error("Unexpected snapshot content.");
  box = null;
  opened.clear();
  return snapshot;
}
async function ObservatoryOwnerCommand(packet) {
  const key=secret;
  if (!key || climateGuest) throw Error("Open your owner workspace to use this action.");
  const nonce=crypto.randomUUID();
  const box=await crypt(key,{...packet,nonce,issued:Math.floor(Date.now()/1000)},"owner-action");
  async function send(origin) {
    const response=await fetch(origin+"/v1/owner-actions",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(box),credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(packet.action==="throttle.start"?90000:20000)});
    if (!response.ok) throw Error("The Observatory receiver is offline. Please retry.");
    const reply=await decrypt(key,await response.json(),"owner-result");
    if (reply.nonce!==nonce) throw Error("The response could not be matched to this request.");
    return reply.result;
  }
  let result;
  if (location.origin==="http://127.0.0.1:48762") result=await send(location.origin);
  else {
    const link=data?.reviewDocuments?.find(d=>d.authorUrl)?.authorUrl;
    if (!link) throw Error("Refresh the owner workspace to connect to the receiver.");
    result=await ReviewGateway(new URLSearchParams(new URL(link).hash.slice(1)))(send);
  }
  if (result.error) throw Object.assign(Error(result.error),{ownerResponse:true});
  return result;
}
async function readSnapshot(key) {
  if (typeof DecompressionStream === "undefined") {
    throw Error("This browser cannot open the compressed report. On iPhone, use iOS 16.4 or later.");
  }
  // Revalidate the encrypted public file. An unchanged report can use the HTTP
  // cache on a phone; plaintext and access keys stay out of the cache.
  const res = await fetch(climateGuest?"./climatecheck.json":"./snapshot.json", { cache: "no-cache" });
  if (!res.ok) throw Error("The encrypted snapshot is unavailable.");
  const box = await res.json();
  let snapshot;
  try {
    snapshot = await decryptSnapshot(key, box);
  } catch {
    throw Error("This key could not unlock the current snapshot.");
  }
  if ((snapshot.audience==="climatecheck")!==climateGuest)throw Error("This key is for a different workspace.");
  if (snapshot.version !== 1 || !Array.isArray(snapshot.projects))
    throw Error("Unsupported dashboard snapshot.");
  snapshot.projects=developmentModels(snapshot.projects,snapshot);
  return snapshot;
}
$("#refresh").onclick = async (e) => {
  const button = e.currentTarget;
  button.disabled = true;
  const key = secret;
  try {
    const latest = await readSnapshot(key);
    if (secret !== key) return;
    data = latest;
    if (!climateGuest) await refreshAnswerReceipts(latest);
    if (secret!==key) return;
    route();
    announce("Showing the snapshot from " + time(latest.generatedAt) + ".");
  } catch (error) {
    announce(error.message);
  } finally {
    button.disabled = false;
  }
};
main.addEventListener("input", (e) => {
  if (!e.target.matches(".answer-form textarea")) return;
  const card = e.target.closest(".question");
  const project = records().find(
    (p) => p.id === card.dataset.project && p.group === card.dataset.group,
  );
  const q = project && questions(project).find((q) => q.id === card.dataset.ref);
  if (!q) return;
  const k = qkey(project, q),
    answer = e.target.value;
  if (!answer.trim()) pending.delete(k);
  else {
    const old = pending.get(k);
    const ticket =
      old?.status === "draft" ? old.packet.ticket : crypto.randomUUID();
    pending.set(k, {
      status: "draft",
      packet: {
        ticket,
        group: project.group,
        project: project.id,
        id: q.id,
        revision: q.revision,
        answer,
      },
    });
  }
  void persist();
});
function showUnlock() {
  const d = $("#unlock");
  $("#unlock-error").textContent = "";
  if (!d.open) d.showModal();
}
main.addEventListener("click", (e) => {
  if (e.target.closest("[data-unlock]")) showUnlock();
});
$(".close").onclick = () => $("#unlock").close();
$("#unlock-form").onsubmit = async (e) => {
  e.preventDefault();
  const b = e.submitter || $("#unlock-form button[type=submit]");
  b.disabled = true;
  try {
    const f = $("#key-file").files[0];
    if (f && f.size > 150)
      throw Error("Choose your dashboard access.key file.");
    await unlock(f ? await f.text() : $("#key-text").value);
  } catch (err) {
    $("#unlock-error").textContent = err.message;
  } finally {
    b.disabled = false;
  }
};
$("#lock").onclick = () => {
  document.getElementById("private-discussion-dialog")?.close();
  tabKey(null);
  ReviewerOwner.bind({docs:[],key:null,crypt,decrypt});
  data = null;
  secret = null;
  pending.clear();
  route();
  announce("Workspace locked.");
};
function relayLink(box, actions, info) {
  const body = "AIW1." + b64(enc.encode(JSON.stringify(box))),
    url = new URL(
      "https://github.com/maxstiefel/maxstiefel.github.io/issues/new",
    );
  url.searchParams.set("title", "AIW encrypted response");
  const link = document.createElement("a");
  link.className = "button";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  if (body.length < 5600) {
    url.searchParams.set("body", body);
    link.textContent = "Submit encrypted reply on GitHub";
    info.textContent =
      "The local receiver is unavailable. Open GitHub, then choose Create to queue the encrypted reply.";
  } else {
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy encrypted reply";
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(body);
        announce("Encrypted reply copied.");
      } catch {
        const t = document.createElement("textarea");
        t.readOnly = true;
        t.value = body;
        actions.append(t);
        t.select();
      }
    };
    actions.append(copy);
    link.textContent = "Open GitHub submission";
    info.textContent =
      "Copy the encrypted reply into the issue body, then choose Create.";
  }
  link.href = url;
  actions.append(link);
}
main.addEventListener("submit", async (e) => {
  if (!e.target.matches(".answer-form")) return;
  e.preventDefault();
  const form = e.target,
    el = form.closest(".question"),
    p = records().find(
      (x) => x.group === el.dataset.group && x.id === el.dataset.project,
    ),
    q = p && questions(p).find((x) => x.id === el.dataset.ref),
    answer = $("textarea", form).value.trim(),
    info = $(".reply-status", form),
    actions = $(".relay-actions", form),
    b = $("button[type=submit]", form);
  if (!q || !answer || b.disabled) return;
  const ownerKey = secret;
  if (/^### /m.test(answer) || answer.includes("<!-- MAX_MESSAGE_")) {
    info.textContent =
      "Use plain paragraphs. The project ledger reserves third-level headings and message markers.";
    return;
  }
  const k = qkey(p, q),
    prev = pending.get(k),
    packet =
      prev?.packet.answer === answer
        ? prev.packet
        : {
            ticket: crypto.randomUUID(),
            group: p.group,
            project: p.id,
            id: q.id,
            revision: q.revision,
            answer,
          };
  b.disabled = true;
  actions.replaceChildren();
  try {
    const box = await crypt(secret, packet, "answer");
    pending.set(k, { packet, status: "prepared" });
    await persist();
    info.textContent = "Sending your answer…";
    let result;
    try {
      result=await ObservatoryOwnerCommand({...packet,action:"answer.submit"});
    } catch(error) {
      if(error.ownerResponse)info.textContent=error.message;
      else relayLink(box, actions, info);
      return;
    }
    if (!acceptedAnswers.has(result.status)) throw Error("Unconfirmed answer");
    if (secret!==ownerKey || !data || climateGuest) return;
    const updatedAt = new Date().toISOString();
    pending.set(k,{packet,status:result.status,updatedAt});
    data.delivery ||= {};
    data.delivery[packet.ticket]={group:p.group,project:p.id,id:q.id,revision:q.revision,status:result.status,updatedAt};
    await persist();
    route();
    announce(result.status==="queued"?"Answer queued for the Studio.":"Answer recorded in the project ledger.");
  } catch {
    info.textContent =
      "The reply could not be processed. Your answer is still in the form.";
  } finally {
    b.disabled = false;
  }
});
const mobileMenu = $("#mobile-menu");
function mobileNavigation(open) {
  mobileMenu.setAttribute("aria-expanded", String(open));
  mobileMenu.textContent = open ? "Close menu" : "Menu";
}
mobileMenu.onclick = () => mobileNavigation(mobileMenu.getAttribute("aria-expanded") !== "true");
$("#portfolio-nav").addEventListener("click", event => {
  if (event.target.closest("a")) mobileNavigation(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && mobileMenu.getAttribute("aria-expanded") === "true") {
    mobileNavigation(false);
    mobileMenu.focus();
  }
});
window.addEventListener("hashchange", () => {
  route();
  if (!location.hash.split("/")[3]) window.scrollTo(0, 0);
});
$("#ask-workspace").onclick=()=>{
  if(data)ObservatoryQuestions.askWorkspace(data,climateGuest,location.hash);
};
$("#preview-views").onclick=()=>{if(secret&&!climateGuest)location.hash="previews";};
const fragment = new URLSearchParams(location.hash.slice(1));
const startKey = fragment.get("key") || tabKey();
if (fragment.has("key"))
  history.replaceState(
    null,
    "",
    location.pathname + location.search + (climateGuest && /^(?:climatecheck|methods|products)(?:\/[\w%-]+){0,3}$/.test(fragment.get("view")||"") ? "#"+fragment.get("view") : href(climateGuest?"climatecheck":"overview")),
  );
route();
if (startKey) {
  $("#access").textContent = "Opening";
  main.innerHTML='<section class="workspace-gate panel" role="status"><h1>Opening the Observatory…</h1></section>';
  unlock(startKey).catch((err) => {
    route();
    showUnlock();
    $("#unlock-error").textContent = err.message;
  });
}
