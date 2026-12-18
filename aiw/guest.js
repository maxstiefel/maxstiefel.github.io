"use strict";
const climateGuest = new URLSearchParams(location.search).get("access")==="climatecheck";
const sessionSlot = climateGuest ? "aiw-climate-tab" : "aiw-owner-tab";
let practiceKey=null;
function tabKey(value) {
  if(climateGuest&&new URLSearchParams(location.search).get("practice")==="1"){
    if(value!==undefined)practiceKey=value;
    return practiceKey;
  }
  try {
    if(value===null)sessionStorage.removeItem(sessionSlot);
    else if(value!==undefined)sessionStorage.setItem(sessionSlot,value);
    return sessionStorage.getItem(sessionSlot);
  } catch { return null; }
}
const modelStages=[
  ["scoping","Scoping","Define the hazard, geography, outputs, and acceptance criteria. G0 records scope approval."],
  ["development","Development","Build the model and test that its components reproduce the intended calculations. G1 covers the methodology review."],
  ["validation","Validation","Compare predictions with independent observations or benchmarks. G2 records validation sign-off for modeled products."],
  ["qa_qc","QA / QC","Check the candidate data, maps, API behavior, and integration. G3 is release approval."],
  ["production","Production","Serve the released version and monitor its performance."]
];
const stageLabel=value=>modelStages.find(([key])=>key===String(value).toLowerCase().replaceAll(' ','_'))?.[1] ||
  ({backlog:"Backlog",blocked:"Blocked",retired:"Retired"})[value] || value;
const versionDescriptions={
  "In setup":"The project has started. Its team is establishing the method and validation design.",
  "In development":"An edition is being built or assessed. Its model card gives the current checks.",
  "Served product":"The catalog identifies a served edition. Its version record describes the available checks.",
  "Documented route":"The service configuration names this route. Consult its edition for the geographic and lookup limits.",
  "Inventory record":"The catalog identifies a field, collection, or generation and its lookup conditions.",
  "Field or generation outside default lookup":"This field or generation exists in the inventory and requires a different lookup.",
  "Legacy collection listed":"An older collection appears in the inventory. Its presence alone does not establish current delivery.",
  "Scientific development":"The scientific method, implementation, or evaluation is being developed.",
  "Data QA complete · integration pending":"Data checks are complete. Connecting the candidate to the delivery system remains open.",
  "Draft for team review":"The team has a draft to review before release.",
  "Location examples and scale tests":"Tests cover selected locations and scales. See the edition for their extent.",
  "Selected windows exercised":"The implementation has run for selected time windows.",
  "Technical QA recorded · promotion outstanding":"Technical checks are documented. The candidate is waiting for a production release.",
  "V4 retained for staging":"Version 4 is retained as the candidate for staging.",
  "Validated scoped correction":"Tests verified a specific correction within its documented scope.",
  "Versioned staging and readback verified":"The version was loaded and read back successfully in the staging system.",
  "Authenticated responses archived":"Responses from an authenticated service request were saved as delivery evidence.",
  "Confirmed production predecessor":"This version was confirmed in production before the newer candidate.",
  "Live regional responses verified":"Service requests confirmed responses in the documented regions.",
  "Live v1 comparison archived":"A live response from version 1 was saved for comparison.",
  "Mapped in API configuration":"The API configuration maps requests to this product.",
  "Partly exposed in API configuration":"The API configuration exposes only part of the product.",
  "Scoring code reviewed":"The code that computes the score has been reviewed.",
  "Study design":"The study and its independent tests are being planned. Its examples are hypothetical. No test results are available yet.",
  "Observation timing check":"A test checked when station observations were recorded. It checked timestamps only. Data quality and agreement with independent values still need verification.",
  "Arithmetic check":"A repeat calculation checked the scores for selected inputs. It does not establish predictive accuracy or agreement with scores delivered to clients.",
  "Historical staging comparison":"An earlier staging candidate was compared with saved results. The comparison describes that package only. It does not establish the current production version.",
  "Refresh method verified":"A benchmark reproduced an earlier delivery with the refresh method. It does not establish the accuracy of the refreshed data or confirm a production release.",
  "Recorded property-service routes":"Versioned service code shows which source each regional route selects. A property response does not identify its source collection."
};
function modelStageGuide() {
  return '<section class="panel model-stage-guide"><h2>Model lifecycle</h2><ol>'+modelStages.map(([,name,detail])=>
    '<li><strong>'+name+'</strong><p>'+detail+'</p></li>').join('')+'</ol>'+
    '<p>Each new version has its own timeline. A served version can stay in production while its successor is in development. Derived products can go directly from development to QA / QC.</p>'+
    '<details><summary>Other statuses and version labels</summary><dl><dt>Backlog</dt><dd>Planned work awaiting a start.</dd><dt>Blocked</dt><dd>Progress depends on an unresolved prerequisite at the current stage.</dd><dt>Retired</dt><dd>The tracked version has been withdrawn.</dd></dl>'+
    '<p>The product library also describes the delivery evidence for each edition. Select a status below for its meaning.</p></details></section>';
}
function modelStageBadge(model){
  const index=modelStages.findIndex(([key])=>key===model.status);
  const gate={G0:"scope approval",G1:"methodology review",G2:"validation sign-off",G3:"release approval"}[model.gate];
  const meteorology=model.roadmapProduct==='High-Resolution Meteorological' || model.trackerId==='P-12';
  const parent=meteorology && model.gate==='G0' ? 'Shared scope for the high-resolution weather models' :
    model.roadmapStatus&&model.roadmapStatus!==model.status?(model.roadmapProduct || 'Parent program')+' · '+stageLabel(model.roadmapStatus):'';
  const approval=model.programReview?.state==='reviewed'?'Scope and current methods approved · G3 after quality checks':
    gate?'Next approval · '+model.gate+' '+gate:
    (model.programReview && model.programReview.state!=='later'?'Approval record needs checking':'');
  return (index===-1?pill(stageLabel(model.status)):pill('Stage '+(index+1)+' of 5 · '+modelStages[index][1]))+
    ([approval,parent].filter(Boolean).map(t=>'<small class="model-stage-context">'+esc(t)+'</small>').join(' '));
}

function developmentModels(models,snapshot=data) {
  const ids = new Set(models.filter(m=>m.group!=="academic").map(m=>m.id));
  const setup = climateGuest ? snapshot.setupModels || [] : ProjectDevelopment.setupModels(snapshot);
  const newModels = setup.filter(m=>!ids.has(m.id)).map(m=>{
    const baseline = m.id==="fire_weather"?"fire-weather":m.id;
    const product = snapshot.productCatalog?.products?.find(p=>p.id===baseline);
    const summary = {
      heat:"Compare local temperature and wet-bulb estimates against stations across elevations, accounting for humidity and air pressure.",
      precipitation:"Estimate extreme rainfall by duration and frequency and check predictions against gauges held out of development.",
      fire_weather:"Reconstruct daily fire weather from temperature, humidity, rainfall, and wind. Check local observation times and how moisture carries over between days.",
      drought:"Compare several measures of drought severity and duration across regions, seasons, and accumulation periods."
    }[m.id];
    const ready = m.methodology || m.steps?.["3"]?.status==="complete";
    return {id:m.id,name:m.name,foundations:m.foundations,relatedReading:m.relatedReading,setup:true,group:"climatecheck",papers:[],questions:[],baseline:product?.id,
      gate:m.gate,roadmapStatus:m.roadmapStatus,roadmapProduct:m.roadmapProduct,programReview:m.programReview,
      status:ready?"development":"scoping",summary:summary || product?.description || "The team is defining the input data, intended outputs, and tests for this model.",
      phase:ready?"Initial methodology drafted":"Defining scope"};
  });
  return models.concat(newModels).sort((a,b)=>Number(a.group==="academic")-Number(b.group==="academic")).map(m=>{
    if(!m.setup)return m;
    const base=m.id==="fire_weather"?"fire-weather":m.id;
    m.baseline=snapshot.productCatalog?.products?.find(p=>p.id===base)?.id;
    m.modelGuide??={plainSummary:m.summary,limitations:["Validation results for this development version are pending."]};
    return m;
  });
}

function setupScope(model, tab) {
  if(tab==="validation" && model.explanation) return evidence(model,"validation")+guideBriefLinks(model);
  if((!tab||tab==="guide") && model.modelGuide?.plainSummary) return guideBriefLinks(model)+modelGuide(model);
  return '<section class="panel flow"><h2>Scope and planned checks</h2><p>'+esc(model.summary)+'</p>'+
      '<p>Validation results for this development version are pending.</p>'+
      (model.baseline?'<a href="'+href("products",model.baseline)+'">View the existing product</a>':'')+'</section>'+modelScope(model);
}

function modelCard(model) {
  const state = stageLabel(model.status);
  const link = model.setup && !climateGuest ? href("model-workflow",model.id) : href("climatecheck",model.id,"guide");
  let action = '<a class="button" href="'+href("climatecheck",model.id,"guide","discuss")+'">Review this model</a>';
  if (model.setup) {
    action = '<small class="model-stage-context">'+esc(model.phase)+'</small><a class="button" href="'+link+'">'+
      (climateGuest?"Explore scope":"Open workflow")+'</a>';
  }
  return '<article class="card" data-model-status="'+esc(state+(model.setup?"|In setup":""))+'">'+modelStageBadge(model)+
    '<h2><a href="'+(model.setup&&!climateGuest?href("climatecheck",model.id):link)+'">'+esc(model.name)+'</a></h2><p>'+esc(model.modelGuide?.plainSummary||model.summary)+'</p>'+action+'</article>';
}

function modelDirectory(models) {
  models = developmentModels(models);

  const library=data?.productCatalog?.products || [];
  const stage=stageLabel;
  const labels=v=>[catalogVersionKind(v),stage(v.status)].filter(Boolean);
  const versionStatuses=p=>[...new Set((p.versions||[]).flatMap(labels))];
  const stages=[...new Set(models.map(x=>stage(x.status)).concat(library.flatMap(p=>p.versions.map(catalogVersionKind))))].sort();
  if(models.some(m=>m.setup))stages.push("In setup");
  const details=[...new Set(library.flatMap(versionStatuses))].filter(x=>!stages.includes(x)).sort();
  const options=list=>list.map(s=>'<option>'+esc(s)+'</option>').join("");
  return modelStageGuide()+'<div class="catalog-filter model-status-filter"><label for="model-status">Filter models by status</label><select id="model-status"><option value="">All statuses</option><optgroup label="Model and product stages">'+options(stages)+'</optgroup><optgroup label="Version status">'+options(details)+'</optgroup></select> <span id="model-filter-count" class="meta" role="status"></span><p data-status-definition hidden></p></div>'+
    '<section data-status-group><div class="section-head"><h2>Model development</h2></div><div class="project-grid">'+models.map(modelCard).join("")+'</div></section><section data-status-group><div class="section-head"><h2>All ClimateCheck products</h2></div><div class="catalog-grid">'+
    library.map(p=>'<a class="product-tile" data-model-status="'+esc(versionStatuses(p).join("|"))+'" href="'+href("products",p.id)+'"><h3>'+esc(p.name)+'</h3><p>'+esc(p.description)+'</p><div>'+[...new Set(p.versions.map(catalogVersionKind))].map(s=>pill(s)).join(" ")+'</div></a>').join("")+'</div></section>';
}
function wireModelDirectory() {
  const filter=document.getElementById("model-status");
  if(!filter)return;
  function update(){
    const description=main.querySelector('[data-status-definition]');
    const value=filter.value;
    const definition=modelStages.find(([,label])=>label===value)?.[2] || versionDescriptions[value] ||
      ({Backlog:"Planned work awaiting a start.",Blocked:"A prerequisite is blocking progress.",Retired:"The tracked version has been withdrawn."})[value];
    description.hidden=!definition;
    description.textContent=definition||'';
    const groups=[...main.querySelectorAll("[data-status-group]")];
    const counts=groups.map(group=>{
      const cards=[...group.querySelectorAll("[data-model-status]")];
      const matches=cards.filter(card=>{
        card.hidden=!!filter.value && !card.dataset.modelStatus.split("|").includes(filter.value);
        return !card.hidden;
      }).length;
      group.hidden=matches===0;
      return matches;
    });
    document.getElementById("model-filter-count").textContent=counts[0]+" development model"+(counts[0]===1?"":"s")+" · "+counts[1]+" product "+(counts[1]===1?"family":"families");
  }
  filter.onchange=update;
  update();
}
function inviteExamples() {
  const examples=[
    ["ClimateCheck colleague","Please review the current and development versions for the hazards you work with. Do the examples, coverage, and client change notes reflect what clients receive?",true],
    ["ClimateCheck science advisor","Please review the model guide, inputs, and validation results. Where does the evidence support the model’s intended use, and where would an independent comparison change your assessment?",true],
    ["Academic colleague","Please read the manuscript and add suggestions or comments directly in the shared article. This link opens the version selected for review. Your suggestions and comments appear here as you work.",false]
  ];
  return '<section class="panel flow"><h2>Reviewer invitations</h2>'+examples.map(([label,body,link])=>'<details><summary>'+esc(label)+'</summary><p>'+esc(body)+'</p>'+(link?'<button type="button" data-climate-invite>Copy ClimateCheck access link</button>':'<p>Choose the paper and select <strong>Prepare or manage reviewers</strong> to generate its private article link.</p>')+'</details>').join("")+'</section>';
}
async function guestFeedback(doc) {
  const raw=Uint8Array.from(atob(doc.content),c=>c.charCodeAt(0));
  const blocks=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
  const edition={reviewId:doc.reviewId,document:doc.id,title:doc.title,kind:doc.kind,revision:doc.revision,grant:new URLSearchParams(location.search).get('practice')==='1'?null:doc.grant,blocks};
  const methods=data.methods;
  if(doc.id==="methods" && doc.kind==="methods" && methods?.previewPdf && methods.previewRevision===methods.revision && /^[a-f0-9]{64}$/.test(methods.revision)){
    // Review revisions hash the ordered list of source file digests, even for a single Word file.
    const sourceList=new TextEncoder().encode(JSON.stringify([methods.revision]));
    const digest=await crypto.subtle.digest("SHA-256",sourceList);
    const reviewRevision=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    if(reviewRevision===doc.revision)edition.pdf={revision:reviewRevision,content:methods.previewPdf};
  }
  const box=await crypt(secret,edition,"review-package");
  const [template,reader,words,questions]=await Promise.all(["reviewer.html","reading-tools.js","review-spelling-en.txt","observatory-questions.js"].map(async path=>{
    const r=await fetch("./"+path,{cache:"no-cache"});
    if(!r.ok)throw Error("The offline review tools are unavailable.");
    return r.text();
  }));
  const page=offlineReviewerPage(template,reader+"\n"+questions,words,box);
  const url=URL.createObjectURL(new Blob([page],{type:"text/html"}));
  const a=document.createElement("a");a.href=url;a.download=doc.id.replaceAll("/","-")+"-feedback.html";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  announce("Open the downloaded form with your ClimateCheck key, then return your encrypted feedback to Max.");
}
function guestRoute(g,id,tab) {
  if(!["products","methods","climatecheck"].includes(g))g="climatecheck";
  const model=developmentModels(rows("climatecheck")).find(p=>p.id===id);
  if(g==="products")main.innerHTML=productsPage(id,tab);
  else if(g==="methods"){
    main.innerHTML=heading("ClimateCheck","Methods document","Read the PDF below, or open the working document to suggest wording and comment on a passage.")+
      methodsReaderCard(data.reviewDocuments?.find(d=>d.id==="methods"),false,data.methods);
    mountMethodsPreview(data.methods);
    if(data.methods?.chapters?.length){
      const chapters=data.methods.chapters.map(c=>'<details class="panel"><summary>'+esc(c.name)+'</summary>'+methodsReading(c,data.methods.chapters)+'</details>').join("");
      main.insertAdjacentHTML("beforeend",'<details class="panel"><summary>Read saved chapters</summary><section class="methods-reading">'+chapters+'</section></details>');
      for(const chapterButton of main.querySelectorAll("[data-read-chapter]")){
        chapterButton.onclick=()=>{
          const chapter=Array.from(main.querySelectorAll(".methods-reading > details"))
            .find(el=>el.firstElementChild.textContent===chapterButton.dataset.readChapter);
          if(chapter){chapter.open=true;chapter.firstElementChild.focus();chapter.scrollIntoView({block:"start"});}
        };
      }
    }
  } else if(model?.explanation && tab==="explainability"){
    main.innerHTML='<a class="back" href="#climatecheck">All models</a>'+heading("ClimateCheck",model.name,model.phase||model.status)+
      tabs([["guide","Model guide"],["explainability","Explainability"],["validation","Validation"]],tab,["climatecheck",id])+explanationPage(model);
  } else if(model?.setup){
    main.innerHTML='<a class="back" href="#climatecheck">All models</a>'+heading("ClimateCheck",model.name,model.phase)+
      tabs([["guide","Model guide"],...(model.explanation?[["explainability","Explainability"]]:[]),["validation","Validation"]],tab==="validation"?"validation":"guide",["climatecheck",id])+setupScope(model,tab);
  } else if(model){
    const selected=tab==="validation"?"validation":"guide";
    main.innerHTML='<a class="back" href="#climatecheck">All models</a>'+heading("ClimateCheck",model.name,model.status)+tabs([["guide","Model guide"],...(model.explanation?[["explainability","Explainability"]]:[]),["validation","Validation"]],selected,["climatecheck",id])+
      (model.roadmapStatus && model.roadmapStatus!==model.status?'<div class="model-stage-note">'+modelStageBadge(model)+'</div>':'')+
      (selected==="validation"?evidence(model,"validation")+guideBriefLinks(model):guideBriefLinks(model)+modelGuide(model));
  }else main.innerHTML=heading("ClimateCheck","Models","Explore model development, input datasets, and validation results.")+modelDirectory(rows("climatecheck"));
  if(g==="climatecheck" && model)ReadingInbox.place(main,model,tab||"guide",true);
  const doc=data.reviewDocuments.find(x=>x.id===(g==="methods"?"methods":model?"model/"+model.id:""));
  if(doc){
    const actions=document.createElement("div");
    actions.className="actions";
    const form=document.createElement("button");
    form.textContent="Download a feedback form";
    form.onclick=()=>guestFeedback(doc).catch(e=>announce(e.message));
    const copy=document.createElement("button");
    copy.textContent="Copy key for feedback form";
    copy.onclick=async()=>{
      const value=tabKey();
      if(!value)return announce("Open your ClimateCheck invitation to retrieve the form key.");
      try{await navigator.clipboard.writeText(value);announce("Feedback key copied.");}
      catch{window.prompt("Copy your ClimateCheck feedback key",value);}
    };
    actions.append(form,copy);
    if(g==="methods"){
      const offline=document.createElement("details"),title=document.createElement("summary");
      offline.className="panel";title.textContent="Offline feedback form";
      offline.append(title,actions);main.append(offline);
    } else main.append(actions);
  }
  if(g==="products")wireProducts(id);
  wireModelDirectory();wireResearchViews();
  return g;
}

if(climateGuest&&new URLSearchParams(location.search).get("practice")==="1"){
  // Keep discussion navigation inside the disposable practice session.
  document.addEventListener("click",event=>{
    const link=event.target.closest("a[href]");if(!link)return;
    const url=new URL(link.href,location.href);
    if(!url.pathname.endsWith("/academic-room.html"))return;
    const rid=new URLSearchParams(url.hash.slice(1)).get("room");
    if(!rid)return;
    event.preventDefault();event.stopImmediatePropagation();
    const methods=url.searchParams.get("document")==="methods";
    location.assign("./academic-room.html?practice=1&discussion=climatecheck"+(methods?"&document=methods":"")+"#room="+encodeURIComponent(rid));
  },true);
}
