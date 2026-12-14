"use strict";
const DownloadHandoff = (() => {
  function panel(q) {
    if (!q.downloadRequest) return '';
    return '<details class="download-handoff"><summary>Give the project a download location</summary>'+
      '<form class="download-form flow"><label>Where did you save it on the laptop or Studio SSD?'+
      '<textarea required rows="2" maxlength="10000" placeholder="~/Downloads/paper.pdf"></textarea></label>'+
      '<p class="meta">Paste a file or folder path, or one file per line. The project checks the download and files it. '+
      'Typing a file path as your answer also starts a handoff. An unchanged original in Downloads is removed only after its final copy is verified.</p>'+
      '<button type="submit" class="primary">Hand off download</button><p role="status"></p></form></details>';
  }
  function history() {
    return '<details class="panel" data-download-history><summary>Download handoffs</summary>'+
      '<div class="flow"><button type="button" data-refresh-downloads>Refresh handoffs</button>'+
      '<div data-download-rows role="status"></div></div></details>';
  }
  const ordinary=/^(?:(?:the )?(?:download |file )?location is\s*:?\s*|(?:i )?(?:downloaded|saved) (?:it |the file )?(?:at|to|in)\s+|(?:the )?file is (?:at|in)\s+)?(["']?(?:~\/|\/Users\/|\/Volumes\/PROJECT_DATA\/|file:\/\/).+)$/i;
  const savedHere=/^(?:(?:I )?(?:saved|downloaded) (?:it|the file) here|it['’]?s here)\s*:?\s*['"‘“]((?:~\/|\/Users\/|\/Volumes\/PROJECT_DATA\/|file:\/\/).+?)['"’”]\s*(?:[,.]?\s*(?:please )?move it(?: if you want)?)?\.?$/i;
  function locationFromReply(text) {
    const lines=text.trim().split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
    if (!lines.length) return '';
    const values=lines.map(line=>savedHere.exec(line)?.[1]||ordinary.exec(line)?.[1]||'');
    return values.every(Boolean)?values.join('\n'):'';
  }
  function asyncSend(form,card,location) {
    const q=records().find(x=>x.group===card.dataset.group&&x.id===card.dataset.project)?.questions?.find(x=>x.id===card.dataset.ref);
    if(!q || !q.downloadRequest)return;
    const status=form.querySelector('[role=status]'), button=form.querySelector('button[type=submit]');
    if(button.disabled)return;
    button.disabled=true;
    status.textContent='Sending your download location…';
    window.ObservatoryOwnerCommand({action:'download.submit',group:card.dataset.group,project:card.dataset.project,
      id:q.id,revision:q.revision,location}).then(result=>{
      status.textContent=result.handoff.detail+' See Download handoffs in the decision inbox.';
      if(form.matches('.download-form'))form.querySelector('textarea').value='';
      const list=document.querySelector('[data-download-history][open]');if(list)load(list);
    }).catch(error=>{status.textContent=error.message||'The laptop companion could not receive this location. You can retry.';})
      .finally(()=>{button.disabled=false;});
  }
  // Capture a path-only answer before the ordinary reply handler. A narrative answer
  // stays an answer. A handoff keeps the question pending during file verification.
  document.addEventListener('submit',event=>{
    const form=event.target, card=form.closest('.question');
    if(!card || !card.querySelector('.download-handoff') || !form.matches('.answer-form,.download-form'))return;
    const text=form.querySelector('textarea').value;
    const source=form.matches('.download-form')?text:locationFromReply(text);
    if(!source.trim())return;
    event.preventDefault();event.stopImmediatePropagation();
    asyncSend(form,card,source);
  },true);
  async function load(el) {
    const rows=el.querySelector('[data-download-rows]');
    rows.textContent='Loading…';
    try {
      const result=await window.ObservatoryOwnerCommand({action:'download.list'});
      if(!el.isConnected)return;
      rows.replaceChildren();
      for(const row of result.handoffs) {
        const item=document.createElement('p'), link=document.createElement('a');
        link.href=href(row.group,row.project,'questions',row.id);link.textContent=row.id;
        item.append(link,' · '+row.detail);rows.append(item);
      }
      if(!result.handoffs.length)rows.textContent='No downloads handed off yet.';
    }catch(error){rows.textContent=error.message||'Handoff history is unavailable.';}
  }
  document.addEventListener('toggle',event=>{
    if(event.target.matches?.('[data-download-history][open]'))load(event.target);
  },true);
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-refresh-downloads]'))load(event.target.closest('[data-download-history]'));
  });
  return {panel,history,locationFromReply};
})();
