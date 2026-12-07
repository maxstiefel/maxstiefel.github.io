"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const climate=new URLSearchParams(location.search).get("discussion")==="climatecheck";
  if(climate){
    document.querySelector("header").textContent="ClimateCheck Observatory";
    document.querySelector("aside h2").textContent="Discussion topics";
    $("title").textContent="Reviewer discussion";
    $("connection").textContent="Connecting to the discussion…";
    document.querySelector("#controls .subtle").textContent="Choose a topic to post a comment. Use Reply to respond to a colleague. Include the model version or validation result you are discussing. Max reviews proposed changes.";
  }
  let params=new URLSearchParams(location.hash.slice(1));
  const initialRoom=params.get("room");
  if(/^[a-f0-9-]{36}$/.test(initialRoom||"")){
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
  function status(text){$("status").textContent=text;}
  function command(body){
    if(!owner)return remote(body);
    if(!port)return Promise.reject(Error("Open the manuscript from the owner’s dashboard."));
    const id=crypto.randomUUID();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{queue.delete(id);reject(Error("The owner connection timed out."));},65000);
      queue.set(id,r=>{clearTimeout(timer);r.error?reject(Error(r.error)):resolve(r.data);});port.postMessage({id,body});
    });
  }
  function active(){return state==="open"||((owner||author)&&state==="draft");}
  let tracked=true;
  function redline(display,before,after,citations){
    // Keep the underlying citation intact when neighboring wording changes.
    const words=s=>s.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu)||[];
    const tokens=s=>{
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
    const passage=$("passage-"+id);
    if(passage){passage.focus({preventScroll:true});passage.scrollIntoView({block:"center"});}
  }
  function updateActivity(){
    const entries=[...changes].filter(([id,c])=>cells.has(id)&&(c.before!==c.text||c.comments?.length));
    const list=$("activity-links");list.replaceChildren();$("activity").hidden=!entries.length;
    $("activity-label").textContent="Feedback in "+entries.length+" passage"+(entries.length===1?"":"s");
    for(const [id,c] of entries){
      const text=cells.get(id).block.text,summary=[];
      if(c.text!==c.before)summary.push("suggested wording");
      if(c.comments?.length)summary.push(c.comments.length+" comment"+(c.comments.length===1?"":"s"));
      list.append(btn(text.slice(0,80)+(text.length>80?"…":"")+" · "+summary.join(", "),()=>jump(id)));
    }
  }
  function showOverview(overview){
    const box=$("overview");box.replaceChildren();box.hidden=climate||!overview;
    if(box.hidden)return;
    box.append(node("summary","Reviewer overview"));box.open=true;
    for(const [key,title] of [["findings","Main findings"],["limitations","Caveats and limits"],["remaining","Remaining work"]]){
      box.append(node("h3",title));const items=overview[key]||[];
      if(!items.length){box.append(node("p","This edition does not identify "+({findings:"a specific finding",limitations:"a specific limitation",remaining:"a specific next step"}[key])+".","empty"));continue;}
      const list=node("ul");
      for(const item of items){
        const li=node("li",item.text+" ");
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
  function citedText(b,text,refLinks=true) {
    const output=document.createDocumentFragment(), citations=(b.citations||[]).filter(c=>c.raw&&c.label);
    let pos=0;
    while(pos<text.length){
      let first=-1,hit;
      for(const citation of citations){
        const at=text.indexOf(citation.raw,pos);
        if(at!==-1&&(first===-1||at<first||(at===first&&citation.raw.length>hit.raw.length))){first=at;hit=citation;}
      }
      if(first===-1){output.append(text.slice(pos));break;}
      output.append(text.slice(pos,first));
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
      output.append(cite);pos=first+hit.raw.length;
    }
    return output;
  }
  function showText(el,current){
    const b=el.block, edited=b.text!==current;
    if(edited&&tracked&&!climate){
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
    const dialog=node("dialog",undefined,"figure-reader"),caption=node("p",image.alt);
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
      image.alt=item.caption||"Manuscript figure";image.loading="lazy";image.decoding="async";image.src=item.dataUrl;
      const open=btn("",()=>enlargeFigure(image,open));open.className="figure-open";open.setAttribute("aria-label","Enlarge "+image.alt);open.append(image);
      fig.append(open);if(item.caption)fig.append(node("figcaption",item.caption));out.append(fig);
    }
    for(const t of b.tables||[]){
      if(!t.rows?.length)continue;
      const scroll=node("div",undefined,"table-scroll"),table=node("table",undefined,"article-table"),head=table.createTHead(),body=table.createTBody();
      if(t.caption)table.createCaption().textContent=t.caption;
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
    if(!wrap||!$("paper").contains(wrap))return null;
    const cell=cells.get(wrap.id.slice(8));
    const region=[cell?.display,cell?.rich].find(r=>r?.contains(start));
    if(!region)return null;
    const cut=range.cloneRange();
    if(!region.contains(range.endContainer))cut.setEnd(region,region.childNodes.length);
    const quote=cut.toString().trim().slice(0,300);
    return quote?{cell,quote,range:cut,truncated:quote!==range.toString().trim()}:null;
  }
  let selectionAnchor;
  const bubble=$("selection-action");
  function selectionAction(){
    selectionAnchor=active()&&!climate?selectedPassage():null;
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
    if(mode==="edit"){el.beginEdit();return;}
    const selected=anchor||selectedPassage();
    if(!el.note.value.trim()){
      el.replyTo=thread?.id||"";
      el.quote=!thread&&selected?.cell===el?selected.quote:"";
      el.context.textContent=thread?"Replying to "+thread.name:el.quote?'“'+el.quote+'”':"Comment on this passage";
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
      const walker=document.createTreeWalker(area,NodeFilter.SHOW_TEXT),parts=[];let n,content="";
      while((n=walker.nextNode())){
        if(n.parentElement.closest("del"))continue;
        const start=content.length;content+=n.data;parts.push({node:n,start,end:content.length});
      }
      for(const quote of new Set(comments.map(c=>c.quote).filter(Boolean))){
        const at=content.indexOf(quote);if(at<0||at!==content.lastIndexOf(quote))continue;
        const first=parts.find(p=>p.end>at),last=parts.find(p=>p.end>=at+quote.length);
        if(!first||!last)continue;
        const range=new Range();range.setStart(first.node,at-first.start);range.setEnd(last.node,at+quote.length-last.start);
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
      n.append(by);if(c.quote)n.append(node("blockquote",c.quote));
      n.append(node("p",c.text));
      if(active())n.append(btn("Reply",()=>openEditor(el,"comment",thread||c)));
      el.notes.append(n);
    }
    const replies=new Map();
    for(const c of comments)if(c.replyTo){if(!replies.has(c.replyTo))replies.set(c.replyTo,[]);replies.get(c.replyTo).push(c);}
    for(const root of comments.filter(c=>!c.replyTo)){showComment(root);for(const reply of replies.get(root.id)||[])showComment(reply,root);}
    highlightQuotes(el,comments);
    if(!climate){
      el.comment.textContent=comments.length?String(comments.length):"+";
      el.comment.title=comments.length?"Discuss this passage ("+comments.length+" comments)":"Comment on this passage";
    }
    el.wrap.classList.toggle("has-feedback",edited||comments.length>0);
    el.comment.disabled=!active();if(el.block.editable)el.display.setAttribute("aria-readonly",String(!active()));
    if(el.editing&&!active())el.display.contentEditable="false";
  }
  function build(blocks,append=false){
    if(!append){highlights?.clear();$("paper").replaceChildren();$("sections").replaceChildren();cells.clear();}
    $("paper").classList.toggle("topics",climate);
    for(const b of blocks){
      if(append&&cells.has(b.id)){renderCell(b.id);continue;}
      const wrap=node("section",undefined,"passage"),display=node(b.kind==="heading"?"h2":"p",undefined,b.kind==="heading"?"":"bodytext"),rich=node("div"),notes=node("div"),editor=node("div",undefined,"editor"),tools=node("div",undefined,"tools");
      wrap.id="passage-"+b.id;wrap.tabIndex=-1;editor.hidden=true;
      const el={block:b,wrap,display,rich,notes,editor};
      el.comment=btn(climate?"Comment":"+",()=>openEditor(el,"comment"));
      el.comment.setAttribute("aria-label","Comment on this passage");el.comment.title="Comment on this passage";
      el.comment.onmousedown=e=>e.preventDefault();
      if(b.editable&&!climate){
        display.tabIndex=0;display.setAttribute("role","textbox");display.setAttribute("aria-label","Suggest wording in this passage");display.setAttribute("aria-multiline","true");
        display.addEventListener("click",e=>{
          if(!e.target.closest("a")&&!el.editing&&(!window.getSelection()||window.getSelection().isCollapsed))openEditor(el,"edit");
        });
        display.addEventListener("keydown",e=>{
          if(!el.editing&&e.key==="Enter"){e.preventDefault();openEditor(el,"edit");}
        });
      }
      tools.append(el.comment);wrap.append(display,rich,tools,editor,notes);$("paper").append(wrap);cells.set(b.id,el);
      if(b.kind==="heading"||b.references?.length){
        const a=btn(b.references?.length?"References":b.text,()=>jump(b.id));$("sections").append(a);
      }
      richContent(el);renderCell(b.id);
    }
    $("paper").hidden=false;$("controls").hidden=false;$("mode").hidden=climate;
  }
  $("mode").onclick=()=>{tracked=!tracked;$("mode").setAttribute("aria-pressed",String(tracked));for(const id of cells.keys())renderCell(id);};
  function apply(v){
    if(!v||typeof v.serial!=="number")return;
    if(v.serial<serial && !(v.blocks&&version!==v.revision))return;
    const changed=state!==v.state;state=v.state;
    const revisionChanged=version!==v.revision;
    if(revisionChanged&&version&&[...cells.values()].some(el=>el.dirty||el.note?.value)){
      $("connection").textContent="The underlying manuscript changed. Copy any unsaved wording or comments, then reload the reader before making changes.";return;
    }
    if(revisionChanged&&version&&!v.blocks){serial=-1;return;}
    version=v.revision;serial=v.serial;
    if(v.blocks)changes.clear();
    for(const [id,c] of Object.entries(v.changes||{}))changes.set(id,c);
    if(v.blocks){build(v.blocks,!revisionChanged&&cells.size>0);showOverview(v.overview);}
    else for(const id of (changed?[...cells.keys()]:Object.keys(v.changes||{})))renderCell(id);
    if(v.blocks||v.changes)updateActivity();
    $("title").textContent=v.title;document.title=v.title+(climate?" · ClimateCheck Observatory":" · Academic Observatory");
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
        el.base=changes.get(id)?.version||0;el.conflict=false;retry.hidden=take.hidden=shared.hidden=true;el.pending=null;schedule(0);
      });
      const take=btn("Use shared wording",()=>{
        el.dirty=false;el.conflict=false;el.pending=null;clearTimeout(timer);retry.hidden=take.hidden=shared.hidden=true;
        notice.textContent="";el.endEdit();renderCell(id);el.editor.hidden=true;el.wrap.focus();
      });
      retry.hidden=take.hidden=shared.hidden=true;wording.append(notice,shared,retry,take);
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
        el.editing=true;highlightQuotes(el,[]);el.base=changes.get(id)?.version||0;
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
      el.display.addEventListener("blur",()=>{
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
        const sent=el.pending||{op:"change",kind:"edit",name,revision:version,operation:crypto.randomUUID(),block:id,text:draft,base:el.base,since:serial};
        el.pending=sent;el.saving=true;writes.add(id);notice.textContent="Saving…";
        try{
          const result=await command(sent);apply(result);el.base=result.changes?.[id]?.version??(sent.base+1);
          el.pending=null;el.dirty=draftText(el.display)!==sent.text;notice.textContent=el.dirty?"Saving newer wording…":"Saved suggestion";
          if(el.dirty)schedule(200);
          else if(document.activeElement!==el.display){el.endEdit();el.wording.hidden=true;if(el.commentForm.hidden)el.editor.hidden=true;}
        }catch(e){
          notice.textContent=e.message||"Waiting to reconnect.";
          if((e.message||"").includes("Another writer")){
            el.pending=null;el.conflict=true;await sync();
            notice.textContent="Another writer changed this passage. Your wording is still in the document above.";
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
      const name=$("name").value.trim();if(!name){status("Enter your display name above to post this comment.");$("name").focus();return;}if(!note.value.trim()){status("Enter a comment.");note.focus();return;}
      if(!pendingNote||pendingNote.text!==note.value||pendingNote.name!==name||pendingNote.quote!==el.quote||pendingNote.replyTo!==el.replyTo)pendingNote={op:"change",kind:"comment",block:id,text:note.value,quote:el.quote,replyTo:el.replyTo,name,revision:version,operation:crypto.randomUUID(),since:serial};
      send.disabled=true;note.readOnly=true;
      try{apply(await command(pendingNote));pendingNote=null;note.value="";el.quote=el.replyTo="";el.context.textContent="";el.commentForm.hidden=true;if(!el.editing&&!el.dirty)el.editor.hidden=true;el.comment.focus();status("Comment saved.");}catch(e){status(e.message);}
      finally{send.disabled=false;note.readOnly=false;}
    });
    controls.append(send);commentForm.append(label,controls);el.editor.append(dismiss);
  }
  $("name").addEventListener("change",()=>{for(const cell of cells.values())if(cell.dirty)cell.requestSave?.();});
  window.addEventListener("beforeunload",e=>{if(writes.size||[...cells.values()].some(c=>c.dirty||c.note?.value)){e.preventDefault();e.returnValue="";}});
  async function start(){
    if(owner){
      if(parent===window)throw Error("Open the working manuscript from the owner dashboard.");
      const chan=new MessageChannel();port=chan.port1;port.onmessage=e=>{const cb=queue.get(e.data?.id);if(cb){queue.delete(e.data.id);cb(e.data);}};
      parent.postMessage({type:"academic-observatory-owner"} ,location.origin,[chan.port2]);$("name").value="Max";
    }else{
      if(!uuid.test(room)||!/^[A-Za-z0-9_-]{43}$/.test(params.get("key")||""))throw Error("Open the article link supplied by the author.");
      remote=ReviewRoomTransport(params);if(author)$("name").value="Max";
    }
    if(!owner&&!author){
      const nameKey="academic-review-name:"+room;
      try{$("name").value=sessionStorage.getItem(nameKey)||"";}catch{}
      $("name").oninput=()=>{try{sessionStorage.setItem(nameKey,$("name").value);}catch{}};
    }
    document.addEventListener("visibilitychange",()=>{if(document.hidden)clearTimeout(syncTimer);else{idleReads=0;sync();}});
    await sync();
  }
  start().catch(e=>{$("connection").textContent=e.message;});
})();
