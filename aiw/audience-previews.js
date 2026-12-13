"use strict";
const AudiencePreviews=(()=>{
  function roomFor(doc){
    try{return new URLSearchParams(new URL(doc.authorUrl||doc.discussionUrl).hash.slice(1)).get("room");}catch{return null;}
  }
  function panel(snapshot){
    const docs=snapshot.reviewDocuments||[];
    const list=(label,items)=>'<optgroup label="'+esc(label)+'">'+items.map(([id,title])=>'<option value="'+esc(id)+'">'+esc(title)+'</option>').join("")+'</optgroup>';
    const papers=docs.filter(d=>d.kind==="manuscript"&&roomFor(d));
    return heading("Workspace","Preview views","ClimateCheck colleagues can explore the full model portfolio, product library, and methods. Academic colleagues see one invited paper. Each click opens another reviewer window. Practice comments and edits stay in that window.")+
      '<section class="panel audience-picker"><label for="audience-view">Reviewer access</label><select id="audience-view">'+
      list("ClimateCheck colleagues and science advisors",[["workspace:climatecheck","All ClimateCheck materials"]])+
      list("Academic colleagues · one paper",papers.map(d=>["room:"+d.id,d.title]))+
      '</select><button type="button" class="primary" data-open-preview>Open preview in new window</button><p role="status" data-preview-status></p></section>';
  }
  function bind(snapshot){
    const picker=document.querySelector("#audience-view"), trigger=document.querySelector("[data-open-preview]");
    const docs=snapshot.reviewDocuments||[];
    const status=document.querySelector("[data-preview-status]");
    let currentLaunch = null;
    async function targetFor(selection, launch){
      const [kind,id]=selection.split(":"),doc=docs.find(d=>d.id===id);
      const climate=kind==="workspace"&&id==="climatecheck";
      const room=climate?null:roomFor(doc||{});
      if(!climate&&(!room||doc?.kind!=="manuscript"))throw Error("Refresh the workspace to load this edition.");
      const source=climate?docs.find(d=>d.group==="climatecheck"&&d.discussionUrl):doc;
      const pointer=source?new URLSearchParams(new URL(source.authorUrl||source.discussionUrl).hash.slice(1)):new URLSearchParams();
      const key=b64(crypto.getRandomValues(new Uint8Array(32))),issued=Math.floor(Date.now()/1000);
      const grant=await crypt(secret,{key,issued,scope:climate?"climatecheck":"paper",room,document:doc?.id||null,title:doc?.title?.slice(0,240)||""},"practice-grant");
      const target=new URL("./preview-window.html",location.href);
      target.hash=new URLSearchParams({key,grant:JSON.stringify(grant),launch,gateway:pointer.get("gateway")||"",locator:pointer.get("locator")||""});
      return {href:target.href,launch};
    }
    picker.onchange = () => { currentLaunch = null; status.textContent = ""; };
    trigger.onclick = () => {
      if (!secret) { status.textContent = "Unlock the owner workspace to open a preview."; return; }
      const launch = currentLaunch = crypto.randomUUID(), selection = picker.value;
      const current = () => currentLaunch === launch && trigger.isConnected;
      const describe = message => { if (current()) status.textContent = message; };
      async function directLink(message) {
        if (!current()) return;
        try {
          const alternate = await targetFor(selection, crypto.randomUUID());
          if (!current()) return;
          const link = document.createElement("a");
          link.href = alternate.href; link.target = "_blank"; link.rel = "noopener noreferrer";
          link.textContent = "Open this preview directly";
          status.replaceChildren(message + " ", link, ".");
        } catch (err) { describe(err.message); }
      }
      describe("Opening the reviewer window…");
      const native = window.webkit?.messageHandlers?.observatoryPreview;
      if (native) {
        targetFor(selection, launch).then(async target => {
          // Updated Mac hosts reply once the new native window has been shown.
          const confirmation = native.postMessage({open:target.href});
          if (confirmation && typeof confirmation.then === "function") {
            await confirmation;
            describe("Opened a separate reviewer window.");
          } else { describe("Requested a reviewer window in the app."); }
        }).catch(err => directLink(err.message || "The app could not open a window."));
        return;
      }
      if (!window.BroadcastChannel) { void directLink("This browser requires a direct link."); return; }

      // Open an isolated window in the click itself. Encrypt its short-lived grant afterward,
      // so an idle owner session or a busy machine cannot consume the browser's user gesture.
      const shell = new URL("./preview-window.html", location.href);
      shell.hash = new URLSearchParams({launch});
      const channel = new BroadcastChannel("observatory-preview-" + launch);
      let grant, fallbackTimer, expiryTimer, finished = false;
      function finish() {
        finished = true; clearTimeout(fallbackTimer); clearTimeout(expiryTimer); channel.close();
      }
      channel.onmessage = async event => {
        if (finished) return;
        if (event.data === "opened") { finish(); describe("Opened a separate reviewer window."); if (current()) currentLaunch = null; return; }
        if (event.data !== "ready") return;
        try {
          grant ||= targetFor(selection, launch);
          const target = await grant;
          if (!finished) channel.postMessage({fragment:new URL(target.href).hash.slice(1)});
        } catch (err) { if (!finished) { channel.postMessage({error:err.message}); finish(); describe(err.message); } }
      };
      const {availWidth:width,availHeight:height,availLeft:left=0,availTop:top=0} = screen;
      try {
        window.open(shell.href, "_blank", "popup=yes,noopener,noreferrer,width="+width+",height="+height+",left="+left+",top="+top);
        fallbackTimer = setTimeout(() => {
          if (!finished) void directLink("If your browser blocked the window, allow pop-ups for this site.");
        }, 5000);
        expiryTimer = setTimeout(finish, 60000);
      } catch {
        finish(); void directLink("Your browser could not open a window.");
      }
    };
  }
  return {panel,bind};
})();
