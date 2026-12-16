"use strict";

window.AIMaintenance = (() => {
  let timer, generation = 0;

  function unmount() {
    generation++;
    clearTimeout(timer);
  }

  function panel() {
    return '<header class="page-head"><p class="eyebrow">Workspace</p><h1>AIW maintenance</h1>' +
      '<p>Review the papers and models, check subscription pacing, and repair workflow problems on the laptop and Studio.</p></header>' +
      '<section id="aiw-maintenance" class="panel"><h2>Combined progress and troubleshooting</h2>' +
      '<button class="primary" type="button" data-run>Run Fix AIW</button> ' +
      '<button type="button" data-refresh>Refresh status</button>' +
      '<details data-prompt><summary>View run prompt</summary><div data-prompt-content></div></details>' +
      '<p role="status" aria-live="polite"></p><div data-result></div></section>';
  }

  function element(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }

  function report(container, text) {
    const prose=document.createElement("section");
    prose.className="report-prose";
    prose.innerHTML=reviewText(text);
    const walker=document.createTreeWalker(prose,NodeFilter.SHOW_TEXT),nodes=[];
    while(walker.nextNode())nodes.push(walker.currentNode);
    for(const item of nodes){
      if(item.parentElement.closest("a, code"))continue;
      const pattern=/\[([^\]\n]{1,180})\]\((#(?:academic|climatecheck)\/[a-z0-9_-]+)\)/g;
      const links=[...item.data.matchAll(pattern)];
      if(!links.length)continue;
      const fragment=document.createDocumentFragment();
      let end=0;
      for(const match of links){
        const link=element("a",match[1]);link.href=match[2];
        fragment.append(item.data.slice(end,match.index),link);end=match.index+match[0].length;
      }
      fragment.append(item.data.slice(end));item.replaceWith(fragment);
    }
    container.append(prose);
  }

  function bind(command = window.ObservatoryOwnerCommand, snapshotPrompt = "") {
    unmount();
    const token = generation;
    const root = document.querySelector("#aiw-maintenance");
    if (!root) return;
    const run = root.querySelector("[data-run]"), refresh = root.querySelector("[data-refresh]");
    const status = root.querySelector("[role=status]"), body = root.querySelector("[data-result]");
    const current = () => token === generation && root.isConnected;
    const details = root.querySelector("[data-prompt]"), promptBody = root.querySelector("[data-prompt-content]");
    let loadedPrompt = false;
    function showPrompt(text, label) {
      const content = element("div", text);
      content.style.whiteSpace = "pre-wrap";
      promptBody.replaceChildren(element("p", label), content);
    }
    details.ontoggle = async () => {
      if (!details.open || loadedPrompt) return;
      if (snapshotPrompt) showPrompt(snapshotPrompt, "Latest workspace snapshot");
      else promptBody.textContent = "Loading the combined review prompt…";
      try {
        const result = await command({action: "maintenance.prompt"});
        if (!current()) return;
        if (result.error || !result.prompt) throw Error(result.error || "The prompt is unavailable.");
        showPrompt(result.prompt, "Current owner service prompt");
        loadedPrompt = true;
      } catch (err) {
        if (!current()) return;
        if (!snapshotPrompt) promptBody.textContent = err.message || "The owner service is unavailable.";
      }
    };
    let busy = false, starting = false, sequence = 0, retryTicket;
    function show(state) {
      const running = ["running", "starting"].includes(state.status);
      run.disabled = running;
      run.textContent = running ? "Fix AIW running…" : "Run Fix AIW";
      status.textContent = state.status === "idle" ? "No review has run yet." : state.phase || "Starting review…";
      const when = state.finishedAt || state.startedAt;
      body.replaceChildren();
      if (when) body.append(element("p", (state.finishedAt ? "Finished " : "Started ") + new Date(when).toLocaleString()));
      if (state.checks?.length) {
        const list = document.createElement("ul");
        for (const check of state.checks) list.append(element("li", check.name + (check.ok ? " completed." : " needs attention.")));
        body.append(element("h3", "Checks"), list);
      }
      if(state.recheckedAt)body.append(element("p","Recheck started "+new Date(state.recheckedAt).toLocaleString()));
      if(state.status==="queued")body.append(element("p","Run Fix AIW can check and repair both machines now. The written review will keep its place in the queue."));
      if (state.report) report(body, state.report);
      if (state.status === "queued" && state.retryAt) {
        body.append(element("p", "The owner service will retry the written review after " + new Date(state.retryAt * 1000).toLocaleTimeString() + "."));
      }
      if (state.followUps?.length) {
        const list = document.createElement("ul");
        for (const row of state.followUps) list.append(element("li", row.project + " · " + (row.state || "open") + " · " + row.status + " · " + row.incident + (row.verification ? ". " + row.verification : "")));
        body.append(element("h3", "Project follow-ups"), list);
      }
      for (const [name, rows] of [["Verified repairs", state.verifiedCleared], ["Open at verification", state.openIssues]]) {
        if (!rows?.length) continue;
        const list = document.createElement("ul");
        for (const row of rows) list.append(element("li", row));
        body.append(element("h3", name), list);
      }
      if ((running || state.status === "queued") && current()) timer = setTimeout(() => request(false), running ? 5000 : 60000);
    }
    async function request(start) {
      // A status poll must never swallow a click or overwrite a newer start.
      if (!current() || starting || (busy && !start)) return;
      const id = ++sequence;
      starting = start;
      clearTimeout(timer);
      busy = true;
      refresh.disabled = true;
      if (start) run.disabled = true;
      if (start) status.textContent = "Starting review…";
      try {
        if (start && !retryTicket) retryTicket = crypto.randomUUID();
        const response = await command({action: start ? "maintenance.start" : "maintenance.status",
                                        ...(start ? {ticket: retryTicket} : {})});
        if (!current() || id !== sequence) return;
        if (response.error) throw Error(response.error);
        retryTicket = null;
        show(response);
      } catch (err) {
        if (!current() || id !== sequence) return;
        status.textContent = err.message || "The owner service could not be reached. Refresh to check the latest run.";
        run.disabled = false;
      } finally {
        if (id === sequence) {
          starting = busy = false;
          if (current()) refresh.disabled = false;
        }
      }
    }
    run.onclick = () => request(true);
    refresh.onclick = () => request(false);
    request(false);
  }

  return {panel, bind, unmount};
})();
