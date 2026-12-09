"use strict";
const AudiencePreviews=(()=>{
  function roomFor(doc){
    try{return new URLSearchParams(new URL(doc.authorUrl||doc.discussionUrl).hash.slice(1)).get("room");}catch{return null;}
  }
  function panel(snapshot){
    const docs=snapshot.reviewDocuments||[];
    const list=(label,items)=>'<optgroup label="'+esc(label)+'">'+items.map(([id,title])=>'<option value="'+esc(id)+'">'+esc(title)+'</option>').join("")+'</optgroup>';
    const workspace=[["workspace:climatecheck","ClimateCheck workspace"],["workspace:methods","Methods document"],["workspace:products","Product library"]];
    for(const p of snapshot.projects.filter(x=>x.group==="climatecheck"))
      workspace.push(["workspace:climatecheck/"+p.id+"/guide",p.name+" · model guide"],["workspace:climatecheck/"+p.id+"/validation",p.name+" · validation"]);
    const roomOptions=docs.filter(roomFor);
    return heading("Workspace","Preview views","Try a colleague’s workspace or review edition. Comments and tracked edits made in practice stay in that preview.")+
      '<section class="panel audience-picker"><label for="audience-view">View as a reviewer</label><select id="audience-view">'+
      list("ClimateCheck colleagues and science advisors",workspace)+
      list("Academic colleagues",roomOptions.filter(d=>d.kind==="manuscript").map(d=>["room:"+d.id,d.title]))+
      list("ClimateCheck shared discussions",roomOptions.filter(d=>d.kind!=="manuscript").map(d=>["room:"+d.id,d.title]))+
      list("Downloadable review forms",docs.filter(d=>d.kind!=="manuscript"&&d.content).map(d=>["offline:"+d.id,d.title]))+
      '</select><button type="button" class="primary" data-open-preview>Open preview</button><p role="status" data-preview-status></p></section>';
  }
  async function offline(frame,doc,dlg){
    const blocks=await new Response(new Blob([un64(doc.content)]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
    const bytes=crypto.getRandomValues(new Uint8Array(32));
    const key=await crypto.subtle.importKey("raw",bytes,"AES-GCM",false,["encrypt"]);
    const env=await crypt(key,{reviewId:crypto.randomUUID(),document:doc.id,title:doc.title,kind:doc.kind,revision:doc.revision,blocks},"review-package");
    const [template,reader,words,questions]=await Promise.all(["reviewer.html","reading-tools.js","review-spelling-en.txt","observatory-questions.js"].map(async name=>{
      const r=await fetch("./"+name);if(!r.ok)throw Error("The offline reader is unavailable.");return r.text();
    }));
    if(!dlg.open)return;
    frame.onload=()=>{const d=frame.contentDocument;if(!d)return;d.getElementById("key").value=b64(bytes);d.getElementById("unlock").click();};
    frame.srcdoc=offlineReviewerPage(template,reader+"\n"+questions,words,env);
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
        if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=="observatory-practice"||!e.ports[0]||!dlg.open)return;
        const rid=e.data.room,d=byRoom.get(rid),port=e.ports[0];ports.add(port);
        if(!d){port.postMessage({error:"This preview edition is unavailable."});return;}
        if(!sessions.has(rid))sessions.set(rid,ObservatoryOwnerCommand({action:"preview.open",room:rid,document:d.id}).catch(err=>{sessions.delete(rid);throw err;}));
        const session=sessions.get(rid);
        session.catch(()=>{}); // The first read reports a connection failure in the reader.
        port.onmessage=async ({data:m})=>{
          if(!m?.id||!["change","read"].includes(m.body?.op))return;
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
      }else if(kind==="room"&&doc&&roomFor(doc)){
        frame.src="./academic-room.html?practice=1"+(doc.kind==="manuscript"?"":"&discussion=climatecheck")+"#room="+roomFor(doc);
      }else if(kind==="offline"&&doc){
        offline(frame,doc,dlg).catch(e=>{dlg.close();document.querySelector("[data-preview-status]").textContent=e.message;});
      }else{dlg.close();document.querySelector("[data-preview-status]").textContent="Refresh your owner workspace to load this edition.";}
    };
  }
  return {panel,bind};
})();
