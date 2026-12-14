"use strict";
let methodsChapter = "";
let methodsPreviewUrl = "";
function clearMethodsPreview() {
  if (methodsPreviewUrl) URL.revokeObjectURL(methodsPreviewUrl);
  methodsPreviewUrl = "";
}
window.addEventListener("hashchange", clearMethodsPreview);
window.addEventListener("pagehide", clearMethodsPreview);
const methodsFields = {
  geography: "Geography", resolution: "Resolution", scenarios: "Scenarios",
  time_coverage: "Time coverage", key_outputs: "Outputs"
};

function methodsReaderCard(doc, owner) {
  const name = "Open working methods document";
  let open = '<p class="empty">The live review is unavailable in this edition. You can still read the saved chapters below.</p>';
  if (owner && doc) open = '<button type="button" class="primary" data-review-document="methods">'+name+'</button>';
  else if (doc?.discussionUrl) open = '<a class="button primary" href="'+esc(doc.discussionUrl)+'">'+name+'</a>';
  return '<section class="panel flow methods-doc"><h2>Shared document</h2><p>Click a paragraph to suggest an edit, or highlight a passage to comment in the margin. Everyone reviewing this document can see the suggestions and replies.</p><div class="methods-actions">'+open+
    (owner && doc ? '<button type="button" data-returned-review="methods">Review changes</button>' : '')+'</div></section>';
}

function methodsReading(chapter, chapters) {
  if (!chapter) return "";
  const blocks = chapter.blocks.filter(b => b.text !== chapter.name && b.text !== chapter.name + ":");
  if (/table of contents/i.test(chapter.name)) {
    return '<nav aria-label="Document chapters" class="methods-contents">' + chapters
      .filter(c => c !== chapter && c.name !== "Cover")
      .map(c => '<button type="button" data-read-chapter="'+esc(c.name)+'">'+esc(c.name)+'</button>').join("") + '</nav>';
  }
  return blocks.map(b => {
    if (b.type === "table") {
      const table = b.rows.map((row,i) => '<tr>' + row.map(cell => i === 0
        ? '<th scope="col">'+esc(cell)+'</th>' : '<td>'+esc(cell)+'</td>').join("") + '</tr>').join("");
      return '<div class="methods-table" tabindex="0" role="region" aria-label="'+esc(chapter.name)+' methods table"><table>'+table+'</table></div>';
    }
    if (b.type === "heading") return '<h3>'+esc(b.text)+'</h3>';
    return '<p>'+esc(b.text)+'</p>';
  }).join("");
}

function methodsProposals(m) {
  const proposals = m.proposals || [], events = m.events || [];
  const proposalCard = p => {
    const stale = p.revision !== m.revision;
    return '<div class="methods-proposal"><p class="meta">'+esc(p.chapter)+' · '+esc(p.mode === "replace" ? "Replace paragraph" : p.mode === "insert" ? "Add paragraph" : "New chapter")+'</p>'+
      (p.before ? '<details><summary>'+ (p.mode === "replace" ? "Current paragraph at proposal" : "Insert after this paragraph") +'</summary><p>'+esc(p.before)+'</p></details>' : '')+
      '<blockquote>'+esc(p.after)+'</blockquote>'+ (p.status === "pending" ?
        (stale ? '<p class="warnings">The working document changed. Review the current passage before approving.</p>' : '')+
        '<div class="methods-actions"><button type="button" class="primary" data-method-approve="'+esc(p.id)+'" '+(stale ? 'disabled':'')+'>Approve wording</button>'+
        '<button type="button" data-method-edit="'+esc(p.id)+'">Revise proposal</button><button type="button" data-method-decline="'+esc(p.id)+'">Decline</button></div>' : pill(p.status)) + '</div>';
  };
  const eventCard = e => {
    const items = proposals.filter(p => p.event === e.id);
    return '<article class="methods-event"><h3>'+esc(e.product)+'</h3><p class="meta">'+esc([e.basis,e.date].filter(Boolean).join(" · "))+'</p><p>'+esc(e.detail)+'</p>'+
      (Object.keys(e.fields || {}).length ? '<dl>'+Object.entries(e.fields).map(([k,v]) => '<dt>'+esc(methodsFields[k] || k)+'</dt><dd>'+
        (e.previousFields?.[k] ? '<span class="muted">'+esc(e.previousFields[k])+' → </span>':'')+esc(v || "Unspecified")+'</dd>').join("")+'</dl>' : '')+
      (e.deployment ? '<p><strong>'+esc(e.deployment.previousVersion)+' → '+esc(e.deployment.newVersion)+'</strong> · Verified by '+esc(e.deployment.verifiedBy)+'</p>' : '')+items.map(proposalCard).join("")+
      (!items.length ? '<button type="button" data-method-event="'+esc(e.id)+'">Draft wording</button>':'')+'</article>';
  };
  const pending = proposals.filter(p=>!p.event);
  return events.slice().reverse().map(eventCard).join("")+pending.slice().reverse().map(proposalCard).join("") ||
    '<p>No production changes or wording proposals have been recorded since monitoring began.</p>';
}

function methodsPage() {
  const m = data.methods;
  let h = heading("ClimateCheck","Global methods document","Review the methods together and check the formatted edition before sharing it with clients.");
  h += methodsReaderCard(data.reviewDocuments?.find(d=>d.id==="methods"), true);
  if (!m?.chapters?.length) return h+'<p class="empty">The methods document is unavailable in this snapshot.</p>';
  const chapter = m.chapters.find(c => c.name === methodsChapter) || m.chapters.find(c => c.name === "Heat") || m.chapters[0];
  methodsChapter=chapter.name;
  h += '<section class="panel flow methods-doc"><div class="card-top"><h2>Working edition</h2>'+pill(m.revision === m.originalRevision ? "Original wording" : "Revised working document")+'</div>'+
    '<div class="methods-actions"><button class="primary" type="button" data-method-download>Download Word document</button>'+
    (m.previewPdf && m.previewRevision === m.revision ? '<button type="button" data-method-preview aria-expanded="false">Preview document pages</button>' : '')+
    '<button type="button" data-method-refresh>Refresh working edition</button></div>'+
    '<div data-method-pages></div>'+
    (m.previewError ? '<p class="source">'+esc(m.previewError)+'</p>' : '')+
    '<details><summary>Import a revised Word document</summary><p>Choose a Word file based on this edition. Importing saves it as the working document and archives the previous revision.</p>'+
    '<label>Revised .docx <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-method-file></label>'+
    '<button type="button" data-method-import disabled>Approve and import revision</button></details></section>';
  h += '<details class="panel flow methods-doc"><summary>Read saved chapters</summary><div class="card-top"><label>Read chapter <select data-method-chapter>'+
    m.chapters.map(c=>'<option '+(c.name===chapter.name?'selected ':'')+'value="'+esc(c.name)+'">'+esc(c.name)+'</option>').join("")+
    '</select></label></div><article class="methods-reading"><h2>'+esc(chapter.name)+'</h2>'+methodsReading(chapter,m.chapters)+'</article></details>';
  h += '<section class="panel flow methods-doc"><div class="card-top"><h2>Production changes and wording</h2>'+
    '<button type="button" data-method-compose>Propose wording</button></div>'+
    (m.baselineAt ? '<p class="source">Monitoring began '+esc(date(m.baselineAt))+' with '+esc(m.productionBaseline)+' products listed in production.</p>' : '<p class="source">Waiting for the first production tracker observation.</p>')+
    (m.trackerAvailable === false && m.baselineAt ? '<p class="warnings">The production tracker was unavailable at the latest refresh.</p>' : m.trackerAvailable == null && m.baselineAt ? '<p class="source">These tracker records are from the most recent connected dashboard refresh.</p>' : '')+
    '<p>Tracker transitions into production and changes to documented coverage are checked on refresh. A confirmed Studio deployment receipt records a version change even when coverage stays the same. A verified release can also be entered below.</p>'+
    '<details><summary>Record a verified deployment</summary>'+
    (m.releaseProducts?.length ? '<form class="methods-form" data-method-release><label>Product <select required name="productId">'+m.releaseProducts.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' · '+esc(r.id)+'</option>').join("")+
      '</select></label><label>Deployed version or release identifier <input name="releaseId" maxlength="180" required></label><label>Deployment date <input type="date" name="deployedAt" required></label>'+
      '<label>Deployment record or release-note reference <input name="source" maxlength="1200" required></label>'+
      '<label>What changed for customers <textarea name="detail" rows="3" maxlength="4000" required></textarea></label>'+
      '<label>Proposed methods paragraph (optional) <textarea rows="3" name="methodText" maxlength="12000"></textarea></label>'+
      '<label><span><input type="checkbox"  name="verified" required> I checked the record and confirmed that this version reached production.</span></label>'+
      '<button type="submit">Record verified deployment</button></form>' : '<p>A verified product tracker is required to record a deployment.</p>')+'</details>'+
    (m.receiptWarnings||[]).map(w=>'<p class="warnings">'+esc(w)+'</p>').join("")+methodsProposals(m)+'<div data-method-editor></div></section>';
  h += '<section class="panel flow methods-doc"><h2>Revision history</h2>'+
    (m.history.length ? '<ul>'+m.history.slice().reverse().map(x=>'<li>'+esc(x.action)+' · '+esc(time(x.at))+' <code>'+esc(x.after.slice(0,12))+'</code></li>').join("")+'</ul>' : '<p>The working file still matches the original Word package.</p>')+
    '<p class="source">Working revision <code>'+esc(m.revision.slice(0,12))+'</code></p></section>';
  return h;
}

function methodsEditor(m, p = {}, event = {}) {
  const editor = $("[data-method-editor]");
  const name = p.chapter || event.chapter || methodsChapter;
  const isNew = !m.chapters.some(c=>c.name===name);
  const mode = p.mode || (isNew ? "chapter" : "insert");
  editor.innerHTML = '<form class="methods-form"><h3>'+ (p.id ? "Revise proposal" : "Draft methods wording") + '</h3>'+
    (event.id ? '<p class="source">'+esc(event.product)+'</p>' : '')+
    '<label>Change <select name="mode">'+[["insert","Insert after paragraph"],["replace","Replace paragraph"],["chapter","Add hazard chapter"]].map(([key,label])=>'<option value="'+key+'" '+(key===mode?'selected':'')+'>'+label+'</option>').join("")+'</select></label>'+
    '<label data-chapter-existing>Chapter <select name="chapter">'+m.chapters.filter(c=>c.blocks.some(b=>b.editable)).map(c=>'<option value="'+esc(c.name)+'" '+(c.name===name?'selected':'')+'>'+esc(c.name)+'</option>').join("")+'</select></label>'+
    '<label data-chapter-new>New chapter name <input name="newChapter" maxlength="160" value="'+esc(isNew ? name : "")+'"></label>'+
    '<label data-anchor>Passage <select name="anchor"></select></label><p class="methods-anchor" data-before></p>'+
    '<label>Proposed paragraph <textarea rows="6" maxlength="12000" name="after" required></textarea></label>'+
    '<p class="source">'+esc(m.styleNote)+'</p><div class="methods-actions"><button class="primary" type="submit">Save proposal</button><button type="button" data-method-cancel>Cancel</button></div></form>';
  const form=editor.querySelector("form"), f=form.elements;
  f.after.value=p.after||"";
  function fill(target) {
    const chapter=m.chapters.find(c=>c.name===f.chapter.value);
    const anchors=chapter?.blocks.filter(b=>b.editable)||[];
    f.anchor.replaceChildren(...anchors.map(b=>new Option(b.text.slice(0,95),b.id)));
    if(anchors.some(b=>b.id===target)) f.anchor.value=target;
  }
  function preview() {
    const fresh=f.mode.value==="chapter";
    form.querySelector("[data-chapter-new]").hidden=!fresh;
    form.querySelector("[data-chapter-existing]").hidden=fresh;
    form.querySelector("[data-anchor]").hidden=fresh;
    f.newChapter.required=fresh;
    form.querySelector("[data-before]").textContent=fresh ? "" : (m.chapters.find(c=>c.name===f.chapter.value)?.blocks.find(b=>b.id===f.anchor.value)?.text||"");
  }
  fill(p.paragraph);preview();
  f.chapter.onchange=()=>{fill();preview();};f.mode.onchange=preview;f.anchor.onchange=preview;
  form.querySelector("[data-method-cancel]").onclick=()=>editor.replaceChildren();
  form.onsubmit=async e=>{
    e.preventDefault();
    const after=f.after.value.trim();
    if(/[\r\n]/.test(after)){announce("Enter one paragraph. Use the Word document for multi-paragraph revisions.");return;}
    await methodsCommand(form.querySelector('[type=submit]'), {action:"methods.propose",revision:m.revision,proposal:p.id,
      change:p.event||event.id||"",mode:f.mode.value,chapter:f.mode.value==="chapter"?f.newChapter.value:f.chapter.value,
      paragraph:f.anchor.value,after}, "Wording saved for approval.");
  };
  f.after.focus();
}

async function methodsCommand(button, packet, message) {
  if (button.disabled) return;
  button.disabled=true;
  try {
    const response=await window.ReviewerOwner.request({...packet,document:"methods"});
    // The owner might have locked or changed pages while the laptop was responding.
    if (!data || !secret) return;
    if(response.reviewDocument){
      const documents=data.reviewDocuments||[], index=documents.findIndex(d=>d.id===response.reviewDocument.id);
      if(index<0)documents.push(response.reviewDocument);
      else Object.assign(documents[index],response.reviewDocument);
      data.reviewDocuments=documents;
    }
    if(response.methods){data.methods=response.methods;if(location.hash.split("/")[0]==="#methods")route();}
    if(message)announce(message);
    return response;
  } catch (e) { announce(e.message || "The owner service is unavailable."); }
  finally {button.disabled=false;}
}

function wireMethods() {
  const m=data.methods;
  if (!m?.chapters?.length) return;
  const find=(q)=>main.querySelector(q);
  function showChapter(name) {
    methodsChapter=name;route();
    const selector=main.querySelector("[data-method-chapter]");
    if(selector){selector.closest("details").open=true;selector.focus();}
  }
  find("[data-method-chapter]").onchange=e=>showChapter(e.target.value);
  main.querySelectorAll("[data-read-chapter]").forEach(b=>b.onclick=()=>showChapter(b.dataset.readChapter));
  clearMethodsPreview();
  const previewButton=find("[data-method-preview]");
  if (previewButton) previewButton.onclick=()=>{
    const container=find("[data-method-pages]");
    if(container.childElementCount){
      container.replaceChildren();clearMethodsPreview();previewButton.setAttribute("aria-expanded","false");return;
    }
    methodsPreviewUrl=URL.createObjectURL(new Blob([un64(m.previewPdf)],{type:"application/pdf"}));
    const frame=document.createElement("iframe");frame.title="Working methods document, full page layout";
    frame.style.cssText="width:100%;height:min(80vh,920px);border:1px solid #c8d2d7";frame.src=methodsPreviewUrl;
    const link=document.createElement("a");link.href=methodsPreviewUrl;link.download="ClimateCheck Methods.pdf";
    link.textContent="Download these PDF pages";container.replaceChildren(link,frame);previewButton.setAttribute("aria-expanded","true");
  };
  find("[data-method-refresh]").onclick=e=>methodsCommand(e.currentTarget,{action:"methods.state"},"Working edition refreshed.");
  find("[data-method-download]").onclick=async e=>{
    const r=await methodsCommand(e.currentTarget,{action:"methods.download"});
    if(!r)return;
    const url=URL.createObjectURL(new Blob([un64(r.contentB64)],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}));
    const a=document.createElement("a");a.href=url;a.download=r.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);
  };
  const input=find("[data-method-file]"), importButton=find("[data-method-import]");
  input.onchange=()=>{importButton.disabled=!input.files[0];};
  importButton.onclick=async()=>{
    const f=input.files[0];if(!f)return;
    if(!/\.docx$/i.test(f.name)||f.size>8*1024*1024){announce("Choose a .docx file up to 8 MiB.");return;}
    try {
      const raw=new Uint8Array(await f.arrayBuffer());
      let binary="";for(let i=0;i<raw.length;i+=24576)binary+=String.fromCharCode(...raw.subarray(i,i+24576));
      await methodsCommand(importButton,{action:"methods.import",revision:m.revision,approve:true,contentB64:btoa(binary)},"Working Word document imported.");
    } catch(e){announce(e.message||"The Word file could not be read.");}
  };
  const release=find("[data-method-release]");
  if(release) release.onsubmit=e=>{
    e.preventDefault();
    const values=Object.fromEntries(new FormData(release));
    return methodsCommand(release.querySelector("[type=submit]"),{...values,verified:release.elements.verified.checked,revision:m.revision,action:"methods.release"},"Deployment recorded for methods review.");
  };
  find("[data-method-compose]").onclick=()=>methodsEditor(m);
  main.querySelectorAll("[data-method-event]").forEach(b=>b.onclick=()=>methodsEditor(m,{},m.events.find(e=>e.id===b.dataset.methodEvent)));
  main.querySelectorAll("[data-method-edit]").forEach(b=>b.onclick=()=>{
    const p=m.proposals.find(p=>p.id===b.dataset.methodEdit);methodsEditor(m,p,m.events.find(e=>e.id===p.event)||{});
  });
  main.querySelectorAll("[data-method-approve],[data-method-decline]").forEach(b=>b.onclick=()=>{
    const approve=Boolean(b.dataset.methodApprove);
    return methodsCommand(b,{action:approve?"methods.approve":"methods.reject",proposal:b.dataset.methodApprove||b.dataset.methodDecline,revision:m.revision,approve},
      approve?"Approved wording applied to the working Word document.":"Wording proposal declined.");
  });
}
