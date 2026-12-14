"use strict";
const ModelAnnotations = (() => {
  const headings = "h1,h2,h3,h4,summary";
  const bubble = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H10l-5 3v-6A7.5 7.5 0 0 1 4 11.5C4 7.4 7.6 4 12 4s8 3.4 8 7.5Z"/></svg>';
  let dispose = () => {};
  function el(tag,text,cls) {
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  }
  function button(title,click) {
    const node=el("button",title);
    node.type="button";node.onclick=click;
    return node;
  }
  const compact=s=>(s||"").replace(/\s+/g," ").trim();
  function bind({main,doc,route,edition,title,pick=false,owner=false,askQuestion}) {
    dispose();
    if(!doc?.discussionUrl)return;
    const url=new URL(doc.discussionUrl);
    const params=new URLSearchParams(url.hash.slice(1));
    const send=ReviewRoomTransport(params);
    const controls=new AbortController();
    const listen=(target,event,fn)=>target.addEventListener(event,fn,{signal:controls.signal});
    const bar=el("div",undefined,"annotation-bar"), action=button("Comment on a section",()=>arm(!armed));
    const browse=button("Page discussion",()=>open(null));
    const hint=el("span","Or highlight text to comment.");
    bar.append(action,browse,hint);
    if(owner){
      const manage=el("button","Manage feedback");manage.type="button";manage.dataset.manageFeedback=doc.id;
      bar.append(manage);
    }
    const tabs=main.querySelector(".tabs, .version-choice");
    if(tabs)tabs.after(bar);else (main.querySelector("h1")||main.firstElementChild).after(bar);
    const quick=button("Comment on selection",()=>{if(selectionAnchor)open(selectionAnchor);});
    quick.className="selection-comment";quick.hidden=true;
    quick.onpointerdown=e=>e.preventDefault();
    document.body.append(quick);
    const dlg=el("dialog",undefined,"annotation-dialog");
    dlg.setAttribute("aria-label","Shared model feedback");
    document.body.append(dlg);
    const head=el("header"),subtitle=el("small",title),label=el("h2","Page discussion");
    const headingBox=el("div");headingBox.append(subtitle,label);
    head.append(headingBox,button("Close",()=>dlg.close()));
    const context=el("div",undefined,"annotation-context");
    const threads=el("div",undefined,"annotation-threads");
    const form=el("form"), nameLabel=el("label","Display name"),name=el("input");
    name.required=true;name.maxLength=88;name.autocomplete="name";nameLabel.append(name);
    const noteLabel=el("label","Feedback"),note=el("textarea");
    note.required=true;note.maxLength=5000;note.rows=4;noteLabel.append(note);
    const submit=el("button","Post comment","primary");submit.type="submit";
    const status=el("p","","annotation-status");status.setAttribute("role","status");
    const mode=el("div",undefined,"annotation-actions");
    const cancelReply=button("Cancel reply",()=>{reply=null;syncComposer();});
    const nav=el("a","Open full discussion");nav.href=doc.discussionUrl;
    mode.append(submit,cancelReply);
    form.append(nameLabel,noteLabel,ReadingTools.spelling(note),mode);dlg.append(head,context,threads,form,status,nav);
    if(owner)name.value="Max Stiefel";
    const refreshName=owner ? ()=>{} : ReviewerDisplayName.bind(name,"model-reviewer:"+doc.id);
    let armed=false,selectionAnchor=null,chosen=null,reply=null,lastOp=null,serial=-1,revision="",running=false,timer=0,refreshing=false,posted=false;
    let blocks=[],changes={};
    function arm(value) {
      armed=value;action.setAttribute("aria-pressed",String(value));
      main.classList.toggle("annotation-picking",value);
      action.textContent=value?"Cancel section selection":"Comment on a section";
      hint.textContent=value?"Click the section, table row, or map you want to discuss.":"Or highlight text to comment.";
    }
    function headingText(heading){return compact(heading?.innerText).slice(0,240);}
    function anchorFor(target,quote=""){
      const all=[...main.querySelectorAll(headings)].filter(h=>!h.closest("nav") && !h.hidden && h.getClientRects().length);
      const heading=target.closest(headings)||all.filter(h=>h.compareDocumentPosition(target)&Node.DOCUMENT_POSITION_FOLLOWING).pop();
      const region=target.closest("[data-output-map],.atlas");
      const detail=[];
      const version=document.getElementById("brief-version");
      if(version)detail.push(version.selectedOptions[0]?.text);
      if(region){
        for(const sel of region.querySelectorAll("select"))if(sel.selectedOptions?.length)detail.push(sel.selectedOptions[0].text);
        detail.push(region.querySelector(".output-readout")?.textContent);
      }
      const row=target.closest("tr");if(row)detail.push(row.querySelector("th,td")?.textContent);
      const nearby=target.closest("p,li,figcaption,td,th,dt,dd");
      return {route,edition,section:headingText(heading)||title,
        quote:compact(quote || (!region && nearby?.innerText) || "").slice(0,1600),
        detail:[...new Set(detail.map(compact).filter(Boolean))].join(" · ").slice(0,320)};
    }
    function updateSelection(){
      if(dlg.open||!main.isConnected)return;
      const sel=getSelection(),range=sel?.rangeCount?sel.getRangeAt(0):null;
      if(!range||sel.isCollapsed||!main.contains(range.commonAncestorContainer)||!compact(sel.toString())||bar.contains(range.startContainer)){
        quick.hidden=true;selectionAnchor=null;return;
      }
      const node=range.startContainer.nodeType===Node.ELEMENT_NODE?range.startContainer:range.startContainer.parentElement;
      selectionAnchor=anchorFor(node,sel.toString());
      const rect=range.getBoundingClientRect();
      if(rect.bottom<0||rect.top>innerHeight){quick.hidden=true;return;}
      quick.hidden=false;quick.style.left=Math.max(8,Math.min(innerWidth-quick.offsetWidth-8,rect.left))+"px";
      quick.style.top=Math.max(8,Math.min(innerHeight-quick.offsetHeight-8,rect.top>55?rect.top-quick.offsetHeight-5:rect.bottom+5))+"px";
    }
    listen(document,"selectionchange",updateSelection);
    listen(window,"resize",updateSelection);
    listen(window,"scroll",updateSelection);
    listen(main,"click",e=>{
      if(!armed||bar.contains(e.target)||quick.contains(e.target))return;
      e.preventDefault();e.stopPropagation();open(anchorFor(e.target));
    });
    // A keyboard or touch user can comment on a heading in a single action.
    function addHeadingButtons(){
      for(const h of main.querySelectorAll(headings)){
        if(h.querySelector(".section-comment")||h.closest("a,button,nav")||h.querySelector("a,button,input,select"))continue;
        const b=button("",e=>{e.preventDefault();e.stopPropagation();open(anchorFor(h));});
        b.className="section-comment";b.innerHTML=bubble;
        b.setAttribute("aria-label","Comment on "+headingText(h));b.title="Comment on this section";h.append(b);
      }
    }
    addHeadingButtons();
    if(pick){arm(true);action.focus({preventScroll:true});}
    const watch=new MutationObserver(mutations=>{
      if(mutations.some(m=>[...m.addedNodes].some(n=>n.nodeType===1 && (n.matches(headings)||n.querySelector(headings)))))addHeadingButtons();
    });
    watch.observe(main,{childList:true,subtree:true});
    function syncComposer(){
      context.replaceChildren();
      cancelReply.hidden=!reply;form.hidden=!chosen && !reply;
      label.textContent=reply?"Reply to thread":chosen?"Comment on this section":"Page discussion";
      submit.textContent=reply?"Post reply":"Post comment";
      const anchor=reply?.block.anchor || chosen;
      if(anchor){
        context.append(el("h3",anchor.section));
        if(askQuestion){
          const ask=button("Ask a question about this section",()=>askQuestion(anchor,note.value));
          context.append(ask,el("small","Search without tokens or request an AI answer for Max to approve."));
        }
        if(anchor.detail)context.append(el("p",anchor.detail));
        if(anchor.quote)context.append(el("blockquote",anchor.quote));
        if(reply)context.append(el("p","Replying to "+reply.comment.name));
      }
    }
    function findPassage(anchor) {
      const elements=[...main.querySelectorAll("p,td,th,li,figcaption,h1,h2,h3,h4,summary")];
      const exact=anchor.quote?elements.filter(node=>compact(node.textContent).includes(anchor.quote)):[];
      const matchingHeads=elements.filter(node=>node.matches(headings)&&compact(node.textContent)===anchor.section);
      const target=exact.length===1?exact[0]:matchingHeads.length===1?matchingHeads[0]:null;
      if(!target){status.textContent="This passage could not be located in the current edition. The original quotation remains in the thread.";return;}
      if(note.value.trim()){status.textContent="Post your draft or copy it before leaving the discussion.";return;}
      for(let n=target.parentElement;n&&main.contains(n);n=n.parentElement)if(n.tagName==="DETAILS")n.open=true;
      dlg.close();target.scrollIntoView({block:"center",behavior:"auto"});
      target.classList.remove("located-annotation");
      requestAnimationFrame(()=>target.classList.add("located-annotation"));
    }
    function showThreads(){
      threads.replaceChildren();
      const pageThreads=blocks.filter(b=>b.anchor?.route===route);
      const matches=chosen?pageThreads.filter(b=>b.anchor.section===chosen.section):pageThreads;
      if(!matches.length){threads.append(el("p",chosen?"No comments on this section yet.":"No comments on this page yet."));return;}
      for(const block of matches){
        const group=el("article",undefined,"annotation-thread");
        group.append(el("h4",block.anchor.section),el("small",block.anchor.edition));
        if(block.anchor.detail)group.append(el("p",block.anchor.detail));
        if(block.anchor.quote)group.append(el("blockquote",block.anchor.quote));
        group.append(button("Find on page",()=>findPassage(block.anchor)));
        const notes=changes[block.id]?.comments||[];
        for(const c of notes){
          const entry=el("div",undefined,c.replyTo?"annotation-reply":"annotation-note");
          entry.append(el("strong",c.name),el("p",c.text));
          if(!c.replyTo)entry.append(button("Reply",()=>{reply={block,comment:c};syncComposer();note.focus();}));
          group.append(entry);
        }
        threads.append(group);
      }
    }
    function apply(result){
      if(result.serial<serial)return;
      if(result.blocks){blocks=result.blocks;changes={};}
      const updated=serial!==result.serial||result.blocks;
      Object.assign(changes,result.changes||{});serial=result.serial;revision=result.revision;
      if(reply&&!changes[reply.block.id]?.comments.some(c=>c.id===reply.comment.id)){
        reply=null;lastOp=null;syncComposer();
      }
      if(updated)showThreads();
    }
    async function refresh(){
      if(refreshing||!dlg.open||document.hidden)return;
      refreshing=true;clearTimeout(timer);
      try{apply(await send({op:"read",since:serial}));if(!posted && !running)status.textContent="";}
      catch(e){status.textContent=e.message;}
      finally{refreshing=false;if(dlg.open)timer=setTimeout(refresh,7000);}
    }
    function open(anchor){
      refreshName();
      arm(false);chosen=anchor;reply=null;lastOp=null;posted=false;selectionAnchor=null;quick.hidden=true;
      note.value="";syncComposer();showThreads();status.textContent="Connecting to the shared discussion…";
      if(!dlg.open)dlg.showModal();void refresh();
      if(anchor)(name.value.trim()?note:name).focus();
    }
    form.onsubmit=async e=>{
      e.preventDefault();if(running||!form.reportValidity())return;
      if(!revision){status.textContent="Waiting for the shared discussion. Your draft is here.";void refresh();return;}
      const content=note.value.trim(),author=name.value.trim();
      if(!content||!author){status.textContent="Enter a name and a comment.";return;}
      const signature=JSON.stringify([author,content,reply?.comment.id,chosen]);
      if(lastOp?.signature!==signature){
        const operation=crypto.randomUUID();
        const body={op:"change",kind:"comment",operation,revision,since:serial,name:author,text:content,
          block:reply?reply.block.id:"ctx-"+operation};
        if(reply)body.replyTo=reply.comment.id;else body.anchor=chosen;
        lastOp={signature,body};
      }
      running=true;submit.disabled=true;note.readOnly=true;
      try{
        apply(await send(lastOp.body));lastOp=null;posted=true;reply=null;chosen=null;note.value="";
        syncComposer();showThreads();status.textContent="Posted to the shared discussion.";
      }catch(err){status.textContent=err.message;if(/too old to replay/.test(err.message)){lastOp=null;void refresh();}}
      finally{running=false;submit.disabled=false;note.readOnly=false;}
    };
    listen(document,"visibilitychange",()=>{clearTimeout(timer);if(!document.hidden)void refresh();});
    listen(dlg,"close",()=>{clearTimeout(timer);});
    dispose=()=>{controls.abort();watch.disconnect();clearTimeout(timer);quick.remove();dlg.close();dlg.remove();bar.remove();main.classList.remove("annotation-picking");dispose=()=>{};};
  }
  return {bind,clear:()=>dispose()};
})();
