/* The owner's reader and the separately keyed, single-document review exchange. */
function offlineReviewerPage(template,reader,words,envelope) {
  const marker='<template id="review-tools"></template>', payload='id="review-envelope">null</script>';
  if(!template.includes(marker)||!template.includes(payload))throw Error("Refresh the Observatory before preparing the offline copy.");
  const dictionary='<script type="application/json" id="review-english-words">'+JSON.stringify(words).replaceAll("<","\\u003c")+'</script>';
  return template.replace(marker,()=>dictionary+'<script>'+reader.replace(/<\/script/gi,"<\\/script")+'</script>')
    .replace(payload,()=>'id="review-envelope">'+JSON.stringify(envelope)+'</script>');
}
window.ReviewerOwner = (() => {
  let context, listener = false, openCount = 0;
  const html = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const node = (tag, label, cls) => {
    const e = document.createElement(tag);
    if (label !== undefined) e.textContent = label;
    if (cls) e.className = cls;
    return e;
  };
  const button = (label, action) => {
    const b = node("button",label); b.type="button"; b.onclick=action; return b;
  };
  const byteArray = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const url64 = data => btoa(String.fromCharCode(...data)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  async function unpack(encoded) {
    const stream = new Blob([byteArray(encoded)]).stream().pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text());
  }
  function download(name, data, type) {
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([data], {type}));
    a.href=url; a.download=name; document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function request(packet) {
    if (!context || !context.key) throw Error("Unlock the Observatory to manage reviews.");
    const {crypt,decrypt,key}=context;
    if (packet.document==="methods" && ["methods.returnReview","review.decide","live.editor","live.read","methods.download"].includes(packet.action))
      return ObservatoryOwnerCommand({...packet,operation:packet.action,action:"methods.review"});
    if(packet.action?.startsWith("feedback.")&&!["localhost","127.0.0.1"].includes(location.hostname)){
      const doc=context.docs.find(d=>d.id===packet.document);
      const link=doc?.authorUrl||doc?.discussionUrl;
      if(!link)throw Error("Refresh the owner workspace to load this document’s live review link.");
      const params=new URLSearchParams(new URL(link).hash.slice(1));
      const room=params.get("room"),nonce=crypto.randomUUID();
      if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(room||"")||(packet.room&&packet.room!==room)){
        throw Error("The review edition changed. Refresh the owner workspace.");
      }
      const box=await crypt(key,{...packet,room,nonce,issued:Math.floor(Date.now()/1000)},"moderation-command");
      const reply=await ReviewGateway(params)(async gateway=>{
        const r=await fetch(gateway+"/v1/feedback/"+room,{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify(box),credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)});
        if(!r.ok)throw Error("The feedback service is unavailable. Check that the Observatory host is online.");
        const value=await decrypt(key,await r.json(),"moderation-result");
        if(value.nonce!==nonce)throw Error("The feedback response did not match this request.");
        return value.result;
      });
      if(reply.error)throw Error(reply.error);
      return reply;
    }
    let response;
    try {
      response = await fetch("http://127.0.0.1:48762/review", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify(await crypt(key,packet,"review-command")),signal:AbortSignal.timeout(65000)
      });
    } catch {
      throw Error("Open the Observatory on Max’s laptop to manage shared feedback.");
    }
    if (!response.ok) throw Error("The local review service could not read this request.");
    const result=await decrypt(key,await response.json(),"review-result");
    if(result.error) throw Error(result.error);
    return result;
  }
  function ownButtons(doc, directory = false) {
    const paper=doc.kind==="manuscript", id=html(doc.id);
    if(doc.kind==="methods")return '<button type="button" data-review-document="methods">Open working methods document</button> <button type="button" data-returned-review="methods">Review changes</button>';
    return discussionLink(doc)+'<button type="button" class="secondary" data-review-document="'+id+'">'+html(directory?(paper?'Open working manuscript':'Open document'):doc.title)+'</button>'+
      (paper?' <button type="button" data-prepare-academic="'+id+'">Prepare or manage reviewers</button>':'')+
      ' <button type="button" data-manage-feedback="'+id+'">Manage feedback</button>';
  }
  function ownerDialog(title,id="academic-owner-dialog") {
    document.getElementById(id)?.close();
    const dlg=node("dialog");dlg.id=id;dlg.setAttribute("aria-label",title);
    dlg.style.cssText="box-sizing:border-box;width:min(1100px,96vw);max-width:96vw;max-height:94vh;background:#fff;color:#193638;border:1px solid #93aca4;border-radius:10px;padding:clamp(10px,2vw,22px);overflow:auto";
    const head=node("div");head.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:.6rem";
    head.append(node("strong",title),button("Close",()=>dlg.close()));dlg.append(head);document.body.append(dlg);
    dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal();return dlg;
  }
  async function changeFeedback(doc,command) {
    const clear=command.action==="feedback.clear";
    const dlg=ownerDialog(clear?"Clear all comments and edits?":"Delete this comment?","confirm-feedback-dialog");
    dlg.style.maxWidth="32rem";
    dlg.append(node("p",clear
      ?"Clear the shared feedback for “"+doc.title+"”? Everyone viewing this edition will see the original review text. This cannot be undone."
      :"Delete this comment for everyone viewing “"+doc.title+"”? Any replies will stay in the discussion."));
    const cancel=button("Cancel",()=>dlg.close("cancel"));
    const confirm=button(clear?"Clear all comments and edits":"Delete comment",()=>dlg.close("confirm"));
    dlg.append(cancel,confirm);cancel.focus();
    const confirmed=await new Promise(resolve=>dlg.addEventListener("close",()=>resolve(dlg.returnValue==="confirm"),{once:true}));
    if(!confirmed)return null;
    return request({...command,document:doc.id});
  }
  async function manageFeedback(doc) {
    const dlg=ownerDialog("Manage shared feedback","manage-feedback-dialog");
    const status=node("p","Loading feedback…","muted");status.setAttribute("role","status");
    const content=node("section");
    dlg.append(node("h2",doc.title),status,content);
    let busy=false;
    async function load(action,snapshot,detail={}) {
      if(busy)return;busy=true;
      for(const b of content.querySelectorAll("button"))b.disabled=true;
      try {
        const data=action?await changeFeedback(doc,{action,room:snapshot.room,serial:snapshot.serial,...detail}):
          await request({action:"feedback.list",document:doc.id});
        if(!data||!dlg.open)return;
        content.replaceChildren();
        const count=data.passages.reduce((sum,p)=>sum+p.comments.length,0);
        const edits=data.passages.filter(p=>p.edited).length;
        status.textContent=count+" "+(count===1?"comment":"comments")+" · "+edits+" "+(edits===1?"edited passage":"edited passages");
        if(count||edits)content.append(button("Clear all comments and edits",()=>load("feedback.clear",data)));
        content.append(button("Refresh feedback",()=>load()));
        for(const p of data.passages){
          const section=node("section");section.style.cssText="margin:1rem 0;border-top:1px solid #cbdacf;overflow-wrap:anywhere";
          section.append(node("blockquote",p.passage));
          if(p.edited)section.append(node("small","Contains suggested wording"));
          for(const comment of p.comments){
            const item=node("article");item.append(node("strong",comment.name),node("p",comment.text),
              button("Delete comment",()=>load("feedback.delete",data,{block:p.block,comment:comment.id})));
            section.append(item);
          }
          content.append(section);
        }
      }catch(e){status.textContent=e.message;if(!content.children.length)content.append(button("Try again",()=>load()));}
      finally{busy=false;for(const b of content.querySelectorAll("button"))b.disabled=false;}
    }
    await load();
    dlg.addEventListener("close",refreshDirectory,{once:true});
  }
  function liveReader(doc) {
    const dlg=ownerDialog(doc.kind==="methods"?"Working methods document":"Working manuscript"),frame=node("iframe");
    dlg.style.width="min(1600px,96vw)";
    frame.title=doc.title;frame.referrerPolicy="no-referrer";
    frame.style.cssText="width:100%;height:78vh;border:0;margin-top:.6rem;background:#f8f7f2";
    if(doc.kind==="methods")dlg.firstElementChild.insertBefore(button("Review changes",()=>openDoc(doc)),dlg.firstElementChild.lastElementChild);
    dlg.firstElementChild.insertBefore(button("Manage feedback",()=>manageFeedback(doc)),dlg.firstElementChild.lastElementChild);
    let port;
    function connect(e){
      if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=="academic-observatory-owner"||!e.ports[0])return;
      port=e.ports[0];port.onmessage=async m=>{
        const {id,body}=m.data||{};
        const methodsPdf=doc.kind==="methods" && ["pdf.layout","pdf.download"].includes(body?.op);
        if(!id||(!methodsPdf&&!["read","change","feedback.clear","feedback.delete","token.request"].includes(body?.op)))return;
        try{
          if(body.op.startsWith("feedback.")){
            const result=await changeFeedback(doc,{action:body.op,room:body.room,serial:body.serial,comment:body.comment,block:body.block});
            port.postMessage({id,data:result?{saved:true}:null});
          }else port.postMessage({id,data:await request({action:"live.read",document:doc.id,body})});
        }
        catch(err){port.postMessage({id,error:err.message});}
      };
      if(context?.key)port.postMessage({type:"feedback-owner-ready"});
    }
    window.addEventListener("message",connect);dlg.addEventListener("close",()=>{window.removeEventListener("message",connect);port?.close();});
    // Keep the verified local/deployed reader origin and use only the article-bound fragment.
    let fragment="";
    if(doc.authorUrl){
      try{const u=new URL(doc.authorUrl);if(u.origin==="https://maxstiefel.github.io"&&u.pathname==="/aiw/academic-room.html"&&new URLSearchParams(u.hash.slice(1)).get("access")==="author")fragment=u.hash;}catch{}
    }
    const readerPath="./academic-room.html?owner-tools=1"+(doc.kind==="methods"?"&document=methods&discussion=climatecheck":"");
    frame.src=readerPath+(fragment||"#owner");dlg.append(frame);
    // Resolve a just-released review locally while an older encrypted snapshot is still cached.
    if(fragment)request({action:"live.editor",document:doc.id}).then(fresh=>{
      if(!dlg.open||!fresh.authorUrl)return;
      const u=new URL(fresh.authorUrl),newRoom=new URLSearchParams(u.hash.slice(1)).get("room"),oldRoom=new URLSearchParams(fragment.slice(1)).get("room");
      if(newRoom!==oldRoom&&u.origin==="https://maxstiefel.github.io"&&u.pathname==="/aiw/academic-room.html"){
        doc.authorUrl=fresh.authorUrl;frame.src=readerPath+u.hash;
      }
    }).catch(()=>{});
  }
  async function managePaper(doc) {
    const dlg=ownerDialog("Manuscript reviewers"),main=node("section");dlg.append(main);
    const feedback=node("p","","muted");feedback.setAttribute("role","status");dlg.append(feedback);
    let room,interval,busy=false,awaitingUpdate=false;
    const titles={draft:"Private draft",draining:"The project is finishing its current AIW turn",open:"Open for external review",closed:"Reviewer editing is closed",released:"Review complete",releasing:"Restart authorized · waiting for the current controller lock",source_changed:"An independently changed passage needs the author’s attention"};
    async function action(type,extra={}){
      if(busy)return;busy=true;
      for(const b of main.querySelectorAll("button"))b.disabled=true;
      try{
        const result=await request({action:"live."+type,document:doc.id,...(room?{room}:{}),...extra});room=result.id;
        if(dlg.open){render(result);feedback.textContent="";}
      }catch(e){feedback.textContent=e.message;for(const b of main.querySelectorAll("button"))b.disabled=false;}
      finally{busy=false;}
    }
    function render(r){
      awaitingUpdate=["draining","releasing"].includes(r.state)||(!r.url&&r.state==="open")||r.submission?.items?.some(i=>["approved_pending","prepared"].includes(i.status));
      main.replaceChildren(node("h2",r.title),node("p",titles[r.state]||r.state));if(r.notice)main.append(node("p",r.notice));
      if(r.state==="draft"){main.append(node("p",r.pauseProject?"The project will pause once its current turn finishes.":"Reviewers share a fixed edition of this manuscript. The project continues while you collect feedback."),button(r.pauseProject?"Prepare reviewer link and pause project":"Prepare reviewer link",()=>action("prepare")));return;}
      if(r.state==="open"&&r.url){
        const input=node("input");input.readOnly=true;input.value=r.url;input.style.width="100%";input.setAttribute("aria-label","Private reviewer link");
        main.append(node("p","Send this article-only link to the reviewers you choose. Everyone using it works in the same document."),input,
          button("Copy private reviewer link",async()=>{try{await navigator.clipboard.writeText(r.url);feedback.textContent="Link copied.";}catch{input.focus();input.select();feedback.textContent="Select and copy the link.";}}));
      }
      if(["draining","open","source_changed"].includes(r.state))main.append(button("Close reviewer editing and collect changes",()=>action("close")));
      if(r.state==="closed"){
        const items=r.submission?.items||[];main.append(node("h3","Incorporate returned feedback"));
        if(!items.some(i=>i.status!=="removed"))main.append(node("p","No changes or comments to review."));
        items.forEach((item,index)=>{
          if(item.status==="removed")return;
          const row=node("article");row.style.cssText="padding:1em 0;border-top:1px solid #d8e2df;overflow-wrap:anywhere";
          row.append(node("strong",labels[item.status]||item.status));const before=node("p");
          if(item.after!=null){before.append(node("del",item.before));const next=node("p");next.append(node("ins",item.after||"[Delete passage]"));row.append(before,next);}
          else row.append(node("blockquote",item.before));
          if(item.comment){const comment=node("p",item.comment);comment.style.whiteSpace="pre-wrap";row.append(comment);}
          if(item.reason)row.append(node("p",item.reason));
          if(item.status==="pending")row.append(button("Approve and incorporate",()=>action("decide",{index,decision:"approve"})));
          if(["pending","conflict"].includes(item.status))row.append(button("Decline suggestion",()=>action("decide",{index,decision:"reject"})));
          main.append(row);
        });
        const restart=button(r.pauseProject?"Release review hold and restart project":"Finish review",()=>action("restart"));
        restart.disabled=items.some(i=>!["applied","rejected","removed"].includes(i.status));main.append(restart);
      }
      if(r.state!=="released")main.append(button("Refresh review status",()=>action("state")));
    }
    dlg.addEventListener("close",()=>clearInterval(interval));await action("state");
    if(!dlg.open)return;
    interval=setInterval(()=>{if(dlg.open&&!document.hidden&&!busy&&awaitingUpdate&&main.querySelector("input")!==document.activeElement)action("state");},15000);
  }

  function panel(docs, group, project) {
    const active=docs.filter(d=>d.group===group && d.project===project);
    return '<section class="panel"><h2>Review workspace</h2><p>Open the current document, prepare a private copy for a reviewer, or decide on returned suggestions.</p>'+
      (active.length?active.map(d=>'<p>'+ownButtons(d)+'</p>').join(""):'<p class="muted">A working document is unavailable in this snapshot.</p>')+'</section>';
  }
  const labels={approved_followup:"Approved for product or methods follow-up",pending:"Awaiting your decision", approved_pending:"Approved · waiting for the project", prepared:"Approved · being applied",applied:"Applied to working document",queued:"Approved · queued for the Studio",delivered:"Delivered to model development",rejected:"Declined",conflict:"Source changed · new review required"};
  function counts(statuses={}) {
    return Object.entries(statuses).map(([s,n])=>html(n)+" "+html(labels[s]||s)).join(" · ");
  }
  function editionCheck(doc,checks) {
    if(doc?.kind!=="manuscript" || !doc.id?.startsWith("article/"))return "";
    const key=doc.id.slice(8),row=checks?.[key];
    const run=/^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(key)
      ?'<button type="button" data-final-review="'+html(key)+'">Final review pass</button>':"";
    if(!row)return run;
    const checked=Date.parse(row.checkedAt),fresh=checked<=Date.now()+60000&&Date.now()-checked<86400000;
    const state=!fresh&&row.status!=="incomplete"?"unverified":row.status;
    const labels={matches:"Checked copy available",review:"New evidence to review",stale:"An earlier draft",incomplete:"Copy unavailable",unverified:"Recheck pending"};
    const caption=(fresh&&row.headline)||labels[state]||labels.unverified;
    const advice=(fresh&&row.nextAction)||"Open the working manuscript above to read the current text.";
    const notes=(fresh?row.notes||[]:[]).map(note=>'<p>'+html(note)+'</p>').join("");
    const summary=state==="matches"?"Private copy available":state==="review"?"Check changes before sharing":"Use the working manuscript";
    const ext=["pdf","html"].includes(row.format)?row.format.toUpperCase():"";
    const preview=(part,text)=>'<button type="button" class="secondary" data-copy-subject="'+html(key)+'" data-copy-date="'+html(row.edition)+'" data-copy-part="'+part+'">'+text+'</button>';
    const copies=row.edition&&ext&&["matches","review"].includes(state)
      ?preview("main",(row.original?"View manuscript ":"View discussion ")+ext)+
        (row.original&&row.supplement?preview("supplement","View supplement PDF"):""):"";
    return run+'<details class="edition-check" data-check="'+html(state)+'"><summary>'+summary+
      ' · No approval needed</summary><div class="edition-body"><strong>'+html(caption)+'</strong>'+
      '<p>'+html(advice)+'</p>'+
      (notes?'<details><summary>What changed</summary>'+notes+'</details>':"")+
      '<p>To request a new draft, choose <b>Final review pass</b> above. Your manuscript and reviewer invitations stay unchanged.</p>'+
      (copies?'<div class="edition-actions">'+copies+'</div>':"")+
      '<small>Private copy'+(row.edition?' · '+html(row.edition):"")+
      (Number.isFinite(checked)?' · Checked '+html(new Date(checked).toLocaleDateString()):"")+'</small></div></details>';
  }
  const relationshipLabels={university:"University",center:"Research centre",collaborator:"Prior collaborator",literature:"Literature"};
  const nameList=names=>names.length<3?names.join(" and "):names.slice(0,-1).join(", ")+", and "+names[names.length-1];
  // Network-first is a preference. Newer proposals list eligible network people who were left out; older ones carry no note.
  function networkNote(review){
    const left=review.network_skipped, names=(Array.isArray(left?.names)?left.names:[])
      .filter(name=>typeof name==="string"&&name.trim()).map(name=>name.trim());
    if(!names.length)return null;
    const line=(names.length===1?"1 person from your network was":names.length+" people from your network were")+
      " eligible but not proposed: "+nameList(names);
    return node("p",/[.!?]$/.test(line)?line:line+".","coauthor-network");
  }
  function collaboratorPanel(layout,subject,job,title){
    const people=job.review.collaborators;
    const panel=node("section",undefined,"coauthor-panel");
    panel.append(node("h3","Potential coauthors"));
    layout.append(panel);
    if(!people?.length){
      panel.append(node("p",people?"No candidate passed the evidence checks for this edition. Check the reading queue and byline before trying again.":"This edition predates collaborator suggestions. Request another pass to include them."));
      return;
    }
    if(people.length<5)panel.append(node("p","Only "+people.length+" candidates had enough supporting evidence. Review those matches before expanding the search."));
    const note=networkNote(job.review);
    if(note)panel.append(note);
    panel.append(node("p","Select people to see what they could contribute, questions to ask, and limitations to address together. This uses no additional tokens. Nobody is contacted."));
    if(job.byline===false){
      panel.append(node("p","The byline for this draft may be incomplete. Check who is already on the team before reaching out.","meta"));
    }
    const chosen=new Set(job.selected||[]), list=node("div",undefined,"coauthor-list");
    const messages=node("p","","meta"), notes=node("div",undefined,"coauthor-notes");
    messages.setAttribute("role","status");
    const actions=node("div",undefined,"coauthor-actions");
    let revision=job.revision||0, saved=new Set(chosen), busy=false;
    const key=context.key;
    const save=button("Save selection",async()=>{
      if(busy||!job.current||context.key!==key)return;
      busy=true;save.disabled=true;messages.textContent="Saving on your laptop…";
      const selected=[...chosen];
      try{
        const response=await ObservatoryOwnerCommand({action:"final.select",subject,version:job.version,ticket:job.ticket,revision,selected});
        if(!panel.isConnected||context.key!==key)return;
        revision=response.revision;saved=new Set(response.selected);
        messages.textContent="Saved for this edition. No invitations sent.";
      }catch(err){messages.textContent=err.message||"Could not save the selection. Reopen the proposal and try again.";}
      finally{busy=false;updateControls();}
    });
    const exportNotes=button("Download selected notes",()=>{
      const lines=[title,"Private collaboration notes",job.cycle];
      for(const p of people.filter(p=>chosen.has(p.candidate))){
        lines.push(p.name,p.affiliation,p.expertise,p.evidence,p.url,p.contribution);
        for(const t of p.topics)lines.push("Why this fits",t.fit,"Question",t.question,"Limitation",t.limitation,"Proposed work",t.test);
      }
      download(subject.split("/")[1]+"-collaboration-notes.txt",lines.filter(Boolean).join("\n\n"),"text/plain;charset=utf-8");
    });
    exportNotes.className="secondary";
    function updateControls(){
      save.disabled=busy||!job.current||(saved.size===chosen.size&&[...saved].every(id=>chosen.has(id)));
      exportNotes.disabled=!chosen.size;
    }
    function draw(){
      notes.replaceChildren();
      updateControls();
      messages.textContent=chosen.size+" of "+people.length+" selected"+(!job.current?" · Earlier edition. New selections cannot be saved.":"");
      for(const p of people.filter(p=>chosen.has(p.candidate))){
        const card=node("article");
        card.append(node("h4",p.name),node("p",p.contribution));
        for(const topic of p.topics){
          const group=node("section");
          group.append(node("h5",topic.question));
          for(const [label,value] of [["Why ask",topic.fit],["Limitation",topic.limitation],["Work together",topic.test]]){
            const line=node("p");line.append(node("strong",label+" "),document.createTextNode(value));group.append(line);
          }
          card.append(group);
        }
        notes.append(card);
      }
    }
    for(const p of people){
      const card=node("div",undefined,"coauthor-card"), label=node("label"), box=node("input");
      box.type="checkbox";box.checked=chosen.has(p.candidate);
      box.onchange=()=>{if(box.checked)chosen.add(p.candidate);else chosen.delete(p.candidate);draw();};
      const text=node("span");
      text.append(node("strong",p.name),node("small",[relationshipLabels[p.relationship],p.affiliation].filter(Boolean).join(" · ")),node("span",p.expertise));
      label.append(box,text);card.append(label);
      const more=node("details");more.append(node("summary","Why this person"),node("p",p.evidence));
      if(/^https:\/\//i.test(p.url)){
        const a=node("a","Open supporting profile or publication ↗");
        a.href=p.url;a.target="_blank";a.rel="noreferrer noopener";more.append(a);
      }
      card.append(more);list.append(card);
    }
    actions.append(save,exportNotes);
    panel.append(list,actions,messages,notes);
    draw();
  }
  function reviewGoals(main,job){
    const goals=node("section",undefined,"review-goals");
    goals.append(node("h3","What this pass will do"));
    const list=node("ol");
    for(const [title,description] of [
      ["Test the central claim","Identify the strongest competing explanation and a test that could change the conclusion. Reconsider the framing, data, and audience if the argument is weak."],
      ["Check the evidence","Trace numbers and citations, check methods and uncertainty, and compare the abstract, results, and supplement."],
      ["Improve the draft","Tighten the prose in your voice, compare figures and tables with earlier versions, and preserve original passages for the supplement."],
      ["Find five potential coauthors","Prioritize your university, research centre, and previous collaborators. Fill gaps from published work. Select names afterward for specific questions and research tasks."],
      ["Assess readiness","Separate scientific concerns from editorial changes and flag anything that still needs proofing before you share the paper."]
    ]){
      const li=node("li");li.append(node("strong",title),node("p",description));list.append(li);
    }
    goals.append(list);
    if(Number.isInteger(job.poolCount))goals.append(node("p",job.poolCount+" people to consider for this paper, including "+job.networkCount+" in your network. Only supported matches will appear.","meta"));
    main.append(goals);
  }
  function reviewResult(main,subject,job,paperTitle) {
    const r=job.review, title=subject.split("/")[1]+"-"+job.cycle.slice(0,8);
    const layout=node("section",undefined,"flow");
    main.append(layout);
    layout.append(node("h3","Proposed contribution"),node("p",r.contribution),
      node("h3","Strongest competing interpretation"),node("p",r.counterargument));
    if(r.blockers.length){
      const ul=node("ul");
      r.blockers.forEach(text=>ul.append(node("li",text)));
      layout.append(node("h3","Before circulating"),ul);
    }
    layout.append(node("h3","Next action"),node("p",r.next_action));
    collaboratorPanel(layout,subject,job,paperTitle);
    const section=(label,open=false)=>{
      const group=node("details");group.open=open;
      const summary=node("summary",label);summary.style.cssText="cursor:pointer;font-weight:650;padding:.6rem 0";
      group.append(summary);layout.append(group);return group;
    };
    const labels={argument:"Scientific argument",methods:"Methods and results",references:"References",
      exhibits:"Figures, maps, and tables",voice:"Writing",supplement:"Supplement",proof:"Rendered pages"};
    const checklist=section("Evidence and outstanding checks",true);
    const lines=[r.contribution,r.counterargument,...r.blockers,r.next_action];
    for(const [k,c] of Object.entries(r.checks)){
      const name=labels[k]+" · "+({checked:"Assessed",inapplicable:"Not applicable",unverified:"Needs verification"}[c.status]);
      checklist.append(node("strong",name),node("p",c.evidence));
      lines.push(name,c.evidence);
    }
    const titles=new Map(Object.keys(r.proposed).map((name,index)=>[name,documentLabel(name,index)]));
    const showEdits=(edits,name)=>{
      const group=section(name+" ("+edits.length+")");
      const notes=[];
      for(const [index,e] of edits.entries()){
        const loc=(titles.get(e.source)||"Proposed change")+" · Passage "+(index+1);
        const a=node("p"),b=node("p");
        a.append(node("del",e.before));b.append(node("ins",e.after));
        group.append(node("strong",loc),a,b,node("p",e.reason));
        if(e.supplement)group.append(node("p","Supplement · "+e.supplement,"meta"));
        notes.push(loc,"Original\n"+e.before,"Proposal\n"+e.after,e.reason,...(e.supplement?["Supplement",e.supplement]:[]));
      }
      if(!edits.length)group.append(node("p","None recorded."));
      lines.push(name,...notes);
    };
    showEdits(r.preserved,"Proposed edits and preserved originals");
    if(r.unresolved.length)showEdits(r.unresolved,"Unmatched passages left unchanged");
    const sources=section("Revised copy and companion files");
    sources.append(node("p","These are private reading copies. Check any methods, references, and proposed figures against the evidence, then render the selected version before sharing."));
    for(const [name,text] of Object.entries(r.proposed)){
      const box=node("details");box.append(node("summary",titles.get(name)));
      const file=node("pre",text);
      file.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;max-height:55vh;overflow:auto;padding:1rem;line-height:1.55";
      box.append(file);sources.append(box);
      lines.push("Proposed copy · "+titles.get(name),text);
    }
    layout.append(button("Download proposal and supplement",()=>download(title+"-private-review.txt",
      ["Private proposal · "+subject,job.cycle,job.model+" · "+job.effort,...lines].join("\n\n"),"text/plain;charset=utf-8")));
  }
  function documentLabel(name,index) {
    const item=String(name).split(/[\\/]/).pop();
    const label=/supplement|appendix|supporting/i.test(item)?"Supplement":
      /\.bib$|bibliograph|references/i.test(item)?"References":
      /figure|chart/i.test(item)?"Figure":/table/i.test(item)?"Table":
      index===0?"Manuscript":"Companion document";
    return label+" · "+(index+1);
  }
  async function finalPass(doc,subject){
    const dlg=ownerDialog("Final review pass","private-final-review");
    dlg.style.maxWidth="min(48rem,96vw)";dlg.style.overflowWrap="anywhere";
    const main=node("section",undefined,"flow"),status=node("p","","meta");
    status.setAttribute("role","status");dlg.append(node("h2",doc.title),status,main);
    const ownerKey=context.key;
    let job={};
    async function load(action="state"){
      main.replaceChildren();status.textContent="Checking this manuscript…";
      try{
        const packet={action:"final."+action,subject};
        if(action!=="state")Object.assign(packet,{version:job.version,ticket:job.ticket||""});
        const current=await ObservatoryOwnerCommand(packet);
        if(!dlg.open||context.key!==ownerKey)return;
        job=current;
        const states={queued:"Queued for this project’s next eligible turn.",running:"Review in progress.",
          failed:"This pass ended without a verified package.",stale:"The manuscript changed before the pass could start.",
          canceled:"Request withdrawn.",available:"Private proposal ready. Review the changes and check the final proof before sharing."};
        status.textContent=(states[job.state]||"Private · Only you can request and open this pass.")+
          (job.model?" · "+job.model+" · "+job.effort+" reasoning":"")+
          (job.updated?" · "+new Date(job.updated).toLocaleString():"");
        if(!job.current)main.append(node("strong","The manuscript has changed since this request. Keep these editions separate."));
        if(job.review){
          if(job.earlier)main.append(node("p","Earlier proposal. The newer request did not finish.","meta"));
          reviewResult(main,subject,job,doc.title);return;
        }
        if(job.state==="available"){
          main.append(node("p",job.edits+" proposed edits · "+job.unmatched+" unmatched edits · "+job.gaps+" issues or unchecked items"+(Number.isInteger(job.candidateCount)?" · "+job.candidateCount+" potential coauthors":"")),
            button("Open private proposal",()=>load("read")));
        }
        if(job.earlier)main.append(button("Open earlier proposal",()=>load("read")));
        if(job.state==="queued"||job.state==="running"){
          main.append(node("p","The AIW checks the subscription allowance and current project first. You can close this window and return to Final review pass for the result."),
            button("Refresh status",()=>load()));
          if(job.state==="queued")main.append(button("Withdraw request",()=>load("cancel")));
          reviewGoals(main,job);
          return;
        }
        reviewGoals(main,job);
        main.append(node("p","Uses the strongest eligible model for the selected subscription at high reasoning, never above xhigh. Academic OpenAI is checked first. Paid credits stay off."),
          node("p","This creates a private proposal. Your manuscript, reviewer editions, and invitations stay unchanged.","meta"));
        const another=job.state==="available"||job.earlier;
        main.append(node("p",job.files.length+" working "+(job.files.length===1?"document":"documents")+" included.","meta"),
          button(another?"Request another pass":"Request final pass",()=>load("request")));
        if(another)main.append(node("p","A new pass replaces the current proposal and its saved selection when it finishes.","meta"));
      }catch(err){
        if(!dlg.open)return;
        status.textContent=err.message||"Unable to check this manuscript.";
        main.append(button("Refresh status",()=>load()));
      }
    }
    await load();
  }
  async function showReadingCopy(doc,subject,edition,part) {
    const supplement=part==="supplement";
    const title=doc.title+(supplement?" · Supplement":"");
    const dlg=ownerDialog(title,"private-discussion-dialog");
    const status=node("p","Verifying the private copy on the Studio…","meta");
    status.setAttribute("role","status");
    dlg.append(status);
    const ownerKey=context.key;
    try {
      const request={action:"discussion.read",subject,edition};
      if(supplement)request.part="supplement";
      const result=await ObservatoryOwnerCommand(request);
      if(!dlg.open||context.key!==ownerKey)return;
      if(result.edition!==edition||!["pdf","html"].includes(result.format))throw Error("The selected copy changed. Refresh the Observatory.");
      status.textContent="Private discussion copy · "+edition+" · No invitation has been created.";
      const host=node("div");dlg.append(host);
      const bytes=byteArray(result.content);
      if(result.format==="pdf"){
        const view=window.ObservatoryPDF.mount(host,{title,filename:result.filename,bytes});
        dlg.addEventListener("close",()=>view.destroy(),{once:true});
      } else {
        const frame=node("iframe");
        frame.setAttribute("sandbox","");frame.referrerPolicy="no-referrer";frame.title=doc.title;
        frame.style.cssText="width:100%;height:70vh;border:0";
        frame.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; base-uri \'none\'; form-action \'none\'">'+new TextDecoder().decode(bytes);
        host.append(button("Download HTML",()=>download(result.filename,bytes,"text/html")),frame);
      }
    } catch(err) {status.textContent=err.message||"Unable to open the private copy.";}
  }
  function directory(docs, activity, projects=[], checks={}) {
    const names=new Map(projects.map(p=>[p.group+"/"+p.id,p.name]));
    return [["model","ClimateCheck models"],["product","Served ClimateCheck products"],["methods","ClimateCheck methods"],["manuscript","Working manuscripts"]].map(([kind,title])=>
      '<section class="panel flow reviewer-directory"><h2>'+title+'</h2><ul>'+docs.filter(d=>d.kind===kind).map(d=>
        '<li><h3>'+html(d.kind==='manuscript'?names.get(d.group+'/'+d.project)||d.project:d.title)+'</h3>'+
        (d.kind==='manuscript'?'<p>'+html(d.title)+'</p>':'')+'<div class="methods-actions">'+ownButtons(d,true)+'</div>'+
        editionCheck(d,checks)+'<small data-review-count="'+html(d.id)+'">'+counts(activity[d.id])+'</small></li>').join("")+'</ul></section>').join("");
  }
  async function refreshDirectory() {
    if(!document.querySelector(".reviewer-directory"))return;
    try {
      const result=await request({action:"review.activity"});
      for(const el of document.querySelectorAll("[data-review-count]"))
        el.textContent=Object.entries(result.activity[el.dataset.reviewCount]||{}).map(([k,v])=>v+" "+(labels[k]||k)).join(" · ");
    } catch {} // The encrypted snapshot still displays the last recorded decisions away from the laptop.
  }
  async function openDoc(doc, current = false) {
    const methods=doc.kind==="methods";
    let reviewHeld=false;
    const session=++openCount;
    document.getElementById("review-owner-dialog")?.close();
    const dlg=node("dialog"); dlg.id="review-owner-dialog"; dlg.setAttribute("aria-label","Review workspace");
    dlg.style.cssText="box-sizing:border-box;width:min(960px,96vw);max-height:90vh;background:#fff;color:#182c33;border:1px solid #b5c3c7;border-radius:12px;padding:clamp(16px,3vw,36px);overflow:auto";
    const head=node("div");head.style.cssText="display:flex;gap:1em;align-items:flex-start;justify-content:space-between";
    const close=button("Close",()=>dlg.close());head.append(node("h2",doc.title),close);dlg.append(head);
    const status=node("p","","muted");status.setAttribute("role","status");
    const actions=node("div");actions.style.cssText="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center";
    const keyView=node("div"),reading=node("details"),decisions=node("section");
    reading.append(node("summary","Read current document"));
    dlg.append(actions,keyView,status,reading,decisions);document.body.append(dlg);
    dlg.onclose=()=>{dlg.remove();refreshDirectory();}; dlg.showModal();
    function action(label,work) {
      const b=button(label,async()=>{
        b.disabled=true;
        try {await work();} catch(e){status.textContent=e.message||"This operation did not finish.";}
        finally{b.disabled=false;}
      });
      actions.append(b);return b;
    }
    async function updateDocument() {
      const result=await request({action:"review.document",document:doc.id});
      const fresh=result.document;
      if(!fresh || fresh.id!==doc.id || fresh.revision===doc.revision || !dlg.open || session!==openCount)return;
      const index=context.docs.findIndex(d=>d.id===doc.id);
      if(index>=0)context.docs[index]=fresh;
      await openDoc(fresh,true);
    }
    if(methods){
      reading.hidden=true;
    } else if(doc.kind!=="product") {
      if(!current)updateDocument().catch(()=>{});
      const blocks=await unpack(doc.content);
      if(session!==openCount||!dlg.open)return;
      const article=node("article");
      article.style.cssText="margin:1em auto;max-width:78ch";
      for(const block of blocks) {
        const p=node(block.kind==="heading"?"h3":["table","comparison"].includes(block.kind)?"pre":"p",block.text);
        p.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere";article.append(p);
      }
      reading.append(article);
      if(doc.sources) {
        const sourceList=await unpack(doc.sources);
        sourceList.forEach((f,i)=>action("Download "+documentLabel(f.name,i),()=>download(f.name,byteArray(f.data),"application/octet-stream")));
      }
      action("Prepare reviewer copy",async()=>{
        const raw=crypto.getRandomValues(new Uint8Array(32)), shareKey=url64(raw), reviewId=crypto.randomUUID();
        const k=await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt"]);
        const grant=await context.crypt(context.key,{reviewId,document:doc.id,revision:doc.revision,shareKey},"review-grant");
        const envelope=await context.crypt(k,{reviewId,document:doc.id,title:doc.title,kind:doc.kind,revision:doc.revision,grant,blocks},"review-package");
        const response=await fetch("./reviewer.html",{cache:"no-store"});
        if(!response.ok)throw Error("The reviewer reader is unavailable.");
        const template=await response.text();
        const slug=doc.id.replace(/[^a-z0-9-]/gi,"-")+"-"+reviewId.slice(0,8);
        // A downloaded edition carries the reader and its dictionary for offline use.
        const [reader,words,questions]=await Promise.all(["reading-tools.js","review-spelling-en.txt","observatory-questions.js"].map(async name=>{
          const asset=await fetch("./"+name,{cache:"no-cache"});
          if(!asset.ok)throw Error("The offline review tools are unavailable. Try preparing the copy again.");
          return asset.text();
        }));
        const docText=offlineReviewerPage(template,reader+"\n"+questions,words,envelope);
        keyView.replaceChildren(node("p","Send the reviewer HTML file and its key separately. The reviewer opens the file in their browser, then returns an encrypted feedback file."));
        keyView.append(button("Download reviewer HTML",()=>download(slug+"-review.html",docText,"text/html")),
                       button("Download separate key",()=>download(slug+"-key.txt",shareKey+"\n","text/plain")));
        status.textContent="The private reviewer copy is ready.";
      });
    } else {
      reading.hidden=true;
      status.textContent="Approved feedback is recorded here for this product’s next review.";
    }
    if(doc.kind!=="product"){
      const incoming=node("input");incoming.type="file";incoming.accept=".aiwreview,application/json";incoming.hidden=true;actions.append(incoming);
      action(methods?"Import offline feedback":"Import reviewer feedback",()=>incoming.click());
      incoming.onchange=async()=>{
        const f=incoming.files[0]; if(!f)return;
        try{
          if(f.size>14*1024*1024)throw Error("The feedback file exceeds the transfer limit.");
          const r=await request({action:"review.import",submission:JSON.parse(await f.text())});
          if(r.document!==doc.id) {
            const other=context.docs.find(d=>d.id===r.document);
            if(other) {await openDoc(other);return;}
            status.textContent="Feedback imported for "+r.document+".";return;
          }
          await refresh();status.textContent="Feedback imported. Review each suggestion below.";
        }catch(e){status.textContent=e.message;}finally{incoming.value="";}
      };
    }
    async function refresh() {
      const result=await request({action:methods?"methods.returnReview":"review.state",document:doc.id});
      reviewHeld=methods && result.held===true;
      if(methods)status.textContent=reviewHeld?"Testing is active. Suggestions stay in the Observatory until project delivery resumes.":"Approve individual suggestions to update the working methods document.";
      draw(result.submissions);
    }
    function draw(records) {
      decisions.replaceChildren(node("h3","Returned feedback"));
      if(!records.length){decisions.append(node("p",methods?"No shared edits or comments are awaiting review.":"No reviewer feedback has been imported for this document."));return;}
      for (const r of records) {
        const group=node("section");group.append(node("h4",r.reviewer+" · "+new Date(r.received).toLocaleDateString()));
        for (const [index,item] of r.items.entries()) {
          if(item.status==="removed")continue;
          const row=node("article");row.style.cssText="border-top:1px solid #cad6d4;padding:1em 0;overflow-wrap:anywhere";
          row.append(node("strong",labels[item.status]||item.status));
          if(item.after!==null) {
            const before=node("p"),after=node("p");before.append(node("del",item.before));after.append(node("ins",item.after||"[Delete passage]"));
            row.append(before,after);
          }else row.append(node("blockquote",item.before));
          if(item.comment)row.append(node("p",item.comment));
          if(item.status==="pending") {
            for(const decision of ["approve","reject"]) {
              const control=button(decision==="approve"?"Approve this suggestion":"Decline",async()=>{
                const states=Array.from(row.querySelectorAll("button"),b=>[b,b.disabled]);
                for(const [b] of states)b.disabled=true;
                try{await request({action:"review.decide",document:doc.id,submissionId:r.id,index,decision});await refresh();if(!methods)await updateDocument();}
                catch(e){status.textContent=e.message;for(const [b,disabled] of states)b.disabled=disabled;}
              });
              control.disabled=decision==="approve"&&reviewHeld;
              row.append(control);
            }
          }else if(item.reason)row.append(node("p",item.reason));
          group.append(row);
        }
        decisions.append(group);
      }
    }
    action("Refresh feedback",refresh);
    try{await refresh();}catch(e){decisions.replaceChildren(node("h3","Returned feedback"),node("p",e.message));}
  }
  function bind(options) {
    context=options;
    if(listener)return;listener=true;
    document.addEventListener("click",e=>{
      const pass=e.target.closest("[data-final-review]");
      if(pass){
        const subject=pass.dataset.finalReview;
        const doc=context.docs.find(d=>d.kind==="manuscript"&&d.id==="article/"+subject);
        if(doc&&context.key)finalPass(doc,subject);
        return;
      }
      const copy=e.target.closest("[data-copy-subject]");
      if(copy){
        const subject=copy.dataset.copySubject;
        const doc=context.docs.find(d=>d.kind==="manuscript"&&d.id==="article/"+subject);
        if(doc&&context.key)showReadingCopy(doc,subject,copy.dataset.copyDate,copy.dataset.copyPart);
        return;
      }
      const b=e.target.closest("[data-review-document],[data-prepare-academic],[data-manage-feedback],[data-returned-review]"); if(!b)return;
      const doc=context.docs.find(d=>d.id===(b.dataset.reviewDocument||b.dataset.prepareAcademic||b.dataset.manageFeedback||b.dataset.returnedReview));
      if(b.dataset.manageFeedback && doc && context.key){manageFeedback(doc);return;}
      if((doc?.kind==="manuscript"||doc?.kind==="methods")&&!b.dataset.returnedReview){
        if(b.dataset.prepareAcademic)managePaper(doc);else liveReader(doc);
        return;
      }
      if(doc)openDoc(doc).catch(err=>{const p=document.querySelector("#review-owner-dialog [role=status]");if(p)p.textContent=err.message;});
    });
  }
  return {bind,panel,request,directory,refreshDirectory,editionCheck};
})();
