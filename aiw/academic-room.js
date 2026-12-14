"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const query=new URLSearchParams(location.search);
  let roomKind;
  function configureReader(kind){
    if(kind===roomKind)return;
    roomKind=kind;
    const methods=kind==="methods", discussion=kind==="discussion";
    const main=document.querySelector("main"),header=document.querySelector("body>header");
    main.classList.toggle("discussion",discussion);
    main.classList.toggle("methods-document",methods);
    if(methods||discussion){
      if(!header.querySelector("img")){
        const logo=document.createElement("img");logo.src="./climatecheck-review-logo.svg";logo.alt="ClimateCheck";
        const icon=document.createElement("link");icon.rel="icon";icon.href="./climatecheck-192.png";document.head.append(icon);
        header.replaceChildren(logo,document.createTextNode("Observatory"));
      }
    }else header.textContent="Academic Observatory";
    document.querySelector("aside h2").textContent=methods?"Document contents":discussion?"Discussion topics":"Article contents";
    $("sections").setAttribute("aria-label",methods?"Methods document sections":discussion?"Discussion topics":"Manuscript sections");
    $("paper").setAttribute("aria-label",methods?"Shared methods document":discussion?"Reviewer discussion":"Shared manuscript");
    $("title").textContent=methods?"ClimateCheck methods":discussion?"Reviewer discussion":"Working manuscript";
    document.title=$("title").textContent+" · "+(methods||discussion?"ClimateCheck":"Academic")+" Observatory";
    $("connection").textContent=methods?"Connecting to the methods document…":discussion?"Connecting to the discussion…":"Connecting to the manuscript…";
    $("ask-room").textContent=methods?"Ask about this document":discussion?"Ask about this discussion":"Ask about this paper";
    document.querySelector("#controls .subtle").textContent=discussion
      ?"Choose a topic to comment or reply. Include the model version or validation result you are discussing. During testing, feedback stays in this discussion."
      :"Click a paragraph to suggest wording. Highlight a phrase to comment on it, or use the margin button to discuss the passage. During testing, feedback stays in this review.";
  }
  configureReader(query.get("document")==="methods"?"methods":query.get("discussion")==="climatecheck"?"discussion":"manuscript");
  let params=new URLSearchParams(location.hash.slice(1));
  const initialRoom=params.get("room");
  const practice=new URLSearchParams(location.search).get("practice")==="1";
  if(!practice&&/^[a-f0-9-]{36}$/.test(initialRoom||"")){
    const record="academic-room-v1:"+initialRoom+":"+(params.get("access")==="author"?"author":"guest");
    try{
      if(params.has("key")){
        sessionStorage.setItem(record,params.toString());
        const visible=new URLSearchParams({room:initialRoom});
        if(params.get("access")==="author")visible.set("access","author");
        history.replaceState(null,"",location.pathname+location.search+"#"+visible);
      }else{
        const saved=sessionStorage.getItem(record);
        if(saved)params=new URLSearchParams(saved);
      }
    }catch{} // Retain the original in-memory link if this browser cannot use per-tab storage.
  }
  const owner=params.has("owner"), author=params.get("access")==="author", cells=new Map(), changes=new Map(), writes=new Set();
  const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
  let remote,port,polling=false,serial=-1,state="",version="";
  const queue=new Map(), room=params.get("room"),locator=params.get("locator");
  function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;}
  function btn(label,fn){const b=node("button",label);b.type="button";b.onclick=fn;return b;}
  function status(text){
    $("status").textContent=text;
    if($("mobile-feedback").open)$("mobile-feedback").querySelector(".drawer-status").textContent=text;
  }
  function command(body){
    if(!owner&&!body.op.startsWith("feedback."))return remote(body);
    if(!port)return Promise.reject(Error("Open the document from the owner’s dashboard."));
    const id=crypto.randomUUID();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{queue.delete(id);reject(Error("The owner connection timed out."));},65000);
      queue.set(id,r=>{clearTimeout(timer);r.error?reject(Error(r.error)):resolve(r.data);});port.postMessage({id,body});
    });
  }
  function active(){return state==="open"||((owner||author)&&state==="draft");}
  let displayedRoom,readerEdition,moderationAvailable=false;
  function askEdition(sectionId){
    if(!readerEdition)return;
    const {title,blocks,overview,revision}=readerEdition;
    ObservatoryQuestions.askDocument(title,blocks,roomKind==="discussion",overview,{
      revision:()=>revision,
      send:packet=>command({op:"token.request",...packet}),
    },sectionId,roomKind);
  }
  $("ask-room").onclick=()=>askEdition();
  async function moderate(op,extra={}){
    try{
      const result=await command({op,room:displayedRoom,serial,...extra});
      if(result){apply(await command({op:"read"}));status(op==="feedback.clear"?"Shared comments and edits cleared.":"Comment deleted.");}
    }catch(e){status(e.message);void sync();}
  }
  function enableModeration(){
    if(moderationAvailable)return;
    moderationAvailable=true;
    const clear=btn("Clear all comments and edits",()=>moderate("feedback.clear"));
    $("controls").querySelector(".toolbar").append(clear);
    for(const id of cells.keys())renderCell(id);
  }
  let tracked=true;
  function redline(display,before,after,citations){
    // Keep the underlying citation intact when neighboring wording changes.
    const words=s=>s.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu)||[];
    const proseTokens=s=>{
      const result=[];
      let pos=0;
      while(pos<s.length){
        let first=-1,token="";
        for(const c of citations||[]){
          if(!c.raw)continue;
          const at=s.indexOf(c.raw,pos);
          if(at!==-1&&(first===-1||at<first||(at===first&&c.raw.length>token.length))){first=at;token=c.raw;}
        }
        if(first===-1){result.push(...words(s.slice(pos)));break;}
        result.push(...words(s.slice(pos,first)),token);pos=first+token.length;
      }
      return result;
    };
    const tokens=s=>{
      const result=[];let pos=0;
      for(const formula of ReviewMath.formulas(s)){
        result.push(...proseTokens(s.slice(pos,formula.start)),formula.raw);pos=formula.end;
      }
      return result.concat(proseTokens(s.slice(pos)));
    };
    const a=tokens(before),b=tokens(after);let left=0,right=0;
    while(left<a.length&&left<b.length&&a[left]===b[left])left++;
    while(right<a.length-left&&right<b.length-left&&a[a.length-1-right]===b[b.length-1-right])right++;
    const old=a.slice(left,a.length-right),next=b.slice(left,b.length-right),parts=[];
    function append(tag,text){
      if(!text)return;
      const last=parts.at(-1);
      if(last?.tag===tag)last.text+=text;else parts.push({tag,text});
    }
    append("",a.slice(0,left).join(""));
    // Bound memory for large passages or wholesale replacements.
    if(old.length*next.length>40000||!old.length||!next.length){
      append("del",old.join(""));append("ins",next.join(""));
    }else{
      const stride=next.length+1,lcs=new Uint16Array((old.length+1)*stride);
      for(let i=old.length-1;i>=0;i--)for(let j=next.length-1;j>=0;j--){
        const k=i*stride+j;lcs[k]=old[i]===next[j]?1+lcs[k+stride+1]:Math.max(lcs[k+1],lcs[k+stride]);
      }
      let i=0,j=0;
      while(i<old.length&&j<next.length){
        if(old[i]===next[j]){append("",old[i]);i++;j++;}
        else if(lcs[(i+1)*stride+j]>=lcs[i*stride+j+1])append("del",old[i++]);
        else append("ins",next[j++]);
      }
      append("del",old.slice(i).join(""));append("ins",next.slice(j).join(""));
    }
    if(right)append("",a.slice(-right).join(""));
    display.replaceChildren(...parts.map(p=>p.tag?node(p.tag,p.text):document.createTextNode(p.text)));
  }
  function jump(id){
    if(pdfMode){
      if(pdfViewer?.goToPassage(id)){selectPdfPassage(id);return;}
      showPdfMode(false);
    }
    const passage=$("passage-"+id);
    if(passage){passage.focus({preventScroll:true});passage.scrollIntoView({block:"center"});}
  }
  const rail=$("margin-threads"), drawer=$("mobile-feedback");
  const narrow=matchMedia("(max-width:52rem)");
  let drawerCell, marginFrame=0;
  function positionMargin(){
    marginFrame=0;
    if(pdfMode||narrow.matches||roomKind==="discussion")return;
    const origin=rail.getBoundingClientRect().top, positions=[];
    let end=0;
    for(const el of cells.values()){
      if(!el.thread||el.thread.hidden||el.thread.parentNode!==rail)continue;
      const top=Math.max(end,Math.round(el.wrap.getBoundingClientRect().top-origin));
      positions.push([el.thread,top]);end=top+el.thread.offsetHeight+12;
    }
    for(const [thread,top] of positions)thread.style.top=top+"px";
    rail.style.height=end+"px";
  }
  function scheduleMargin(){
    if(roomKind!=="discussion"&&!narrow.matches&&!marginFrame)marginFrame=requestAnimationFrame(positionMargin);
  }
  const sizes=new ResizeObserver(scheduleMargin);
  sizes.observe($("paper"));
  function updateThread(el){
    if(!el?.thread)return;
    const hidden=!el.notes.childElementCount&&(el.editor.hidden||!el.thread.contains(el.editor));
    if(el.thread.hidden!==hidden){
      el.thread.hidden=hidden;
      if(!hidden)sizes.observe(el.thread);
      else{sizes.unobserve(el.thread);if(drawer.open&&drawerCell===el)drawer.close();}
    }
    el.addNote.hidden=!active()||!el.editor.hidden;
    scheduleMargin();
  }
  function returnFromDrawer(){
    if(drawerCell){
      rail.append(drawerCell.thread);
      drawerCell=null;
      scheduleMargin();
    }
  }
  drawer.addEventListener("close",returnFromDrawer);
  $("close-feedback").onclick=()=>drawer.close();
  $("drawer-name").oninput=()=>{
    $("name").value=$("drawer-name").value;
    $("name").dispatchEvent(new Event("input"));
  };
  const editorVisibility=new MutationObserver(records=>{
    for(const record of records){
      if(record.target.classList.contains("editor"))updateThread(cells.get(record.target.dataset.block));
    }
  });
  for(const root of [rail,drawer,$("paper")]){
    editorVisibility.observe(root,{subtree:true,attributes:true,attributeFilter:["hidden"]});
  }
  function revealThread(el,compose=false){
    if(!el.thread)return;
    if(el.editor.parentNode!==el.thread)el.thread.append(el.editor);
    updateThread(el);
    if(pdfMode && pdfPassage?.el===el){
      if(!compose)el.thread.scrollIntoView({block:"nearest"});
    }else if(narrow.matches){
      if(drawerCell!==el){
        returnFromDrawer();drawerCell=el;
        $("mobile-thread").append(el.thread);
        drawer.querySelector(".drawer-status").textContent="";
      }
      if(!drawer.open){
        $("drawer-name-label").hidden=Boolean($("name").value.trim());
        $("drawer-name").value=$("name").value;
        drawer.showModal();
      }
    }else{
      positionMargin();
      if(!compose)el.thread.scrollIntoView({block:"nearest"});
    }
    if(!compose)el.source.focus({preventScroll:true});
  }
  narrow.addEventListener("change",()=>{
    if(!narrow.matches){
      if(drawer.open)drawer.close();
      for(const el of cells.values()){
        if(el.thread&&el.editor.parentNode===el.wrap){el.thread.append(el.editor);updateThread(el);}
      }
      scheduleMargin();
    }
  });
  function updateActivity(){
    const entries=[...changes].filter(([id,c])=>cells.has(id)&&(c.before!==c.text||c.comments?.length));
    const list=$("activity-links");list.replaceChildren();$("activity").hidden=!entries.length;
    $("activity-label").textContent="Feedback in "+entries.length+" passage"+(entries.length===1?"":"s");
    for(const [id,c] of entries){
      const text=cells.get(id).block.text,summary=[];
      if(c.text!==c.before)summary.push("suggested wording");
      if(c.comments?.length)summary.push(c.comments.length+" comment"+(c.comments.length===1?"":"s"));
      list.append(btn(text.slice(0,80)+(text.length>80?"…":"")+" · "+summary.join(", "),()=>{
        jump(id);if(roomKind!=="discussion")revealThread(cells.get(id));
      }));
    }
  }
  function showOverview(overview){
    const box=$("overview");box.replaceChildren();box.hidden=roomKind!=="manuscript"||!overview;
    if(box.hidden)return;
    box.append(node("summary","Reviewer overview"));box.open=true;
    for(const [key,title] of [["findings","Main findings"],["limitations","Caveats and limits"],["remaining","Remaining work"]]){
      box.append(node("h3",title));const items=overview[key]||[];
      if(!items.length){box.append(node("p","This edition does not identify "+({findings:"a specific finding",limitations:"a specific limitation",remaining:"a specific next step"}[key])+".","empty"));continue;}
      const list=node("ul");
      for(const item of items){
        const li=node("li");li.append(citedText(cells.get(item.block)?.block||{},item.text)," ");
        if(cells.has(item.block)){
          const link=node("a","Read passage");link.href="#passage-"+item.block;
          link.onclick=e=>{e.preventDefault();jump(item.block);};
          li.append(link);
        }
        list.append(li);
      }
      box.append(list);
    }
  }
  function citationsOnly(b,text,refLinks) {
    const output=document.createDocumentFragment(), citations=(b.citations||[]).filter(c=>c.raw&&c.label);
    const labels=new Map();
    if(refLinks)for(const link of b.links||[]){
      if(typeof link.text!=="string"||!link.text||typeof link.url!=="string")continue;
      let url;
      try{url=new URL(link.url);}catch{continue;}
      if(!["https:","http:"].includes(url.protocol)||url.username||url.password)continue;
      if(labels.has(link.text)&&labels.get(link.text)!==url.href)labels.set(link.text,null);
      else labels.set(link.text,url.href);
    }
    const external=[...labels].filter(([,href])=>href).map(([raw,href])=>({raw,href}));
    const annotations=[...citations,...external];
    let pos=0;
    while(pos<text.length){
      let first=-1,hit;
      for(const citation of annotations){
        const at=text.indexOf(citation.raw,pos);
        if(at!==-1&&(first===-1||at<first||(at===first&&citation.raw.length>hit.raw.length))){first=at;hit=citation;}
      }
      if(first===-1){output.append(text.slice(pos));break;}
      output.append(text.slice(pos,first));
      pos=first+hit.raw.length;
      if(external.includes(hit)){
        const link=node("a",hit.raw);link.href=hit.href;link.target="_blank";link.rel="noopener noreferrer";
        output.append(link);continue;
      }
      const ref=hit.keys?.find(k=>document.getElementById("reference-"+k));
      const cite=node(refLinks?"a":"span",hit.label,"citation-link");
      cite.dataset.source=hit.raw;
      cite.contentEditable="false";
      if(refLinks){
        const key=ref||hit.keys?.[0];
        if(key){cite.href="#reference-"+encodeURIComponent(key);cite.onclick=e=>{
          e.preventDefault();
          const entry=document.getElementById("reference-"+key);
          if(entry){entry.focus({preventScroll:true});entry.scrollIntoView({block:"center"});}
          else status("This edition does not include a bibliography entry for this citation.");
        };}
      }
      output.append(cite);
    }
    return output;
  }
  function citedText(b,text,refLinks=true) {
    const output=document.createDocumentFragment();
    if(roomKind==="discussion")return citationsOnly(b,text,refLinks);
    let pos=0;
    for(const formula of ReviewMath.formulas(text)){
      output.append(citationsOnly(b,text.slice(pos,formula.start),refLinks));
      // The editable surface exposes the exact equation source for revision.
      output.append(refLinks?ReviewMath.element(formula):formula.raw);
      pos=formula.end;
    }
    output.append(citationsOnly(b,text.slice(pos),refLinks));
    return output;
  }
  function showText(el,current){
    const b=el.block, edited=b.text!==current;
    if(edited&&tracked&&roomKind!=="discussion"){
      redline(el.display,b.text,current,b.citations);
      for(const part of [...el.display.childNodes]){
        if(part.nodeType===Node.TEXT_NODE)part.replaceWith(citedText(b,part.textContent));
        else part.replaceChildren(citedText(b,part.textContent));
      }
    }else{
      el.display.replaceChildren(citedText(b,!edited&&b.displayText?b.displayText:current));
    }
    el.lastTracked=tracked;el.lastText=current;
  }
  function enlargeFigure(image,button){
    const dialog=node("dialog",undefined,"figure-reader"),caption=node("p");
    caption.append(citedText({},image.alt));
    dialog.setAttribute("aria-label",image.alt);
    const close=btn("Close figure",()=>dialog.close());
    const large=image.cloneNode();large.loading="eager";
    dialog.append(close,large,caption);document.body.append(dialog);
    dialog.addEventListener("close",()=>{dialog.remove();button.focus();},{once:true});
    dialog.showModal();close.focus();
  }
  function richContent(el) {
    const b=el.block, out=el.rich;out.replaceChildren();
    for(const item of b.media||[]){
      if(!/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(item.dataUrl||""))continue;
      const fig=node("figure",undefined,"figure"),image=node("img");
      image.alt=item.caption||"Document figure";image.loading="lazy";image.decoding="async";image.src=item.dataUrl;
      const open=btn("",()=>enlargeFigure(image,open));open.className="figure-open";open.setAttribute("aria-label","Enlarge "+image.alt);open.append(image);
      fig.append(open);if(item.caption){const caption=node("figcaption");caption.append(citedText(b,item.caption));fig.append(caption);}out.append(fig);
    }
    for(const t of b.tables||[]){
      if(!t.rows?.length)continue;
      const scroll=node("div",undefined,"table-scroll"),table=node("table",undefined,"article-table"),head=table.createTHead(),body=table.createTBody();
      if(t.caption)table.createCaption().append(citedText(b,t.caption));
      t.rows.forEach((row,i)=>{const tr=(i?body:head).insertRow();row.forEach(value=>{
        const cell=node(i?"td":"th");cell.append(citedText(b,String(value??"")));if(!i)cell.scope="col";tr.append(cell);
      });});scroll.append(table);out.append(scroll);
    }
    for(const ref of b.references||[]){
      const p=node("p",ref.text,"reference-entry");
      if(ref.key)p.id="reference-"+ref.key;
      p.tabIndex=-1;out.append(p);
    }
    el.display.hidden=!!out.childElementCount&&!b.editable&&
      ["table","generated","references","figure","bibliography"].includes(b.kind);
    if(b.references?.length&&el.display.hidden)out.prepend(node("h2","References"));
  }
  function draftText(root){
    function read(n){
      if(n.nodeType===Node.TEXT_NODE)return n.data;
      if(n.nodeType===Node.ELEMENT_NODE){
        if(n.tagName==="DEL")return "";
        if(n.hasAttribute("data-source"))return n.dataset.source;
        if(n.tagName==="BR")return "\n";
      }
      return [...n.childNodes].map((child,i)=>(i&&child.nodeName==="DIV"?"\n":"")+read(child)).join("");
    }
    return read(root);
  }
  function caret(el,offset){
    const selection=window.getSelection();if(!selection)return;
    const range=document.createRange();
    for(const part of el.childNodes){
      const len=part.nodeType===Node.TEXT_NODE?part.length:part.dataset?.source?.length||part.textContent.length;
      if(offset<=len){
        if(part.nodeType===Node.TEXT_NODE)range.setStart(part,offset);
        else if(offset)range.setStartAfter(part);else range.setStartBefore(part);
        range.collapse(true);selection.removeAllRanges();selection.addRange(range);return;
      }
      offset-=len;
    }
    range.selectNodeContents(el);range.collapse(false);selection.removeAllRanges();selection.addRange(range);
  }
  function selectedPassage(){
    const selection=window.getSelection();if(!selection?.rangeCount||selection.isCollapsed)return null;
    const range=selection.getRangeAt(0);
    const start=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement;
    const wrap=start?.closest(".passage");
    if(!wrap||!($("paper").contains(wrap)||$("pdf-active-passage").contains(wrap)))return null;
    const cell=cells.get(wrap.id.slice(8));
    const region=[cell?.display,cell?.rich].find(r=>r?.contains(start));
    if(!region)return null;
    const cut=range.cloneRange();
    const crossesPassage=!region.contains(range.endContainer);
    if(crossesPassage)cut.setEnd(region,region.childNodes.length);
    // A selected fraction, subscript, or matrix cell refers to the same
    // equation in Markdown regardless of the browser's MathML text order.
    const equationAt=n=>(n.nodeType===Node.ELEMENT_NODE?n:n.parentElement)?.closest(".review-math");
    const first=equationAt(cut.startContainer),last=equationAt(cut.endContainer);
    if(first)cut.setStartBefore(first);
    if(last)cut.setEndAfter(last);
    const fragment=cut.cloneContents();
    fragment.querySelectorAll(".review-math").forEach(n=>n.replaceWith(n.dataset.source));
    fragment.querySelectorAll("th,td").forEach(n=>n.append(" "));
    const displayedText=fragment.textContent.trim();
    fragment.querySelectorAll("del").forEach(n=>n.remove());
    const full=fragment.textContent.trim()||displayedText,quote=full.slice(0,300);
    return quote?{cell,quote,range:cut,truncated:crossesPassage||quote.length<full.length}:null;
  }
  let selectionAnchor;
  const bubble=$("selection-action");
  function selectionAction(){
    selectionAnchor=active()&&roomKind!=="discussion"?selectedPassage():null;
    bubble.hidden=!selectionAnchor;
    if(!selectionAnchor)return;
    const rect=selectionAnchor.range.getBoundingClientRect();
    if(rect.bottom<0||rect.top>innerHeight){bubble.hidden=true;return;}
    bubble.style.left=Math.max(8,Math.min(innerWidth-bubble.offsetWidth-8,rect.left))+"px";
    bubble.style.top=Math.max(4,Math.min(innerHeight-bubble.offsetHeight-4,rect.top-bubble.offsetHeight-5))+"px";
  }
  bubble.onmousedown=e=>e.preventDefault();
  bubble.onclick=()=>{if(selectionAnchor)openEditor(selectionAnchor.cell,"comment",null,selectionAnchor);};
  document.addEventListener("selectionchange",selectionAction);
  window.addEventListener("scroll",()=>{if(!bubble.hidden)selectionAction();},{passive:true});
  window.addEventListener("resize",()=>{if(!bubble.hidden)selectionAction();});
  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.altKey&&e.key.toLowerCase()==="m"){
      const selected=selectedPassage();if(selected){e.preventDefault();openEditor(selected.cell,"comment",null,selected);}
    }
  });
  function openEditor(el,mode,thread,anchor){
    if(!active())return;
    if(!el.note)makeEditor(el);
    el.editor.hidden=false;
    if(el.wording)el.wording.hidden=mode!=="edit"&&!el.dirty&&!el.conflict;
    el.commentForm.hidden=mode==="edit";
    const selected=anchor||selectedPassage();
    if(roomKind!=="discussion"){
      if(mode==="edit"&&narrow.matches&&!pdfMode){
        if(el.editor.parentNode!==el.wrap)el.wrap.append(el.editor);
        updateThread(el);
      }else revealThread(el,true);
    }
    if(mode==="edit"){el.beginEdit();return;}
    if(!el.note.value.trim()){
      el.replyTo=thread?.id||"";
      el.quote=!thread&&selected?.cell===el?selected.quote:"";
      if(el.quote&&!thread)el.context.replaceChildren("“",citedText(el.block,el.quote),"”");
      else el.context.textContent=thread?"Replying to "+thread.name:"Comment on this passage";
      if(!thread&&selected?.truncated)el.context.append(node("small"," Anchored to the opening passage."));
      if(thread&&!thread.id)el.note.value="@"+thread.name+" ";
    }
    el.detach.hidden=!el.replyTo&&!el.quote;bubble.hidden=true;el.note.focus();
  }
  const highlights=typeof Highlight==="function"&&window.CSS?.highlights?new Highlight():null;
  if(highlights)CSS.highlights.set("review-quotes",highlights);
  function highlightQuotes(el,comments){
    if(!highlights)return;
    for(const range of el.ranges||[])highlights.delete(range);
    el.ranges=[];
    if(el.editing||!comments.some(c=>c.quote))return;
    for(const area of [el.display,el.rich]){
      if(area.hidden)continue;
      const walker=document.createTreeWalker(area,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
        acceptNode(n){
          const el=n.nodeType===Node.ELEMENT_NODE?n:n.parentElement;
          if(el.closest("del")||el.parentElement?.closest(".review-math"))return NodeFilter.FILTER_REJECT;
          if(n.nodeType===Node.TEXT_NODE&&el.closest(".review-math"))return NodeFilter.FILTER_REJECT;
          return n.nodeType===Node.TEXT_NODE||el.classList.contains("review-math")?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
        }
      }),parts=[];let n,content="";
      while((n=walker.nextNode())){
        const start=content.length;content+=n.nodeType===Node.TEXT_NODE?n.data:n.dataset.source;
        parts.push({node:n,start,end:content.length});
      }
      for(const quote of new Set(comments.map(c=>c.quote).filter(Boolean))){
        const at=content.indexOf(quote);if(at<0||at!==content.lastIndexOf(quote))continue;
        const first=parts.find(p=>p.end>at),last=parts.find(p=>p.end>=at+quote.length);
        if(!first||!last)continue;
        const range=new Range();
        if(first.node.nodeType===Node.TEXT_NODE)range.setStart(first.node,at-first.start);else range.setStartBefore(first.node);
        if(last.node.nodeType===Node.TEXT_NODE)range.setEnd(last.node,at+quote.length-last.start);else range.setEndAfter(last.node);
        highlights.add(range);el.ranges.push(range);
      }
    }
  }
  function renderCell(id){
    const el=cells.get(id),change=changes.get(id);if(!el)return;
    const current=change?.text??el.block.text, edited=current!==el.block.text;
    if(!el.editing&&(el.lastText!==current||el.lastTracked!==tracked))showText(el,current);
    el.notes.replaceChildren();
    if(edited)el.notes.append(node("p","Suggested wording · "+(change.authors||[]).join(", "),"attribution"));
    const comments=change?.comments||[];
    function showComment(c,thread){
      const n=node("div",undefined,thread?"comment reply":"comment"),by=node("div",undefined,"byline");
      by.append(node("strong",c.name));const date=new Date(c.at);
      if(!Number.isNaN(date.valueOf())){const stamp=node("time",date.toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}));stamp.dateTime=c.at;by.append(stamp);}
      n.append(by);if(c.quote){const excerpt=node("blockquote");excerpt.append(citedText(el.block,c.quote));n.append(excerpt);}
      n.append(node("p",c.text));
      if(active())n.append(btn("Reply",()=>openEditor(el,"comment",thread||c)));
      if(moderationAvailable)n.append(btn("Delete",()=>moderate("feedback.delete",{block:id,comment:c.id})));
      el.notes.append(n);
    }
    const replies=new Map();
    for(const c of comments)if(c.replyTo){if(!replies.has(c.replyTo))replies.set(c.replyTo,[]);replies.get(c.replyTo).push(c);}
    for(const root of comments.filter(c=>!c.replyTo)){showComment(root);for(const reply of replies.get(root.id)||[])showComment(reply,root);}
    highlightQuotes(el,comments);
    if(roomKind!=="discussion"){
      el.comment.textContent=comments.length?String(comments.length):"+";
      el.comment.title=comments.length?"Open "+comments.length+" comment"+(comments.length===1?"":"s")+" on this passage":"Comment on this passage";
      el.comment.setAttribute("aria-label",el.comment.title);
      updateThread(el);
    }
    el.wrap.classList.toggle("has-feedback",edited||comments.length>0);
    el.comment.disabled=!active()&&(roomKind==="discussion"||(!edited&&!comments.length));if(el.block.editable)el.display.setAttribute("aria-readonly",String(!active()));
    if(el.editing&&!active())el.display.contentEditable="false";
  }
  function build(blocks,append=false){
    if(!append){
      if(drawer.open){drawer.close();returnFromDrawer();}
      for(const el of cells.values())if(el.thread)sizes.unobserve(el.thread);
      highlights?.clear();rail.replaceChildren();$("paper").replaceChildren();$("sections").replaceChildren();cells.clear();
    }
    $("paper").classList.toggle("topics",roomKind==="discussion");
    for(const b of blocks){
      if(append&&cells.has(b.id)){renderCell(b.id);continue;}
      const headingLevel=roomKind==="methods" && Number.isInteger(b.level)?Math.max(2,Math.min(6,b.level+1)):2;
      const wrap=node("section",undefined,"passage"),display=node(b.kind==="heading"?"h"+headingLevel:"p",undefined,b.kind==="heading"?"":"bodytext"),rich=node("div"),notes=node("div"),editor=node("div",undefined,"editor"),tools=node("div",undefined,"tools");
      wrap.id="passage-"+b.id;wrap.tabIndex=-1;editor.hidden=true;
      const el={block:b,wrap,display,rich,notes,editor};
      el.comment=btn(roomKind==="discussion"?"Comment":"+",()=>{
        if(roomKind!=="discussion"&&el.notes.childElementCount)revealThread(el);
        else openEditor(el,"comment");
      });
      el.comment.setAttribute("aria-label","Comment on this passage");el.comment.title="Comment on this passage";
      el.comment.onmousedown=e=>e.preventDefault();
      if(b.editable&&roomKind!=="discussion"){
        display.tabIndex=0;display.setAttribute("role","textbox");display.setAttribute("aria-label","Suggest wording in this passage");display.setAttribute("aria-multiline","true");
        display.addEventListener("click",e=>{
          if(!e.target.closest("a")&&!el.editing&&(!window.getSelection()||window.getSelection().isCollapsed))openEditor(el,"edit");
        });
        display.addEventListener("keydown",e=>{
          if(!el.editing&&e.key==="Enter"&&!e.target.closest("a")){e.preventDefault();openEditor(el,"edit");}
        });
      }
      tools.append(el.comment);wrap.append(display,rich,tools);
      if(b.kind==="heading"){
        const ask=btn(roomKind==="discussion"?"Ask about this topic":"Ask about this section",()=>askEdition(b.id));
        ask.setAttribute("aria-label",ask.textContent+" — "+b.text);
        if(roomKind==="discussion")tools.append(ask);
        else{
          ask.className="ask-section";
          display.after(ask);
        }
      }
      if(roomKind==="discussion")wrap.append(editor,notes);
      else{
        editor.dataset.block=b.id;
        const number=cells.size+1,thread=node("section",undefined,"margin-thread");
        thread.id="thread-"+b.id;thread.hidden=true;thread.setAttribute("aria-label","Feedback for passage "+number);
        el.thread=thread;el.comment.setAttribute("aria-controls",thread.id);
        el.source=btn("Passage "+number,()=>{
          if(drawer.open)drawer.close();jump(b.id);
        });
        el.source.className="source-location";el.source.title="Go to this passage";el.source.setAttribute("aria-label","Go to passage "+number);
        el.addNote=btn("Add comment",()=>openEditor(el,"comment"));
        const head=node("div",undefined,"thread-heading");head.append(el.source,el.addNote);
        thread.append(head,notes,editor);rail.append(thread);
      }
      $("paper").append(wrap);cells.set(b.id,el);
      if(b.kind==="heading"||b.references?.length){
        const a=btn(b.references?.length?"References":b.text,()=>jump(b.id));el.sectionLink=a;
        if(roomKind==="methods")a.style.setProperty("--outline-depth",String(headingLevel-2));
        $("sections").append(a);
      }
      richContent(el);renderCell(b.id);
    }
    $("paper").hidden=false;$("controls").hidden=false;$("mode").hidden=roomKind==="discussion";scheduleMargin();
  }
  let pdfViewer, pdfPassage, pdfMode=false, pdfVersion="", pdfRun=0, preferredPdf=true;
  const pdfPane=$("pdf-room"), pdfReport=$("pdf-room-state"), modeBar=$("pdf-room-modes");
  function restorePdfPassage(){
    if(!pdfPassage)return;
    const {el,place}=pdfPassage;
    if(place.isConnected)place.replaceWith(el.wrap);
    if(el.thread)rail.append(el.thread);
    pdfPassage=null;pdfPane.classList.remove("with-passage");$("pdf-room-passage").hidden=true;
  }
  function showPdfMode(visible){
    pdfMode=Boolean(visible && pdfViewer);
    if(!pdfMode)restorePdfPassage();
    pdfPane.hidden=!pdfMode;
    document.querySelector(".paper-spread").hidden=pdfMode;
    $("pdf-room-pages").setAttribute("aria-pressed",String(pdfMode));
    $("pdf-room-text").setAttribute("aria-pressed",String(!pdfMode));
    const help=document.querySelector("#controls .subtle");
    help.textContent=pdfMode?"Select a passage on the PDF to review its wording and comments. Highlight a phrase to comment on that selection.":
      "Click a paragraph to suggest wording. Highlight a phrase to comment on it, or use the margin button to discuss the passage. During testing, feedback stays in this review.";
    if(!pdfMode)scheduleMargin();
  }
  function pdfQuote(el,selection){
    const escaped=selection.replace(/[.*+?^${}()|[\]\\]/g,"\\$&").trim().split(/\s+/).join("\\s+");
    if(!escaped)return "";
    const re=new RegExp(escaped,"iu");
    const texts=[changes.get(el.block.id)?.text,el.block.text].filter(Boolean);
    for(const text of texts){const match=text.match(re);if(match)return match[0].slice(0,300);}
    return "";
  }
  function selectPdfPassage(id,selection){
    const el=cells.get(id);if(!el)return;
    if(pdfPassage?.el!==el){
      restorePdfPassage();
      const place=document.createComment("Selected PDF passage");
      el.wrap.replaceWith(place);pdfPassage={el,place};
      $("pdf-active-passage").append(el.wrap);$("pdf-active-thread").append(el.thread);
    }
    pdfPane.classList.add("with-passage");$("pdf-room-passage").hidden=false;
    if(selection){
      const quote=pdfQuote(el,selection);
      openEditor(el,"comment",null,{cell:el,quote});
      if(!quote)status("The selected PDF text differs from the editable wording. Your comment is anchored to the passage.");
    }
    if(matchMedia("(max-width:64rem)").matches)$("pdf-room-passage").scrollIntoView({block:"start"});
    if(!selection)el.wrap.focus({preventScroll:true});
  }
  $("pdf-back").onclick=()=>{
    const id=pdfPassage?.el.block.id;restorePdfPassage();
    if(id)pdfViewer?.goToPassage(id);
    $("pdf-reader-host").querySelector(".pdf-stage")?.focus();
  };
  function pdfFeedback(){
    if(pdfViewer)pdfViewer.setFeedback([...changes].filter(([,c])=>c.before!==c.text||c.comments?.length).map(([id])=>id));
  }
  function resetPdf(){
    ++pdfRun;pdfViewer?.destroy();pdfViewer=null;
    restorePdfPassage();pdfVersion="";pdfMode=false;
    pdfPane.hidden=modeBar.hidden=pdfReport.hidden=true;
    document.querySelector(".paper-spread").hidden=false;
  }
  async function openPdf(edition){
    const run=++pdfRun;
    pdfVersion=edition.revision;modeBar.hidden=false;
    $("pdf-room-pages").disabled=true;
    pdfReport.textContent="Opening PDF pages…";pdfReport.hidden=false;
    try{
      const req=op=>command({op,revision:edition.revision});
      const [file,coordinates]=await Promise.all([req("pdf.download"),req("pdf.layout").catch(()=>null)]);
      if(run!==pdfRun||version!==edition.revision)return;
      if(file?.revision!==edition.revision||!file.contentB64)throw Error("The PDF for this revision is unavailable.");
      const bytes=Uint8Array.from(atob(file.contentB64),c=>c.charCodeAt(0));
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
      if(digest!==file.pdfSha256)throw Error("The PDF could not be verified for this revision.");
      if(run!==pdfRun)return;
      const mapped=coordinates?.revision===edition.revision && coordinates.pdfSha256===digest && coordinates.pages?.length;
      pdfViewer=ObservatoryPDF.mount($("pdf-reader-host"),{title:edition.title,filename:file.filename,bytes,
        layout:mapped?coordinates:null,onPassage:mapped?selectPdfPassage:null});
      showPdfMode(preferredPdf);pdfFeedback();$("pdf-room-pages").disabled=false;
      pdfReport.textContent=mapped?"":"Use Working text to review passages while page anchors are unavailable.";
      pdfReport.hidden=Boolean(mapped);
    }catch{
      if(run!==pdfRun)return;
      showPdfMode(false);$("pdf-room-pages").disabled=false;
      pdfReport.replaceChildren(document.createTextNode("PDF pages are temporarily unavailable. You can still review the working text. "),
        btn("Retry PDF",()=>openPdf(edition)));pdfReport.hidden=false;
    }
  }
  $("pdf-room-pages").onclick=()=>{preferredPdf=true;if(pdfViewer)showPdfMode(true);else if(readerEdition)void openPdf(readerEdition);};
  $("pdf-room-text").onclick=()=>{preferredPdf=false;showPdfMode(false);};
  window.addEventListener("pagehide",e=>{if(!e.persisted){pdfRun++;pdfViewer?.destroy();}});
  for(const pane of [$("pdf-active-passage"),$("pdf-active-thread")]){
    editorVisibility.observe(pane,{subtree:true,attributes:true,attributeFilter:["hidden"]});
  }
  $("mode").onclick=()=>{tracked=!tracked;$("mode").setAttribute("aria-pressed",String(tracked));for(const id of cells.keys())renderCell(id);};
  function apply(v){
    if(!v||typeof v.serial!=="number")return;
    if(v.kind==="methods")configureReader("methods");
    if(v.serial<serial && !(v.blocks&&version!==v.revision))return;
    displayedRoom=v.id;
    const changed=state!==v.state;state=v.state;
    const revisionChanged=version!==v.revision;
    if(revisionChanged&&version&&[...cells.values()].some(el=>el.dirty||el.note?.value)){
      $("connection").textContent="The underlying document changed. Copy any unsaved wording or comments, then reload the reader before making changes.";return;
    }
    if(revisionChanged&&version&&!v.blocks){serial=-1;return;}
    version=v.revision;serial=v.serial;
    if(revisionChanged && pdfVersion)resetPdf();
    if(v.blocks)changes.clear();
    for(const [id,c] of Object.entries(v.changes||{}))changes.set(id,c);
    if(v.blocks){
      const present=new Set(v.blocks.map(b=>b.id));
      if(roomKind==="discussion")for(const [id,el] of cells){
        if(!present.has(id)){el.wrap.remove();el.sectionLink?.remove();cells.delete(id);}
      }
      readerEdition=v;
      build(v.blocks,!revisionChanged&&cells.size>0);showOverview(v.overview);
      if(v.pdfLayout===true && v.kind!=="manuscript" && !v.articleMetadata && v.revision!==pdfVersion)void openPdf(v);
      if(roomKind==="manuscript"){
        const metadata=articleMetadata(v.articleMetadata);
        $("edition-metadata").replaceChildren(...(metadata?[metadata]:[]));
      }
    }
    else for(const id of (changed?[...cells.keys()]:Object.keys(v.changes||{})))renderCell(id);
    if(v.blocks||v.changes){updateActivity();pdfFeedback();}
    $("title").textContent=v.title;document.title=v.title+(roomKind==="manuscript"?" · Academic Observatory":" · ClimateCheck Observatory");
    $("connection").textContent=v.notice||({draft:"Private working draft · only the owner has access",open:"Live shared review · changes synchronize across devices",closed:"Review closed · the author is evaluating the returned changes",released:"Review completed",draining:"The AIW is finishing its current turn before review",source_changed:"The working source changed · contact the author"}[state]||"Connected");
  }
  let syncTimer, idleReads=0;
  async function sync(){
    clearTimeout(syncTimer);
    if(polling||document.hidden)return;
    polling=true;
    const previous=serial;
    let delay=3000;
    try{
      apply(await command({op:"read",since:serial}));
      idleReads=previous===serial?idleReads+1:0;
      if(idleReads>3)delay=10000;
    }catch(e){
      $("connection").textContent=e.message||"The host is unavailable. Retrying…";
      delay=15000;
    }finally{
      polling=false;
      if(!document.hidden)syncTimer=setTimeout(sync,delay);
    }
  }
  function makeEditor(el){
    const id=el.block.id;
    const controls=node("div",undefined,"actions");let timer;
    const dismiss=btn("Done",()=>{
      if(el.conflict||el.dirty){
        status(el.conflict?"Choose which wording to keep before closing.":"Saving your suggested wording…");
        el.requestSave?.();return;
      }
      if(el.editing)el.endEdit();
      el.editor.hidden=true;el.wrap.focus();
    });
    if(el.block.editable){
      const wording=node("div",undefined,"wording");el.wording=wording;el.editor.append(wording);
      const notice=node("p","","subtle"),shared=node("p","","conflict-preview");
      const retry=btn("Keep my wording",()=>{
        el.base=changes.get(id)?.version||0;el.editSerial=serial;el.conflict=false;retry.hidden=take.hidden=shared.hidden=true;el.pending=null;schedule(0);
      });
      const take=btn("Use shared wording",()=>{
        el.dirty=false;el.conflict=false;el.pending=null;clearTimeout(timer);retry.hidden=take.hidden=shared.hidden=true;
        notice.textContent="";el.endEdit();renderCell(id);el.editor.hidden=true;el.wrap.focus();
      });
      retry.hidden=take.hidden=shared.hidden=true;wording.append(notice,shared,retry,take,ReadingTools.spelling(el.display));
      function schedule(ms){clearTimeout(timer);timer=setTimeout(save,ms);}
      el.requestSave=()=>{if(!el.conflict)schedule(0);};
      function currentOffset(){
        const sel=window.getSelection();if(!sel?.rangeCount)return 0;
        const cursor=sel.getRangeAt(0);
        if(!el.display.contains(cursor.startContainer))return 0;
        const prefix=cursor.cloneRange();prefix.selectNodeContents(el.display);prefix.setEnd(cursor.startContainer,cursor.startOffset);
        return draftText(prefix.cloneContents()).length;
      }
      el.beginEdit=()=>{
        if(el.editing){el.display.focus();return;}
        const offset=currentOffset();
        const current=changes.get(id)?.text??el.block.text;
        el.editing=true;highlightQuotes(el,[]);el.base=changes.get(id)?.version||0;el.editSerial=serial;
        el.display.replaceChildren(citedText(el.block,current,false));
        el.display.contentEditable="true";el.display.spellcheck=true;el.display.focus({preventScroll:true});caret(el.display,offset);
        notice.textContent="Suggesting changes · edits save automatically";
      };
      el.endEdit=()=>{
        el.display.contentEditable="false";el.editing=false;el.lastText=undefined;
        showText(el,changes.get(id)?.text??el.block.text);highlightQuotes(el,changes.get(id)?.comments||[]);
      };
      el.display.addEventListener("input",()=>{
        if(!el.editing)return;
        el.dirty=true;notice.textContent="Unsaved wording";if(!el.conflict)schedule(850);
      });
      el.display.addEventListener("keydown",e=>{
        if(el.editing&&e.key==="Enter"&&!e.isComposing){e.preventDefault();document.execCommand("insertText",false,"\n");}
        if(el.editing&&e.key==="Escape"){e.preventDefault();dismiss.click();}
      });
      el.display.addEventListener("paste",e=>{
        if(!el.editing)return;e.preventDefault();document.execCommand("insertText",false,e.clipboardData.getData("text/plain"));
      });
      el.display.addEventListener("drop",e=>e.preventDefault());
      el.display.addEventListener("blur",event=>{
        if(wording.contains(event.relatedTarget))return;
        if(el.editing&&!el.conflict){
          if(el.dirty)el.requestSave();
          else{el.endEdit();el.wording.hidden=true;if(el.commentForm.hidden)el.editor.hidden=true;}
        }
      });
      async function save(){
        if(!el.dirty||el.saving||el.conflict)return;
        if(!active()){notice.textContent="Review is closed. Copy any unsaved wording before leaving.";return;}
        const name=$("name").value.trim();
        if(!name){notice.textContent="Enter your display name above to share this edit.";return;}
        const draft=draftText(el.display);
        if(!draft.trim()||draft.length>80000){notice.textContent="A suggestion must have 1 to 80,000 characters.";return;}
        const sent=el.pending||{op:"change",kind:"edit",name,revision:version,operation:crypto.randomUUID(),block:id,text:draft,base:el.base,since:el.editSerial};
        el.pending=sent;el.saving=true;writes.add(id);notice.textContent="Saving…";
        try{
          const result=await command(sent);apply(result);el.base=result.changes?.[id]?.version??(sent.base+1);el.editSerial=result.serial;
          el.pending=null;el.dirty=draftText(el.display)!==sent.text;notice.textContent=el.dirty?"Saving newer wording…":"Saved suggestion";
          if(el.dirty)schedule(200);
          else if(document.activeElement!==el.display&&!wording.contains(document.activeElement)){el.endEdit();el.wording.hidden=true;if(el.commentForm.hidden)el.editor.hidden=true;}
        }catch(e){
          notice.textContent=e.message||"Waiting to reconnect.";
          if(/Another writer|too old to replay/.test(e.message||"")){
            el.pending=null;el.conflict=true;await sync();
            notice.textContent="The shared review changed while you were editing. Compare the wording before saving.";
            shared.textContent="Shared wording: "+(changes.get(id)?.text??el.block.text);retry.hidden=take.hidden=shared.hidden=false;
          }else if(/limit|markup|content|accepts comments|closed|Invalid|cannot|unavailable in reviewed|source|too old|revision changed/i.test(e.message)&&!e.message.includes("host")){el.pending=null;}
          else schedule(4000);
        }finally{el.saving=false;writes.delete(id);}
      }
    }
    const commentForm=node("div");el.commentForm=commentForm;el.editor.append(commentForm);
    el.context=node("p","","quote");
    el.detach=btn("Comment on the whole passage",()=>{el.quote=el.replyTo="";el.context.textContent="";el.detach.hidden=true;el.note.focus();});
    el.detach.hidden=true;commentForm.append(el.context,el.detach);
    const label=node("label","Comment"),note=node("textarea");note.maxLength=5000;label.append(note);el.note=note;
    let pendingNote;
    const send=btn("Post comment",async()=>{
      const name=$("name").value.trim();if(!name){
        status("Enter your display name to post this comment.");
        if(drawer.open){$("drawer-name-label").hidden=false;$("drawer-name").focus();}else $("name").focus();
        return;
      }if(!note.value.trim()){status("Enter a comment.");note.focus();return;}
      if(!pendingNote||pendingNote.text!==note.value||pendingNote.name!==name||pendingNote.quote!==el.quote||pendingNote.replyTo!==el.replyTo)pendingNote={op:"change",kind:"comment",block:id,text:note.value,quote:el.quote,replyTo:el.replyTo,name,revision:version,operation:crypto.randomUUID(),since:serial};
      send.disabled=true;note.readOnly=true;
      try{apply(await command(pendingNote));pendingNote=null;note.value="";el.quote=el.replyTo="";el.context.textContent="";el.commentForm.hidden=true;if(!el.editing&&!el.dirty)el.editor.hidden=true;el.comment.focus();status("Comment saved.");}catch(e){status(e.message);if(/too old to replay/.test(e.message)){pendingNote=null;void sync();}}
      finally{send.disabled=false;note.readOnly=false;}
    });
    const ask=btn(roomKind==="discussion"?"Ask about this topic":"Ask about this section",()=>askEdition(id));
    controls.append(send,ask);commentForm.append(label,ReadingTools.spelling(note),controls);el.editor.append(dismiss);
  }
  $("name").addEventListener("change",()=>{for(const cell of cells.values())if(cell.dirty)cell.requestSave?.();});
  window.addEventListener("beforeunload",e=>{if(writes.size||[...cells.values()].some(c=>c.dirty||c.note?.value)){e.preventDefault();e.returnValue="";}});
  async function start(){
    if(owner&&parent===window)throw Error("Open the working document from the owner dashboard.");
    if(parent!==window&&(owner||(author&&new URLSearchParams(location.search).has("owner-tools")))){
      const chan=new MessageChannel();port=chan.port1;port.onmessage=e=>{
        if(e.data?.type==="feedback-owner-ready"){enableModeration();return;}
        const cb=queue.get(e.data?.id);if(cb){queue.delete(e.data.id);cb(e.data);}
      };
      parent.postMessage({type:"academic-observatory-owner"} ,location.origin,[chan.port2]);$("name").value="Max";
    }
    if(!owner){
      if(!uuid.test(room)||(!practice&&!/^[A-Za-z0-9_-]{43}$/.test(params.get("key")||"")))throw Error("Open the review link supplied by the owner.");
      remote=ReviewRoomTransport(params);if(author)$("name").value="Max";
    }
    if(!owner&&!author){
      const refreshName=ReviewerDisplayName.bind($("name"),"academic-review-name:"+room);
      window.addEventListener("focus",refreshName);
    }
    document.addEventListener("visibilitychange",()=>{if(document.hidden)clearTimeout(syncTimer);else{idleReads=0;sync();}});
    await sync();
  }
  start().catch(e=>{$("connection").textContent=e.message;});
})();
