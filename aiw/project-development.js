"use strict";
const ProjectDevelopment = (() => {
  const labels = {awaiting_confirmation:"Awaiting your confirmation", confirmed:"Confirmed for setup",
    awaiting_native_enrollment:"Awaiting native enrollment", delivered:"Delivered to the project",
    waiting:"Waiting to retry", queued:"Queued", blocked:"Requires investigation", complete:"Verified complete",
    in_progress:"In progress", not_applicable:"Not applicable", artifact:"Evidence available",
    unverified:"Evidence unavailable", open:"No completion recorded"};
  const label = value => labels[value] || String(value || "").replaceAll("_"," ");
  function workflowLink(model) { return "#model-workflow/"+encodeURIComponent(model); }
  function setupModels(data) {
    return Object.values(data?.modelDevelopmentWorkflow?.models || {}).filter(m=>m.enrollment==="Confirmed intake" && !data.projects.some(p=>p.group==="climatecheck"&&p.id===m.id));
  }
  function directory(data) {
    const rows=setupModels(data);
    if(!rows.length)return "";
    return '<section class="panel flow"><h2>Models in development setup</h2>'+rows.map(m=>
      '<p><a href="'+workflowLink(m.id)+'">'+esc(m.name)+'</a> · '+esc(m.tracker)+'<br><small>'+esc(m.steps["3"]?.status==="complete"?"Methodology draft verified":label(m.intakeStatus))+'</small></p>').join("")+'</section>';
  }
  function workflow(data, id) {
    const report=data.modelDevelopmentWorkflow || {}, rows=Object.values(report.models||{});
    const model=rows.find(m=>m.id===id)||rows[0];
    let h=heading("ClimateCheck","Modeling workflow","Follow each step of the model development guide and inspect the evidence recorded by the owning project.");
    if(!model)return h+'<p class="empty">The Studio has not supplied a workflow snapshot yet.</p>';
    h+='<label>Model <select id="workflow-select">'+rows.map(m=>'<option value="'+esc(m.id)+'" '+(m===model?'selected':'')+'>'+esc(m.name)+'</option>').join("")+'</select></label>';
    const counts=Object.values(model.steps).filter(s=>s.status==="complete").length;
    h+='<section class="panel flow"><h2>'+esc(model.name)+'</h2><p>'+esc(model.tracker)+' · '+esc(model.enrollment)+' · '+counts+' of '+report.stages.length+' steps verified complete</p><code>'+esc(model.path)+'</code>';
    if(model.intakeDetail)h+='<p>'+esc(model.intakeDetail)+'</p>';
    if(report.stale)h+='<p class="warnings">Showing the last verified Studio snapshot.</p>';
    h+='</section><div class="dev-steps">';
    for(const step of report.stages){
      const row=model.steps[step.id]||{status:"open"};
      h+='<details class="panel"><summary><strong>'+esc(step.id)+'. '+esc(step.name)+'</strong><span>'+esc(label(row.status))+'</span></summary><div class="flow">'+
        (step.check?'<p>'+esc(step.check)+'</p>':'')+(row.note?'<p>'+esc(row.note)+'</p>':'')+
        (row.evidence?'<p><b>Evidence</b><br><code>'+esc(row.evidence)+'</code></p>':'')+
        (model.enrollment==='On hold by owner'?'':'<a href="#project-intake/'+encodeURIComponent(model.id)+'/'+encodeURIComponent(step.id)+'">Send a direction for this step</a>')+'</div></details>';
    }
    return h+'</div>';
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
    const changed=()=>{
      const terms=search.value.toLowerCase().split(/\s+/).filter(Boolean);
      const matches=items.filter(r=>(!select.value||r.kind===select.value)&&terms.every(t=>[r.origin,r.title,r.summary,...(r.tags||[])].join(" ").toLowerCase().includes(t)));
      document.querySelector("#dev-count").textContent=matches.length+" matching record"+(matches.length===1?"":"s");
      document.querySelector("#dev-results").innerHTML=matches.map(r=>'<article class="dev-item"><div class="eyebrow">'+esc(r.origin)+' · '+esc(r.kind)+'</div><h3>'+esc(r.title)+'</h3><p>'+esc(r.summary)+'</p>'+
        (r.recipient?'<p>To '+esc(r.recipient)+'</p>':'')+'<details><summary>Evidence and related work</summary>'+
        (r.reference?'<p><code>'+esc(r.reference)+'</code></p>':'')+(r.attachment?'<p>Shared file · <code>'+esc(r.attachment)+'</code></p>':'')+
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
        history.innerHTML=res.requests.map(r=>'<article class="dev-item"><div class="eyebrow">'+esc(r.machine)+' · '+esc(label(r.status))+'</div><h3>'+esc(r.title)+'</h3><code>'+esc(r.path)+'</code><p>'+esc(r.detail)+'</p>'+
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
  return {setupModels,directory,workflow,knowledge,bindKnowledge,intake,bindIntake};
})();
