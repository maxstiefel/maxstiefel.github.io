"use strict";
const ReadingTools = (() => {
  const ignore = 'a,button,code,pre,textarea,input,select,script,style,svg,math,.katex,[data-source],[contenteditable="true"]';
  const prefix = /\b(?:https?:\/\/|www\.|10\.\d{4,9}\/)/i;
  const addresses = /\b(?:https?:\/\/|www\.|10\.\d{4,9}\/)[^\s<>"`“”‘’]+/gi;
  function trimAddress(raw) {
    let end=raw.replace(/[.,!?;:'…]+$/u,"");
    for (const [open,close] of [["(",")"],["[","]"],["{","}"]]) {
      let extra=end.split(close).length-end.split(open).length;
      while(extra>0&&end.endsWith(close)){end=end.slice(0,-1);extra--;}
    }
    return end;
  }
  // Preserve DOI links, user input, review anchors, and the underlying records.
  const fileHint=/(?:\/(?:Users|Volumes|private\/tmp|home)\/|~\/|[\w.-]+\.(?:md|rmd|qmd|jsonl?|ya?ml|py|parquet|csv|tsv|sqlite|sh|ipynb|toml)\b)/i;
  const privatePath=/(^|[\s(\x60"“'])(?:file:\/\/)?(?:\/(?:Users|Volumes|private\/tmp|home)\/|~\/)[^\s,;\x60"”'()[\]<>]+/gi;
  const projectFile=/(^|[\s(\x60"“'])(?:(?:\.{0,2}\/)?(?:[\w.-]+\/)*[\w.-]+\.(?:md|rmd|qmd|jsonl?|ya?ml|py|parquet|csv|tsv|sqlite|sh|ipynb|toml))(?::\d+(?:[-–]\d+)?)?(?=[\s,;:\x60"”'()[\]<>.]|$)/gi;
  function readable(text){
    return text.replace(privatePath,"$1project workspace").replace(projectFile,"$1project record");
  }
  function linkText(node) {
    const parent=node.parentElement;
    if(!parent)return;
    if(fileHint.test(node.data)&&parent.closest("#main")&&!parent.closest('a,textarea,input,script,style,svg,math,.katex,[data-source],[contenteditable],.comment,.review-comment,.thread')){
      const copy=readable(node.data);
      if(copy!==node.data)node.data=copy;
    }
    if(!prefix.test(node.data)||parent.closest(ignore))return;
    const source=node.data, out=document.createDocumentFragment();
    let pos=0;
    for (const match of source.matchAll(addresses)) {
      const value=trimAddress(match[0]);
      const url=/^www\./i.test(value)?"https://"+value:/^10\./.test(value)?"https://doi.org/"+value:value;
      let parsed;
      try{parsed=new URL(url);}catch{continue;}
      if(!["http:","https:"].includes(parsed.protocol)||!parsed.hostname)continue;
      const link=document.createElement("a");
      link.href=parsed.href;link.textContent=value;link.target="_blank";link.rel="noopener noreferrer";
      out.append(source.slice(pos,match.index),link);pos=match.index+value.length;
    }
    if(pos){out.append(source.slice(pos));node.replaceWith(out);}
  }
  function linkTree(root) {
    if(root.nodeType===Node.TEXT_NODE){linkText(root);return;}
    if(root.nodeType!==Node.ELEMENT_NODE || root.closest(ignore)&&!root.matches("pre,code"))return;
    const nodes=[],w=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
      acceptNode(n) {
        if(n.nodeType===Node.TEXT_NODE)return prefix.test(n.data)||fileHint.test(n.data)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
        return n.matches(ignore)&&!n.matches("pre,code")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP;
      }
    });
    while(w.nextNode())nodes.push(w.currentNode);
    for(const node of nodes)linkText(node);
  }
  linkTree(document.body);
  new MutationObserver(records=>{
    for(const entry of records){
      if(entry.type==="characterData"){linkText(entry.target);continue;}
      for(const node of entry.addedNodes)if(node.isConnected)linkTree(node);
    }
  }).observe(document.body,{childList:true,subtree:true,characterData:true});

  let loading;
  function dictionary() {
    if(!loading)loading=(async()=>{
      const embedded=document.getElementById("review-english-words");
      let text;
      if(embedded)text=JSON.parse(embedded.textContent);
      else {
        const response=await fetch("./review-spelling-en.txt",{referrerPolicy:"no-referrer"});
        if(!response.ok)throw Error();
        text=await response.text();
      }
      const words=new Set(text.split(/\r?\n/).filter(w=>w&&!w.startsWith("#")));
      if(!words.has("research"))throw Error();
      return words;
    })().catch(error=>{loading=null;throw error;});
    return loading;
  }
  function suggestions(word,words) {
    const found=new Set(), alphabet="abcdefghijklmnopqrstuvwxyz";
    function add(s){if(s!==word&&words.has(s)&&found.size<4)found.add(s);}
    for(let i=1;i<word.length;i++)add(word.slice(0,i-1)+word[i]+word[i-1]+word.slice(i+1));
    for(let i=0;i<word.length;i++)add(word.slice(0,i)+word.slice(i+1));
    for(let i=0;i<=word.length&&found.size<4;i++)for(const c of alphabet) {
      add(word.slice(0,i)+c+word.slice(i));
      if(i<word.length)add(word.slice(0,i)+c+word.slice(i+1));
    }
    return [...found];
  }
  function firstUnknown(text,words,ignored) {
    // Mask addresses and identifiers without changing offsets used for corrections.
    const plain=text.replace(/(?:https?:\/\/|www\.|\b10\.\d{4,9}\/|\b[\w.+-]+@)[^\s<>]+/gi,m=>" ".repeat(m.length));
    for(const m of plain.matchAll(/[\p{L}\d_]+(?:['’][\p{L}\d_]+)*/gu)){
      const raw=m[0], word=raw.toLowerCase().replaceAll("’","'");
      if(raw.length<2 || raw.length>45 || !/^[a-z']+$/.test(word) || raw===raw.toUpperCase() || ignored.has(word))continue;
      if(!words.has(word))return {raw,word,index:m.index};
    }
  }
  function spelling(field) {
    field.spellcheck=true;
    const box=document.createElement("div"), status=document.createElement("span");
    box.className="review-spelling";status.setAttribute("role","status");
    const check=document.createElement("button");check.type="button";check.textContent="Check spelling";
    const actions=document.createElement("span");actions.className="spelling-choices";
    box.append(check," ",status,actions);
    const plain=field.tagName==="TEXTAREA";
    function passages(){
      if(plain)return [{text:field.value}];
      const parts=[],walk=document.createTreeWalker(field,NodeFilter.SHOW_TEXT);
      while(walk.nextNode()){
        const node=walk.currentNode;
        if(!node.parentElement.closest('[data-source],[contenteditable="false"],.katex,code'))parts.push({node,text:node.data});
      }
      return parts;
    }
    function select(part,hit){
      field.focus();
      if(plain){field.setSelectionRange(hit.index,hit.index+hit.raw.length);return;}
      const range=document.createRange();range.setStart(part.node,hit.index);range.setEnd(part.node,hit.index+hit.raw.length);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    }
    const ignored=new Set();
    let run=0;
    function clear(){run++;status.textContent="";actions.replaceChildren();check.disabled=false;}
    field.addEventListener("input",clear);
    function choice(label,fn){
      const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;actions.append(" ",b);
    }
    async function inspect(){
      clear();
      const version=run, parts=passages();
      if(!parts.some(p=>p.text.trim())){status.textContent="Enter a response to check.";return;}
      check.disabled=true;status.textContent="Checking spelling…";
      try{
        const words=await dictionary();
        if(version!==run)return;
        let hit,part;
        for(part of parts){hit=firstUnknown(part.text,words,ignored);if(hit)break;}
        function current(){
          return plain?part.text===field.value:field.isContentEditable&&field.contains(part.node)&&part.text===part.node.data;
        }
        if(!hit){status.textContent="Spelling check complete.";return;}
        status.textContent="Possible misspelling: "+hit.raw+".";
        const suggested=suggestions(hit.word,words);
        for(const s of suggested){
          const replacement=/^[A-Z]/.test(hit.raw)?s[0].toUpperCase()+s.slice(1):s;
          choice(replacement,()=>{
            if(!current())return void inspect();
            select(part,hit);
            if(!plain&&document.execCommand("insertText",false,replacement))return void inspect();
            if(plain)field.setRangeText(replacement,hit.index,hit.index+hit.raw.length,"end");
            else part.node.replaceData(hit.index,hit.raw.length,replacement);
            field.dispatchEvent(new Event("input",{bubbles:true}));
            void inspect();
          });
        }
        choice("Select word",()=>{if(current())select(part,hit);else void inspect();});
        choice("Ignore word",()=>{ignored.add(hit.word);void inspect();});
      }catch{if(version===run)status.textContent="The English dictionary could not be opened. Try again.";}
      finally{if(version===run)check.disabled=false;}
    }
    check.onclick=inspect;
    return box;
  }
  return {spelling};
})();
