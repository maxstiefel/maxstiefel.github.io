"use strict";
const ProjectMessages = (() => {
  function panel(p) {
    return '<section class="panel project-messages"><h2>Message '+esc(p.name)+'</h2>'+
      '<p>Send a direction, question, or priority to this project. The AIW can use it on a future turn.</p>'+
      '<form id="project-message-form"><label for="project-message-text">Your message</label>'+
      '<textarea id="project-message-text" rows="4" maxlength="10000" required></textarea>'+
      '<button type="submit" class="primary">Send to project</button></form>'+
      '<p class="project-message-status" role="status"></p><h3>Sent messages</h3>'+
      '<button type="button" class="project-message-refresh">Refresh messages</button>'+
      '<div class="project-message-history"></div></section>';
  }
  function bind(p) {
    const form=document.getElementById("project-message-form");
    if(!form)return;
    const section=form.closest("section"), field=form.querySelector("textarea"), submit=form.querySelector("button");
    const notice=section.querySelector("[role=status]"), history=section.querySelector(".project-message-history");
    const refresh=section.querySelector(".project-message-refresh");
    const send=(action, args={})=>window.ObservatoryOwnerCommand({action:"project.message."+action,group:p.group,project:p.id,...args});
    let last=null, generation=0;
    const slot="aiw-message-retry:"+p.group+"/"+p.id;
    async function refreshHistory() {
      const version=++generation;
      refresh.disabled=true;
      try{
        const result=await send("list");
        if(version!==generation||!section.isConnected)return;
        if(result.error)throw Error(result.error);
        history.replaceChildren();
        if(!result.messages.length){history.textContent="No messages sent to this project yet.";return;}
        for(const message of result.messages) {
          const item=document.createElement("article"), meta=document.createElement("small"), text=document.createElement("p");
          const state=message.status==="delivered"?"Delivered to project inbox":"Queued for delivery";
          meta.textContent=state+" · "+new Date(message.createdAt).toLocaleString();
          text.textContent=message.message;
          item.append(meta,text);history.append(item);
        }
      }catch(e){if(version===generation)history.textContent=e.message||"Message history is unavailable.";}
      finally{if(version===generation)refresh.disabled=false;}
    }
    refresh.onclick=refreshHistory;
    form.onsubmit=async e=>{
      e.preventDefault();
      const message=field.value.trim();
      if(!message||submit.disabled)return;
      submit.disabled=true;field.readOnly=true;notice.textContent="Sending message…";
      try{
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(message))),
                                  n=>n.toString(16).padStart(2,"0")).join("");
        if(!last){try{last=JSON.parse(sessionStorage.getItem(slot));}catch{}}
        if(last?.hash!==hash){last={hash,ticket:crypto.randomUUID()};try{sessionStorage.setItem(slot,JSON.stringify(last));}catch{}}
        const result=await send("send",{message,ticket:last.ticket});
        if(result.error)throw Error(result.error);
        notice.textContent=result.message.status==="delivered"?"Delivered to the "+p.name+" project inbox.":"Saved. The Observatory will retry delivery to "+p.name+".";
        last=null;try{sessionStorage.removeItem(slot);}catch{}
        field.value="";await refreshHistory();
      }catch(err){notice.textContent=(err.message||"Delivery could not be confirmed.")+" You can retry the same message.";}
      finally{submit.disabled=false;field.readOnly=false;}
    };
    void refreshHistory();
  }
  return {panel,bind};
})();
