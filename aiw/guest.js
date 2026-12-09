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
function modelDirectory(models) {
  const library=data?.productCatalog?.products || [];
  const stage=s=>({development:"In development",scoping:"Scoping","qa qc":"QA / QC"})[s]||s;
  const labels=v=>[catalogVersionKind(v),stage(v.status)].filter(Boolean);
  const versionStatuses=p=>[...new Set((p.versions||[]).flatMap(labels))];
  const stages=[...new Set(models.map(x=>stage(x.status)).concat(library.flatMap(p=>p.versions.map(catalogVersionKind))))].sort();
  const details=[...new Set(library.flatMap(versionStatuses))].filter(x=>!stages.includes(x)).sort();
  const options=list=>list.map(s=>'<option>'+esc(s)+'</option>').join("");
  return '<div class="catalog-filter model-status-filter"><label for="model-status">Filter models by status</label><select id="model-status"><option value="">All statuses</option><optgroup label="Model and product stages">'+options(stages)+'</optgroup><optgroup label="Version status">'+options(details)+'</optgroup></select> <span id="model-filter-count" class="meta" role="status"></span></div>'+
    '<section data-status-group><div class="section-head"><h2>Model development</h2></div><div class="project-grid">'+models.map(p=>'<article class="card" data-model-status="'+esc(stage(p.status))+'">'+pill(stage(p.status))+'<h2><a href="'+href('climatecheck',p.id,'guide')+'">'+esc(p.name)+'</a></h2><p>'+esc(p.modelGuide?.plainSummary||p.summary)+'</p><a class="button" href="'+href('climatecheck',p.id,'guide','discuss')+'">Review this model</a></article>').join("")+'</div></section><section data-status-group><div class="section-head"><h2>All ClimateCheck products</h2></div><div class="catalog-grid">'+
    library.map(p=>'<a class="product-tile" data-model-status="'+esc(versionStatuses(p).join("|"))+'" href="'+href("products",p.id)+'"><h3>'+esc(p.name)+'</h3><p>'+esc(p.description)+'</p><div>'+[...new Set(p.versions.map(catalogVersionKind))].map(s=>pill(s)).join(" ")+'</div></a>').join("")+'</div></section>';
}
function wireModelDirectory() {
  const filter=document.getElementById("model-status");
  if(!filter)return;
  function update(){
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
  return '<section class="panel flow"><h2>Reviewer invitations</h2>'+examples.map(([label,body,link])=>'<details><summary>'+esc(label)+'</summary><p>'+esc(body)+'</p>'+(link?'<button type="button" data-climate-invite>Copy ClimateCheck access link</button>':'<p>Choose the paper and select <strong>Prepare academic review</strong> to generate its private article link.</p>')+'</details>').join("")+'</section>';
}
async function guestFeedback(doc) {
  const raw=Uint8Array.from(atob(doc.content),c=>c.charCodeAt(0));
  const blocks=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
  const box=await crypt(secret,{reviewId:doc.reviewId,document:doc.id,title:doc.title,kind:doc.kind,revision:doc.revision,grant:new URLSearchParams(location.search).get('practice')==='1'?null:doc.grant,blocks},"review-package");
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
  const model=rows("climatecheck").find(p=>p.id===id);
  if(g==="products")main.innerHTML=productsPage(id,tab);
  else if(g==="methods"){
    main.innerHTML=heading("ClimateCheck","Methods document","Read the current edition or open a chapter to comment.")+
      '<div id="guest-methods-preview"></div>';
    if(data.methods.previewPdf){
      const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data.methods.previewPdf),c=>c.charCodeAt(0))],{type:"application/pdf"}));
      window.guestPreviewUrl=url;
      document.getElementById("guest-methods-preview").innerHTML='<a class="button" href="'+url+'" download="ClimateCheck Methods.pdf">Download this edition</a><object class="guest-methods-preview" data="'+url+'" type="application/pdf"><a href="'+url+'">View formatted PDF</a></object>';
    }
    if(data.methods.chapters?.length){
      const chapters=data.methods.chapters.map(c=>'<details class="panel"><summary>'+esc(c.name)+'</summary>'+methodsReading(c,data.methods.chapters)+'</details>').join("");
      main.querySelector("#guest-methods-preview").insertAdjacentHTML("beforebegin",'<section class="methods-reading"><h2>Read and comment by chapter</h2>'+chapters+'</section>');
    }
  } else if(model){
    const selected=tab==="validation"?"validation":"guide";
    main.innerHTML='<a class="back" href="#climatecheck">All models</a>'+heading("ClimateCheck",model.name,model.status)+tabs([["guide","Model guide"],["validation","Validation"]],selected,["climatecheck",id])+
      guideBriefLinks(model)+(selected==="validation"?evidence(model,"validation"):modelGuide(model));
  }else main.innerHTML=heading("ClimateCheck","Models","Explore model development, input datasets, and validation results.")+modelDirectory(rows("climatecheck"));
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
    if(g==="methods")actions.innerHTML=discussionLink(doc);
    actions.append(form,copy);main.append(actions);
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
    location.assign("./academic-room.html?practice=1&discussion=climatecheck#room="+encodeURIComponent(rid));
  },true);
}
