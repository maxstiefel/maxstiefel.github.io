"use strict";
const ProjectDevelopment = (() => {
  const labels = {awaiting_confirmation:"Awaiting your confirmation", confirmed:"Confirmed for setup",
    awaiting_native_enrollment:"Awaiting native enrollment", delivered:"Delivered to the project",
    waiting:"Waiting to retry", queued:"Queued", blocked:"Requires investigation", complete:"Verified complete",
    in_progress:"In progress", not_applicable:"Not applicable", artifact:"Evidence available",
    unverified:"Evidence unavailable", open:"No completion recorded"};
  const label = value => labels[value] || String(value || "").replaceAll("_"," ");
  function searchRecord(row) {
    if(!row)return "";
    const entries=Array.isArray(row.searchSteps)?row.searchSteps:[];
    const phases={discovery:"Initial search",challenge:"Search for counterevidence",synthesis:"Synthesis",reconciliation:"Independent check"};
    const state={verified:"Both research passes verified",historical:"Earlier report found · automated search unconfirmed",
      preparation:"Inputs still need verification",queued:"Awaiting an eligible search turn",
      dispatched:"Search dispatched",interrupted:"Search interrupted",inspect:"Review required before another search",
      retry:"Search verification incomplete",reconciliation:"Initial search verified · independent check pending",
      unverified:"Report and search receipts need reconciliation"}[row.researchPhase] ||
      (row.automated&&entries.length===3?"All three research passes verified":"");
    if(!state&&!entries.length)return "";
    return '<section class="search-record"><h3>Research evidence</h3><p>'+esc(state)+'</p>'+
      (entries.length?'<ol>'+entries.map(r=>'<li><strong>'+esc(phases[r.phase]||"Research")+
      '</strong><span>'+esc(r.queries)+' searches · '+(r.cited!=null?esc(r.cited)+' documents cited':esc(r.opened)+' pages opened')+
      '</span><small>'+esc(r.effort)+' effort</small></li>').join("")+'</ol>'+
      '<small>Native subscription search. Counts are distinct within a pass. The same page may appear in several passes. These checks confirm execution. Scientific conclusions still need evaluation.</small>':'')+'</section>';
  }
  function setupModels(data) {
    const scopes = Object.values(data?.modelDevelopmentWorkflow?.models || {});
    return scopes.filter(m => ["Confirmed intake", "Existing model"].includes(m.enrollment)
      && !data.projects.some(p => p.group==="climatecheck" && p.id===m.id));
  }
  function stepLabel(row) {
    if (row?.status==="not_applicable") return "Not applicable";
    if ((row?.conditional && row?.status!=="complete") || row?.disposition==="conditional") return "Conditional";
    // An event-only step waits for its event. An older audit that recorded it as pending or partial does not make it routine.
    // Author waits, blocks, resumed turns, and evidence to check keep their own labels.
    if (row?.event && row?.status!=="complete" && ["pending","partial"].includes(row?.disposition)) return "Conditional";
    if (row?.disposition==="pending") return "Pending";
    if (row?.disposition==="waiting_author") return "Awaiting author";
    if (row?.disposition==="partial") return "Partial";
    if (row?.status==="blocked") return "Blocked";
    return label(row?.status || "open");
  }
  const definitions = {
    "Verified complete":"The specific guide check has supported evidence. This does not approve a release or establish that an automated research call ran.",
    "Evidence available":"A relevant file exists. Verify its scope, version, and contents against this step’s completion check.",
    "In progress":"Work has started. The remaining tests or deliverables are still open.",
    "Partial":"The paper has completed part of the check. Review the remaining requirements below.",
    "Pending":"The paper has not recorded completion. Check prerequisites before starting.",
    "Queued":"The request is registered and awaits an eligible worker.",
    "Awaiting author":"An author decision or authorization is required. Independent work can continue.",
    "Blocked":"The project identified a specific dependency. Resolve it and repeat the affected check.",
    "Conditional":"Only needed when the named event occurs. Excluded from routine development.",
    "Not applicable":"The check does not apply to this project or edition.",
    "Evidence unavailable":"A file or scoped assessment could not be verified. Reconcile existing work first.",
    "No completion recorded":"No assessment is on record for this step."
  };
  const legend=()=>'<details class="panel workflow-audit"><summary>What do these statuses mean?</summary><dl>'+Object.entries(definitions).map(([name,meaning])=>'<dt><strong>'+esc(name)+'</strong></dt><dd>'+esc(meaning)+'</dd>').join("")+'</dl><p>Owner-selected repeat passes remain available. Automatic audits skip manual session setup, external delivery, and event-only work.</p></details>';
  function workflow(data, id, group="climatecheck") {
    const paper = group==="academic";
    const report = (paper ? data.articleWorkflow : data.modelDevelopmentWorkflow) || {};
    const rows = paper ? Object.values(report.papers || {}) :
      Object.values(report.models || {}).filter(m=>["Confirmed intake","Existing model"].includes(m.enrollment));
    const current = rows.find(m=>m.id===id) || rows[0];
    const name = paper ? "Article workflow" : "Modeling workflow";
    const head = heading(paper?"Academic":"ClimateCheck",name,
      "Select any steps to revisit. The AIW will compare the new work with the current edition and keep the earlier evidence.");
    if (!current || !report.stages?.length) return head+'<p class="empty">The workflow inventory is unavailable. Refresh the Observatory to check again.</p>';
    const subject = group+"/"+current.id;
    const counts = current.coverage?.counts || {};
    const completed = counts.complete || 0;
    const excluded = (counts.not_applicable || 0)+(counts.conditional || 0);
    const applicable = report.stages.length-excluded;
    const options = rows.map(r=>'<option value="'+esc(r.id)+'" '+(r===current?'selected':'')+'>'+esc(r.name)+'</option>').join("");
    const title = paper ? "Paper" : "Model";
    const link = paper ? "#article-workflow/" : "#model-workflow/";
    const rollup = rows.map(r=>{
      const c = r.coverage?.counts || {};
      const ready = c.complete || 0;
      const other = (c.not_applicable||0)+(c.conditional||0);
      return '<tr><td><a href="'+link+encodeURIComponent(r.id)+'">'+esc(r.name)+'</a></td><td>'+ready+'</td><td>'+
        (report.stages.length-ready-other)+'</td><td>'+other+'</td></tr>';
    }).join("");
    const summary = '<details class="panel workflow-audit"><summary>Compare all '+rows.length+(paper?' papers':' models')+'</summary>'+
      '<div><table><thead><tr><th>'+title+'</th><th>Verified</th><th>Open</th><th>Conditional or inapplicable</th></tr></thead><tbody>'+
      rollup+'</tbody></table></div></details>';
    const steps = report.stages.map(step=>{
      const row = current.steps[step.id] || {};
      const text = stepLabel(row);
      const isOpen = !["complete","not_applicable"].includes(row.status) && !row.event && !row.conditional && row.disposition!=="conditional";
      const name = step.id+". "+(paper && step.id==="4a.2"?"Run research and verify the returned report":step.name);
      return '<div class="wf-step" data-open="'+isOpen+'"><label><input type="checkbox" name="step" value="'+esc(step.id)+
        '" aria-label="Select '+esc(name)+'"></label><details><summary><strong>'+esc(name)+'</strong><span data-state="'+
        esc(row.status || 'open')+'">'+esc(text)+'</span></summary><div>'+
        '<p>'+esc(definitions[text]||text)+'</p>'+
        (row.event?'<p><strong>When needed</strong> · '+esc(row.event)+'</p>':'')+
        ((paper?['4a.2','4g.2','4h.2']:['4a','5','6a']).includes(step.id)&&step.id!==(paper?'4a.2':'4a')?searchRecord(row):'')+
        (step.check?'<h4>Completion check</h4><p>'+esc(step.check)+'</p>':'')+
        (row.note?'<h4>Current assessment</h4><p>'+esc(row.note)+'</p>':'')+
        '<button type="button" data-again="'+esc(step.id)+'">New pass on this step</button></div></details></div>';
    }).join("");
    const history = (data.workflowPasses||[]).filter(r=>r.subject===subject);
    const scope = (paper ? current.project : current.tracker) || "";
    const approval = !paper && typeof approvalPanel==="function" ?
      approvalPanel(data.projects?.find(r=>r.group==="climatecheck" && r.id===current.id)) : "";
    return head+'<div class="wf" data-subject="'+esc(subject)+'"><div class="panel wf-summary">'+
      '<label>'+title+'<select id="workflow-select">'+options+'</select></label><h2>'+esc(current.name)+'</h2>'+
      '<div class="wf-metrics"><b>'+completed+' of '+applicable+' verified</b><span>'+(applicable-completed)+' open</span><span>'+excluded+' conditional or inapplicable</span></div>'+
      '<progress value="'+completed+'" max="'+Math.max(1,applicable)+'"></progress>'+
      '<small>'+esc(scope)+' · '+esc(time(report.checkedAt))+'</small>'+
      (report.stale?'<p class="warnings">Showing the last saved inventory.</p>':'')+
      (current.intakeDetail?'<p>'+esc(current.intakeDetail)+'</p>':'')+
      searchRecord(current.steps[paper?'4a.2':'4a'])+'</div>'+approval+legend()+summary+
      '<section class="panel wf-history"><h2>Pass history</h2><div id="wf-history">'+passHistory(history)+'</div></section>'+
      '<form id="wf-form"><div class="panel wf-picker"><h2>Workflow steps</h2><div class="wf-actions">'+
      '<label><input type="checkbox" id="wf-open"> Show only open steps</label><button type="button" id="wf-clear">Clear selection</button>'+
      '<button type="button" id="wf-review" disabled>Review selection</button></div>'+steps+'</div>'+
      '<section class="panel wf-submit" id="wf-submit"><h2>New pass</h2><p id="wf-selection">Choose one or more steps above.</p>'+
      '<label>What should improve? (optional)<textarea name="focus" rows="3" maxlength="1400" placeholder="For example, check whether the evaluation uses independent observations."></textarea></label>'+
      '<p>Queued work uses this project’s usual subscription and review rules. Steps requiring approval stop at that decision.</p>'+
      '<button class="primary" type="submit" disabled>Queue new pass</button><p role="status" id="wf-notice"></p></section></form></div>';
  }
  function passHistory(records) {
    return records.map(r=>{
      const result = r.result;
      const status = result?.outcome || (r.status==="delivered" ? "Delivered · awaiting outcome" : r.status==="confirmed"?"Queued":label(r.status));
      const research = Object.entries(r.research||{}).map(([sid,value])=>
        '<p>Research '+esc(sid)+' · '+esc(label(value.status))+' '+esc(value.reason||"")+'</p>').join("");
      return '<details><summary>'+esc(r.mode==="audit"?"Coverage review":"Steps "+r.steps.join(", "))+
        ' · '+esc(status)+'</summary><small>'+esc(time(r.createdAt))+'</small><p>'+esc(r.focus||r.detail)+'</p>'+research+
        (result?'<p>'+esc(result.summary)+'</p><p>'+esc(result.limitation)+'</p><p>'+esc(result.next)+'</p>':'')+
        (r.lessons?.length?'<h4>Earlier work included in this prompt</h4>'+r.lessons.map(l=>'<p>'+esc(l.origin)+' · '+esc(l.text)+'</p>').join(""):'')+
        '</details>';
    }).join("") || '<p>No passes requested yet.</p>';
  }
  function bindWorkflow(data, command) {
    const form = document.querySelector("#wf-form");
    if (!form) return;
    const subject = form.closest(".wf").dataset.subject;
    const route = subject.startsWith("academic/")?"#article-workflow/":"#model-workflow/";
    document.querySelector("#workflow-select").onchange=e=>{location.hash=route+encodeURIComponent(e.target.value);};
    const boxes = [...form.querySelectorAll('[name=step]')];
    const selected = ()=>boxes.filter(b=>b.checked).map(b=>b.value);
    const action = form.querySelector('[type=submit]');
    const review = form.querySelector("#wf-review");
    const notice = form.querySelector("#wf-notice");
    let pending=false, last=null;
    function update(){
      const ids=selected();
      form.querySelector("#wf-selection").textContent=ids.length?"Selected steps · "+ids.join(", "):"Choose one or more steps above.";
      action.disabled=review.disabled=pending || !ids.length;
      review.textContent=ids.length?"Review selection ("+ids.length+")":"Review selection";
    }
    const focus=()=>{form.elements.namedItem("focus").focus();};
    review.onclick=focus;
    form.onchange=update;
    form.querySelector("#wf-clear").onclick=()=>{boxes.forEach(b=>b.checked=false);update();};
    form.querySelector("#wf-open").onchange=e=>{
      for (const el of form.querySelectorAll(".wf-step")) el.hidden=e.target.checked && el.dataset.open!=="true";
    };
    for (const b of form.querySelectorAll("[data-again]")) b.onclick=()=>{
      boxes.forEach(box=>box.checked=box.value===b.dataset.again);
      update();focus();
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      if(pending || !selected().length)return;
      const payload={action:"workflow.run",subject,steps:selected(),focus:form.elements.namedItem("focus").value.trim()};
      const sig=JSON.stringify(payload);
      if(last?.sig!==sig)last={sig,ticket:crypto.randomUUID()};
      pending=true;update();
      notice.textContent="Sending to the project…";
      try{
        const {request}=await command({...payload,ticket:last.ticket});
        data.workflowPasses=[request,...(data.workflowPasses||[]).filter(r=>r.ticket!==request.ticket)];
        if(!form.isConnected)return;
        document.querySelector("#wf-history").innerHTML=passHistory(data.workflowPasses.filter(r=>r.subject===subject));
        form.reset();last=null;
        for(const el of form.querySelectorAll(".wf-step"))el.hidden=false;
        notice.textContent="Pass queued. Check Pass history for delivery and findings.";
      }catch(err){notice.textContent=err.message;}
      finally{pending=false;update();}
    };
  }
  // Max asked for sources to stay out of visible text. As in the activity timeline, a summary drops a "Source:" or
  // "Sources:" sentence that follows other text, because it lists documents, not a finding. On 2026-12-18 Max asked
  // for these to go wherever they sit, not only at the end. "Official source:" and "Original source:" are the same
  // label. "Inspected sources:" reports work done, so it stays, as do a lower-case "sources:" and a summary that is
  // only a list. Search still reads the full record.
  const sourceLabel=/[.!?]["”’)\]]*\s+((?:(?:Official|Original) s|S)ources?:\s)/;
  // The source sentence ends where another sentence, line, or heading starts. A full stop after a single capital
  // letter ("U.S."), "et al." or "e.g."/"i.e." is not a sentence end.
  const sourceEnd=/(?<!\b[A-Z])(?<!\bal)(?<!e\.g)(?<!i\.e)[.!?]["”’)\]]*(?=\s+[A-Z])|\n[ \t]*(?=[A-Z#\n])/g;
  function withoutSources(value) {
    let text=String(value??"");
    for(let label;(label=sourceLabel.exec(text));){
      const start=label.index+label[0].length-label[1].length, head=text.slice(0,start).trimEnd();
      sourceEnd.lastIndex=start+label[1].length;
      const end=sourceEnd.exec(text);
      text=end?head+text.slice(end[0].startsWith("\n")?end.index:end.index+end[0].length):head;
    }
    return text;
  }
  function knowledge(data) {
    const shared=data.sharedResearch||{}, items=shared.items||[];
    return heading("Workspace","Shared research","Find work from another paper or model before starting an analysis. Each record identifies the originating project and the evidence to check.")+
      (shared.stale?'<p class="warnings">The Studio share is unavailable. Showing the last saved catalog.</p>':'')+
      '<section class="panel flow"><div class="dev-filters"><label>Search the catalog<input id="dev-search" type="search" placeholder="Try fire weather, calibration, or boundaries"></label><label>Type<select id="dev-kind"><option value="">All records</option>'+
      ['method','code','dataset','finding','request','reply','use'].map(k=>'<option>'+k+'</option>').join("")+'</select></label></div><button type="button" id="dev-knowledge-refresh">Refresh catalog</button><p id="dev-count" role="status"></p><div id="dev-results"></div></section>';
  }
  function bindKnowledge(data, command) {
    let items=data.sharedResearch?.items||[];
    const search=document.querySelector("#dev-search"), select=document.querySelector("#dev-kind");
    const itemId=location.hash.split("/")[1];
    if(/^[0-9a-f]{64}$/.test(itemId||""))search.value=itemId;
    const changed=()=>{
      const terms=search.value.toLowerCase().split(/\s+/).filter(Boolean);
      const matches=items.filter(r=>(!select.value||r.kind===select.value)&&terms.every(t=>[r.id,r.origin,r.title,r.summary,...(r.tags||[])].join(" ").toLowerCase().includes(t)));
      document.querySelector("#dev-count").textContent=matches.length+" matching record"+(matches.length===1?"":"s");
      document.querySelector("#dev-results").innerHTML=matches.map(r=>'<article class="dev-item"><div class="eyebrow">'+esc(r.origin)+' · '+esc(r.kind)+'</div><h3>'+esc(r.title)+'</h3><p>'+esc(withoutSources(r.summary))+'</p>'+
        (r.recipient?'<p>To '+esc(r.recipient)+'</p>':'')+'<details><summary>Evidence and related work</summary>'+
        [items.find(x=>x.id===r.parent),...items.filter(x=>x.parent===r.id)].filter(Boolean).map(x=>'<p>'+esc(x.origin)+' · '+esc(x.title)+'</p>').join("")+'</details></article>').join("") || '<p class="empty">No matching records.</p>';
    };
    const refresh=document.querySelector("#dev-knowledge-refresh");
    refresh.onclick=async()=>{
      refresh.disabled=true;
      try{
        const snapshot=await command({action:"knowledge.list"});
        if(!refresh.isConnected)return;
        items=snapshot.items;data.sharedResearch=snapshot;changed();
      }catch(e){if(refresh.isConnected)document.querySelector("#dev-count").textContent=e.message;}
      finally{refresh.disabled=false;}
    };
    search.oninput=changed;select.onchange=changed;changed();
  }
  function intake() {
    return heading("Workspace","Project intake","Give a paper or model a research prompt. Review its destination before sending it to the laptop or Studio.")+
      '<section class="panel flow dev-form"><form id="dev-form"><div class="dev-filters"><label>AIW<select name="group"><option value="climatecheck">ClimateCheck</option><option value="academic">Academic</option></select></label><label>Workspace<select name="workspace" required></select></label></div><label>Project ID<input name="model" pattern="[a-z0-9][a-z0-9_-]*" placeholder="e.g. heat"></label><label>Title<input name="title" required maxlength="180"></label><label>Research prompt<textarea name="prompt" required maxlength="8000" rows="5"></textarea></label><button type="submit" class="primary" disabled>Review destination</button></form><p id="dev-status" role="status">Connecting to the owner receiver…</p></section><section class="panel flow"><h2>Project requests</h2><button type="button" id="dev-refresh">Refresh requests</button><div id="dev-history"></div></section>';
  }
  async function bindIntake(data, id, stepId, command) {
    const form=document.querySelector("#dev-form"), fields=form.elements, status=document.querySelector("#dev-status"), history=document.querySelector("#dev-history");
    const button=form.querySelector('[type=submit]'), refresh=document.querySelector("#dev-refresh");
    let workspaces=[], last=null, pending=false;
    const model=data.modelDevelopmentWorkflow?.models?.[id];
    const step=data.modelDevelopmentWorkflow?.stages?.find(s=>s.id===stepId);
    if(id && model){fields.title.value=model.name+(step?" · "+step.name:"");fields.prompt.value=step?"Work on step "+step.id+", "+step.name+". "+step.check:"";}
    else if(id && data.projects.some(p=>p.group==="academic"&&p.id===id))fields.group.value="academic";
    function fill(defaultId) {
      const entries=workspaces.filter(x=>x.group===fields.group.value);
      fields.workspace.innerHTML=entries.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("");
      if(entries.some(x=>x.id===defaultId))fields.workspace.value=defaultId;
      const w=entries.find(x=>x.id===fields.workspace.value);
      fields.model.value=w?.model || (model&&defaultId===model.workspace?model.id:"");
      fields.model.readOnly=Boolean(w?.model);
    }
    async function load(initial=false) {
      refresh.disabled=true;
      try{
        const res=await command({action:"project.intake.list"}); if(!form.isConnected)return;
        workspaces=res.workspaces;
        if(initial){fill(workspaces.some(w=>w.group===fields.group.value&&w.id===id)?id:model?.workspace||id);status.textContent="";}
        button.disabled=!fields.workspace.value;
        history.innerHTML=res.requests.map(r=>'<article class="dev-item"><div class="eyebrow">'+esc(r.machine)+' · '+esc(label(r.status))+'</div><h3>'+esc(r.title)+'</h3><p>'+esc(r.detail)+'</p>'+
          (r.status==="awaiting_confirmation"?'<details open><summary>Review prompt</summary><p>'+esc(r.prompt)+'</p></details><button type="button" class="primary" data-confirm="'+esc(r.ticket)+'">Confirm and send</button>':'')+'</article>').join("")||'<p>No project requests yet.</p>';
        for(const b of history.querySelectorAll("[data-confirm]"))b.onclick=async()=>{
          const r=res.requests.find(r=>r.ticket===b.dataset.confirm); b.disabled=true;
          try{await command({action:"project.intake.confirm",ticket:r.ticket,workspace:r.workspace,confirmed:true});status.textContent="Confirmed for "+r.machine+". The receiver will verify delivery.";await load();}
          catch(e){status.textContent=e.message;b.disabled=false;}
        };
      }catch(e){status.textContent=e.message;}finally{refresh.disabled=false;}
    }
    fields.group.onchange=()=>fill();fields.workspace.onchange=()=>{const w=workspaces.find(x=>x.group===fields.group.value&&x.id===fields.workspace.value);fields.model.value=w?.model||"";fields.model.readOnly=Boolean(w?.model);};
    form.onsubmit=async e=>{
      e.preventDefault();if(pending)return;pending=true;button.disabled=true;
      const packet=Object.fromEntries(new FormData(form));const sig=JSON.stringify(packet);
      if(last?.sig!==sig)last={sig,ticket:crypto.randomUUID()};
      try{await command({...packet,action:"project.intake.plan",ticket:last.ticket});status.textContent="Review the destination and prompt below, then confirm to send.";await load();}
      catch(e){status.textContent=e.message;}finally{pending=false;button.disabled=!fields.workspace.value;}
    };
    refresh.onclick=()=>load(!workspaces.length);
    await load(true);
  }
  return {setupModels,bindWorkflow,workflow,knowledge,bindKnowledge,intake,bindIntake};
})();
