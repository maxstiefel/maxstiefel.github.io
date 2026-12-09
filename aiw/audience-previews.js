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
    let prepared, generation=0;
    async function prepare(){
      const version=++generation, selection=picker.value;
      trigger.disabled=true;prepared=null;
      try{
        const [kind,id]=selection.split(":"),doc=docs.find(d=>d.id===id);
        const climate=kind==="workspace"&&id==="climatecheck";
        const room=climate?null:roomFor(doc||{});
        if(!climate&&(!room||doc?.kind!=="manuscript"))throw Error("Refresh the workspace to load this edition.");
        const source=climate?docs.find(d=>d.group==="climatecheck"&&d.discussionUrl):doc;
        const pointer=new URLSearchParams(new URL(source.authorUrl||source.discussionUrl).hash.slice(1));
        const key=b64(crypto.getRandomValues(new Uint8Array(32))),issued=Math.floor(Date.now()/1000);
        const grant=await crypt(secret,{key,issued,scope:climate?"climatecheck":"paper",room,document:doc?.id||null,title:doc?.title?.slice(0,240)||""},"practice-grant");
        const args=new URLSearchParams({key,grant:JSON.stringify(grant),gateway:pointer.get("gateway")||"",locator:pointer.get("locator")||""});
        const target=new URL("./preview-window.html",location.href);
        target.hash=args.toString();
        if(version!==generation||!trigger.isConnected)return;
        prepared=target.href;preparedAt=Date.now();trigger.disabled=false;
      }catch(err){if(version===generation)status.textContent=err.message;}
    }
    picker.onchange=()=>{status.textContent="";void prepare();};
    trigger.onclick=()=>{
      if(!prepared||!secret)return;
      const target=prepared;
      const width=screen.availWidth,height=screen.availHeight;
      const left=screen.availLeft??0,top=screen.availTop??0;
      window.open(target,"_blank","popup=yes,noopener,noreferrer,fullscreen=yes,width="+width+",height="+height+",left="+left+",top="+top);
      const fallback=document.createElement("a");
      fallback.href=target;fallback.target="_blank";fallback.rel="noopener noreferrer";fallback.textContent="Open this preview directly";
      status.replaceChildren("If your browser blocked the window, ",fallback,".");
      void prepare();
    };
    trigger.onfocus=()=>{if(prepared&&Date.now()-preparedAt>3600000)void prepare();};
    let preparedAt=0;
    void prepare();
  }
  return {panel,bind};
})();
