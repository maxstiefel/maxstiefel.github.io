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
function inputTable(title, rows) {
  if (!rows?.length) return "";
  return section(title) + '<div class="panel tablewrap"><table class="evidence-table"><thead><tr><th scope="col">Dataset</th><th scope="col">Use in model</th><th scope="col">Coverage</th><th scope="col">Use today</th></tr></thead><tbody>' +
    rows.map(r=>'<tr><th scope="row">'+esc(r.name)+'</th><td>'+esc(r.role)+'</td><td>'+esc(r.coverage)+'</td><td>'+esc(r.status || "See study")+'</td></tr>').join("") + '</tbody></table></div>';
}
function approvalPanel(p) {
  const record=p?.programReview;
  if(!record || record.state==="later") return "";
  const start='<section class="panel flow program-review"><div class="eyebrow">High-resolution meteorology · Shared program</div>';
  if(record.state==="reviewed") {
    return start+'<h2>Scope and current methods approved</h2>'+
      '<p>G0 and G1 are complete for the current work. Development and testing can continue.</p>'+
      '<div class="model-stage-note"><strong>'+esc(p.modelGuide?.modelName||p.name)+'</strong><p>'+
      esc(record.scope)+'</p><p>'+esc(record.test)+'</p></div>'+
      '<p class="meta">G3 covers release of the finished product. It follows the comparisons and technical quality checks.</p></section>';
  }
  if(!["scope","method"].includes(record.state)){
    return start+'<h2>Approval record needs checking</h2><p>'+
      (record.state==="conflict"?'The program tracker and review steps disagree.':'The current program and review steps could not be verified.')+
      ' The project’s research stage is shown separately.</p></section>';
  }
  const scope=record.state==="scope";
  const heading=scope?"Next approval · G0 scope approval":"Next approval · G1 methodology review";
  let html=start+'<h2>'+heading+'</h2><p>'+
    (scope?'The team can prepare and test methods while the shared scope is open. A science advisor comments first. Nicole and Cal confirm which pilots to pursue, what to deliver, and when.':
      'The shared scope is recorded. A science advisor reviews the inputs, assumptions, and independent tests for this hazard before the team scales up.')+
    '</p><div class="model-stage-note"><strong>'+esc(p.modelGuide?.modelName||p.name)+'</strong><p>'+
    esc(record.scope)+'</p><p>'+esc(record.test)+'</p></div>'+
    '<p class="meta">The earlier '+esc(record.baseline)+' product has a separate release history. Its approvals do not carry over.</p>';
  if(scope){
    html+='<p><strong>Then · G1 methodology review</strong> A science advisor evaluates the proposed method and tests for each hazard.</p>';
    if(typeof climateGuest!=="undefined" && !climateGuest && typeof data!=="undefined" && data?.meteorologyDrafts){
      if(p.scopeHistory) html+='<p>'+esc(p.scopeHistory)+'</p>';
      const files=[["P12-scope-20261216.md","Download scope draft"],["P12-decision-record-20261216.md","Download decision record"]];
      const links=files.filter(([file])=>data.meteorologyDrafts[file]).map(([file,label])=>
        '<a class="button" download="'+file+'" href="data:text/markdown;charset=utf-8,'+
        encodeURIComponent(data.meteorologyDrafts[file])+'">'+label+'</a>');
      if(links.length)html+='<details class="scope-group"><summary>Prepare the scope review</summary>'+
        '<p>December 16, 2026 · Drafts for all five pilots. Share the scope for comment and keep the decision record internal. Record exceptions by hazard.</p>'+
        '<div class="actions">'+links.join("")+'</div><p class="meta">The shared tracker records scope under S-053 and method review under S-055. Downloading a draft does not change either step.</p></details>';
    }
  }
  return html+'</section>';
}
function modelScope(p) {
  return approvalPanel(p)+capabilityRegister(p);
}
function capabilityRegister(p) {
  const scope = p.modelScope || {}, items = scope.items || [];
  if (!items.length) return '<section class="panel model-scope"><h2>Model scope</h2><p>The capability and output register is unavailable for this edition.</p></section>';
  const groups = new Map();
  items.forEach((item, index) => {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group).push({item, index});
  });
  let html = '<section class="panel model-scope"><header><h2>Model scope</h2><p>Intended capabilities and outputs · Assessed '+esc(scope.assessed)+'</p></header>';
  const order=["P1","P2","P3","Decision","Maintain"];
  const rank=({item})=>{const n=order.indexOf(item.priority);return n<0?order.length:n;};
  const planned=items.filter(i=>i.priority==="P1");
  html+='<div class="scope-tools"><button type="button" data-scope-toggle>Expand all</button>'+
    (planned.length?'<span>Suggested order · P1 first, P2 next, P3 later</span>':'')+'</div>';
  if (planned.length) html+='<div class="scope-focus"><strong>First priorities</strong><ul>'+planned.map(i=>'<li>'+esc(i.name)+'</li>').join("")+'</ul></div>'+
    '<p class="scope-key">Scope includes proposed work, delivered capabilities to maintain, and choices awaiting a decision. Priority describes the recommended order. It does not indicate that a job is running.</p>';
  html+=globalThis.ModelStudy?.scope(p)||"";
  if (!scope.scopeVerified) html += '<p class="warnings">The scope document changed or is unavailable. The listed targets reflect the last assessment.</p>';
  const ordered=[...groups].map(([label,records])=>[label,records.sort((a,b)=>rank(a)-rank(b))]).sort((a,b)=>rank(a[1][0])-rank(b[1][0]));
  for (const [label, entries] of ordered) {
    html += '<details class="scope-group"'+(entries===ordered[0][1]?' open':'')+'><summary>'+esc(label)+' <small>'+entries.length+'</small></summary><ul>';
    for (const {item, index} of entries) {
      html += '<li id="scope-'+index+'" tabindex="-1"><div class="scope-item"><strong>'+(item.priority?'<span class="scope-priority" data-priority="'+esc(item.priority)+'">'+esc(item.priority)+'</span>':'')+esc(item.name)+'</strong><span class="scope-status">'+esc(item.status)+'</span></div><p>'+esc(item.note)+'</p></li>';
    }
    html += '</ul></details>';
  }
  return html+'</section>';
}
function modelGuide(p) {
  const g = p.modelGuide;
  if (!g?.plainSummary)
    return (
      modelScope(p)+'<p class="empty">Model documentation is being verified.</p>' +
      [...new Set((p.evidenceWarnings || []).map(evidenceNotice))]
        .map((s) => '<p class="warnings">' + esc(s) + "</p>")
        .join("")
    );
  return (
    '<article class="guide-lead"><div class="eyebrow">Model overview</div><h2>'+esc(g.modelName || 'What the model does')+'</h2>'+
    (g.fullName?'<p class="model-full-name">'+esc(g.fullName)+'</p>':'')+'<p>' +
    esc(g.plainSummary) +
    "</p>" + (globalThis.ModelStudy?.link(p)||"") + "</article>" +
    (globalThis.ModelStudy ? "" : explainOutput(p)) + ModelFramework.render(p) + modelScope(p) +
    inputTable("Input datasets", g.inputs) +
    inputTable("How surface and canopy fuels are represented", g.fuelInputs) +
    (p.researchPriorities?.length ? detailList("Current research priorities", p.researchPriorities) : "") +
    detailList("Capabilities", g.capabilities)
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
          '%;background:' + (v.value < 0 ? "#a94e19" : "#245f95") + '"></b></div><strong>' +
          esc(v.value) +
          " " +
          esc(chart.unit) +
          "</strong></div>",
      )
      .join("") +
    "</div>"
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
function mapScale(points, metric) {
  const values=points.map(p=>p.value).filter(Number.isFinite);
  const signed=/rank agreement|spearman/i.test(metric);
  const overlap=/wet extent|critical success index/i.test(metric);
  const steps=signed ? ["#a8440f","#db8b52","#f4eee5","#78a8cb","#185187"] : ["#c6dfef","#91c0dc","#5799c4","#2d75a7","#154f82"];
  const min=signed ? -1 : overlap ? 0 : Math.min(...values), max=signed || overlap ? 1 : Math.max(...values);
  const color=v=>{
    if(!Number.isFinite(v))return "#8a9399";
    const fraction=max===min ? .62 : Math.max(0,Math.min(1,(v-min)/(max-min)));
    return steps[Math.min(steps.length-1,Math.floor(fraction*steps.length))];
  };
  const explain=signed ? "Orange means the two models rank cells in opposing orders. Near white means little agreement. Blue means higher-risk cells tend to coincide." :
    overlap ? "Darker blue means more overlap between the two mapped wet areas. Zero means no overlap and one means the two footprints coincide." :
    "Darker blue means a larger reported value. The scale applies to this metric and its displayed units.";
  return {min,max,steps,color,explain,signed,hasValues:values.length>0};
}
function mapLayer(points, selected = 0, extent = "study") {
  const p = points[selected];
  if (!p) return "";
  const xs=points.map(v=>v.lon), ys=points.map(v=>-v.lat);
  let cx=(Math.min(...xs)+Math.max(...xs))/2, cy=(Math.min(...ys)+Math.max(...ys))/2;
  let width=Math.min(360,Math.max(12,(Math.max(...xs)-Math.min(...xs))*1.24,(Math.max(...ys)-Math.min(...ys))*2.55));
  if (extent==="world") { cx=0;cy=0;width=360; }
  if (extent==="site") { cx=p.lon;cy=-p.lat;width=11; }
  const height=width===360 ? 180 : width/2.1, radius=width/135;
  cx=Math.max(-180+width/2, Math.min(180-width/2,cx));cy=Math.max(-90+height/2,Math.min(90-height/2,cy));
  const scale=mapScale(points,p.metric || "");
  const amount=v=>esc(v.toLocaleString("en-US",{maximumSignificantDigits:5}))+ (p.unit ? " "+esc(p.unit) : "");
  const has=v=>Number.isFinite(v.value);
  let legend;
  if (!scale.hasValues) legend="Gray circles show locations without a numerical reading.";
  else if (scale.min===scale.max) legend="Blue circles mark the recorded value of "+amount(scale.min)+".";
  else {
    const palette=scale.steps.map((color,i)=>color+" "+(20*i)+"% "+(20*i+20)+"%").join(",");
    legend='<div class="atlas-scale"><span>'+amount(scale.min)+'</span><i style="background:linear-gradient(to right,'+palette+')" aria-hidden="true"></i><span>'+amount(scale.max)+'</span></div>'+esc(scale.explain);
  }
  const shapes=points.map((v,i)=>'<circle data-point="'+i+'" cx="'+v.lon+'" cy="'+(-v.lat)+'" r="'+radius+'" style="fill:'+scale.color(v.value)+'" stroke="#334a58" stroke-width="'+radius/6+'"><title>'+esc(v.name)+' · '+(has(v)?amount(v.value):"Location only")+'</title></circle>').join("");
  const track=points.length>1 && points.every(v=>/observed best-track/.test((v.metric || "").toLowerCase())) ?
    '<polyline fill="none" stroke="#6f8191" stroke-width="'+width/620+'" points="'+points.map(v=>v.lon+','+(-v.lat)).join(" ")+'"/>' : "";
  return '<label class="chart-select">Map extent<select data-map-extent>'+
    [["study","Study area"],["world","World"],["site","Selected location"]].map(([val,label])=>'<option value="'+val+'" '+(extent===val?'selected':'')+'>'+label+'</option>').join("")+
    '</select></label><p class="chart-caption">'+esc(p.metric)+'</p><svg class="atlas-map" style="max-height:68vh" viewBox="'+
    [cx-width/2,cy-height/2,width,height].join(" ")+'" role="img" aria-label="'+esc(p.metric)+' mapped locations"><path d="'+worldBoundaries+'" fill="#e5e8e6" stroke="#8c999e" stroke-width="'+width/1400+'"/>'+
    track+shapes+'<circle pointer-events="none" cx="'+p.lon+'" cy="'+(-p.lat)+'" r="'+radius*1.65+'" fill="none" stroke="#162a37" stroke-width="'+radius/3+'"/></svg>'+
    '<div class="chart-caption">'+legend+(scale.hasValues && points.some(v=>!has(v)) ? ' Gray markers have no numeric reading.' : '')+'</div>'+
    '<p class="chart-caption">'+points.length+' mapped '+(points.length===1?'record':'records')+'. The outlined marker is the selected location.</p>'+
    '<label class="chart-select">Location<select data-map-site>'+points.map((v,i)=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+esc(v.name)+'</option>').join("")+'</select></label>'+
    '<p><strong>'+esc(p.name)+'</strong> · '+(has(p)?amount(p.value):'Location only')+'</p><p class="chart-caption">'+esc(p.scope)+'</p>';
}
function wireMap(body,layers,choice,atlas=null) {
  let selected=0, extent="study";
  const draw=()=>{
    const sites=layers[Number(choice?.value||0)]?.sites || [];
    const matched=atlas?.sites?.findIndex(s=>Math.abs(s.lat-sites[selected]?.lat)<.006 && Math.abs(s.lon-sites[selected]?.lon)<.006);
    body.innerHTML=mapLayer(sites,selected,extent);
    if(extent!=="site" || !(matched>=0))return;
    const controls=[body.querySelector('[data-map-extent]')?.closest('label'),body.querySelector('[data-map-site]')?.closest('label')].filter(Boolean);
    body.replaceChildren(...controls);
    body.insertAdjacentHTML('beforeend',outputMap(atlas,matched,true));
    wireOutputMap(body.querySelector('[data-output-map]'),atlas);
  };
  if(choice)choice.onchange=()=>{selected=0;draw();};
  body.onchange=e=>{
    if(e.target.matches("[data-map-extent]")) { extent=e.target.value; draw(); body.querySelector("[data-map-extent]")?.focus(); }
    if(e.target.matches("[data-map-site]")) { selected=Number(e.target.value); draw(); body.querySelector("[data-map-site]")?.focus(); }
  };
  body.onclick=e=>{const node=e.target.closest("[data-point]");if(node){selected=Number(node.dataset.point);draw();}};
  draw();
}
function scienceFigures(figures) {
  return (figures || []).filter(f=>/^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/.test(f.dataUrl)).map(f=>
    '<figure class="panel science-map-figure"><h3>'+esc(f.title)+'</h3><figcaption>'+esc(f.caption)+'</figcaption><details><summary><img loading="lazy" alt="'+esc(f.title)+'" src="'+f.dataUrl+'"/><span>Enlarge map or restore overview</span></summary></details>'+'</figure>').join("");
}
function rankExplanation() {
  return '<section class="interpretation"><h3>What does rank agreement mean?</h3><p>Take the burnable cells around one community and sort them from lowest to highest burn probability. Spearman’s rank correlation compares that ordering across the two maps. A score of +1 means the order matches, 0 means there is no consistent ordering, and −1 means the order reverses.</p><p>Two maps can agree about which cells face the greatest danger while assigning different burn probabilities. Observed-fire checks test a different question: whether burned cells had higher modeled risk.</p></section>';
}
function validationCoverage(p) {
  const items=p.validationCoverage||[];
  if (!items.length) return "";
  return '<section class="coverage-matrix panel"><h3>What has been tested?</h3><p>Open a question for the result and the next test. “Measured” means the team ran a comparison within the stated scope. A measured result can still miss its target.</p>' +
    items.map(item=>'<details class="coverage-item"><summary><span><strong>'+esc(item.dimension)+'</strong><span class="coverage-question">'+esc(item.question)+'</span></span><span class="coverage-badge '+(item.status==="Measured"?"measured":item.status==="Partial"?"partial":"needed")+'">'+esc(item.status)+'</span></summary><div class="coverage-detail"><p>'+esc(item.evidence)+'</p><h4>Next test</h4><p>'+esc(item.next)+'</p></div></details>').join("")+'</section>';
}
function explanationPage(p) {
  return (globalThis.ModelStudy?.explain(p)||'')+explainOutput(p)+'<section class="panel driver-guide"><h2>Why estimates may differ</h2><p>These are possible explanations to test. Open a comparison to see how to check it.</p>'+
    p.explanation.comparisons.map((c,i)=>'<details class="scope-group"'+(i?'':' open')+'><summary>'+esc(c.title)+'</summary><div class="test-grid">'+
    [["Possible model effect",c.model],["Benchmark limitation",c.benchmark],["How to test it",c.test]].map(([label,text])=>'<div><h4>'+label+'</h4><p>'+esc(text)+'</p></div>').join("")+'</div></details>').join("")+
    '<a class="button" href="'+href("climatecheck",p.id,"validation")+'">Open validation</a></section>';
}
function explainOutput(p) {
  const info=p.explanation;
  if(!info)return "";
  return '<section id="explainability" tabindex="-1" class="panel driver-guide"><div class="eyebrow">Explainability · Explain a model output</div><h2>'+esc(info.metric)+' <small class="meta">'+esc(({fraction:'0–1',index:'index score'})[info.units]||info.units)+'</small></h2>'+
    '<p>Explore how each factor can change the estimate. The relative contribution at a particular site requires a verified rerun for that location.</p>'+
    '<div class="driver-grid">'+info.drivers.map((entry,i)=>'<details'+(i===0?" open":"")+'><summary><small>0'+(i+1)+'</small> '+esc(entry.name)+'</summary><p>'+esc(entry.detail)+'</p></details>').join("")+
    '</div><p class="driver-limit">'+esc(info.limit)+'</p></section>';
}

function keyCheck(p) {
  const match={wildfire:/Burn-footprint ranking/,flood:/Harvey rainfall replay/,wind:/ERA5 annual-maximum/,
    hurricane:/Poleward displacement/,hail:/Extreme radar hail/,cvar:/Average damage share/}[p.id];
  if(!match)return -1;
  return (p.validation||[]).findIndex(r=>match.test(r.metric));
}
function validationLead(p) {
  const index=keyCheck(p), r=p.validation?.[index];
  if(!r)return "";
  const title={wildfire:"Could the simulation identify where fire burned?",flood:"How close were predicted depths during Harvey?",
    hurricane:"Did storms follow the observed path?",wind:"How well did the weather grid capture peak winds?",
    hail:"Are extreme hail reports reliable?",cvar:"Did the model predict the damage in Florida?"}[p.id];
  const plain=p.id==="wildfire"? p.validationSummary?.find(item=>item.title.includes("cells that burned"))?.text:null;
  return '<section class="result-lead"><div><div class="eyebrow">Key check · '+esc(r.metric)+'</div><h2>'+esc(title)+'</h2>'+
    '<p>'+esc(plain || r.interpretation)+'</p></div><div><b>'+esc(r.value)+'</b>'+
    (p.id==="flood"?'<span>'+esc(r.baseline)+'</span>':"")+
    '<button type="button" data-check-index="'+index+'">See check '+(index+1)+' ↓</button></div></section>';
}
function comparisonPanel(p) {
  const groups=p.explanation?.comparisons || [];
  if(!groups.length) return "";
  const readings=p.validation||[], hasResults=!!readings.length;
  const first=Math.max(0,groups.findIndex(g=>g.indices.includes(keyCheck(p))));
  const ordered=[groups[first],...groups.filter((_,i)=>i!==first)];
  const chart=(group,i)=>'<article data-comparison="'+i+'" '+(i?"hidden":"")+'>'+
    (hasResults?'<div class="study-list">'+group.indices.map(j=>{
      const r=readings[j];
      return '<button type="button" data-check-index="'+j+'"><span>'+esc(r.metric)+'</span><strong>'+esc(r.value)+'</strong><small>See check '+(j+1)+' ↓</small></button>';
    }).join("")+'</div>':"")+
    '<div class="test-grid">'+[["Possible model effect",group.model],["Benchmark limitation",group.benchmark],["How to test it",group.test]].map(([label,value])=>'<div><h4>'+label+'</h4><p>'+esc(value)+'</p></div>').join("")+'</div></article>';
  return '<section class="panel compare-panel"><div class="eyebrow">'+(hasResults?readings.length+' documented checks':'Validation plan · No results yet')+'</div>'+
    '<h2>'+(hasResults?'Where could differences come from?':'How will we check this model?')+'</h2>'+
    '<p>'+(hasResults?'Choose a comparison to see the measurements. The explanations below are hypotheses to test.':'These potential sources of error guide the first independent comparison.')+'</p>'+
    (groups.length>1?selectList("Compare","data-compare-choice",ordered.map(g=>g.title)):"")+
    '<div aria-live="polite">'+ordered.map(chart).join("")+'</div></section>';
}
function depthGrid(p) {
  const d=p.depthDiagnostic;
  if(p.id!=="flood"||d?.cells?.length!==24||d.all?.n!==114||d.all.mae!==0.762||d.floor!==0.604)return "";
  const tile=(v,i)=>{
    if(!v)return '<span class="dry-slot" aria-hidden="true"></span>';
    const west=(959-i%8)/10,south=(298-Math.floor(i/8))/10;
    const where=west.toFixed(1)+"–"+(west-.1).toFixed(1)+"°W · "+south.toFixed(1)+"–"+(south+.1).toFixed(1)+"°N";
    const message=where+" · "+v.n+" marks. Average error "+v.mae.toFixed(3)+" m. Too deep at "+v.deep+" of "+v.n+" marks. This block accounts for "+v.share+"% of total absolute error.";
    const cm=Math.round(v.mae*100);
    const band=cm<=50?0:cm<=100?1:cm<=150?2:3;
    return '<button type="button" class="depth-band-'+band+'" data-depth-tile="'+i+'" aria-label="'+esc(message)+'" aria-pressed="false">'+Math.round(v.mae*100)+'</button>';
  };
  const bars=[[d.focus,"Two adjoining blocks"],[d.rest,"Rest of the pilot"],[d.all,"All surveyed locations"]].map(([v,label])=>
    '<div class="depth-row"><span>'+label+' · '+v.n+' marks</span><strong>'+v.mae.toFixed(3)+' m</strong>'+
    '<div><i style="width:'+Math.min(100,v.mae/1.5*100).toFixed(2)+'%"></i></div></div>').join("");
  return '<section class="panel depth-study"><div class="eyebrow">Buffalo Bayou · Houston · Hurricane Harvey, 2017</div>'+
    '<h2>Where did the model miss the water depth?</h2><p>Two adjoining blocks accounted for <strong>'+d.focus.share+
    '% of the total error</strong> across just '+d.focus.n+' of '+d.all.n+' marks. The model put the water too deep at '+d.focus.deep+' of those '+d.focus.n+' locations.</p>'+
    '<div class="depth-layout"><div><h3>Average error in centimeters</h3>'+
    '<div class="depth-axis"><span>95.9°W</span><span>North ↑</span><span>95.1°W</span></div>'+
    '<div class="depth-tiles" role="group" aria-label="Average absolute depth error by survey block">'+d.cells.map(tile).join("")+'</div>'+
    '<div class="depth-legend">'+['0–50','51–100','101–150','Over 150'].map((v,i)=>'<span><i class="depth-band-'+i+'"></i>'+v+'</span>').join("")+'</div>'+
    '<p class="meta">Each block spans 0.1° of latitude and longitude. Blank blocks have fewer than five marks. All marks count in the totals.</p>'+
    '<p data-depth-detail aria-live="polite">Select a colored block to see its survey count and error. The two outlined blocks are the focus of this check.</p></div>'+
    '<div><h3>Average error in meters</h3>'+bars+'<p class="meta">The vertical line marks the 0.50 m target. The averages count errors in either direction.</p>'+
    '<details><summary>Would adding more water solve it?</summary><p>No. Even if every underestimate disappeared, keeping the overestimates would leave an average error of '+d.floor.toFixed(3)+' m. Check whether blocked drainage or an outlet constraint caused water to back up.</p></details></div></div>'+
    '<p class="meta">We selected the two blocks after examining the results. This diagnostic reuses 114 surveyed depths from the rainfall replay. The earlier design-storm comparison used 144 marks. A new event is needed to test whether the pattern recurs.</p></section>';
}
function wireDepthGrid(root) {
  const detail=root.querySelector("[data-depth-detail]");
  if(!detail)return;
  const buttons=root.querySelectorAll("[data-depth-tile]");
  for(const button of buttons){
    button.onclick=()=>{
      for(const other of buttons)other.setAttribute("aria-pressed",String(button===other));
      detail.textContent=button.getAttribute("aria-label");
    };
  }
}
function validationReport(p) {
  const g = p.modelGuide || {},
    rs = p.validation || [],
    charts = p.charts || [];
  return (
    '<div class="validation-report" data-model="' +
    esc(p.id) +
    '">' +
    validationLead(p) + (globalThis.ModelStudy?.compare(p)||"") + depthGrid(p) + exhibitButtons(p) + comparisonPanel(p) +
    (p.validationSummary?.length ? '<section class="interpretation"><h3>How the model performed</h3>'+p.validationSummary.map(r=>'<h4>'+esc(r.title)+'</h4><p>'+esc(r.text)+'</p>').join('')+'</section>' : g.synthesis
      ? '<div class="interpretation"><h3>What the checks show</h3><p>' +
        esc(g.synthesis) +
        "</p></div>"
      : "") +
    (p.id === "wildfire" ? rankExplanation() : "") +
    validationCoverage(p) +
    (charts.length && (!globalThis.ModelStudy || charts.some(c=>c.series.filter(r=>Number.isFinite(r.value)).length<2))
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
    (p.outputAtlas ? outputMap(p.outputAtlas) : scienceFigures(p.figures)) +
    (p.validationGlossary?.length ? '<details class="panel glossary"><summary>How to read the measures</summary><dl>'+p.validationGlossary.map(t=>'<dt>'+esc(t.term)+'</dt><dd>'+esc(t.meaning)+'</dd>').join('')+'</dl></details>':'') +
    (rs.length
      ? '<div class="section-head"><h3>Validation evidence</h3><span class="meta">' +
        rs.length +
        ' results</span></div><label class="check-search">Find a result <input type="search" placeholder="Search by location, metric, or benchmark" data-check-search></label><p class="meta" role="status" data-check-total></p><div class="validation-records">' +
        rs
          .map(
            (r, i) =>
              '<details class="validation-row" data-check="'+i+'" ' +
              (i === 0 ? "open" : "") +
              "><summary><span>" +
              '<small>Check '+(i+1)+' · </small>'+esc(r.metric) +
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
              "</div></details>",
          )
          .join("") +
        "</div>"
      : '<p class="empty">No verified validation reading in this snapshot.</p>') +
    "</div>"
  );
}
function wireResearchViews() {
  wireExhibits();
  document.querySelectorAll("[data-scope-toggle]").forEach(button=>{
    const groups=[...button.closest(".model-scope").querySelectorAll(".scope-group")];
    const sync=()=>{button.textContent=groups.every(d=>d.open)?"Collapse all":"Expand all";};
    groups.forEach(d=>d.ontoggle=sync);
    button.onclick=()=>{const open=groups.some(d=>!d.open);groups.forEach(d=>d.open=open);sync();};
    sync();
  });
  document.querySelectorAll(".validation-report").forEach(root=>{
    wireDepthGrid(root);
    const choice=root.querySelector("[data-compare-choice]");
    if(choice)choice.onchange=()=>root.querySelectorAll("[data-comparison]").forEach(panel=>panel.hidden=Number(panel.dataset.comparison)!==choice.selectedIndex);
    const field=root.querySelector("[data-check-search]");
    const checks=[...root.querySelectorAll("[data-check]")];
    const terms=checks.map(row=>row.textContent.toLowerCase());
    if(field)field.oninput=()=>{
      const words=field.value.trim().toLowerCase().split(/\s+/);
      checks.forEach((d,i)=>d.hidden=!words.every(word=>terms[i].includes(word)));
      root.querySelector("[data-check-total]").textContent=field.value?checks.filter(d=>!d.hidden).length+" of "+checks.length+" checks match":"";
    };
    root.querySelectorAll("[data-check-index]").forEach(button=>button.onclick=()=>{
      const row=checks[Number(button.dataset.checkIndex)];
      if(!row)return;
      if(field){field.value="";field.oninput();}
      row.open=true;
      row.querySelector("summary").focus({preventScroll:true});
      row.scrollIntoView({block:"start"});
    });
  });
  document.querySelectorAll("[data-framework]").forEach(el => {
    const model = rows("climatecheck").find(row => row.id === el.dataset.framework);
    if (model) ModelFramework.bind(el, model);
  });
  const copyPrompt = document.querySelector("[data-copy-combined-prompt]");
  if (copyPrompt) copyPrompt.onclick = async () => {
    try {
      await navigator.clipboard.writeText(data.combinedReviewPrompt);
      announce("Combined progress prompt copied.");
    } catch {
      window.prompt("Copy the combined progress prompt", data.combinedReviewPrompt);
    }
  };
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
    const output=el.querySelector('[data-output-map]');
    if(output)wireOutputMap(output,p.outputAtlas);
    if(body)wireMap(body,mapLayers(p.mapPoints),el.querySelector("[data-map-layer]"),p.outputAtlas);
  });
  document.querySelectorAll("[data-meter]").forEach((el) => {
    const account = data.usage?.accounts?.find(
      (a) => a.id === el.dataset.meter,
    );
    if (!account) return;
    const choice = el.querySelector("select"),
      target = el.querySelector("[data-meter-body]");
    const throttle = document.getElementById("subscription-throttle");
    const draw = () => {
      target.innerHTML = weeklyMeter(
        account.windows[Number(choice?.value || 0)], account.id, throttle?.routing,
      );
    };
    throttle?.addEventListener("routingchange",draw);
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
  if (!(end > start))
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
    "</text></g></svg>" +
    (points.length===1?'<p class="chart-caption">One recorded observation · '+esc(usagePercent(points[0].usedPercent))+' used at '+esc(time(points[0].at))+'. The trend begins with the next reading.</p>':"")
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
    "<details><summary>Recorded host budget estimates</summary><p>These dated local readings estimate spending room in percentage points of the provider allowance. The Studio scheduler records the shared turn counts above.</p>" +
    '<div class="tablewrap"><table class="evidence-table"><thead><tr><th>Scheduler</th><th>Budget points left</th><th>Updated</th></tr></thead><tbody>' +
    budgets
      .map(
        (b) =>
          "<tr><td>" +
          esc(usageHost(b.workflow)) +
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
function weeklyMeter(w, accountId, routing) {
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
  if (Number.isFinite(w.aiwCeilingAtReading) && !expired) {
    const a=routing?.laptop, b=routing?.studio;
    const focus=!routing?.pending && a?.mode==="weekly_focus" && b?.mode==="weekly_focus" &&
      a.ticket && a.ticket===b.ticket && a.provider===b.provider && Math.min(a.reset,b.reset)*1000>Date.now();
    const sameWeek=focus && accountId===a.provider && w.scope==="All models" &&
      Math.abs(Date.parse(w.resetAt)-a.reset*1000)<90000 && Math.abs(Date.parse(w.resetAt)-b.reset*1000)<90000;
    if(sameWeek && w.usedPercent<100){
      html+='<p class="reading-note"><strong>Throttle active on both Macs · 100% weekly ceiling.</strong> The automatic ceiling of '+
        esc(usagePercent(w.aiwCeilingAtReading))+' is temporarily suspended. Pending calls and provider limits still apply.</p>';
    }else if(focus && a.provider!==accountId){
      html+='<p class="reading-note">New work is directed to another subscription while the throttle is active.</p>';
    }else{
      html+='<p class="reading-note">Automatic weekly ceiling at this reading · <strong>'+
        esc(usagePercent(w.aiwCeilingAtReading))+'</strong>. A throttle can override this setting. Outstanding calls and other limits affect availability.</p>';
    }
  }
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
  return html + usageBudget(w);
}
function pacingPanel(window) {
  if(!window || !window.observedAt || !Number.isFinite(window.usedPercent))return "";
  const stamp=Date.parse(window.observedAt);
  if(!Number.isFinite(stamp) || Math.abs(Date.now()-stamp)>15*60*1000)return "";
  if(window.dispatches?.length){
    if(Math.abs(Date.now()-stamp)>5*60*1000)return "";
    const lines=window.dispatches.map(item=>{
      const project=records().find(p=>p.group===item.group && p.id===item.project);
      const title=project?.name || (item.project==="high_res_met"?"Meteorological modeling":item.project);
      const label=item.state==="sent"?"Dispatched":"Reserved";
      return '<span><b>'+esc(title)+'</b> '+label+' · '+esc(time(item.started))+'</span>';
    }).join("");
    return '<section class="panel pacing-overview"><div class="eyebrow">'+esc(window.label)+' · '+esc(window.usedPercent)+'% used this week</div><h3>Turns awaiting a completion record</h3><div class="pace-slots">'+lines+'</div><p class="meta">Checked '+esc(time(window.observedAt))+'. A reservation holds capacity. A dispatched turn has reached the provider. The next budget estimate depends on how much these turns use.</p></section>';
  }
  const priority={climatecheck:"ClimateCheck has priority",academic:"Academic has priority",either:"Either AIW can go next"}[window.priority];
  if(!priority)return "";
  const opportunities=[[window.researchAt,"Research"],[window.reviewAt,"Review"]].filter(([at])=>at&&Number.isFinite(Date.parse(at)));
  if(!opportunities.length)return "";
  return '<section class="panel pacing-overview"><div class="eyebrow">'+esc(window.label)+' · '+esc(window.usedPercent)+'% used this week</div>'+
    '<h3>'+priority+'</h3><p>'+esc(window.activeTurns)+' active '+(window.activeTurns===1?'turn':'turns')+' on this account at the last check. The AIWs spread the remaining allowance over the week.</p>'+
    '<div class="pace-slots">'+opportunities.map(([at,label])=>'<span><b>'+label+'</b> '+(Date.parse(at)<=stamp?'Budget available at last check':'Estimated from '+esc(time(at)))+'</span>').join("")+'</div>'+
    '<p class="meta">Checked '+esc(time(window.observedAt))+'. These are alternative estimates if usage holds steady. Starting either task changes the budget for the other. Inputs and compute must also be ready.</p></section>';
}
function researchEstimates(rows,now=Date.now()) {
  const active=(rows||[]).filter(r=>now-Date.parse(r.observedAt)>=0&&now-Date.parse(r.observedAt)<600000);
  if(!active.length)return "";
  return '<section class="panel flow"><h2>When can research start?</h2><p>Both AIWs pace work across the week. Even with weekly capacity left, a request may need to wait for its share of the budget or for the other AIW to take a turn.</p>'+
    '<div class="pace-slots">'+active.map(r=>{
      const priceTime=Date.parse(r.earliest);
      const state=!r.earliest?"No opening in the next 20 minutes at last check":priceTime<=Date.parse(r.observedAt)?"Budget available at last check":priceTime<=now?"Due for another check":"First estimated opening around "+time(r.earliest);
      return '<span><b>'+esc(r.label)+'</b> '+esc(state)+'<br>'+r.count+' recent research request'+(r.count===1?'':'s')+' · '+esc(r.usedPercent)+'% used this week</span>';
    }).join('')+'</div><p class="meta">Checked '+esc(time(active[0].observedAt))+'. The scheduler tested recent requests against a copy of the budget. A project can appear on both accounts. Estimates assume unchanged usage. They do not reserve a turn. Input, account, and compute checks still apply.</p></section>';
}
function progressComparison(timeline,stamp) {
  const end=Date.parse(stamp);
  if(!Number.isFinite(end)||!timeline?.projects?.length)return "";
  const counts={academic:{},climatecheck:{}};
  let missing=false;
  for(const project of timeline.projects) {
    const total=counts[project.group];
    if(!total)continue;
    if(project.coverage!=="complete")missing=true;
    for(const item of project.events||[]) {
      const age=end-Date.parse(item.at);
      if(!(age>=0&&age<86400000))continue;
      const key=item.action&&item.status&&({iteration:"Turn filed",maintenance:"Maintenance filed",setup:"Increment filed"})[item.action]===item.status
        ?item.action:item.status;
      total[key]=(total[key]||0)+1;
    }
  }
  const cc=counts.climatecheck,ac=counts.academic;
  const line=(name,label)=>'<p><strong>'+name+'</strong> · '+label+'</p>';
  const number=(n,label)=>(n||0)+' '+label+(n===1?'':'s');
  return '<section class="panel flow"><h2>Research outcomes over 24 hours</h2>'+
    line('ClimateCheck',number(cc.iteration,'completed model iteration')+', '+number(cc.setup,'setup result')+', and '+number(cc.maintenance,'completed maintenance task'))+
    line('Academic',number(ac['Article advanced'],'article advance')+' and '+number(ac.Prerequisite,'prerequisite result'))+
    '<p>Also recorded · '+number((cc.Blocked||0)+(cc["Maintenance · blocked"]||0),'blocked ClimateCheck attempt')+
    ', '+number(cc.Interrupted,'interrupted ClimateCheck attempt')+', and '+number(ac.Interrupted,'interrupted Academic attempt')+'.</p>'+
    '<p class="meta">Through '+esc(time(stamp))+'. These are timeline entries. A model iteration and an article advance use different checks. Neither the counts nor the dispatch shares measure scientific quality.'+
    (missing?' Some project histories are incomplete.':'')+'</p></section>';
}
function turnAllocationPanel(allocation, projects = []) {
  let html = '<section class="panel flow"><h2>Turns by AIW</h2><p>When both portfolios have eligible work, they alternate turns toward a 50% share each. Near a reset, one can use expiring capacity while the other is idle. Those extra turns appear here and do not reduce its share next week. Each portfolio rotates among its active projects.</p>';
  const models = projects.filter(p => p.group === "climatecheck").length;
  const academic = projects.filter(p => p.group === "academic");
  if (models && academic.length) {
    const papers = academic.reduce((count,p) => count + (p.papers?.length || 0), 0);
    html += '<p>ClimateCheck tracks ' + models + ' models. Academic tracks ' + papers + ' papers across ' +
      academic.length + ' projects. Research, reviews, and maintenance all draw from the portfolio’s turns.</p>';
  }
  if (!allocation) return html + '<p class="empty">A verified count from the Studio scheduler is unavailable for this snapshot.</p></section>';
  const portfolios = allocation.portfolios;
  const total = portfolios.academic.sent + portfolios.climatecheck.sent;
  const day = allocation.lastDay;
  if(day && ["climatecheck","academic"].every(host=>["sent","completed"].every(k=>{
    const n=day.portfolios?.[host]?.[k];return Number.isSafeInteger(n)&&n>=0;
  }))){
    html+='<h3>Calls started in the last 24 hours</h3><div class="tablewrap"><table class="evidence-table"><thead><tr><th>AIW</th><th>Completed</th><th>Awaiting receipt</th></tr></thead><tbody>';
    for(const host of ["climatecheck","academic"]){
      const row=day.portfolios[host];
      html+='<tr><th scope="row">'+esc(usageHost(host))+'</th><td>'+row.completed+'</td><td>'+row.sent+'</td></tr>';
    }
    html+='</tbody></table></div><p class="meta">Through '+esc(time(day.observedAt))+
      '. Completion means the provider call ended. A call can cover research, setup, a review, or session compression. See the research outcomes below for what changed.</p>';
  }
  html += '<h3>Weekly allocation</h3><div class="tablewrap"><table class="evidence-table"><thead><tr><th>AIW</th><th>Dispatches</th><th>Share of dispatches</th><th>Reserved</th></tr></thead><tbody>';
  for (const host of ["climatecheck","academic"]) {
    const row = portfolios[host];
    html += '<tr><th>' + esc(usageHost(host)) + '</th><td>' + esc(row.sent) + '</td><td>' +
      (total ? esc(usagePercent(100*row.sent/total)) : "—") + '</td><td>' + esc(row.reserved) + '</td></tr>';
  }
  return html + '</tbody></table></div><p class="meta">Week of ' + esc(time(allocation.weekStart)) +
    ' · Tracking began ' + esc(time(allocation.activeSince)) + ' · Recorded ' + esc(time(allocation.observedAt)) +
    '</p><p>A dispatch counts when the scheduler records a provider attempt. Failed calls and attempts with an unconfirmed outcome count. Reservations are admitted work awaiting a recorded dispatch.</p></section>';
}
function includedBenefitsPanel(benefits) {
  if (!benefits?.length) return '';
  const money = n => new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
  const providerPages = {
    'claude-duet-weekly': ['Open Claude Duet', 'https://claude.ai/duet'],
    'claude-ultra-api': ['Open Claude billing', 'https://claude.ai/settings/billing'],
    'openai-personal-api': ['Open ChatGPT billing', 'https://chatgpt.com/settings/billing'],
    'openai-academic-api': ['Check OpenAI eligibility', 'https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions'],
    'openai-personal-banked-reset': ['How to use a banked reset', 'https://help.openai.com/en/articles/20001498-how-resets-work-in-codex'],
  };
  const body = benefits.map(b => {
    const expired = [b.resetAt,b.expiresAt].some(end => end && Date.parse(end) <= Date.now());
    let balance = "Grant balance unverified";
    if (expired) balance = "Awaiting a new balance reading";
    else if (b.eligibility === "verified" && b.currency === "USD" && Number.isFinite(b.remaining)) {
      balance = money(b.remaining) + " at last check";
      if (Number.isFinite(b.amount)) balance += " of " + money(b.amount);
    } else if (b.eligibility === "verified" && b.unit === 'reset' && Number.isInteger(b.remaining) && b.remaining >= 0) {
      balance = b.remaining + (b.remaining === 1 ? ' reset' : ' resets') + ' at last check';
    }
    const scope = [];
    if (!expired && b.eligibility === "verified" && Number.isFinite(b.remaining24h)) scope.push(money(b.remaining24h) + " available in the 24-hour window at last check.");
    if (Number.isFinite(b.planMaximum)) scope.push("Plan maximum " + money(b.planMaximum) + " per billing period.");
    if (b.resetAt) scope.push((Date.parse(b.resetAt) <= Date.now() ? "Period ended " : "Period ends ") + time(b.resetAt) + ".");
    if (b.expiresAt && b.expiresAt !== b.resetAt) scope.push("Offer ends " + time(b.expiresAt) + ".");
    if (b.observedAt) scope.push("Checked " + time(b.observedAt) + ".");
    const access = b.routeStatus === 'native_only' ? 'Provider app only' :
      b.routeStatus === 'unverified' ? 'Awaiting free-only billing verification' : '';
    const providerPage = Object.hasOwn(providerPages, b.id) && providerPages[b.id];
    const link = providerPage ? '<br><a href="' + providerPage[1] + '" target="_blank" rel="noopener noreferrer">' + providerPage[0] + '</a>' : '';
    const duet = b.id === 'claude-duet-weekly';
    const age = Date.now() - Date.parse(b.observedAt);
    const staleDuet = duet && (!Number.isFinite(age) || age < 0 || age >= 86400000);
    const dailyEnd = Date.parse(b.reset24hAt);
    if (duet && !expired && !staleDuet && dailyEnd > Date.now() && b.limit24h > 0 &&
        Number.isFinite(b.remaining24h) && Number.isFinite(b.remaining)) {
      const resets = Math.max(0, Math.ceil((Date.parse(b.resetAt)-dailyEnd)/86400000));
      const usable = Math.min(b.remaining,b.remaining24h+resets*b.limit24h);
      scope.push("Daily reset " + time(b.reset24hAt) + ".");
      if (Number.isFinite(usable)) scope.push("At most " + money(usable) + " usable before the weekly reset at this reading.");
    }
    if (duet && (staleDuet || dailyEnd <= Date.now())) {
      scope.splice(0,scope.length,...scope.filter(x=>!x.includes("24-hour window")));
      scope.unshift("Refresh both balances in Claude before starting a task.");
    }
    const queue = duet && !expired && b.eligibility === "verified" && b.routeStatus === "native_only"
      ? '<details><summary>Choose the next Duet task</summary><p>On the laptop, open <strong>Next Duet task.command</strong> in the workflow_academic folder. It checks both portfolios, skips recorded submissions, and shows an eligible public research task.</p><p>Check the promotion and 24-hour balance in Claude. Keep paid usage credits off. Wait for the handoff before submitting once, then paste the task link into the launcher.</p></details>' : "";
    const task = b.preparedTask && !expired ? '<details><summary>Read the prepared task</summary><p class="meta">Sign in to Duet first. Submit this task through the project’s reserved AIW turn.</p>' +
      b.preparedTask.split(/\n\s*\n/).map(p => '<p>' + esc(p) + '</p>').join('') + '</details>' : '';
    return '<tr><th>' + esc(b.name) + '</th><td>' + esc(balance) + '<small>' + esc(scope.join(" ")) +
      '</small></td><td>' + (access ? '<strong>' + esc(access) + '</strong><br>' : '') + esc(b.note || "") + link + queue + task + '</td></tr>';
  }).join("");
  return '<section class="panel flow"><h2>Included and promotional credits</h2><div class="tablewrap"><table class="evidence-table"><thead><tr><th>Benefit</th><th>Balance</th><th>Where it can be used</th></tr></thead><tbody>' +
    body + '</tbody></table></div></section>';
}
function accountAuditPanel(audit) {
  if (!audit) return "";
  const rows = ["climatecheck","academic"].map(host => {
    const r = audit[host];
    return '<tr><th>' + esc(usageHost(host)) + '</th>' + [r.researchCompleted,r.researchInterrupted,r.reviews,r.maintenance]
      .map(n => '<td>' + esc(n) + '</td>').join("") + '</tr>';
  }).join("");
  return '<section class="panel flow"><h2>' + esc(audit.label) + ' usage audit</h2><p class="meta">Audited ' +
    esc(time(audit.observedAt)) + ' · Period began ' + esc(time(audit.windowStart)) + '</p><p>' + esc(audit.summary) +
    '</p><div class="tablewrap"><table class="evidence-table"><thead><tr><th>AIW</th><th>Research completed</th><th>Research interrupted</th><th>Review turns</th><th>Maintenance turns</th></tr></thead><tbody>' +
    rows + '</tbody></table></div><p>' + esc(audit.limitations) + '</p></section>';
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
  html += researchEstimates(u.researchEstimates) + pacingPanel(u.pacing) + turnAllocationPanel(u.turnAllocation, data.projects) + progressComparison(data.iterationTimeline,data.generatedAt) + accountAuditPanel(u.latestAudit) + includedBenefitsPanel(u.includedBenefits);
  if (!accounts.length)
    return html + '<p class="empty">No provider meter has been verified.</p>';
  html +=
    '<p class="reading-note">' +
    esc(
      u.note ||
        "Subscriptions are shared across the AIWs and interactive sessions.",
    ) +
    "</p>";
  html+='<section class="panel flow"><h2>Weekly AIW reserve</h2><p>Personal accounts start with a 75% usage ceiling. It rises to 90% as the final six hours approach. During those six hours, the weekly ceiling is 100%. For ordinary new work, both AIWs check academic OpenAI first. In the final six hours, the eligible subscription with the earliest reset takes priority. An active throttle overrides this order until the selected account exhausts its weekly allowance or resets. Provider limits and the included-only rule still apply.</p><p>Each workflow reserves its estimated call cost before starting. Interactive use and calls in progress can change the balance before the provider reports it.</p></section>';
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
  let hiddenLevel=0;
  text=String(text||"").split(/\r?\n/).filter(line=>{
    const h=line.match(/^\s*(#{1,6})\s+(.+?)\s*$/);
    if(h){
      if(hiddenLevel&&h[1].length<=hiddenLevel)hiddenLevel=0;
      if(/^(?:sources?|source notes?|source files?|evidence sources?)\s*:?$/i.test(h[2]))hiddenLevel=h[1].length;
    }
    return !hiddenLevel&&!/^\s*(?:[-*] |#{1,6} )?(?:\*\*)?(?:sources?|source files?)\s*(?:[·:/]|\s—)\s*/i.test(line);
  }).join("\n");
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
  const label = r.kind === "Daily review" ? "Current daily review instructions"
    : r.paired ? "Prompt used for this review" : "Prompt for the two-day review";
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
        "</div>"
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
function projectReviewCard(record, edition) {
  if (edition) {
    const daily=record?.daily;
    if (!daily || edition!==daily.date+'@'+daily.sha256) {
      return '<p class="empty">This dated review is unavailable in the current snapshot. <a href="#reviews">Return to AIW reviews</a></p>';
    }
    return reviewCard(daily);
  }
  if (!record?.daily) return reviewCard(record);
  return reviewCard(record.daily) + (record.paired
    ? '<details class="panel"><summary>Latest two-day assessment · ' + esc(date(record.date)) +
      '</summary>' + reviewCard(record) + '</details>' : '');
}
function dailyScienceSummary(window) {
  let content='';
  for (const group of ['climatecheck','academic']) {
    const editions=window.groups[group]?.editions||{};
    const names=new Map(rows(group).map(p=>[p.id,p.name]));
    let items='';
    for (const [id,digest] of Object.entries(editions)) {
      const daily=data.reviews?.[group]?.[id]?.daily;
      if (!daily || daily.date!==window.day || daily.sha256!==digest || !names.has(id)) {
        items+='<li><strong>'+esc(names.get(id)||id)+'</strong><p>The accepted edition is unavailable in this snapshot.</p></li>';
        continue;
      }
      const passage=daily.passage;
      const hasPassage=passage && Number.isInteger(passage.start) && Number.isInteger(passage.end) &&
        passage.start>=0 && passage.end>passage.start && passage.end<=daily.text.length;
      const excerpt=hasPassage ? daily.text.slice(passage.start,passage.end) : '';
      const link=href(group,id,'review',window.day+'@'+digest);
      items+='<li><h4><a href="'+esc(link)+'">'+esc(names.get(id))+'</a></h4>'+
        (excerpt?'<div class="report-prose">'+reviewText(excerpt)+'</div>':
          '<p>The accepted report contains no scientific passage under its result or direction headings.</p>')+
        '<a href="'+esc(link)+'" aria-label="'+esc('Read the full '+names.get(id)+' review for '+window.day)+'">Read full review</a></li>';
    }
    if (items) content+='<section><h3>'+esc(titles[group])+'</h3><ul class="daily-science-list">'+items+'</ul></section>';
  }
  return content?'<section class="daily-science"><h2>Scientific findings by project</h2>'+content+'</section>':'';
}
function dailyFleetCard(fleet) {
  const latest=fleet?.latest;
  if (!latest?.day) return '';
  const label={collecting:'Waiting for project reports', ready:'Queued for Fix AIW', starting:'Starting Fix AIW',
    running:'Review in progress', queued:'Waiting for included capacity', completed:'Review completed',
    interrupted:'Retry pending', attention:'Repair follow-up pending'};
  function progress(window) {
    return ['climatecheck','academic'].map(group=>{
      const values=window.groups[group], names=new Map(rows(group).map(p=>[p.id,p.name]));
      const missing=values.missing.map(id=>names.get(id)||id).join(', ');
      const count=values.expected===null ? 'Roster pending' : values.accepted+' of '+values.expected+' accepted';
      return '<p><strong>'+esc(titles[group])+'</strong> · '+esc(count)+
        (missing?' · Waiting for '+esc(missing):'')+'</p>'+
        (group==='climatecheck'&&window.setupProjects?.length?'<p class="meta">Additional setup activity included for '+
          window.setupProjects.map(id=>'<a href="'+href('climatecheck',id,'review')+'">'+esc(names.get(id)||id)+'</a>').join(', ')+'.</p>':'');
    }).join('');
  }
  let out='<article class="panel flow"><div class="card-top"><h2>Combined daily review</h2>'+
    pill(label[latest.status]||'Waiting')+'</div><p class="meta">Window ending '+esc(latest.day)+
    ' at 6 a.m. Mountain time</p>'+progress(latest);
  if (latest.phase) out+='<p>'+esc(latest.phase)+'</p>';
  if (latest.admission) out+='<p>'+esc(latest.admission)+'</p>';
  if (latest.retryAt) out+='<p class="meta">Next eligibility check at '+esc(new Date(latest.retryAt).toLocaleString(undefined,
    {timeZone:'America/Denver', hour:'numeric', minute:'2-digit', timeZoneName:'short'}))+'</p>';
  if (fleet.backlog?.length) out+='<details><summary>Earlier windows awaiting completion ('+
    fleet.backlog.length+')</summary>'+fleet.backlog.map(row=>'<h3>'+esc(row.day)+'</h3>'+progress(row)).join('')+'</details>';
  if (fleet.lastCompleted) out+='<details><summary>Read the combined report for '+esc(fleet.lastCompleted.day)+
    '</summary><div class="report-prose">'+reviewText(fleet.lastCompleted.report)+'</div></details>';
  return out+'</article>'+dailyScienceSummary(latest);
}
function reviewsPage() {
  let h = heading(
    "Development",
    "AIW reviews",
    "Scientific direction, accomplishments, open questions, and improvements from both AIWs.",
  );
  if (!data) return h + lockline();
  h +=
    '<p class="reading-note">The reporting day closes at 6 a.m. Mountain time. Open a project for its latest verified daily review and, when available, its two-day assessment.</p>';
  if (data.dailyFleetReview) h += dailyFleetCard(data.dailyFleetReview);
  if (data.combinedReviewPrompt) {
    h += '<details class="panel"><summary>Combined progress and troubleshooting prompt</summary>' +
      '<a class="button" href="#maintenance">Open Fix AIW</a> <button type="button" data-copy-combined-prompt>Copy prompt</button><div class="report-prose">' +
      reviewText(data.combinedReviewPrompt) + '</div></details>';
  }
  for (const g of ["climatecheck", "academic"]) {
    h += section(titles[g]);
    const portfolio = data.reviews?.[g]?.portfolio;
    if (portfolio)
      h +=
        '<details class="panel"><summary>Portfolio review · ' +
        esc(date(portfolio.daily?.date || portfolio.date)) +
        "</summary>" +
        projectReviewCard(portfolio) +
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
            esc(r?.daily?.kind || r?.kind || "Awaiting review") +
            "</span><small>" +
            esc(date(r?.daily?.date || r?.date)) +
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

function outputMap(atlas, siteIndex=0, pinned=false) {
  if(!atlas?.sites?.length) return "";
  return '<section class="output-map" data-output-map data-initial-site="'+siteIndex+'"'+(pinned?' data-pinned-site':'')+'>'+
    '<header><div class="eyebrow">Spatial validation</div><h3>'+esc(atlas.title)+'</h3><p>'+esc(atlas.edition)+'</p></header>'+
    '<div class="output-controls">'+(pinned?'':selectList('Study location','data-output-site',atlas.sites.map(s=>s.name)))+
    selectList('Map layer','data-output-layer',atlas.layers.map(d=>d.title))+
    '<label class="chart-select">Zoom<select data-output-zoom><option value="1">Fit</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option></select></label></div>'+
    '<div data-output-drawing></div></section>';
}
function wireOutputMap(el, atlas) {
  const siteChoice=el.querySelector('[data-output-site]'), layerChoice=el.querySelector('[data-output-layer]'),
    zoomChoice=el.querySelector('[data-output-zoom]'),out=el.querySelector('[data-output-drawing]');
  if(siteChoice)siteChoice.value=el.dataset.initialSite;
  function draw(){
    const site=atlas.sites[Number(siteChoice?.value ?? el.dataset.initialSite)], layer=atlas.layers[Number(layerChoice.value)];
    const codes=site.images[layer.key];
    if(!codes || !/^[A-Za-z0-9+/=]+$/.test(codes)){out.innerHTML='<p>This layer is unavailable for the selected site.</p>';return;}
    const palette=layer.colors.map(c=>/^#[0-9a-f]{6}$/i.test(c)?c.toLowerCase():'#ffffff');
    const legend=layer.labels.map((s,i)=>'<li><i style="background:'+palette[i]+'"></i>'+esc(s)+'</li>').join('');
    out.innerHTML='<div class="output-plate"><div class="output-place"><strong>'+esc(site.name)+'</strong><small>'+esc(site.lat.toFixed(2))+'°, '+esc(site.lon.toFixed(2))+'° · Grid north ↑</small></div>'+
      '<div class="output-window" tabindex="0" aria-label="Scrollable map. Change zoom to explore."><div class="output-sheet"><canvas tabindex="0" role="img" aria-label="'+esc(layer.title+' in '+site.name)+'. Use arrow keys to inspect cells."></canvas><i class="pixel-marker" hidden></i></div></div>'+
      '<div class="output-distance">Map width '+esc(site.mapWidthKm.toFixed(1))+' km · Sample spacing '+esc(site.cellM)+' m</div></div>'+
      '<ul class="output-legend">'+legend+'<li><i style="background:white"></i>No eligible value</li></ul>'+
      '<p class="output-readout" aria-live="polite">Tap the map or use the arrow keys to read a cell.</p>'+
      '<p>'+esc(layer.detail)+'</p><p class="chart-caption">'+esc(site.note)+'</p>';
    const canvas=out.querySelector('canvas'), viewport=out.querySelector('.output-window'),sheet=out.querySelector('.output-sheet');
    function setScale(){
      const z=Number(zoomChoice.value),ratio=site.width/site.height;
      sheet.style.width='min('+(100*z)+'%, '+(64*ratio*z)+'vh, '+(620*ratio*z)+'px)';
    }
    setScale();
    const img=new Image();
    let col=Math.floor(site.width/2), row=Math.floor(site.height/2);
    function inspect(){
      const ctx=canvas.getContext('2d',{willReadFrequently:true}),color=ctx.getImageData(col,row,1,1).data;
      const hex='#'+[...color.slice(0,3)].map(n=>n.toString(16).padStart(2,'0')).join('');
      const label=layer.labels[palette.indexOf(hex)] || 'No eligible value';
      const marker=out.querySelector('.pixel-marker');
      marker.hidden=false;marker.style.left=((col+.5)/canvas.width*100)+'%';marker.style.top=((row+.5)/canvas.height*100)+'%';
      out.querySelector('.output-readout').textContent='Column '+(col+1)+', row '+(row+1)+' · '+label;
    }
    img.onload=()=>{
      if(!canvas.isConnected)return;
      canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
      canvas.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0);
      canvas.onclick=e=>{
        const bounds=canvas.getBoundingClientRect();
        col=Math.max(0,Math.min(canvas.width-1,Math.floor((e.clientX-bounds.left)/bounds.width*canvas.width)));
        row=Math.max(0,Math.min(canvas.height-1,Math.floor((e.clientY-bounds.top)/bounds.height*canvas.height)));inspect();
      };
      canvas.onkeydown=e=>{
        const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
        if(!delta)return;e.preventDefault();
        col=Math.max(0,Math.min(canvas.width-1,col+delta[0]));row=Math.max(0,Math.min(canvas.height-1,row+delta[1]));inspect();
      };
    };
    img.src='data:image/png;base64,'+codes;
    zoomChoice.onchange=()=>{
      setScale();
      viewport.scrollLeft=(viewport.scrollWidth-viewport.clientWidth)/2;
      viewport.scrollTop=(viewport.scrollHeight-viewport.clientHeight)/2;
    };
  }
  if(siteChoice)siteChoice.onchange=draw;
  layerChoice.onchange=draw;
  draw();
}
function exhibitButtons(p) {
  if(!p?.validationPdf)return '';
  return '<div class="brief-actions" data-validation-file="'+esc(p.id)+'"><button type="button" class="primary" data-exhibit-view>View validation '+(p.validation?.length?'exhibit':'plan')+'</button><button type="button" data-exhibit-download>Download validation PDF</button></div>';
}
function wireExhibits() {
  for(const el of document.querySelectorAll('[data-validation-file]')){
    const model=rows('climatecheck').find(r=>r.id===el.dataset.validationFile);
    if(!model?.validationPdf)continue;
    const view=el.querySelector('[data-exhibit-view]'), download=el.querySelector('[data-exhibit-download]');
    wirePublishedPDF(view,download,{source:model.validationPdf,title:model.name,edition:'Validation exhibit',
      filename:model.id+'-validation-exhibit.pdf'});
  }
}
