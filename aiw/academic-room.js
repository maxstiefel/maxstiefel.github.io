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
  function renderCell(id){
    const el=cells.get(id), change=changes.get(id);if(!el)return;
    const current=change?.text??el.block.text;el.display.textContent=current;
    el.notes.replaceChildren();
    if(current!==el.block.text){
      const diff=node("details",undefined,"diff");diff.append(node("summary","Tracked wording"+(change?.authors?.length?" · "+change.authors.join(", "):"")));
      const before=node("p"),after=node("p");before.append(node("del",el.block.text));after.append(node("ins",current||"[Deleted passage]"));diff.append(before,after);el.notes.append(diff);
    }
    for(const c of change?.comments||[]){const n=node("div",undefined,"comment");n.append(node("strong",c.name+" "),document.createTextNode(c.text));if(climate){n.append(btn("Reply",()=>{
        el.editor.hidden=false;if(!el.note)makeEditor(el);
        if(!el.note.value)el.note.value="@"+c.name.replace(/ · (reviewer|author)$/,"")+" — ";
        el.note.focus();
      }));}el.notes.append(n);}
    el.edit.disabled=!active();if(el.ta&&!el.dirty&&!el.conflict){el.ta.value=current;el.base=change?.version||0;}
  }
  function build(blocks){
    $("paper").replaceChildren();$("sections").replaceChildren();cells.clear();
    for(const b of blocks){
      const wrap=node("section",undefined,"passage"),display=node(b.kind==="heading"?"h2":b.kind==="table"?"pre":"p",b.text,b.kind==="heading"?"":"bodytext"),notes=node("div"),editor=node("div",undefined,"editor");
      wrap.id="passage-"+b.id;editor.hidden=true;const el={block:b,display,notes,editor};
      const edit=btn(b.editable?"Edit or comment":"Comment",()=>{
        if(!$("name").value.trim()){status("Enter your display name first.");$("name").focus();return;}
        editor.hidden=!editor.hidden;if(!editor.hidden&&!el.ta&&!el.note)makeEditor(el);
      });el.edit=edit;wrap.append(display,notes,edit,editor);$("paper").append(wrap);cells.set(b.id,el);
      if(b.kind==="heading"){const a=btn(b.text,()=>wrap.scrollIntoView({block:"start"}));$("sections").append(a);}
      renderCell(b.id);
    }
    $("paper").hidden=false;$("controls").hidden=false;
  }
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
    if(v.blocks)build(v.blocks);
    else for(const id of (changed?[...cells.keys()]:Object.keys(v.changes||{})))renderCell(id);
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
    if(el.block.editable){
      const label=node("label","Suggested wording"),ta=node("textarea");ta.maxLength=80000;ta.value=original;label.append(ta);el.editor.append(label);el.ta=ta;el.base=changes.get(id)?.version||0;
      const notice=node("p","","subtle"),retry=btn("Save my wording against current version",()=>{el.base=changes.get(id)?.version||0;el.conflict=false;retry.hidden=true;el.pending=null;schedule(0);});
      const take=btn("Use shared wording",()=>{el.dirty=false;el.conflict=false;el.pending=null;clearTimeout(timer);retry.hidden=true;take.hidden=true;notice.textContent="";renderCell(id);});
      retry.hidden=take.hidden=true;el.editor.append(notice,retry,take);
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
    const label=node("label","Comment"),note=node("textarea");note.maxLength=5000;label.append(note);el.note=note;
    let pendingNote;
    const send=btn("Post comment",async()=>{
      const name=$("name").value.trim();if(!name||!note.value.trim()){status("Enter your name and comment.");return;}
      if(!pendingNote||pendingNote.text!==note.value)pendingNote={op:"change",kind:"comment",block:id,text:note.value,name,revision:version,operation:crypto.randomUUID(),since:serial};
      send.disabled=true;
      try{apply(await command(pendingNote));pendingNote=null;note.value="";status("Comment saved.");}catch(e){status(e.message);}
      finally{send.disabled=false;}
    });
    controls.append(send);el.editor.append(label,controls);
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
    document.addEventListener("visibilitychange",()=>{if(document.hidden)clearTimeout(syncTimer);else{idleReads=0;sync();}});
    await sync();
  }
  start().catch(e=>{$("connection").textContent=e.message;});
})();
