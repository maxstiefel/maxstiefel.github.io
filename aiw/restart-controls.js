/* Owner-only control for draining the two research workflows. */
window.RestartControls = (() => {
  function element(tag, text, className) {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  }
  function mount(root, command) {
    if (!root) return;
    const title = element("h1", "Restart readiness");
    const guidance = element("p", "Stop new AIW work and let active jobs finish. Check each machine here before restarting it from the Apple menu. After signing back in, use Resume to allow new work.");
    const note = element("p", "The Studio hosts PROJECT_DATA for both AIWs. For a Studio-only restart, stop ClimateCheck and hold new laptop work that uses the shared drive. Save work in other applications separately.", "meta");
    const message = element("p"); message.setAttribute("role","status");
    const cards = element("div",undefined,"project-grid"), actions = element("div",undefined,"actions");
    const refresh = element("button","Check now");
    const bothStop = element("button","Stop both AIWs gracefully"), bothResume = element("button","Resume both AIWs");
    actions.append(bothStop,bothResume,refresh);
    root.replaceChildren(title,guidance,note,actions,message,cards);
    let data, busy = false, timer, expiry;
    const now = () => Date.now()/1000;
    function render() {
      const fresh = data && now()-data.checkedAt < 30;
      const names = {laptop:["Laptop","Academic AIW"],studio:["Mac Studio","ClimateCheck AIW"]};
      refresh.disabled = busy;
      bothStop.disabled = busy || !fresh || Object.values(data.machines).every(m=>m.requested==="stop");
      bothResume.disabled = busy || !fresh || !Object.values(data.machines).some(m=>m.requested==="stop");
      cards.replaceChildren();
      if (!data) return;
      for (const [key,[name,portfolio]] of Object.entries(names)) {
        const reading = data.machines[key], card = element("section",undefined,"panel");
        const status = busy ? "Checking…" : !fresh ? "Reading expired" : reading.error ? "Unconfirmed" : reading.ready ? "AIW ready for restart" :
          reading.pending ? "Waiting for confirmation" : reading.stopped ? "Waiting to restart" : reading.requested==="stop" ? "Stop incomplete" : "Work enabled";
        card.append(element("p",portfolio,"eyebrow"),element("h2",name),element("strong",status));
        if (fresh && !busy) {
          if (reading.ready) card.append(element("p","New AIW work is held, and the latest check found no active AIW work or file writes on PROJECT_DATA."));
          else {
            const reasons=element("ul");
            for(const text of reading.blockers) reasons.append(element("li",text));
            card.append(reasons);
          }
          if (reading.heldOutside) card.append(element("p","Previously requested holds remain under their original controls.","meta"));
          if (reading.savedDeliveries) card.append(element("p",reading.savedDeliveries+" saved deliveries will retry when the companion is available.","meta"));
        }
        const group=element("div",undefined,"actions");
        const stop=element("button","Stop "+portfolio+" gracefully"),resume=element("button","Resume "+portfolio);
        stop.disabled=busy||!fresh||reading.requested==="stop"&&(reading.stopped||reading.pending);
        resume.disabled=busy||!fresh||reading.requested!=="stop";
        stop.onclick=()=>send("stop",[key]);resume.onclick=()=>send("resume",[key]);group.append(stop,resume);card.append(group);
        if (key==="studio") {
          const share=element("button",data.shareHeld?"Release shared-drive hold":"Hold shared-drive work for a Studio restart");
          share.disabled=busy||!fresh;
          share.onclick=()=>send("share",[],!data.shareHeld);
          card.append(share,element("p",data.shareHeld
            ?"New SSD-dependent academic work is held. Local work can continue. Resuming ClimateCheck releases this hold."
            :"The drive hold lets active shared-drive jobs finish. The academic AIW stays enabled.","meta"));
        }
        cards.append(card);
      }
      if (!busy) message.textContent = !fresh ? "Refresh to verify restart readiness." :
        (data.bothReady ? "Both AIWs are ready for restart. " : "") +
        "Checked "+new Date(data.checkedAt*1000).toLocaleTimeString()+".";
    }
    async function send(action="status",targets=[],hold) {
      if (busy || !root.isConnected) return;
      clearTimeout(timer);clearTimeout(expiry);
      busy=true;render();message.textContent=action==="status"?"Checking the laptop and Studio…":"Recording your request and checking both machines…";
      let error;
      try { data=await command({action:"restart."+action,targets,hold,revision:data?.revision}); }
      catch(e){error=e.message || "Could not reach the owner companion.";data=null;}
      finally {
        busy=false;
        if(root.isConnected){
          render(); if(error) message.textContent=error;
          expiry=setTimeout(()=>{if(root.isConnected && !busy)render();},30000);
          const draining=data && (data.shareHeld || Object.values(data.machines).some(m=>m.stopped||m.pending));
          timer=setTimeout(()=>{if(!root.isConnected){document.removeEventListener("visibilitychange",visible);return;}if(!document.hidden)send();else render();},draining?10000:23000);
        }
      }
    }
    function visible() {
      if (!root.isConnected) {document.removeEventListener("visibilitychange",visible);return;}
      if (!document.hidden) {render();send();}
    }
    document.addEventListener("visibilitychange",visible);
    bothStop.onclick=()=>send("stop",["laptop","studio"]);bothResume.onclick=()=>send("resume",["laptop","studio"]);refresh.onclick=()=>send();
    send();
  }
  return {mount};
})();
