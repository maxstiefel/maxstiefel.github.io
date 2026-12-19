"use strict";

function catalogVersionKind(version) {
  if (version.kind === "served" && version.evidenceLevel === "serving-inventory") return "Documented route";
  return {served:"Served product", development:"In development", inventory:"Inventory record"}[version.kind] || version.status || "Recorded version";
}
function discussionLink(doc) {
  return doc?.discussionUrl ? '<a class="button" href="'+esc(doc.discussionUrl)+'">Open reviewer discussion</a>' : '';
}
function guideBriefLinks(model) {
  return discussionLink(data.reviewDocuments?.find(d=>d.id==='model/'+model.id))+(data.productCatalog?.products||[]).filter(p=>p.developmentIds?.includes(model.id)).map(product=>{
    const version=product.versions.find(v=>v.modelId===model.id && v.pdf);
    const reader=version ? '<a class="button primary" href="'+href('products',product.id,version.id,'brief')+'">View development brief</a>' : '';
    return '<div class="brief-actions model-brief-links">'+reader+'<a href="'+href('products',product.id)+'">Compare '+esc(product.name)+' versions</a></div>';
  }).join("");
}
function briefText(value) {
  return Array.isArray(value) ? list(value) : '<p>'+esc(value)+'</p>';
}
// Max, 2026-12-18 (ledger row 19): one plain line per version saying where its data comes from, taken from the
// version's recorded "Source" value with the date it was recorded. Versions with no recorded value, or one that says
// "Not stated", show no line.
function dataOrigin(v) {
  const value=String((v.diagram||[]).find(d=>d?.label==="Source")?.value??"").trim();
  if(!value||/^not stated/i.test(value))return "";
  const asOf=String(v.asOf||"").slice(0,10);
  return '<p class="data-origin"><strong>Where the data comes from'+(asOf?' (as of '+esc(asOf)+')':'')+':</strong> '+esc(value)+'</p>';
}
function briefVersion(p,v) {
  const model=v.kind==="development"?rows("climatecheck").find(m=>m.id===v.modelId):null;
  const examples=v.examples||[];
  const charts=(v.charts||[]).filter(c=>c.values?.length);
  return '<article class="panel flow product-version"><div class="card-top">'+pill(catalogVersionKind(v), v.kind==="development"?"plum":"")+
    '<span class="meta">'+esc(v.asOf||"")+'</span></div><h2>'+esc(v.label)+'</h2><p class="lead">'+esc(v.headline)+'</p>'+dataOrigin(v)+
    (v.pdf?'<div class="brief-actions"><button type="button" class="primary" data-brief-preview>View one-page brief</button><button type="button" data-brief-pdf="'+esc(v.id)+'">Download PDF</button>'+
      (v.briefWord?'<button type="button" data-brief-file="docx">Download Word</button>':'')+
      (v.briefMarkdown?'<button type="button" data-brief-file="md">Download Markdown</button>':'')+'</div>':'')+
    exhibitButtons(model)+
    '<div class="brief-sections"><section><h3>What changed</h3>'+briefText(v.whatChanged)+'</section><section><h3>How it works</h3>'+briefText(v.method)+'</section></div>'+
    '<h3>Client change notes</h3>'+briefText(v.clientImpact)+
    (model?.validationSummary?.length?'<section class="brief-validation"><h3>What the validation shows</h3>'+model.validationSummary.map(item=>'<h4>'+esc(item.title)+'</h4><p>'+esc(item.text)+'</p>').join('')+'</section>':'')+
    (examples.length?'<h3>Examples</h3><div class="brief-examples">'+examples.map(e=>'<div><strong>'+esc(e.value)+'</strong><b>'+esc(e.label)+'</b><p>'+esc(e.detail)+'</p></div>').join('')+'</div>':'')+
    (mapLayers(v.mapPoints||[]).length?'<section class="atlas panel" data-brief-map="'+esc(v.id)+'">'+selectList('Mapped example','data-brief-layer',mapLayers(v.mapPoints).map(l=>l.label))+'<div data-brief-sites></div></section>':(model?.outputAtlas?'<div data-brief-output="'+esc(model.id)+'">'+outputMap(model.outputAtlas)+'</div>':''))+
    charts.map(c=>'<section class="plot-panel">'+barChart({title:c.title,metric:c.title,unit:c.unit,description:c.description,series:c.values,source:c.source})+'</section>').join('')+
    '<h3>Coverage and limitations</h3><p>'+esc(v.geography)+'</p>'+briefText(v.limitations)+'</article>';
}
function productsPage(id,vid) {
  let html=heading('ClimateCheck','Product library','Compare what clients receive with the models in development. View or download a one-page brief for each version.');
  if (!data) return html+lockline();
  const catalog=data.productCatalog||{}, products=catalog.products||[];
  const warning=(catalog.warnings||[]).map(v=>'<p class="warnings">'+esc(evidenceNotice(v))+'</p>').join('');
  const p=products.find(p=>p.id===id);
  if (!p) {
    html+=warning+(catalog.summary?'<p class="lead">'+esc(catalog.summary)+'</p>':'')+'<div class="catalog-filter"><label for="product-find">Find a product</label><input type="search" id="product-find" placeholder="Search by hazard, geography, or release"></div><div class="catalog-grid">';
    for (const product of products) {
      const vs=product.versions||[];
      const tags=[...new Set(vs.map(catalogVersionKind))];
      const search=[product.name,product.description,...(product.developmentIds||[]).map(id=>rows('climatecheck').find(m=>m.id===id)?.name||''),...vs.flatMap(v=>[v.geography,v.label,v.status])].join(' ');
      html+='<a class="product-tile" data-product-search="'+esc(search.toLowerCase())+'" href="'+href("products",product.id)+'"><h2>'+esc(product.name)+'</h2><p>'+esc(product.description)+'</p><div>'+tags.map(t=>pill(t)).join(' ')+'</div></a>';
    }
    return html+'</div><p class="empty" id="catalog-empty" '+(products.length?'hidden':'')+'>No matching product records.</p>';
  }
  const versions=p.versions||[],v=versions.find(v=>v.id===vid)||versions[0];
  html='<a class="back" href="#products">All ClimateCheck products</a>'+heading("ClimateCheck product",p.name,p.description);
  if(p.developmentIds?.length)html+='<p>'+p.developmentIds.map(k=>'<a href="'+href('climatecheck',k,'guide')+'">Open the '+esc(rows('climatecheck').find(m=>m.id===k)?.name||k)+' model guide</a>').join(' · ')+'</p>';
  if(!v)return html+warning+'<p class="empty">The product is listed. Its edition details are awaiting verification.</p>';
  const chooser='<div class="version-choice"><label for="brief-version">Product version</label><select id="brief-version">'+versions.map(x=>'<option value="'+esc(x.id)+'" '+(x===v?'selected':'')+'>'+esc(x.label)+'</option>').join("")+'</select></div>';
  html+=chooser+briefVersion(p,v);
  html+='<details class="panel version-coverage"><summary>Compare versions and coverage ('+versions.length+')</summary><div class="tablewrap"><table class="evidence-table"><thead><tr><th>Version or surface</th><th>Evidence status</th><th>Geography</th><th>Evidence date</th></tr></thead><tbody>'+
   versions.map(x=>'<tr><th scope="row"><a href="'+href('products',p.id,x.id)+'" '+(v===x?'aria-current="true"':'')+'>'+esc(x.label)+'</a></th><td>'+esc(x.status)+'</td><td>'+esc(x.geography)+'</td><td>'+esc(x.asOf)+'</td></tr>').join('')+'</tbody></table></div></details>';
  return html+warning;
}
function wireProducts(id) {
  const chooser=document.getElementById('brief-version');
  if(chooser)chooser.onchange=()=>{location.hash=href("products",id,chooser.value);};
  const search=document.getElementById('product-find');
  if(search)search.oninput=()=>{
    let count=0;
    for(const el of main.querySelectorAll('[data-product-search]')){
      el.hidden=!el.dataset.productSearch.includes(search.value.trim().toLowerCase());
      if(!el.hidden)count++;
    }
    document.getElementById('catalog-empty').hidden=count>0;
  };
  const map=main.querySelector('[data-brief-map]');
  if(map){
    const product=data.productCatalog.products.find(p=>p.id===id);
    const layers=mapLayers(product.versions.find(v=>v.id===map.dataset.briefMap).mapPoints);
    const select=map.querySelector('[data-brief-layer]'), body=map.querySelector('[data-brief-sites]');
    const version=product.versions.find(v=>v.id===map.dataset.briefMap);
    wireMap(body,layers,select,version.kind==='development'?rows('climatecheck').find(p=>p.id===version.modelId)?.outputAtlas:null);
  }
  const localMap=main.querySelector('[data-brief-output]');
  if(localMap){
    const atlas=rows('climatecheck').find(p=>p.id===localMap.dataset.briefOutput)?.outputAtlas;
    if(atlas)wireOutputMap(localMap.querySelector('[data-output-map]'),atlas);
  }
  const btn=main.querySelector('[data-brief-pdf]');
  if(!btn)return;
  const view=main.querySelector('[data-brief-preview]');
  const product=data.productCatalog.products.find(p=>p.id===id);
  const version=product.versions.find(v=>v.id===btn.dataset.briefPdf);
  const filename=(product.id+'-'+version.id).replace(/[^a-zA-Z0-9_-]/g,'-')+'.pdf';
  wirePublishedPDF(view,btn,{source:version.pdf,title:product.name,edition:version.label,filename});
  for (const control of main.querySelectorAll('[data-brief-file]')) {
    control.onclick=async()=>{
      control.disabled=true;
      try {
        const isWord=control.dataset.briefFile==='docx';
        const bytes=isWord
          ? typeof version.briefWord==='function' ? await version.briefWord() : un64(version.briefWord)
          : version.briefMarkdown;
        if (!control.isConnected) return;
        const type=isWord?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'text/markdown;charset=utf-8';
        const url=URL.createObjectURL(new Blob([bytes], {type}));
        const link=document.createElement('a');
        link.href=url;
        link.download=filename.replace(/\.pdf$/, '.' + control.dataset.briefFile);
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),15000);
      } catch {
        announce('The download could not be opened. Refresh the product library and try again.');
      } finally {
        control.disabled=false;
      }
    };
  }
  if(location.hash===href("products",id,version.id,"brief")){
    history.replaceState(history.state,"",href("products",id,version.id));
    view.click();
  }
}
// Both the browser reader and the download use the exact bytes of the selected edition.
async function publishedPDFBytes(source) {
  const value=typeof source==="function" ? await source() : source;
  if(typeof value==="string")return un64(value);
  return value instanceof Uint8Array ? value : new Uint8Array(value);
}
function downloadPublishedPDF(bytes,filename) {
  const url=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
  const link=document.createElement("a");
  link.href=url;link.download=filename;document.body.append(link);
  link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
function wirePublishedPDF(view,download,{source,title,edition,filename}) {
  async function open(preview) {
    download.disabled=view.disabled=true;
    try {
      const bytes=await publishedPDFBytes(source);
      if(!view.isConnected)return;
      if(preview)showBriefPreview(bytes,title,edition,filename,view);
      else downloadPublishedPDF(bytes,filename);
    } catch {announce("This PDF could not be opened. Refresh the Observatory and try again.");}
    finally {download.disabled=view.disabled=false;}
  }
  view.onclick=()=>open(true);download.onclick=()=>open(false);
}
let dismissPublishedPDF;
function closeBriefPreview() { dismissPublishedPDF?.(); }
function showBriefPreview(bytes,title,edition,filename,trigger) {
  closeBriefPreview();
  const dlg=document.createElement("dialog");
  dlg.id="brief-reader";dlg.setAttribute("aria-labelledby","brief-reader-title");
  dlg.innerHTML='<header><div><h2 id="brief-reader-title">'+esc(title)+'</h2><p>'+esc(edition)+'</p></div><button type="button" autofocus>Close</button></header><div class="published-pdf"></div>';
  const host=dlg.querySelector(".published-pdf");
  let viewer;
  function dispose(){
    if(dismissPublishedPDF!==dismiss)return;
    dismissPublishedPDF=null;viewer?.destroy();dlg.remove();
    if(trigger.isConnected)trigger.focus();
  }
  function dismiss(){dlg.close();dispose();}
  dismissPublishedPDF=dismiss;
  dlg.querySelector("button").onclick=dismiss;
  dlg.addEventListener("close",dispose,{once:true});
  document.body.append(dlg);dlg.showModal();
  function unavailable(){
    if(!dlg.open)return;
    const message=document.createElement("p"),download=document.createElement("button");
    message.textContent="The preview could not be displayed. You can open the downloaded PDF.";
    download.type="button";download.textContent="Download PDF";
    download.onclick=()=>downloadPublishedPDF(bytes,filename);
    host.replaceChildren(message,download);
  }
  try{
    viewer=ObservatoryPDF.mount(host,{bytes,title,filename});
    viewer.ready.catch(unavailable);
  }catch{unavailable();}
}
window.addEventListener("pagehide",closeBriefPreview);
