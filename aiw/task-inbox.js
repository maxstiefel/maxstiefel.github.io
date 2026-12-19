"use strict";

window.TaskInbox = (() => {
  const portfolios = { climatecheck: "ClimateCheck", academic: "Academic" };
  const instructions = /(?:^|\n)\s*(?:\d+\.\s*)?(?:What to do|Task for Max|Paper|Decision|Unlocks|If deferred|Choices|Recommended(?: choice| option)?):/i;
  const manualRequest = /^(?:(?:can|could|would|will) you |please )?(?:please )?(?:name|nominate|identify who|designate|provide|supply|send|sign|verify|confirm who|upload|download|save|contact|obtain|attach|request access|open (?:https?:|the (?:portal|link|form))|in a web browser,? open)\b/i;
  const clean = value => String(value || "").replace(/\s+/g, " ").trim();

  function label(text, name) {
    // Studio requests may number each instruction and wrap long lines.
    const fields = String(text || "").split(/\n(?=\s*(?:(?:\d+\.\s*)+[A-Z]|(?:Task for Max|Paper|Decision|Unlocks|If deferred|Choices|Recommended(?: choice| option)?|What to do):|[-*] ))/i);
    const prefix = new RegExp("^\\s*(?:\\d+\\.\\s*)*" + name + ":\\s*", "i");
    const value = fields.find(field => prefix.test(field));
    return value ? clean(value.replace(prefix, "")) : "";
  }

  function paperFor(p, q) {
    const papers = p.papers || [];
    const named = label(q.text, "Paper").toLowerCase();
    if (named) {
      return papers.find(paper => [paper.id, paper.title].some(value => clean(value).toLowerCase() === named));
    }
    if (papers.length === 1) return papers[0];
    const mentioned = papers.filter(paper => [paper.source, paper.title].some(value => value && q.text.includes(value)));
    return mentioned.length === 1 ? mentioned[0] : undefined;
  }

  function isOwnerTask(q) {
    const action = label(q.text, "Task for Max");
    if (/^(?:please )?(?:choose|select|decide|pick|recommend|reply (?:with|yes|no))\b/i.test(action)) return false;
    return Boolean(q.downloadRequest || action || /(?:^|\n)\s*(?:\d+\.\s*)*(?:Request access from|Supply the signed|Upload your|Sign the|Contact the editor)\b/i.test(q.text));
  }

  function ledgerTask(project, q, href) {
    const action = label(q.text, "Task for Max");
    const decision = label(q.text, "Decision");
    const stem = clean(q.text.split(instructions, 1)[0]);
    const question = stem.match(/^.*?\?(?:\s|$)/)?.[0].trim();
    const directions = q.text.split(/\n\s*What to do:\s*\n/i)[1] || "";
    const steps = directions.split(/(?:^|\n)\s*(?:\d+\.\s*)+/).map(clean)
      .filter(step => manualRequest.test(step));
    const request = decision || question || stem || q.id;
    const title = action || (manualRequest.test(request) ? request : steps[0] || request);
    const manual = isOwnerTask(q);
    const paper = paperFor(project, q);
    return {
      key: JSON.stringify([project.group, project.id, q.id, q.revision]),
      group: project.group, project: project.id, name: project.name, paper: paper?.title,
      kind: manual ? "action" : "decision",
      label: q.downloadRequest ? "File request" : manual ? "Action for Max" : "Decision",
      optional: /\b(?:this (?:request |step )?is optional|optional (?:request|step))\b/i.test(clean(q.text)),
      title: title.charAt(0).toUpperCase() + title.slice(1),
      unlock: q.explanation?.unlock === "The question does not specify which work depends on this decision."
        ? "" : clean(q.explanation?.unlock || label(q.text, "Unlocks")),
      steps: steps.filter(step => step !== title),
      to: href(project.group, project.id, "questions", q.id),
      button: q.downloadRequest ? "Open file handoff" : manual ? "Open task and respond" : "Answer decision",
    };
  }

  // Max, 2026-12-18: every follow-up he has to remember belongs in this inbox. Deliverables items saved as
  // "Reminder only" are his own reminders, so they are listed here, soonest date first, until he marks them
  // delivered or archived.
  function reminders(board, projects, href) {
    const rows = Object.values(board?.items || {}).filter(r => r && r.status === "Reminder only" && r.id && r.title);
    rows.sort((a, b) => (!a.due) - (!b.due) || String(a.due).localeCompare(String(b.due)) || clean(a.title).localeCompare(clean(b.title)));
    return rows.map(r => {
      const p = projects.find(project => project.id === r.subject);
      return {
        key: "reminder/" + r.id, group: p?.group || "", project: r.subject || "", name: p?.name || "",
        kind: "reminder", label: "Reminder", title: clean(r.title), notes: clean(r.notes), due: r.due || "",
        to: href("deliveries", p ? r.subject : ""), button: "Open in Deliverables",
      };
    });
  }

  function collect({projects = [], questions, reviewDocuments = [], reviewActivity = {}, board, href}) {
    const items = new Map();
    const add = item => items.set(item.key, item);
    for (const project of projects) {
      for (const q of questions(project)) if (isOwnerTask(q)) add(ledgerTask(project, q, href));
    }
    for (const reminder of reminders(board, projects, href)) add(reminder);
    for (const doc of reviewDocuments) {
      const pending = reviewActivity[doc.id]?.pending;
      if (!Number.isSafeInteger(pending) || pending <= 0) continue;
      const p = projects.find(project => project.group === doc.group && project.id === doc.project);
      add({
        key: "review/" + doc.id, group: doc.group, project: doc.project, name: p?.name || doc.title,
        paper: doc.kind === "manuscript" ? doc.title : "", kind: "review", label: "Returned review",
        title: "Review " + pending + " returned " + (pending === 1 ? "suggestion" : "suggestions") + ".",
        document: doc.id, button: "Open returned feedback",
      });
    }
    return [...items.values()];
  }

  function render(options) {
    const items = collect(options);
    const group = Object.hasOwn(portfolios, options.group) ? options.group : "";
    const visible = items.filter(task => !group || task.group === group);
    const scoped = options.projects.filter(p => !group || p.group === group);
    const unread = scoped.filter(p => p.questionWarning);
    const cached = options.systems?.studioRead === false && scoped.some(p => p.group === "climatecheck");
    const tabs = [["", "Both AIWs"], ...Object.entries(portfolios)].map(([id, name]) =>
      '<a href="' + esc(options.href("tasks", id)) + '"' + (id === group ? ' class="active" aria-current="page"' : "") +
      '>' + esc(name) + ' <span>' + items.filter(task => !id || task.group === id).length + '</span></a>');
    const sections = [["action", "Actions for you"], ["reminder", "Your reminders"], ["review", "Returned feedback"]];
    const content = sections.map(([kind, name]) => {
      const tasks = visible.filter(task => task.kind === kind);
      if (!tasks.length) return "";
      return '<section class="task-group"><h2>' + name + '</h2><ul>' + tasks.map(task => {
        const control = task.document
          ? '<button type="button" data-returned-review="' + esc(task.document) + '">' + task.button + '</button>'
          : '<a class="button" href="' + esc(task.to) + '">' + task.button + '</a>';
        const where = [portfolios[task.group], task.name].filter(Boolean).join(" · ");
        return '<li class="panel"><div class="task-detail"><p class="meta">' + esc(task.kind === "reminder"
          ? [where || "Personal reminder", task.due ? "Due " + task.due : "No date set"].join(" · ")
          : portfolios[task.group] + ' · ' + task.name) +
          (task.optional ? ' · Optional' : '') + '</p>' + (task.paper ? '<p class="task-paper">' + esc(task.paper) + '</p>' : '') +
          '<h3>' + esc(task.title) + '</h3>' + (task.notes ? '<p>' + esc(task.notes) + '</p>' : '') + (task.unlock ? '<p class="task-unlock"><strong>What it unlocks</strong> ' + esc(task.unlock) + '</p>' : '') +
          (task.steps?.length ? '<details><summary>Project instructions</summary><ol>' + task.steps.map(step => '<li>' + esc(step) + '</li>').join("") + '</ol>' +
            (task.label === "File request" ? '<p>Use the file handoff to share the path where you saved the download.</p>' : '') + '</details>' : '') +
          '</div>' + control + '</li>';
      }).join("") + '</ul></section>';
    }).join("");
    return heading("Workspace", "Task inbox", "Open requests for you, your reminders, and reviewer feedback that needs your attention.") +
      '<div class="task-inbox"><nav class="tabs" aria-label="Filter tasks by portfolio">' + tabs.join("") + '</nav>' +
      (cached ? '<p class="warnings">ClimateCheck tasks are from the last available Studio records.</p>' : "") +
      (unread.length ? '<p class="warnings">Task records were unavailable for ' + unread.map(p => esc(p.name)).join(", ") +
        ' at the last refresh.</p>' : "") +
      (content || '<p class="empty">' + (unread.length || cached || !scoped.length ? "No open tasks in the available records." :
        "Across " + scoped.length + (scoped.length === 1 ? " project" : " projects") +
        ", there are no personal tasks, reminders or returned review suggestions awaiting you.") + '</p>') + '</div>';
  }

  return {collect, render, isOwnerTask};
})();
