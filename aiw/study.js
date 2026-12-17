// Scientific comparisons operate only on the unlocked edition, in memory.
globalThis.ModelStudy=(function ModelStudy(){
  "use strict";
  const f=n=>n!==0&&Math.abs(n)<0.0001?n.toExponential(3):Number(n.toFixed(6)).toLocaleString("en-US",{maximumFractionDigits:6});
  const delta=n=>(n>0?"+":"")+f(n);
  const options=(pairs,value)=>pairs.map(([v,l])=>`<option value="${esc(String(v))}" ${String(v)===String(value)?"selected":""}>${esc(String(l))}</option>`).join("");
  const choose=(label,key,pairs,value)=>`<label>${esc(label)}<select data-field="${key}">${options(pairs,value)}</select></label>`;
  const group=(eyebrow,name,body)=>`<section class="panel study"><div class="eyebrow">${esc(eyebrow)}</div><h2>${esc(name)}</h2>${body}</section>`;
  const box=(label,title,text)=>`<article><small>${esc(label)}</small><h3>${esc(title)}</h3><p>${esc(text)}</p></article>`;
  const row=(name,value,width,tone="")=>`<div class="std-row"><span>${esc(name)}</span><div><i class="${tone}" style="width:${Math.min(100,Math.max(0,width))}%"></i></div><b>${esc(value)}</b></div>`;
  const route=(p,tab)=>href("climatecheck",p.id,tab);
  const current=new Map();
  function view(p,kind,controls,render){
    current.set(kind,p);
    return `<div data-study="${kind}" data-subject="${esc(p.id)}">${controls}<div class="std-result" aria-live="polite">${render(p,{})}</div></div>`;
  }
  let session,position=0,end=0;
  function navigate(open){
    const holder=document.getElementById("page-history");
    if(!holder)return;
    holder.hidden=!open;
    if(!open){session=null;current.clear();return;}
    const marker=history.state?.observatory;
    if(!session){session=Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");position=end=0;}
    else if(marker?.session===session){position=marker.position;}
    else {end=++position;}
    if(marker?.session!==session)
      history.replaceState({...history.state,observatory:{session,position}},"");
    const back=holder.querySelector("#page-back"),forward=holder.querySelector("#page-forward");
    back.disabled=!position;forward.disabled=position>=end;
    back.onclick=()=>{if(position>0)history.back();};
    forward.onclick=()=>{if(position<end)history.forward();};
  }
  function link(p){
    if(!p.explanation)return "";
    return `<a class="std-link" href="${route(p,"explainability")}"><span><small>Explainability</small><strong>What changes ${esc(p.explanation.metric.toLowerCase())}?</strong></span><span>Explore factors →</span></a>`;
  }
  function scope(p){
    const items=p.modelScope?.items||[],first=p.explanation?.comparisons?.[0];
    if(!items.length||!first)return "";
    const counts=new Map();
    for(const item of items)counts.set(item.status,(counts.get(item.status)||0)+1);
    const pending=items.filter(i=>i.priority==="Decision");
    return `<details class="std-gaps"><summary>What still needs testing?</summary>
    <div>${[...counts].map(([name,n])=>`<span><b>${n}</b> ${esc(name)}</span>`).join("")}</div>
    <p>Implementation means the capability exists. Testing still needs a defined version, matched inputs, and an independent check. Missing evidence leaves the outcome unknown.</p>
    ${pending.map(i=>`<p><b>${esc(i.name)}</b> · ${esc(i.note)}</p>`).join("")}
    <p><b>${esc(first.title)}</b> · ${esc(first.test)}</p><a href="${route(p,"validation")}">Inspect the available checks →</a></details>`;
  }
  function methods(p,lead){
    const refs=p.foundations||[],checks=p.explanation?.comparisons||[];
    if(!refs.length||!checks.length)return "";
    return `<details class="std-methods"><summary>Compare methods and inputs</summary>`+
      view(p,"method",`<div class="std-form">${choose("Reference","ref",refs.map((r,i)=>[i,r.title]),refs.indexOf(lead))}${choose("Question to test","test",checks.map((r,i)=>[i,r.title]),0)}</div>`,
      (p)=>method(p,{ref:refs.indexOf(lead)}))+`</details>`;
  }
  function method(p,v){
    const a=p.foundations[+v.ref||0],b=p.explanation.comparisons[+v.test||0],checks=(b.indices||[]).map(i=>p.validation?.[i]).filter(Boolean);
    const title=/^https:\/\/[^\s]+$/.test(a.url)?`<a target="_blank" rel="noopener noreferrer" href="${esc(a.url)}">${esc(a.title)} ↗</a>`:esc(a.title);
    return `<div class="std-grid">${box("Development model",p.name,b.model)}<article><small>${esc(a.kind)}</small><h3>${title}</h3><p>${esc(a.role)}</p></article></div>
      <p><b>Keep fixed</b> · Location, period, units, coverage, and the evaluation sample. Change only the method or input under review.</p>
      <p><b>Test</b> · ${esc(b.test)}</p><p><b>Check the benchmark</b> · ${esc(b.benchmark)}</p>
      ${checks.length?`<details><summary>Related checks (${checks.length})</summary>${checks.map(r=>`<p><b>${esc(r.value)}</b> · ${esc(r.metric)}<br>${esc(r.interpretation||r.scope||"")}</p>`).join("")}</details>`:""}
      <small>This is a comparison plan. A related check may use a different reference.</small><p><a href="${route(p,"validation")}">Compare reported results →</a></p>`;
  }
  function studyPair(p,v){
    const rows=p.validation;
    const a=rows[+v.a||0],b=rows[v.b===undefined?1:+v.b];
    if(a===b)return "<p>Choose two different checks.</p>";
    const one=r=>`<article><small>${esc(r.evidenceType||"Reported check")}</small><h3>${esc(r.value)}</h3>
      <p>${esc(r.interpretation||r.metric)}</p>${[["Compared with",r.baseline],["Coverage",[r.geography,r.date,r.scope,r.sample].filter(Boolean).join(" · ")],["Limit",r.limitation]].filter(([,x])=>x).map(([k,x])=>`<p><b>${k}</b><br>${esc(x)}</p>`).join("")}</article>`;
    return `<div class="std-grid">${one(a)+one(b)}</div><small>Check the reference, coverage, and measurement before comparing scores. A match between simulations cannot establish accuracy against observations.</small>`;
  }
  function floodRows(p){
    return (p.validation||[]).filter(r=>/^Development model vs Fathom · /.test(r.metric)&&/^\d+(\.\d+)?% wet-area overlap$/.test(r.value)).map(r=>{
      const [,ref,place]=r.metric.split(" · ");
      return {ref,place,score:parseFloat(r.value),r};
    });
  }
  function floodChart(p,v){
    const rows=floodRows(p),site=v.place||rows[0].place,selected=rows.filter(r=>r.place===site);
    const focus=selected.find(r=>r.ref===v.layer)||selected[0];
    const r=focus.r,served=(p.validation||[]).find(a=>a.metric==="Development model vs served CADDIES · "+site);
    return `<h3>${esc(site)} · Wet area shared by both maps</h3>`+
      selected.map(x=>row(x.ref,f(x.score)+"%",x.score,x===focus?"":"ref")).join("")+
      `<p>Out of all land marked wet by either map, <b>${esc(r.value.split(" ")[0])}</b> appears wet on both. ${esc(r.interpretation.split(". ").slice(1).join(". "))}</p>
      <p>${esc(r.sample)}</p><small>${esc(r.scope)} ${esc(r.limitation)}</small>
      ${served?`<details><summary>Served CADDIES · ${esc(served.value)}</summary><p>${esc(served.interpretation)}</p><p>${esc(served.sample)}</p><small>${esc(served.scope)} ${esc(served.limitation)} These sampled locations differ from the Fathom area comparison.</small></details>`:""}`;
  }
  function flood(p){
    const rows=floodRows(p);
    if(!rows.length)return "";
    const labels=key=>[...new Set(rows.map(r=>r[key]))].map(v=>[v,v]);
    return group("Model comparison · Fathom v2","How much does the reference layer matter?",
      `<p>The development rainfall map stays fixed. Select a pilot area and change the Fathom reference to see how much the two footprints overlap. Each bar runs from 0 to 100%.</p>`+
      view(p,"flood",`<div class="std-form">${choose("Pilot area","place",labels("place"))}${choose("Reference layer","layer",labels("ref"))}</div>`,floodChart));
  }
  const kt=(v,legacy=false)=>v==="below 34"?"<34":v==null||v===""||!Number.isFinite(+v)?"—":(!legacy&&+v===0)?"<34":f(+v);
  function atlasResult(p,v){
    const {cities,windows,names}=p.windStudy,city=v.city||"Cancun",period=+(v.period||100);
    const d=cities[city],a=d.rp[period],w=windows.findIndex(([key])=>key===(v.window||"ssp585_2100")),r=a.raw;
    const baseline=a.windows[windows.findIndex(([key])=>key==="historical_2010")],target=a.windows[w];
    const m=r.slice(0,4).filter(x=>x>=34);
    const bar=(name,val,shade="",legacy=false)=>row(name,kt(val,legacy),val>=34||legacy&&+val>0?+val/2:0,shade);
    const s=d.station;
    return `<h3>${esc(city)} · ${f(100/period)}% annual chance of exceeding the wind shown</h3>
      <p>${m.length===4?`Changing the climate model shifts the estimate from <b>${Math.min(...m)} to ${Math.max(...m)} knots</b>.`:`${m.length} of four models reach the reporting threshold.`}
      ${Math.min(r[7],r[8])>=34?`Splitting the simulations into halves changes the pooled estimate by ${f(Math.abs(r[7]-r[8]))} knot${Math.abs(r[7]-r[8])===1?"":"s"}.`:"At least one half is below threshold."} These differences measure sensitivity, not a confidence interval.</p>
      <div class="std-grid"><article><small>Fixed simulation periods · knots</small>
      ${[...names,"Pooled projection","Matched history","Without scatter adjustment","First half","Second half"].map((n,i)=>bar(n,r[i],i===4?"":i>=5?"ref":"alt")).join("")}
      <small>Each model contributes 10,000 simulated years. Each half uses 5,000 years per model. The window selector affects only the calibrated estimates.</small></article>
      <article><small>Versions and calibrated windows · knots</small>
      ${["Service snapshot","November v4","Stationary Build 4"].map((n,i)=>bar(n,a.ref[i],"ref",i<2)).join("")}
      ${bar("1991–2010",baseline,"alt")}${bar("Selected window",target)}
      <p>${baseline>=34&&target>=34?`<b>${delta(target-baseline)} knot${Math.abs(target-baseline)===1?"":"s"}</b> relative to 1991–2010.`:"The change cannot be resolved at this threshold."}</p>
      <p>${windows[w][1]?"Extrapolation. At least one model extends beyond its simulated range.":"The selected window lies within the simulated range."}</p>
      <small>The earlier service snapshot has uncertain averaging and revision history.</small></article></div>
      <p>Scale 0–200 knots · One-minute winds at 10 m over open ground. &lt;34 means below the reporting threshold. A dash marks missing data. Earlier service values retain their original convention.</p>
      <details><summary>What did the nearest matched station record?</summary><p>${s.local_all_weather_peak_kt?esc(`${s.station_name}, ${s.station_distance_km} km away, recorded ${s.local_all_weather_peak_kt} knots on ${s.local_all_weather_peak_date} (${s.station_wind_averaging}). Coverage ${s.local_coverage}.`):"No matched peak available."} The all-weather peak has no known return period. Height, averaging time, and local exposure can differ.</p></details>`;
  }
  function atlas(p){
    if(!p.windStudy)return "";
    const {cities,windows}=p.windStudy;
    return group("Private development study · December 16, 2026","What changes the wind estimate?",
      view(p,"atlas",`<div class="std-form">${choose("City","city",Object.keys(cities).sort().map(n=>[n,n]),"Cancun")}${choose("Return period","period",[2,5,10,20,100,500].map(n=>[n,n+" years"]),100)}
      ${choose("Calibrated window","window",windows.map(([k])=>{const [s,y]=k.split("_");return [k,`${s.toUpperCase()} · ${y-19}–${y}`];}),"ssp585_2100")}</div>`,atlasResult));
  }
  function series(p){
    return (p.charts||[]).map(c=>({...c,series:(c.series||[]).filter(x=>Number.isFinite(x.value))})).filter(c=>c.series.length>=2);
  }
  function plot(p,v){
    const c=series(p)[+v.metric||0],sample=c.series;
    const a=sample[+v.left||0],b=sample[+(v.right??1)];
    const values=sample.map(r=>r.value);
    const lo=Math.min(0,...values),hi=Math.max(0,...values),span=hi-lo||1;
    const x=r=>(r-lo)*100/span;
    const units={"ρ":"rank agreement","AUC":"ranking score","CSI":"wet-area overlap","CRPS difference":"change in distribution error","kt":"knots","m":"m"};
    const caption={"ρ":"Values near 1 mean both maps put the same places near the top. Negative values mean the maps tend to reverse the order.",
      AUC:"A score of 0.5 means the ranking does no better than a coin flip. A score of 1 means every burned cell ranks higher than every unburned cell in the test.",
      CSI:"Of all cells wet in either map, this fraction is wet in both.",
      "CRPS difference":"A negative change means the predictions improved under this scoring rule. Check the uncertainty interval before concluding that the improvement is reliable."};
    return `<p>${esc(c.description||"")}</p>
      <div class="std-plot"><div><span>${f(lo)}</span><b>${esc(units[c.unit]||c.unit||c.metric||"")}</b><span>${f(hi)}</span></div>
      ${sample.map(r=>`<div class="std-mark ${r===a?"first":r===b?"second":""}"><span>${esc(r.label)}</span><div style="--x:${x(r.value)}%;--z:${x(0)}%"><i></i></div><b>${f(r.value)}</b></div>`).join("")}</div>
      ${a===b?"<p>Select different entries for a comparison.</p>":`<p><b>${esc(b.label)} minus ${esc(a.label)} · ${delta(b.value-a.value)}${c.unit==="%"?" percentage points":" "+esc(c.unit||"")}</b></p>`}
      <small>${esc(caption[c.unit]||"")} This difference describes the chosen entries. A controlled comparison needs the same sample and conditions.</small>`;
  }
  function plotOptions(c){
    const labels=c.series.map((r,i)=>[i,r.label]);
    return choose("First entry","left",labels,0)+choose("Second entry","right",labels,1);
  }
  function interactive(p){
    const rows=series(p);
    if(!rows.length)return "";
    return group("Reported measurements","Compare values on one scale",
      view(p,"series",choose("Study","metric",rows.map((c,i)=>[i,c.title]),0)+
      `<div class="std-form" data-pair>${plotOptions(rows[0])}</div>`,plot));
  }
  function compare(p){
    const rows=p.validation||[],choices=rows.map((r,i)=>[i,r.metric]);
    const plan=p.explanation?.comparisons?.[0];
    return atlas(p)+flood(p)+interactive(p)+(rows.length>=2?group("Evidence explorer","Compare two checks",view(p,"pair",`<div class="std-form">${choose("First check","a",choices,0)}${choose("Second check","b",choices,1)}</div>`,studyPair)):
      plan?group("Test design","First independent comparison",`<p>${esc(plan.test)}</p><p>${esc(plan.benchmark)}</p><small>No paired results are available in this edition.</small>`):"");
  }
  function inspect(p,v){
    const i=Number(v.check||0),r=p.validation?.[i];
    const match=p.explanation.comparisons.filter(c=>c.indices?.includes(i));
    if(!r)return "";
    return `<h3>${esc(r.value)}</h3><p>${esc(r.interpretation||r.scope||"")}</p><p>${esc(r.limitation||"")}</p>`+
      (match.length?match.map(c=>`<div class="std-grid">${box("Possible model effect",c.title,c.model)}${box("Reference data","What could distort the comparison?",c.benchmark)}</div>
      <p><b>How to separate them</b> · ${esc(c.test)}</p>`).join(""):"<p>The available check does not isolate a specific driver. Use matched reruns to measure how the result changes.</p>");
  }
  function contrast(values){
    const [base,a,b,both]=values;
    const interaction=both-a-b+base;
    return {base,both,total:both-base,a:a-base+interaction/2,b:b-base+interaction/2,interaction};
  }
  function contributions(p,v){
    const {drivers,units}=p.explanation;
    const i=+v.driverA||0,j=+(v.driverB??1);
    if(i===j)return "<p>Choose different factors to measure their separate contributions.</p>";
    const entries=["base","onlyA","onlyB","both"].map(k=>v[k]);
    if(entries.some(x=>x==null||!String(x).trim()))return "<p>Enter four results from the same location, period, units, and random seeds. These values stay in this window.</p>";
    const values=entries.map(Number);
    if(!values.every(Number.isFinite))return "<p>Enter a finite number in each cell.</p>";
    if(units==="points"&&values.some(x=>x<1||x>100))return "<p>Use scores from 1 to 100 for the same hazard.</p>";
    if(units==="fraction"&&values.some(x=>x<0||x>1))return "<p>Enter fractions from 0 to 1.</p>";
    if(["wildfire","hail","flood","wind","hurricane","precipitation","fire_weather","cvar"].includes(p.id)&&values.some(x=>x<0))return "<p>These results must be zero or greater.</p>";
    const r=contrast(values),limit=Math.max(Math.abs(r.a),Math.abs(r.b),.00000001);
    if(!Object.values(r).every(Number.isFinite))return "<p>Check the range of your results.</p>";
    const unit=units==="fraction"?"fraction":units;
    return `<h3>${f(r.base)} → ${f(r.both)} ${esc(unit)} · ${delta(r.total)}</h3>
      ${[r.a,r.b].map((n,k)=>row(drivers[k?j:i].name,delta(n),100*Math.abs(n)/limit,n<0?"alt":"")).join("")}
      <p>Changing both together adds <b>${delta(r.interaction)} ${esc(unit)}</b> beyond the sum of the two individual changes. The bars show contribution size. Signs show direction.</p>
      <small>Each factor gets its average effect when changed first and second. The two contributions add up to the total change before rounding. This describes these runs only.</small>`;
  }
  function experiment(p){
    const {drivers,units,metric}=p.explanation;
    if(drivers.length<2)return "";
    const labels=drivers.map((x,i)=>[i,x.name]);
    return group("Your own runs · two-factor comparison","How much did each factor change the result?",
      `<p>Use four matched ${esc(metric.toLowerCase())} outputs. Change only one input or assumption for each factor. Keep all other settings fixed.</p>`+
      view(p,"effects",`<div class="std-form">${choose("Factor A","driverA",labels,0)}${choose("Factor B","driverB",labels,1)}</div>
      <div class="std-form">${[["base","Original"],["onlyA","A only"],["onlyB","B only"],["both","Both changed"]].map(([key,label])=>
        `<label>${label} · ${esc(units==="fraction"?"0–1":units)}<input type="number" step="any" inputmode="decimal" autocomplete="off" data-field="${key}"></label>`).join("")}</div>
      <button type="button" data-reset-runs>Clear results</button>`,contributions));
  }
  function traceResult(p,t){
    const r=t.replay,keys=["model","version","location","support","period","metric","units"];
    const fields=p.explanation.drivers.map(v=>v.name);
    const error=msg=>{throw Error(msg);};
    if(t.model!==p.id||t.metric!==p.explanation.metric||t.units!==p.explanation.units||
      t.state!=="computed"||!r||r.verified!==true||!keys.every(k=>typeof t[k]==="string"&&t[k].trim()&&t[k]===r[k])||
      !["receipt","reference","intervention"].every(k=>typeof r[k]==="string"&&r[k].trim()))
      error("Choose the matching model, version, location, output, and period with a verified replay.");
    const measure=n=>{
      if(!Number.isFinite(n)||t.units==="fraction"&&(n<0||n>1)||t.units==="points"&&(n<1||n>100)||
        (["m","m/s","mm"].includes(t.units)||p.id==="fire_weather")&&n<0)error("A value is missing or outside the supported range.");
      return n;
    };
    const close=(a,b)=>Math.abs(a-b)<=Math.max(1e-12,Math.abs(b)*1e-8);
    if(!close(measure(r.value),measure(t.value)))error("The replay and model result differ.");
    if(fields.length!==3||r.coalitions?.length!==8)error("All eight combinations of the three factors are required.");
    const values=new Map();
    for(const entry of r.coalitions){
      const names=entry.groups;
      if(!Array.isArray(names)||new Set(names).size!==names.length||!names.every(x=>fields.includes(x)))error("The factor names differ from this model.");
      const mask=names.reduce((n,x)=>n|(1<<fields.indexOf(x)),0);
      if(values.has(mask))error("A factor combination appears twice.");
      values.set(mask,measure(entry.value));
    }
    if(!close(values.get(7),t.value))error("The full combination does not reproduce the model result.");
    const effects=fields.map((_,i)=>{
      const bit=1<<i;
      let n=0;
      for(const [m,v] of values)if(!(bit&m))n+=(values.get(m|bit)-v)/(m===0||m+bit===7?3:6);
      return n;
    });
    if(!close(values.get(0)+effects.reduce((a,b)=>a+b,0),t.value))error("The factor effects do not reconcile.");
    return {base:values.get(0),effects};
  }
  function localReplay(p){
    if(typeof climateGuest==="undefined"||climateGuest||p.explanation.drivers.length!==3)return "";
    current.set("trace",p);
    return `<details class="panel study" data-replay="${esc(p.id)}"><summary>Inspect a three-factor model replay</summary>
      <p>Choose a completed AIW replay with all eight combinations of ${esc(p.explanation.drivers.map(v=>v.name).join(", "))}. Enter the SHA-256 fingerprint from the independent run receipt to check the version. This calculation stays in your browser.</p>
      <div class="std-form"><label>Model replay (JSON)<input type="file" accept=".json,application/json"></label><label>Receipt fingerprint<input type="text" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false"></label></div>
      <button data-inspect-run type="button">Calculate contributions</button><div class="std-result" role="status"></div></details>`;
  }
  async function showReplay(el){
    const p=current.get("trace"),result=el.querySelector(".std-result");
    const file=el.querySelector("input[type=file]").files[0],sha=el.querySelector("input[type=text]").value.trim().toLowerCase();
    if(!p||el.dataset.replay!==p.id)return;
    if(!file||file.size>2_000_000||!/^[0-9a-f]{64}$/.test(sha)){
      result.textContent="Select a replay up to 2 MB and enter its 64-character SHA-256 fingerprint.";return;
    }
    result.textContent="Checking the replay…";
    let t;
    try{
      const bytes=await file.arrayBuffer(),digest=await crypto.subtle.digest("SHA-256",bytes);
      if(!el.isConnected||file!==el.querySelector("input[type=file]").files[0]||sha!==el.querySelector("input[type=text]").value.trim().toLowerCase())return;
      if([...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("")!==sha){
        result.textContent="The fingerprint does not match. Check the run receipt.";return;
      }
      t=JSON.parse(new TextDecoder().decode(bytes));
    }catch{result.textContent="Unable to verify this replay.";return;}
    try{
      const {base,effects}=traceResult(p,t),limit=Math.max(1e-12,...effects.map(Math.abs));
      result.innerHTML=`<p><b>Reference ${f(base)} → result ${f(t.value)} ${esc(t.units)}</b></p>`+
        effects.map((n,i)=>row(p.explanation.drivers[i].name,delta(n),Math.abs(n)*100/limit,n<0?"alt":"")).join("")+
        `<p>Each contribution averages that factor’s change over all six orders of switching inputs. These effects depend on the chosen assumptions. The fingerprint confirms file identity only.</p>`;
    }catch(e){result.textContent=e instanceof TypeError?"The replay data are incomplete.":e.message;}
  }
  function explain(p){
    const checks=p.validation||[];
    return atlas(p)+flood(p)+(checks.length?group("Result and possible causes","Explain a reported result",
      view(p,"inspect",choose("Reported test","check",checks.map((r,i)=>[i,r.metric]),0),inspect)):
      `<p class="panel">This edition has no reported measurements to attribute yet. The comparison below accepts results from controlled runs.</p>`)+localReplay(p)+experiment(p);
  }
  function update(root){
    const kind=root.dataset.study,p=current.get(kind);
    if(!p||p.id!==root.dataset.subject)return;
    const values=Object.fromEntries(Array.from(root.querySelectorAll("[data-field]"),el=>[el.dataset.field,el.value]));
    const render={series:plot,atlas:atlasResult,flood:floodChart,pair:studyPair,method,effects:contributions,inspect}[kind];
    root.querySelector(".std-result").innerHTML=render(p,values);
  }
  function wire(doc){
    doc.addEventListener("input",ev=>{
      if(ev.target.closest("[data-replay]"))ev.target.closest("[data-replay]").querySelector(".std-result").textContent="";
      if(ev.target.matches('input[data-field]')&&ev.target.closest("[data-study]"))update(ev.target.closest("[data-study]"));
    });
    doc.addEventListener("change",ev=>{
      const root=ev.target.closest("[data-study]");
      if(!root||!ev.target.matches('select[data-field]'))return;
      if(root.dataset.study==="series"&&ev.target.dataset.field==="metric"){
        root.querySelector("[data-pair]").innerHTML=plotOptions(series(current.get("series"))[+ev.target.value]);
      }
      if(root.dataset.study==="effects")root.querySelectorAll("input").forEach(input=>input.value="");
      update(root);
    });
    doc.addEventListener("click",ev=>{
      if(ev.target.closest("[data-inspect-run]")){showReplay(ev.target.closest("[data-replay]"));return;}
      const root=ev.target.closest("[data-study]");
      if(!root||!ev.target.closest("[data-reset-runs]"))return;
      root.querySelectorAll("input").forEach(input=>input.value="");
      update(root);
    });
  }
  if(typeof document!=="undefined")wire(document);
  return {traceResult,navigate,link,scope,methods,explain,compare,contrast,contributions,atlasResult,method,floodChart};
})();
