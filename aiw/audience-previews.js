"use strict";
const AudiencePreviews=(()=>{
  function roomFor(doc){
    try{return new URLSearchParams(new URL(doc.authorUrl||doc.discussionUrl).hash.slice(1)).get("room");}catch{return null;}
  }
  function panel(snapshot){
    const docs=snapshot.reviewDocuments||[];
    const list=(label,items)=>'<optgroup label="'+esc(label)+'">'+items.map(([id,title])=>'<option value="'+esc(id)+'">'+esc(title)+'</option>').join("")+'</optgroup>';
    const papers=docs.filter(d=>d.kind==="manuscript"&&roomFor(d));
    return heading("Workspace","Preview views","ClimateCheck colleagues can explore the full model portfolio, product library, and methods. Academic colleagues see one invited paper. Practice comments and edits stay in the preview.")+
      '<section class="panel audience-picker"><label for="audience-view">Reviewer access</label><select id="audience-view">'+
      list("ClimateCheck colleagues and science advisors",[["workspace:climatecheck","All ClimateCheck materials"]])+
      list("Academic colleagues · one paper",papers.map(d=>["room:"+d.id,d.title]))+
      '</select><button type="button" class="primary" data-open-preview>Open preview</button><p role="status" data-preview-status></p></section>';
  }
  function bind(snapshot){
    const picker=document.querySelector("#audience-view"), trigger=document.querySelector("[data-open-preview]");
    const docs=snapshot.reviewDocuments||[];
    const byRoom=new Map(docs.map(d=>[roomFor(d),d]).filter(([id])=>id));
    trigger.onclick=()=>{
      const [kind,id]=picker.value.split(":");
      const doc=docs.find(d=>d.id===id);
      const dlg=document.createElement("dialog"),frame=document.createElement("iframe");
      dlg.className="audience-preview-dialog";dlg.setAttribute("aria-label","Reviewer preview");frame.referrerPolicy="no-referrer";frame.title=picker.selectedOptions[0].textContent;
      const top=document.createElement("div"),name=document.createElement("strong"),close=document.createElement("button");
      top.className="question-head";name.textContent="Practice · "+frame.title;close.textContent="Close preview";close.onclick=()=>dlg.close();top.append(name,close);dlg.append(top,frame);
      const sessions=new Map(),ports=new Set();
      const bindPort=e=>{
        if(e.origin===location.origin&&e.source===frame.contentWindow&&dlg.open&&kind==="workspace"&&
           e.data?.type==="observatory-practice-question"&&e.ports[0]){
          const port=e.ports[0],packet=e.data.packet;
          ObservatoryOwnerCommand({action:"token.request",view:"climatecheck-practice",question:packet?.question,passages:packet?.passages})
            .then(result=>port.postMessage({result}),err=>port.postMessage({error:err.message}))
            .finally(()=>port.close());
          return;
        }
        if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=="observatory-practice"||!e.ports[0]||!dlg.open)return;
        const rid=e.data.room,d=byRoom.get(rid),port=e.ports[0];ports.add(port);
        if(!d || (kind==="workspace"?d.group!=="climatecheck":d!==doc)){port.postMessage({error:"This preview edition is unavailable."});return;}
        if(!sessions.has(rid))sessions.set(rid,ObservatoryOwnerCommand({action:"preview.open",room:rid,document:d.id}).catch(err=>{sessions.delete(rid);throw err;}));
        const session=sessions.get(rid);
        session.catch(()=>{}); // The first read reports a connection failure in the reader.
        port.onmessage=async ({data:m})=>{
          if(!m?.id||!["change","read","token.request"].includes(m.body?.op))return;
          try{
            const {ticket}=await session;if(!dlg.open)return;
            port.postMessage({id:m.id,data:await ObservatoryOwnerCommand({action:"preview.command",ticket,body:m.body})});
          }catch(err){port.postMessage({id:m.id,error:err.message});}
        };
      };
      window.addEventListener("message",bindPort);
      dlg.onclose=()=>{
        window.removeEventListener("message",bindPort);ports.forEach(p=>p.close());
        for(const s of sessions.values())s.then(({ticket})=>ObservatoryOwnerCommand({action:"preview.close",ticket})).catch(()=>{});
        dlg.remove();trigger.focus();
      };
      document.body.append(dlg);dlg.showModal();
      if(kind==="workspace"&&snapshot.climateAccess){
        const fragment=new URLSearchParams({key:snapshot.climateAccess,view:id});frame.src="./?access=climatecheck&practice=1#"+fragment;
      }else if(kind==="room"&&doc?.kind==="manuscript"&&roomFor(doc)){
        frame.src="./academic-room.html?practice=1#room="+roomFor(doc);
      }else{dlg.close();document.querySelector("[data-preview-status]").textContent="Refresh your owner workspace to load this edition.";}
    };
  }
  return {panel,bind};
})();
