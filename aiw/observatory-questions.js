"use strict";
const ObservatoryQuestions = (() => {
  const stop=new Set("a an and are as at be by can could did do does for from has have how i in is it me my of on or our should so that the their there these this to us was we what when where which who why will with would you about tell show explain find please".split(" "));
  const synonyms={validated:"validation",validate:"validation",validating:"validation",performance:"validation",accuracy:"validation",dataset:"input",datasets:"input",inputs:"input",findings:"result",results:"result",limitations:"limit",caveats:"limit",limits:"limit",methodology:"method",framework:"method",operate:"work",models:"model",gaps:"gap",memory:"ram",papers:"paper",articles:"paper",article:"paper",subscriptions:"subscription",usage:"use"};
  const words=s=>String(s).toLowerCase().normalize("NFKD").match(/[a-z0-9]+/g)?.filter(w=>!stop.has(w)).map(w=>synonyms[w]||w)||[];
  const join=(...fields)=>fields.flat(Infinity).filter(x=>typeof x==="string"&&x.trim()).join(" ");
  const records=new WeakMap();
  const node=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  let dialog=null;
  function close(){if(dialog){dialog.close();dialog=null;}}
  function catalog(snapshot,guest){
    if(records.has(snapshot))return records.get(snapshot);
    const rows=[];
    const add=(subject,label,text,to,tags="")=>{
      if(typeof text==="string" && text.trim())rows.push({subject,label,text:text.trim(),to,tags});
    };
    for(const p of snapshot.projects||[]){
      if(guest&&p.group!=="climatecheck")continue;
      const base="#"+[p.group,p.id].map(encodeURIComponent).join("/"), title=p.name, g=p.modelGuide||{};
      const addP=(label,text,tab,tags)=>add(title,label,text,base+(tab?"/"+tab:""),tags);
      if(!guest){
        addP("Latest progress",p.summary,"","status progress accomplishments");
        addP("Next work",p.next,"","direction next gap");
        for(const a of p.papers||[]){
          add(a.title,"Abstract",a.abstract,base+"/articles","paper objective abstract "+title);
          for(const f of a.findings||[])add(a.title,"Main findings",f,base+"/articles","paper result "+title);
          for(const l of a.limitations||[])add(a.title,"Limits of the evidence",l,base+"/articles","paper limit "+title);
        }
        for(const r of p.timing||[])addP("Processing time",join(r.step,r.duration,r.extent,r.scope),"timing","runtime processing");
      }
      addP("Model guide",g.plainSummary,"guide","model purpose work "+(g.modelName||""));
      addP("Model framework",g.technicalSummary,"guide","model method framework");
      for(const r of g.steps||[])addP(r.name,r.description,"guide","method model workflow");
      for(const r of [...(g.inputs||[]),...(g.fuelInputs||[])])addP(r.name,join(r.role,r.coverage,r.status),"guide","input data fuel");
      for(const r of g.capabilities||[])addP("Capabilities",r,"guide","capability output");
      (p.modelScope?.items||[]).forEach((r,i)=>addP(r.name,r.status+". "+r.note,"guide/scope-"+i,"model scope status intended output capability "+r.group));
      for(const r of g.limitations||[])addP("Model limitations",r,"guide","limit gap");
      for(const r of p.validationSummary||[])addP(r.title,r.text,"validation","validation result");
      for(const r of p.validationGlossary||[])addP(r.term,r.meaning,"validation","meaning glossary");
      for(const r of p.validationCoverage||[])addP(r.dimension,join(r.question,r.status,r.evidence,r.next),"validation","validation coverage test");
      for(const r of p.validation||[])addP(r.metric,join(String(r.value??""),r.interpretation,r.geography,r.sample,r.limitation),"validation","validation metric");
    }
    for(const p of snapshot.productCatalog?.products||[])for(const v of p.versions||[]){
      const link="#products/"+encodeURIComponent(p.id)+"/"+encodeURIComponent(v.id);
      for(const [label,value] of [["Overview",v.headline],["What changed",v.whatChanged],["How it works",v.method],["Client change notes",v.clientImpact],["Coverage and limitations",[v.geography,v.limitations]]])
        add(p.name+" · "+v.label,label,join(value),link,"product version "+v.kind);
    }
    for(const c of snapshot.methods?.chapters||[])for(const b of c.blocks||[])if(b.text?.length>40)add(c.name,"Methods document",b.text,"#methods","method");
    if(!guest){
      for(const p of snapshot.projects||[]){
        const latest=snapshot.reviews?.[p.group]?.[p.id];
        for(const para of (latest?.text||"").split(/\n\s*\n/)){
          if(para.length>45 && !/^\s*(?:#{1,6}\s*)?sources?\b/i.test(para))
            add(p.name,"AIW review · "+(latest.date||"latest edition"),para,"#reviews","scientific direction status review");
        }
      }
      for(const d of snapshot.reviewDocuments||[])if(d.kind==="manuscript")
        add(d.title,"Reviewer edition","Review status: "+(d.collaborationState||"unavailable")+".","#"+d.group+"/"+encodeURIComponent(d.project)+"/articles","paper status collaboration");
      for(const a of snapshot.usage?.accounts||[])for(const w of a.windows||[])if(Number.isFinite(w.usedPercent))
        add(a.label,w.label||"Account usage",w.usedPercent+"% used at "+w.observedAt+". Reset "+(w.resetAt||"unavailable")+".","#usage","LLM account subscription weekly limit reset");
      for(const s of snapshot.cv?.sections||[])for(const e of s.entries||[])add("Academic CV",s.name,join(e.title,e.date,e.venue,e.detail),"#cv","curriculum publications");
      for(const [label,desc,url,tags] of [
        ["Fix AIW","Open Fix AIW in Workspace to run the combined progress and troubleshooting prompt and read its repair report.","#maintenance","repair maintenance prompt laptop studio"],
        ["Compute usage","Choose Compute usage in Workspace. Select a time range to compare CPU, GPU, memory, and storage readings.","#compute","hardware cpu gpu ram disk ssd hourly weekly"],
        ["Decision inbox","Open Decision inbox, choose a suggested answer or enter your own, and submit it. Explain this question gives more context.","#inbox","question answer decision approve"],
        ["Preview views","Open Preview views at the top of your workspace to test ClimateCheck and single-article reviewer access.","#previews","guest reviewer preview test invite"],
        ["Project messages","Open a project, then select Messages to send instructions to that project.","#overview","communicate message send project"]
      ]) add("Workspace",label,desc,url,tags);
    }
    add("ClimateCheck","Review a model","Open a model, choose the model guide or validation tab, and use the comment control to discuss a section or selected text.","#climatecheck","reviewer comment select feedback");
    records.set(snapshot,rows);return rows;
  }
  const revisionIndexes=new WeakMap();
  function workspaceRevision(snapshot,row){
    const [,group,id]=String(row.to||"").slice(1).match(/^([^/]+)(?:\/([^/]+))?/)||[];
    const docs=snapshot.reviewDocuments||[];
    if(group==="climatecheck"||group==="products"){
      const document=docs.find(d=>d.id===(group==="products"?"product/":"model/")+decodeURIComponent(id||""));
      if(document?.revision)return document.revision;
    }
    if(group==="academic"&&id){
      const edition=docs.find(d=>d.kind==="manuscript"&&d.title===row.subject);
      if(edition?.revision)return edition.revision;
    }
    if(group==="methods"&&snapshot.methods?.revision)return snapshot.methods.revision;
    if(group==="cv"&&snapshot.cv?.revision)return snapshot.cv.revision;
    // Some published product versions and operational pages have no release hash.
    // Bind their answers to all searchable text in that edition, including sections outside the chosen excerpts.
    const groupOf=r=>JSON.stringify([r.to?.startsWith("#academic/")?r.to.split("/").slice(0,2).join("/"):r.to,r.subject]);
    if(!revisionIndexes.has(snapshot)){
      const groups=new Map();
      for(const r of catalog(snapshot,snapshot.audience==="climatecheck")){
        const k=groupOf(r);if(!groups.has(k))groups.set(k,[]);
        groups.get(k).push([r.label,r.text]);
      }
      revisionIndexes.set(snapshot,{groups,hashes:new Map()});
    }
    const {groups,hashes}=revisionIndexes.get(snapshot),k=groupOf(row);
    if(!hashes.has(k))hashes.set(k,passageId(groups.get(k)||[[row.label,row.text]]));
    return hashes.get(k);
  }
  function passage(row,revision){
    const excerpt=Array.from(row.text.trim());
    const text=excerpt.length>500?excerpt.slice(0,499).join("")+"…":row.text.trim();
    return [String(revision||""),row.subject.slice(0,200),row.label.slice(0,200),row.to||"",text];
  }
  async function passageId(tuple){
    const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(tuple)));
    return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
  }
  function articleRows(title,blocks,climate,overview){
    const rows=[];let section=title;
    for(const [key,label] of [["findings","Main findings"],["limitations","Caveats and limits"],["remaining","Remaining work"]])
      for(const item of overview?.[key]||[])rows.push({subject:title,label,text:item.text,to:"#passage-"+item.block,tags:"paper "+label});
    for(const b of blocks){
      if(b.kind==="heading")section=b.text;
      if(b.text?.trim())rows.push({subject:title,label:section,text:b.text,to:"#passage-"+b.id,tags:climate?"discussion":"manuscript paper"});
    }
    rows.push({subject:"Reviewer workspace",label:"Comment on a passage",text:climate?"Choose a discussion topic to post a comment or reply to a colleague.":"Select a passage to comment. Click editable wording to suggest a change. Your colleagues can read saved feedback in the shared room.",tags:"how comment feedback reviewer",to:""});
    return rows;
  }
  function rank(rows,query,context){
    const q=[...new Set(words(query))];if(!q.length)return [];
    const queryWeight=new Map(q.map(w=>[w,0]));
    const candidates=[];
    for(const row of rows){
      const labels=new Set(words(row.subject+" "+row.label)),body=new Set(words(row.text)),tags=new Set(words(row.tags));
      const hits=q.filter(w=>labels.has(w)||body.has(w)||tags.has(w));
      if(!hits.length)continue;
      for(const w of hits)queryWeight.set(w,queryWeight.get(w)+1);
      candidates.push({row,hits,labels,body,tags});
    }
    const weight=w=>1+Math.log((rows.length+1)/(1+queryWeight.get(w)));
    const total=q.reduce((s,w)=>s+weight(w),0);
    const ranked=candidates.map(({row,hits,labels,body,tags})=>{
      const coverage=hits.reduce((s,w)=>s+weight(w),0)/total;
      const score=hits.reduce((s,w)=>s+weight(w)*(labels.has(w)?3:body.has(w)?1.7:1),0)*coverage+(context&&context!=="#"&&row.to?.startsWith(context)?1:0);
      return {row,score,coverage,hits:hits.length};
    }).filter(r=>r.coverage>=0.42&&(q.length<3||r.hits>=2)).sort((a,b)=>b.score-a.score);
    const seen=new Set();
    return ranked.filter(r=>{if(seen.has(r.row.text))return false;seen.add(r.row.text);return true;}).slice(0,4).map(r=>r.row);
  }
  function open(rows,scope,examples,context,onGo,access){
    close();
    const dlg=node("dialog");dialog=dlg;dlg.className="observatory-question-dialog";dlg.setAttribute("aria-label","Ask a question");
    const heading=node("div");heading.className="question-head";const x=node("button","Close");x.type="button";x.onclick=close;heading.append(node("h2","Ask a question"),x);
    const input=node("input");input.type="search";input.maxLength=400;input.required=true;input.placeholder=examples[0];input.id="observatory-question-input";
    const label=node("label","Your question");label.htmlFor=input.id;
    const ask=node("button","Find answer");ask.type="submit";ask.className="primary";
    const form=node("form");form.append(label,input,ask);
    const prompts=node("div");prompts.className="question-prompts";
    const answer=node("section");answer.setAttribute("aria-live","polite");
    function submit(){answer.replaceChildren();const found=rank(rows,input.value,context);
      if(!found.length){answer.append(node("p","I couldn’t find an answer in this workspace. Try a model name, paper title, measure, or section heading."));return;}
      found.forEach((r,i)=>{const item=node("article");item.className="question-result";
        item.append(node(i?"h4":"h3",r.subject+" · "+r.label));
        const excerpt=node("p");excerpt.textContent=r.text;item.append(excerpt);
        if(r.to){const link=node("a","Open section");link.href=r.to;link.onclick=e=>{if(onGo){e.preventDefault();close();onGo(r.to);}else close();};item.append(link);}
        answer.append(item);
      });
      if(!access){
        answer.append(node("p","Open your live reviewer invitation to request a short explanation."));
        return;
      }
      const controls=node("div"),explain=node("button","Explain these results"),notice=node("p");
      explain.type="button";notice.setAttribute("role","status");
      notice.textContent="Max approves model use. An approved explanation can be reused for this edition.";
      const question=input.value.trim();
      explain.onclick=async()=>{
        explain.disabled=true;notice.textContent="Checking for an approved explanation…";
        try{
          const passages=await Promise.all(found.slice(0,3).map(async r=>passageId(passage(r,await access.revision(r)))));
          const r=await access.send({question,passages});
          notice.textContent=r.status==="ready"?r.answer:r.message;
          explain.hidden=["ready","declined","stale"].includes(r.status);
          explain.textContent="Check request status";
        }catch(e){notice.textContent=e.message||"The request service is unavailable. Try again.";}
        finally{explain.disabled=false;}
      };
      controls.append(explain,notice);answer.append(controls);

    }
    form.onsubmit=e=>{e.preventDefault();if(input.value.trim())submit();};
    for(const s of examples){const b=node("button",s);b.type="button";b.onclick=()=>{input.value=s;submit();};prompts.append(b);}
    dlg.append(heading,node("p",scope),form,prompts,answer);document.body.append(dlg);
    dlg.onclose=()=>{dlg.remove();if(dialog===dlg)dialog=null;};dlg.showModal();input.focus();
  }
  function askWorkspace(snapshot,guest,context){
    const access={
      revision:r=>workspaceRevision(snapshot,r),
      send:async packet=>{
        if(!guest)return ObservatoryOwnerCommand({action:"token.request",...packet});
        if(new URLSearchParams(location.search).get("practice")==="1"){
          if(parent===window)throw Error("Open this practice view from its owner workspace.");
          return new Promise((resolve,reject)=>{
            const channel=new MessageChannel();
            const timer=setTimeout(()=>{channel.port1.close();reject(Error("Reopen the practice workspace and try again."));},20000);
            channel.port1.onmessage=({data})=>{
              clearTimeout(timer);channel.port1.close();
              if(data.error)reject(Error(data.error));else resolve(data.result);
            };
            parent.postMessage({type:"observatory-practice-question",packet},location.origin,[channel.port2]);
          });
        }
        const link=snapshot.reviewDocuments?.find(d=>d.discussionUrl)?.discussionUrl;
        if(!link)throw Error("Refresh the ClimateCheck workspace to reconnect.");
        const key=secret, nonce=crypto.randomUUID();
        const box=await crypt(key,{...packet,nonce,issued:Math.floor(Date.now()/1000)},"climate-token-request");
        return ReviewGateway(new URLSearchParams(new URL(link).hash.slice(1)))(async gateway=>{
          const res=await fetch(gateway+"/v1/climate-explanations",{method:"POST",credentials:"omit",referrerPolicy:"no-referrer",
            headers:{"Content-Type":"application/json"},body:JSON.stringify(box),signal:AbortSignal.timeout(16000)});
          if(!res.ok)throw Error("The explanation inbox is unavailable. Try again.");
          const reply=await decrypt(key,await res.json(),"climate-token-result");
          if(reply.nonce!==nonce)throw Error("Could not match the explanation response.");
          if(reply.result.error)throw Error(reply.result.error);
          return reply.result;
        });
      }
    };
    open(catalog(snapshot,guest),guest?"Answers from the ClimateCheck models, product briefs, and methods you can view.":"Answers from your projects and workspace. Each match opens the relevant section.",
      guest?["How was wildfire validated?","What inputs does the flood model use?"]:["How was wildfire validated?","How can I compare CPU and GPU usage?"],context,null,access);
  }
  function askDocument(title,blocks,climate=false,overview=null,access=null){
    open(articleRows(title,blocks,climate,overview),"Search this edition for a passage that answers your question.",climate?["What validation was performed?","How do I comment?"]:["What are the main findings?","What are the limitations?"],"",to=>{
      const el=document.getElementById(to.slice(1));if(el){el.scrollIntoView({block:"center"});el.focus({preventScroll:true});}
    },access);
  }
  return {askWorkspace,askDocument,close,rank,catalog,articleRows,workspaceRevision,passage};
})();

if(typeof module!=="undefined"&&module.exports)module.exports=ObservatoryQuestions;
