"use strict";
(async () => {
  const frame=document.getElementById("edition"), status=document.getElementById("status");
  const fullscreen=document.getElementById("fullscreen"), close=document.getElementById("close");
  const title=document.getElementById("title");
  const params=new URLSearchParams(location.hash.slice(1));
  const from64=text=>Uint8Array.from(atob(text.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
  const to64=bytes=>{
    let value="";for(const n of new Uint8Array(bytes))value+=String.fromCharCode(n);
    return btoa(value).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  };
  close.onclick=()=>window.close();
  if(document.fullscreenEnabled){
    const label=()=>{fullscreen.textContent=document.fullscreenElement?"Exit full screen":"Enter full screen";};
    fullscreen.hidden=false;document.addEventListener("fullscreenchange",label);
    fullscreen.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{status.textContent="Use your browser’s full screen command."; }};
  }
  try{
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
    const access=await request({op:"open"}),climate=access.scope==="climatecheck";
    close.onclick=()=>{void request({op:"close"}).catch(()=>{});window.close();};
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
          if(!msg?.id||!["read","change","token.request"].includes(msg.body?.op))return;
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
  }catch(err){status.textContent=err.message;}
})();
