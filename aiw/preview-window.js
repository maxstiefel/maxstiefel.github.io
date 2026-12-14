"use strict";
(async () => {
  const frame=document.getElementById("edition"), status=document.getElementById("status");
  const fullscreen=document.getElementById("fullscreen"), close=document.getElementById("close");
  const title=document.getElementById("title");
  let params=new URLSearchParams(location.hash.slice(1));
  const from64=text=>Uint8Array.from(atob(text.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
  const to64=bytes=>{
    let value="";for(const n of new Uint8Array(bytes))value+=String.fromCharCode(n);
    return btoa(value).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  };
  const launch=params.get("launch");
  let closed=false,release;
  close.onclick=async()=>{
    if(closed)return;
    closed=true;
    frame.remove();fullscreen.hidden=true;close.hidden=true;
    history.replaceState(null,"",location.pathname);
    document.title=title.textContent="Preview closed";
    status.textContent="This practice session has ended. You can close this tab.";
    if(release){
      // Give the disposable room time to clear, even in browsers that immediately tear down a closing page.
      await Promise.race([release().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,700))]);
    }
    const native=window.webkit?.messageHandlers?.observatoryPreview;
    if(native){native.postMessage({close:true});return;}
    // Older standalone hosts could follow a direct preview link inside the owner's window.
    try{if("aiw-owner-tab" in sessionStorage){location.replace("./#previews");return;}}catch{}
    window.close();
  };
  if(document.fullscreenEnabled){
    const label=()=>{fullscreen.textContent=document.fullscreenElement?"Exit full screen":"Enter full screen";};
    fullscreen.hidden=false;document.addEventListener("fullscreenchange",label);
    fullscreen.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{status.textContent="Use your browser’s full screen command."; }};
  }
  try{
    if(!params.has("grant") && /^[0-9a-f-]{36}$/.test(launch||"") && window.BroadcastChannel){
      const channel = new BroadcastChannel("observatory-preview-"+launch);
      try {
        const fragment = await new Promise((resolve,reject)=>{
          const timer = setTimeout(()=>reject(Error("The owner window did not respond. Open a new preview from the Observatory.")),60000);
          channel.onmessage = ({data})=>{
            if(typeof data?.fragment!=="string" && typeof data?.error!=="string")return;
            clearTimeout(timer);
            if(data.error)reject(Error(data.error));else resolve(data.fragment);
          };
          channel.postMessage("ready");
        });
        if(closed)return;
        params = new URLSearchParams(fragment);
        if(params.get("launch")!==launch)throw Error("The preview request did not match this window.");
        // Keep reload scoped to this practice window. The grant remains in the URL fragment.
        history.replaceState(null,"",location.pathname+"#"+params);
        channel.postMessage("opened");
      }finally{channel.close();}
    }else if(params.has("grant") && /^[0-9a-f-]{36}$/.test(launch||"") && window.BroadcastChannel){
      // A previously loaded owner page may already have included the grant in its first navigation.
      const channel = new BroadcastChannel("observatory-preview-"+launch);
      channel.postMessage("opened");channel.close();
    }
    const grant=JSON.parse(params.get("grant")),raw=params.get("key");
    if(!grant||!/^[A-Za-z0-9_-]{43}$/.test(raw||""))throw Error("Open a preview from the owner workspace.");
    const key=await crypto.subtle.importKey("raw",from64(raw),"AES-GCM",false,["encrypt","decrypt"]);
    const gateway=ReviewGateway(params), enc=new TextEncoder(), dec=new TextDecoder();
    async function request(body){
      const nonce=crypto.randomUUID(),iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode("aiw:practice-command:v1")},key,
        enc.encode(JSON.stringify({...body,nonce,issued:Math.floor(Date.now()/1000)})));
      const payload=JSON.stringify({grant,command:{v:1,iv:to64(iv),data:to64(data)}});
      async function send(origin){
        const reply=await fetch(origin+"/v1/practice",{method:"POST",headers:{"Content-Type":"application/json"},body:payload,credentials:"omit",keepalive:body.op==="close",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(20000)});
        if(!reply.ok)throw Error("The preview service is unavailable. Reload this window to reconnect.");
        const result=await reply.json();
        const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:from64(result.iv),additionalData:enc.encode("aiw:practice-result:v1")},key,from64(result.data));
        const decoded=JSON.parse(dec.decode(bytes));
        if(decoded.nonce!==nonce)throw Error("The reply could not be matched to this preview.");
        return decoded.result;
      }
      const result=location.protocol==="http:"&&location.hostname==="127.0.0.1"?await send(location.origin):await gateway(send);
      if(result.error)throw Error(result.error);
      return result;
    }
    if(closed)return;
    release=()=>request({op:"close"});
    const access=await request({op:"open"}),climate=access.scope==="climatecheck";
    if(closed)return;
    window.addEventListener("message",event=>{
      const port=event.ports[0];
      if(event.origin!==location.origin||event.source!==frame.contentWindow||!port)return;
      if(event.data?.type==="observatory-practice-question"&&climate){
        const packet=event.data.packet;
        request({op:"question",question:packet?.question,passages:packet?.passages})
          .then(result=>port.postMessage({result}),err=>port.postMessage({error:err.message})).finally(()=>port.close());
      }else if(event.data?.type==="observatory-practice"){
        const room=event.data.room;
        if(typeof room!=="string"||(!climate&&room!==access.room)){port.close();return;}
        port.onmessage=async({data:msg})=>{
          const pdf=climate && ["pdf.layout","pdf.download"].includes(msg.body?.op);
          if(!msg?.id||(!pdf&&!["read","change","token.request"].includes(msg.body?.op)))return;
          try{port.postMessage({id:msg.id,data:await request({op:"room",room,body:msg.body})});}
          catch(err){port.postMessage({id:msg.id,error:err.message});}
        };
      }
    });
    title.textContent=climate?"ClimateCheck reviewer preview":"Academic reviewer preview";
    document.title=access.title?access.title+" · Practice":title.textContent;frame.title=access.title||title.textContent;
    frame.src=climate?"./?access=climatecheck&practice=1#"+new URLSearchParams({key:access.key,view:"climatecheck"}):
      "./academic-room.html?practice=1#"+new URLSearchParams({room:access.room});
    frame.hidden=false;status.textContent="";
  }catch(err){if(!closed)status.textContent=err.message;}
})();
