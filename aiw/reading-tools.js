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
  // Max sees no file names or paths in the Observatory. reviews.py mirrors these rules for review text.
  const known=/^(?:md|rmd|qmd|jsonl?|ya?ml|py|parquet|csv|tsv|sqlite|sh|ipynb|toml|r|rds|rda|rdata|tex|bib|txt|log|pdf|docx?|xlsx?|pptx?|geojson|gpkg|shp|nc|tiff?|png|jpe?g|gif|webp|svg|html?|css|js|mjs|cjs|diff|patch|zip|gz|lock|xml|kml|sql|db|pkl|npy|npz|feather|h5)$/i;
  const fileHint=/(?:\/(?:Users|Volumes|private\/tmp|home)\/|~\/|[\w-]\.[a-z]\w*)/i;
  const privatePath=/(^|[\s(\x60"“'‘[*])(?:file:\/\/)?(?:\/(?:Users|Volumes|private\/tmp|home)\/|~\/)[^\s,;\x60"”'’()[\]<>]+/gi;
  const projectFile=/(^|[\s(\x60"“'‘[*])(?:\.{0,2}\/)?((?:[\w.-]+\/)*)([\w.-]+\.[a-z][a-z0-9]{0,9})(?:::[\w[\]-]+(?:\.[\w[\]-]+)*)*(?::\d+(?:[-–]\d+)?)?(?=[\s,;:\x60"”'’()[\]<>.!?*|}]|$)/gi;
  const host=/^(?:[\w-]+\.)+(?:com|org|net|edu|gov|mil|int|io|ai|dev|app|co|uk|us|ca|de|eu|fr|nl|ch|au|jp|info|me|site|cloud|xyz)$/i;
  const library=/^(?:node|next|nuxt|vue|react|d3|three|chart|pdf|express|ember|backbone|angular|alpine|deno|htmx)\.js$/i;
  // A bare name needs a known extension after a stem of two or more characters, so initials such as J.R. stay.
  // A slash-separated path may end in any extension unless it starts with a web host.
  function isFile(folders,name){
    if(folders)return !host.test(folders.split("/")[0]);
    const parts=name.split("."), at=parts.findIndex((p,i)=>i&&known.test(p));
    return at>0&&parts[at-1].length>=2&&!library.test(name);
  }
  function plainPaths(text){
    return text.replace(privatePath,(match,lead)=>lead+"project workspace"+(match.match(/[.:!?]+$/)?.[0]||""))
      .replace(projectFile,(match,lead,folders,name)=>isFile(folders,name)?lead+"project record":match);
  }
  function readable(text){
    // Web and DOI addresses keep their text so they can still become links.
    let out="",pos=0;
    for(const m of text.matchAll(addresses)){out+=plainPaths(text.slice(pos,m.index))+m[0];pos=m.index+m[0].length;}
    return out+plainPaths(text.slice(pos));
  }
  // A runnable command stays exact: a command word, or an executable path followed by arguments.
  const commandWords=new Set(["bash","brew","caffeinate","cat","cd","chmod","claude","codex","cp","curl","defaults","diskutil",
    "du","echo","env","export","find","gh","git","grep","head","kill","latexmk","launchctl","ln","ls","make","mkdir","mount",
    "mv","node","npm","npx","nohup","open","osascript","pandoc","pip","pip3","pkill","plutil","pmset","ps","pytest","python",
    "python3","quarto","R","rm","rsync","Rscript","scp","security","sed","sh","smbutil","source","ssh","sudo","tail","tailscale",
    "tar","tmux","touch","umount","unzip","uv","wget","xattr","zsh"]);
  function isCommand(text){
    const words=String(text).replace(/^(?:\s*#[^\n]*\n)+/,"").trim().replace(/^[$%]\s+/,"").split(/\s+/);
    while(words.length>1&&/^[A-Za-z_]\w*=\S*$/.test(words[0]))words.shift();
    const [first="",next]=words;
    if(commandWords.has(first)||/^python\d(?:\.\d+)?$/.test(first))return true;
    if(!next||/^(?:and|or|then|to|from|in|on|at|is|are|was|were|with|plus|vs\.?)$/i.test(next))return false;
    return /^(?:~|\.{1,2})?\/\S/.test(first)||first.includes("/")&&next.startsWith("-");
  }
  // Code, pre, kbd, and samp keep their text only for runnable commands; anything else gets the prose labels.
  // Dialogs count only on the Observatory page, which has #main. The review rooms show their documents exactly.
  const codeLike="code,pre,kbd,samp";
  const inScope=el=>el.closest("#main")||el.closest("dialog")&&document.getElementById("main");
  // Review dialogs keep documents, suggested edits, and comments exact, so each decision shows the real text.
  const keepPaths='a,[data-command],textarea,input,script,style,svg,math,.katex,[data-source],[contenteditable],.comment,.review-comment,.thread,.pdf-text-layer,'+
    'del,ins,.annotation-note,.annotation-reply,#review-owner-dialog,#academic-owner-dialog,#manage-feedback-dialog,#private-final-review pre';
  function linkText(node) {
    const parent=node.parentElement;
    if(!parent)return;
    if(fileHint.test(node.data)&&inScope(parent)&&!parent.closest(keepPaths)){
      const code=parent.closest(codeLike);
      if(!code||!isCommand(code.textContent)){
        const copy=readable(node.data);
        if(copy!==node.data)node.data=copy;
      }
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
  // The walker enters code and pre so path hiding reaches them. linkText never adds links there.
  const walkSkip='a,button,textarea,input,select,script,style,svg,math,.katex,[data-source],[contenteditable="true"]';
  function linkTree(root) {
    if(root.nodeType===Node.TEXT_NODE){linkText(root);return;}
    if(root.nodeType!==Node.ELEMENT_NODE || root.closest(walkSkip))return;
    const nodes=[],w=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
      acceptNode(n) {
        if(n.nodeType===Node.TEXT_NODE)return prefix.test(n.data)||fileHint.test(n.data)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
        return n.matches(walkSkip)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP;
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
  return {spelling,readable,isCommand};
})();
