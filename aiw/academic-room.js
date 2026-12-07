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
  const isGateway=s=>/^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com$/.test(s);
  const encoder=new TextEncoder(),decoder=new TextDecoder();let key,gateway,port,polling=false,serial=-1,state="",version="",lastResolve=0;
  const queue=new Map(), room=params.get("room"),locator=params.get("locator");
  function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;}
  function btn(label,fn){const b=node("button",label);b.type="button";b.onclick=fn;return b;}
  function status(text){$("status").textContent=text;}
  const b64=a=>{let s="";for(const c of new Uint8Array(a))s+=String.fromCharCode(c);return btoa(s).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");};
  const raw=s=>Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")),x=>x.charCodeAt(0));
  const aad=purpose=>encoder.encode("academic-room:"+room+":"+purpose+":v1");
  async function locate(){
    if(!/^[0-9a-f]{32}$/.test(locator))throw Error("The reviewer link has an invalid gateway locator.");
    const response=await fetch("https://api.github.com/gists/"+locator,{credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",signal:AbortSignal.timeout(7000)});
    if(!response.ok)throw Error("The manuscript gateway locator is unavailable.");
    const result=await response.json(),file=result.files?.["academic-observatory-gateway.json"];
    if(result.owner?.login!=="maxstiefel"||!file||file.truncated)throw Error("The manuscript gateway could not be verified.");
    const data=JSON.parse(file.content);if(data.v!==1||!isGateway(data.origin))throw Error("The manuscript gateway address is unavailable.");
    gateway=data.origin;
  }
  async function remote(body){
    if(!isGateway(gateway))await locate();
    const nonce=crypto.randomUUID(), iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad("request")},key,encoder.encode(JSON.stringify({...body,nonce})));
    const payload=JSON.stringify({v:1,iv:b64(iv),data:b64(data)});
    const send=async()=>{
      const r=await fetch(gateway+"/v1/rooms/"+room+(author?"/author":""),{method:"POST",headers:{"Content-Type":"application/json"},body:payload,credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)});
      if(!r.ok)throw Error("The room is unavailable. The host may be reconnecting, or this review may have ended.");
      const box=await r.json();if(box.v!==1)throw Error("Unsupported manuscript transport.");
      const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:raw(box.iv),additionalData:aad("response")},key,raw(box.data));
      const reply=JSON.parse(decoder.decode(plain));if(reply.nonce!==nonce)throw Error("A response could not be matched.");
      return reply.result;
    };
    let result;
    try{result=await send();}catch(err){
      if(Date.now()-lastResolve<15000)throw err;
      lastResolve=Date.now();await locate();result=await send();
    }
    if(result.error)throw Error(result.error);return result;
  }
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
  function redline(display,before,after){
    const tokens=s=>s.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu)||[];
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
    box.append(node("h2","Reviewer overview"),node("p","Selected passages from this manuscript edition.","subtle"));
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
  function openEditor(el,mode,thread){
    if(!$("name").value.trim()){status("Enter your display name first.");$("name").focus();return;}
    const selection=window.getSelection();
    const range=selection?.rangeCount?selection.getRangeAt(0):null;
    const text=range&&el.display.contains(range.commonAncestorContainer)?selection.toString().trim():"";
    const current=changes.get(el.block.id)?.text??el.block.text;
    if(!el.note)makeEditor(el);
    el.editor.hidden=false;
    if(el.wording)el.wording.hidden=mode!=="edit";
    el.commentForm.hidden=mode==="edit";
    if(mode==="edit"){el.ta.focus();return;}
    if(!el.note.value.trim()){
      el.replyTo=thread?.id||"";
      el.quote=!thread&&text.length<=300&&(current.includes(text)||el.block.text.includes(text))?text:"";
      el.context.textContent=thread?"Replying to "+thread.name:el.quote?'“'+el.quote+'”':"";
      if(thread&&!thread.id)el.note.value="@"+thread.name+" ";
    }
    el.detach.hidden=!el.replyTo&&!el.quote;el.note.focus();
  }
  function renderCell(id){
    const el=cells.get(id),change=changes.get(id);if(!el)return;
    const current=change?.text??el.block.text, edited=current!==el.block.text;
    if(el.lastText!==current||el.lastTracked!==tracked){
      if(edited&&tracked&&!climate)redline(el.display,el.block.text,current);else el.display.textContent=current;
      el.lastText=current;el.lastTracked=tracked;
    }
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
    el.comment.disabled=!active();if(el.edit)el.edit.disabled=!active();
    if(el.ta&&!el.dirty&&!el.conflict){if(el.ta.value!==current)el.ta.value=current;el.base=change?.version||0;}
  }
  function build(blocks){
    $("paper").replaceChildren();$("sections").replaceChildren();cells.clear();
    for(const b of blocks){
      const wrap=node("section",undefined,"passage"),display=node(b.kind==="heading"?"h2":b.kind==="table"?"pre":"p",b.text,b.kind==="heading"?"":"bodytext"),notes=node("div"),editor=node("div",undefined,"editor"),tools=node("div",undefined,"tools");
      wrap.id="passage-"+b.id;wrap.tabIndex=-1;editor.hidden=true;
      const el={block:b,display,notes,editor};
      if(b.editable){el.edit=btn("Suggest edit",()=>openEditor(el,"edit"));tools.append(el.edit);}
      el.comment=btn("Comment",()=>openEditor(el,"comment"));
      // Preserve the browser selection when the reviewer clicks its passage control.
      el.comment.onmousedown=e=>e.preventDefault();
      tools.append(el.comment);wrap.append(display,tools,editor,notes);$("paper").append(wrap);cells.set(b.id,el);
      if(b.kind==="heading"){const a=btn(b.text,()=>wrap.scrollIntoView({block:"start"}));$("sections").append(a);}
      renderCell(b.id);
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
    if(v.blocks){build(v.blocks);showOverview(v.overview);}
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
    const id=el.block.id,original=changes.get(id)?.text??el.block.text;
    const controls=node("div",undefined,"actions");let timer;
    const dismiss=btn("Close editor",()=>{el.editor.hidden=true;(el.edit||el.comment).focus();});
    if(el.block.editable){
      const wording=node("div",undefined,"wording");el.wording=wording;el.editor.append(wording);
      const label=node("label","Suggested wording"),ta=node("textarea");ta.maxLength=80000;ta.value=original;label.append(ta);wording.append(label);el.ta=ta;el.base=changes.get(id)?.version||0;
      const notice=node("p","","subtle"),retry=btn("Save my wording against current version",()=>{el.base=changes.get(id)?.version||0;el.conflict=false;retry.hidden=true;el.pending=null;schedule(0);});
      const take=btn("Use shared wording",()=>{el.dirty=false;el.conflict=false;el.pending=null;clearTimeout(timer);retry.hidden=true;take.hidden=true;notice.textContent="";renderCell(id);});
      retry.hidden=take.hidden=true;wording.append(notice,retry,take);
      function schedule(ms){clearTimeout(timer);timer=setTimeout(save,ms);}
      async function save(){
        if(!el.dirty||el.saving||el.conflict)return;
        if(!active()){notice.textContent="Review is closed. Copy any unsaved wording before leaving.";return;}
        const name=$("name").value.trim();if(!name){notice.textContent="Enter your display name before saving.";return;}
        const sent=el.pending||{op:"change",kind:"edit",name,revision:version,operation:crypto.randomUUID(),block:id,text:ta.value,base:el.base,since:serial};
        el.pending=sent;el.saving=true;writes.add(id);notice.textContent="Saving…";
        try{
          const result=await command(sent);apply(result);el.base=result.changes?.[id]?.version??(sent.base+1);
          el.pending=null;el.dirty=ta.value!==sent.text;notice.textContent=el.dirty?"Saving newer wording…":"Saved to the shared draft";
          if(el.dirty)schedule(200);
        }catch(e){
          notice.textContent=e.message||"Waiting to reconnect.";
          if((e.message||"").includes("Another writer")){
            el.pending=null;el.conflict=true;await sync();notice.textContent="Another writer changed this passage. Shared wording appears above. Keep it or save your own revision.";retry.hidden=take.hidden=false;
          }else if(/limit|markup|content|accepts comments|closed|Invalid|cannot|unavailable in reviewed|source|too old|revision changed/i.test(e.message)&&!e.message.includes("host")){el.pending=null;}
          else schedule(4000);
        }finally{el.saving=false;writes.delete(id);}
      }
      ta.oninput=()=>{el.dirty=true;notice.textContent="Unsaved wording";if(!el.conflict)schedule(850);};
    }
    const commentForm=node("div");el.commentForm=commentForm;el.editor.append(commentForm);
    el.context=node("p","","quote");
    el.detach=btn("Comment on the whole passage",()=>{el.quote=el.replyTo="";el.context.textContent="";el.detach.hidden=true;el.note.focus();});
    el.detach.hidden=true;commentForm.append(el.context,el.detach);
    const label=node("label","Comment"),note=node("textarea");note.maxLength=5000;label.append(note);el.note=note;
    let pendingNote;
    const send=btn("Post comment",async()=>{
      const name=$("name").value.trim();if(!name||!note.value.trim()){status("Enter your name and comment.");return;}
      if(!pendingNote||pendingNote.text!==note.value||pendingNote.name!==name||pendingNote.quote!==el.quote||pendingNote.replyTo!==el.replyTo)pendingNote={op:"change",kind:"comment",block:id,text:note.value,quote:el.quote,replyTo:el.replyTo,name,revision:version,operation:crypto.randomUUID(),since:serial};
      send.disabled=true;note.readOnly=true;
      try{apply(await command(pendingNote));pendingNote=null;note.value="";el.quote=el.replyTo="";el.context.textContent="";el.editor.hidden=true;el.comment.focus();status("Comment saved.");}catch(e){status(e.message);}
      finally{send.disabled=false;note.readOnly=false;}
    });
    controls.append(send);commentForm.append(label,controls);el.editor.append(dismiss);
  }
  window.addEventListener("beforeunload",e=>{if(writes.size||[...cells.values()].some(c=>c.dirty||c.note?.value)){e.preventDefault();e.returnValue="";}});
  async function start(){
    if(owner){
      if(parent===window)throw Error("Open the working manuscript from the owner dashboard.");
      const chan=new MessageChannel();port=chan.port1;port.onmessage=e=>{const cb=queue.get(e.data?.id);if(cb){queue.delete(e.data.id);cb(e.data);}};
      parent.postMessage({type:"academic-observatory-owner"} ,location.origin,[chan.port2]);$("name").value="Max";
    }else{
      if(!uuid.test(room)||!/^[A-Za-z0-9_-]{43}$/.test(params.get("key")||""))throw Error("Open the article link supplied by the author.");
      key=await crypto.subtle.importKey("raw",raw(params.get("key")),"AES-GCM",false,["encrypt","decrypt"]);gateway=params.get("gateway");if(author)$("name").value="Max";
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
