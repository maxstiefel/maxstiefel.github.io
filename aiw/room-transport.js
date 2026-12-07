"use strict";
function ReviewRoomTransport(params) {
  const room=params.get("room"), locator=params.get("locator"), author=params.get("access")==="author";
  const isGateway=s=>/^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com$/.test(s);
  const encoder=new TextEncoder(), decoder=new TextDecoder();
  let gateway=params.get("gateway"),lastResolve=0;
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(room||"") || !/^[A-Za-z0-9_-]{43}$/.test(params.get("key")||"")) throw Error("A valid review invitation is required.");
  const b64=a=>{let s="";for(const c of new Uint8Array(a))s+=String.fromCharCode(c);return btoa(s).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");};
  const raw=s=>Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")),x=>x.charCodeAt(0));
  const ready=crypto.subtle.importKey("raw",raw(params.get("key")),"AES-GCM",false,["encrypt","decrypt"]);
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
  return async function remote(body){
    const key=await ready;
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
  };
}
