/* The owner's reader and the separately keyed, single-document review exchange. */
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
    let response;
    try {
      response = await fetch("http://127.0.0.1:48762/review", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify(await crypt(key,packet,"review-command")),signal:AbortSignal.timeout(65000)
      });
    } catch {
      throw Error("Open the Observatory on Max’s laptop to import feedback or record a decision.");
    }
    if (!response.ok) throw Error("The local review service could not read this request.");
    const result=await decrypt(key,await response.json(),"review-result");
    if(result.error) throw Error(result.error);
    return result;
  }
  function panel(docs, group, project) {
    const active=docs.filter(d=>d.group===group && d.project===project);
    return '<section class="panel"><h2>Review workspace</h2><p>Open the current document, prepare a private copy for a reviewer, or decide on returned suggestions.</p>'+
      (active.length?active.map(d=>'<p><button type="button" class="secondary" data-review-document="'+html(d.id)+'">'+html(d.title)+'</button></p>').join(""):'<p class="muted">A working document is unavailable in this snapshot.</p>')+'</section>';
  }
  const labels={pending:"Awaiting your decision", approved_pending:"Approved · waiting for the project", prepared:"Approved · being applied",applied:"Applied to working document",queued:"Approved · queued for the Studio",delivered:"Delivered to model development",rejected:"Declined",conflict:"Source changed · new review required"};
  function counts(statuses={}) {
    return Object.entries(statuses).map(([s,n])=>html(n)+" "+html(labels[s]||s)).join(" · ");
  }
  function directory(docs, activity) {
    return [["manuscript","Working manuscripts"],["model","ClimateCheck models"],["methods","ClimateCheck methods"]].map(([kind,title])=>
      '<section class="panel flow reviewer-directory"><h2>'+title+'</h2><ul>'+docs.filter(d=>d.kind===kind).map(d=>
        '<li><button type="button" data-review-document="'+html(d.id)+'">'+html(d.title)+'</button>'+
        '<small data-review-count="'+html(d.id)+'">'+counts(activity[d.id])+'</small></li>').join("")+'</ul></section>').join("");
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
      for(const f of sourceList)action("Download "+f.name,()=>download(f.name,byteArray(f.data),"application/octet-stream"));
    }
    action("Prepare reviewer copy",async()=>{
      const raw=crypto.getRandomValues(new Uint8Array(32)), shareKey=url64(raw), reviewId=crypto.randomUUID();
      const k=await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt"]);
      const grant=await context.crypt(context.key,{reviewId,document:doc.id,revision:doc.revision,shareKey},"review-grant");
      const envelope=await context.crypt(k,{reviewId,document:doc.id,title:doc.title,kind:doc.kind,revision:doc.revision,grant,blocks},"review-package");
      const response=await fetch("./reviewer.html",{cache:"no-store"});
      if(!response.ok)throw Error("The reviewer reader is unavailable.");
      const template=await response.text(),marker='id="review-envelope">null</script>';
      if(!template.includes(marker)) throw Error("The reviewer reader could not be verified.");
      const slug=doc.id.replace(/[^a-z0-9-]/gi,"-")+"-"+reviewId.slice(0,8);
      const docText=template.replace(marker,'id="review-envelope">'+JSON.stringify(envelope)+'</script>');
      keyView.replaceChildren(node("p","Send the reviewer HTML file and its key separately. The reviewer opens the file in their browser, then returns an encrypted feedback file."));
      keyView.append(button("Download reviewer HTML",()=>download(slug+"-review.html",docText,"text/html")),
                     button("Download separate key",()=>download(slug+"-key.txt",shareKey+"\n","text/plain")));
      status.textContent="The private reviewer copy is ready.";
    });
    const incoming=node("input");incoming.type="file";incoming.accept=".aiwreview,application/json";incoming.hidden=true;actions.append(incoming);
    action("Import reviewer feedback",()=>incoming.click());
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
    async function refresh() {
      const {submissions}=await request({action:"review.state",document:doc.id}); draw(submissions);
    }
    function draw(records) {
      decisions.replaceChildren(node("h3","Returned feedback"));
      if(!records.length){decisions.append(node("p","No reviewer feedback has been imported for this document."));return;}
      for (const r of records) {
        const group=node("section");group.append(node("h4",r.reviewer+" · "+new Date(r.received).toLocaleDateString()));
        for (const [index,item] of r.items.entries()) {
          const row=node("article");row.style.cssText="border-top:1px solid #cad6d4;padding:1em 0;overflow-wrap:anywhere";
          row.append(node("strong",labels[item.status]||item.status));
          if(item.after!==null) {
            const before=node("p"),after=node("p");before.append(node("del",item.before));after.append(node("ins",item.after||"[Delete passage]"));
            row.append(before,after);
          }else row.append(node("blockquote",item.before));
          if(item.comment)row.append(node("p",item.comment));
          if(item.status==="pending") {
            for(const decision of ["approve","reject"]) {
              row.append(button(decision==="approve"?"Approve this suggestion":"Decline",async()=>{
                for(const b of row.querySelectorAll("button"))b.disabled=true;
                try{await request({action:"review.decide",submissionId:r.id,index,decision});await refresh();await updateDocument();}
                catch(e){status.textContent=e.message;for(const b of row.querySelectorAll("button"))b.disabled=false;}
              }));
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
      const b=e.target.closest("[data-review-document]"); if(!b)return;
      const doc=context.docs.find(d=>d.id===b.dataset.reviewDocument);
      if(doc)openDoc(doc).catch(err=>{const p=document.querySelector("#review-owner-dialog [role=status]");if(p)p.textContent=err.message;});
    });
  }
  return {bind,panel,request,directory,refreshDirectory};
})();
