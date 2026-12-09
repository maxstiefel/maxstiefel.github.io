"use strict";
const AudiencePreviews=(()=>{
  function roomFor(doc){
    try{return new URLSearchParams(new URL(doc.authorUrl||doc.discussionUrl).hash.slice(1)).get("room");}catch{return null;}
  }
  function panel(snapshot){
    const docs=snapshot.reviewDocuments||[];
    const list=(label,items)=>'<optgroup label="'+esc(label)+'">'+items.map(([id,title])=>'<option value="'+esc(id)+'">'+esc(title)+'</option>').join("")+'</optgroup>';
    const papers=docs.filter(d=>d.kind==="manuscript"&&roomFor(d));
    return heading("Workspace","Preview views","ClimateCheck colleagues can explore the full model portfolio, product library, and methods. Academic colleagues see one invited paper. Each preview opens in a separate window. Practice comments and edits stay in that window.")+
      '<section class="panel audience-picker"><label for="audience-view">Reviewer access</label><select id="audience-view">'+
      list("ClimateCheck colleagues and science advisors",[["workspace:climatecheck","All ClimateCheck materials"]])+
      list("Academic colleagues · one paper",papers.map(d=>["room:"+d.id,d.title]))+
      '</select><button type="button" class="primary" data-open-preview disabled>Open preview in new window</button><p role="status" data-preview-status></p></section>';
  }
  function bind(snapshot){
    const picker=document.querySelector("#audience-view"), trigger=document.querySelector("[data-open-preview]");
    const docs=snapshot.reviewDocuments||[];
    const status=document.querySelector("[data-preview-status]");
    let prepared=null, preparedAt=0, generation=0, endLaunch=()=>{};
    async function targetFor(selection){
      const [kind,id]=selection.split(":"),doc=docs.find(d=>d.id===id);
      const climate=kind==="workspace"&&id==="climatecheck";
      const room=climate?null:roomFor(doc||{});
      if(!climate&&(!room||doc?.kind!=="manuscript"))throw Error("Refresh the workspace to load this edition.");
      const source=climate?docs.find(d=>d.group==="climatecheck"&&d.discussionUrl):doc;
      const pointer=source?new URLSearchParams(new URL(source.authorUrl||source.discussionUrl).hash.slice(1)):new URLSearchParams();
      const key=b64(crypto.getRandomValues(new Uint8Array(32))),issued=Math.floor(Date.now()/1000);
      const grant=await crypt(secret,{key,issued,scope:climate?"climatecheck":"paper",room,document:doc?.id||null,title:doc?.title?.slice(0,240)||""},"practice-grant");
      const target=new URL("./preview-window.html",location.href);
      const launch=crypto.randomUUID();
      target.hash=new URLSearchParams({key,grant:JSON.stringify(grant),launch,gateway:pointer.get("gateway")||"",locator:pointer.get("locator")||""});
      return {href:target.href,launch};
    }
    async function prepare(){
      const version=++generation;
      trigger.disabled=true;prepared=null;
      try{
        const target=await targetFor(picker.value);
        if(version!==generation||!trigger.isConnected)return;
        prepared=target;preparedAt=Date.now();trigger.disabled=false;
      }catch(err){if(version===generation)status.textContent=err.message;}
    }
    picker.onchange=()=>{endLaunch();status.textContent="";void prepare();};
    trigger.onclick=()=>{
      if(!prepared||!secret)return;
      endLaunch();
      const target=prepared,selection=picker.value;
      const native=window.webkit?.messageHandlers?.observatoryPreview;
      if(native){
        native.postMessage({open:target.href});
        status.textContent="Opened a separate preview window.";
      }else{
        // noopener deliberately returns no WindowProxy, even when the pop-out succeeded.
        const channel=window.BroadcastChannel?new BroadcastChannel("observatory-preview-"+target.launch):null;
        let active=true, fallbackTimer, expiryTimer;
        endLaunch=()=>{active=false;channel?.close();clearTimeout(fallbackTimer);clearTimeout(expiryTimer);};
        if(channel)channel.onmessage=event=>{
          if(event.data!=="opened"||!active)return;
          endLaunch();status.textContent="Opened a separate preview window.";
        };
        async function showFallback(){
          if(!active||!trigger.isConnected)return;
          try{
            const alternate=await targetFor(selection);
            if(!active||!trigger.isConnected)return;
            const link=document.createElement("a");
            link.href=alternate.href;link.target="_blank";link.rel="noopener noreferrer";
            link.textContent="Open this preview directly";
            link.onclick=()=>{endLaunch();setTimeout(()=>{status.textContent="Opened the direct preview link.";},0);};
            status.replaceChildren("If the preview window didn’t appear, ",link,".");
          }catch(err){if(active)status.textContent=err.message;}
        }
        status.textContent="Opening a separate preview window…";
        const width=screen.availWidth,height=screen.availHeight,left=screen.availLeft??0,top=screen.availTop??0;
        try{
          window.open(target.href,"_blank","popup=yes,noopener,noreferrer,fullscreen=yes,width="+width+",height="+height+",left="+left+",top="+top);
          fallbackTimer=setTimeout(showFallback,2200);
        }catch{void showFallback();}
        expiryTimer=setTimeout(()=>channel?.close(),15000);
      }
      void prepare();
    };
    trigger.onfocus=()=>{if(prepared&&Date.now()-preparedAt>3600000)void prepare();};
    void prepare();
  }
  return {panel,bind};
})();
