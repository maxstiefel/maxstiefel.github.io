"use strict";
const DecisionControls = (() => {
  const delegation="I delegate this decision to the project AIW. Compare the viable options against the project’s goals, evidence, and constraints. Choose the most scientifically defensible option, document the evidence and uncertainty, and proceed within existing permissions. If a required fact or approval is missing, identify it and continue the work that can proceed.";
  const SOFT_BREAK=/([^\n])[ \t]*\n(?![ \t]*(?:\n|\d+\.\s|[-*\u2022]\s|(?:What to do|Paper|Decision|Unlocks|If deferred|Choices(?: \(select all that apply\))?|Recommended(?: choice| option)?|Context|Why|Options)\s*:))[ \t]*/g;
  function questionText(q) {
    // ClimateCheck ledgers hard-wrap each question at 88 characters. Rejoin those soft breaks so
    // the page wraps the text; keep a break that starts a list item or a labelled field.
    const raw=q.text.trim().replace(SOFT_BREAK,"$1 ");
    const instructions=raw.search(/(?:^|\s)(?:What to do:|(?:\d+\.\s*)?(?:Decision|Unlocks|If deferred|Choices(?: \(select all that apply\))?):)/im);
    const stem=(instructions>0?raw.slice(0,instructions):raw).replace(/^#+\s*/,"").trim();
    const recommendation=stem.search(/\s+Recommended(?: choice| option)?\s*:/i);
    const decision=recommendation<0?stem:stem.slice(0,recommendation).trim();
    const end=decision.search(/\?(?=\s|$)/);
    const question=end>=0?decision.slice(0,end+1):decision;
    const start=question.match(/^(.*[.!]\s+)((?:who|what|which|when|why|where|how|should|can|may|would|do|does|is|are)\b[\s\S]*\?)$/is);
    const heading=start?start[2]:question;
    const context=[start?.[1],end>=0?decision.slice(end+1):"",recommendation>=0?stem.slice(recommendation):""].map(s=>s?.trim()).filter(Boolean).join(" ");
    return '<h3 class="plain">'+esc(heading)+'</h3>'+
      (context?'<p class="plain">'+esc(context)+'</p>':'')+
      (instructions>0?'<details><summary>Full question and instructions</summary><p class="plain">'+esc(raw)+'</p></details>':'')+
      documents(q);
  }
  // A question can name project documents. The page shows their descriptions only; the laptop
  // reads a text document from the project's own ledger reference and returns its text.
  function documents(q) {
    const docs=(q.documents||[]).filter(d=>Number.isInteger(d.index)&&d.label);
    if(!docs.length)return '';
    return '<div class="question-documents actions">'+docs.map(d=>'<button type="button" data-question-document="'+d.index+'">Show '+esc(d.label)+'</button>').join('')+
      '<span class="meta" role="status"></span></div>';
  }
  function showDocument(label,result) {
    const dlg=document.createElement('dialog');
    dlg.className='question-document-dialog';
    dlg.style.maxWidth='min(880px, 94vw)';
    dlg.innerHTML='<form method="dialog" class="flow"><button class="close" type="button" aria-label="Close">×</button><h2></h2><p></p><pre></pre></form>';
    const dispose=()=>dlg.remove();
    dlg.querySelector('.close').onclick=()=>{dlg.close();dispose();};
    dlg.querySelector('h2').textContent=label;
    dlg.querySelector('p').textContent=result.truncated?'This is the first part of the document. The rest stays on the laptop.':'Read-only copy from the project folder on the laptop.';
    const text=dlg.querySelector('pre');
    text.style.whiteSpace='pre-wrap';text.style.overflowWrap='anywhere';text.style.maxHeight='65vh';text.style.overflow='auto';
    text.textContent=result.text;
    dlg.addEventListener('close',dispose,{once:true});
    document.body.append(dlg);dlg.showModal();
  }
  document.addEventListener('click', async e=>{
    const trigger=e.target.closest('[data-question-document]');
    if(!trigger||trigger.disabled)return;
    const card=trigger.closest('.question'), status=trigger.parentElement.querySelector('[role=status]');
    const q=records().find(p=>p.group===card?.dataset.group&&p.id===card?.dataset.project)?.questions?.find(x=>x.id===card.dataset.ref);
    const doc=q?.documents?.find(d=>String(d.index)===trigger.dataset.questionDocument);
    if(!doc)return;
    trigger.disabled=true;status.textContent='Opening the document…';
    try{
      const result=await window.ObservatoryOwnerCommand({action:'question.document',group:card.dataset.group,project:card.dataset.project,id:q.id,revision:q.revision,index:doc.index});
      if(result.error)throw Error(result.error);
      status.textContent='';
      showDocument(doc.label,result);
    }catch(err){status.textContent=err.message||'The laptop companion could not open this document.';}
    finally{trigger.disabled=false;}
  });
  function answerFields(q, saved = "") {
    const options=q.choices || [];
    const delegated=saved===delegation;
    const selected=q.multipleChoices?saved.split("\n"):[saved];
    const matched=!!saved && selected.every(line=>options.some(o=>o.label===line));
    function optionInput(o,type,name) {
      return '<label class="decision-option"><input type="'+type+'" name="'+name+'" value="'+esc(o.label)+'"'+
        (matched&&selected.includes(o.label)?' checked':'')+'><span>'+esc(o.label)+
        (o.recommended?' <b class="decision-recommended">Recommended</b>':'')+'</span></label>';
    }
    const groups=[...new Set(options.map(o=>o.group).filter(Boolean))];
    const choices=groups.length ? groups.map((group,i)=>
      '<fieldset><legend>'+esc(group)+'</legend>'+options.filter(o=>o.group===group).map(o=>optionInput(o,'radio','decision-item-'+i)).join('')+'</fieldset>').join('') :
      options.map(o=>optionInput(o,q.multipleChoices?'checkbox':'radio','decision-choice')).join('');
    const instruction=!options.length?'How would you like to decide?':groups.length?'Choose an answer for each item':q.multipleChoices?'Select all that apply':'Choose an answer';
    return '<fieldset class="decision-options"><legend>'+instruction+'</legend>'+choices+
      '<label class="decision-option delegate-option"><input data-delegate type="'+(q.multipleChoices?'checkbox':'radio')+'" name="decision-choice" value="'+esc(delegation)+'"'+(delegated?' checked':'')+'><span><strong>Let the AIW decide</strong><small>Compare the evidence, choose the strongest defensible option, and record the reasoning and uncertainty.</small></span></label>'+
      '<label class="decision-option"><input type="'+(q.multipleChoices?'checkbox':'radio')+'" name="decision-choice" data-custom value=""'+(saved&&!matched&&!delegated?' checked':'')+'><span>Custom response</span></label></fieldset>'+
      '<label>Your response<textarea required maxlength="10000" placeholder="Select an option or write your own response. You can add conditions here.">'+esc(saved)+'</textarea></label>';
  }
  function toggles(open) {
    return '<div class="decision-tools"><button type="button" data-decision-toggle="answer" aria-expanded="'+open+'">'+(open?'Hide answers':'Answer question')+'</button>'+
      '<button type="button" data-decision-toggle="explain" aria-expanded="false">Explain this question</button></div>'+
      '<section class="decision-explanation" aria-label="Question explanation" hidden></section>';
  }
  document.addEventListener('change', e=>{
    const radio=e.target;
    if(!radio.matches('.decision-options input'))return;
    const form=radio.form, field=form.querySelector('textarea'), custom=form.querySelector('[data-custom]');
    if (form.dataset.customDraft===undefined && custom.defaultChecked) {
      form.dataset.customDraft=field.defaultValue;
    }
    if(radio.hasAttribute('data-delegate')&&radio.checked){
      for(const input of form.querySelectorAll('.decision-options input'))input.checked=input===radio;
      field.value=delegation;
    }else if(radio===custom){
      for(const input of form.querySelectorAll('.decision-options input:not([data-custom])'))input.checked=false;
      field.value=form.dataset.customDraft||'';
      field.focus();
    } else {
      custom.checked=false;
      form.querySelector('[data-delegate]').checked=false;
      field.value=[...form.querySelectorAll('.decision-options input:checked')].map(o=>o.value).join('\n');
    }
    field.dispatchEvent(new Event('input',{bubbles:true}));
  });
  document.addEventListener('input', e=>{
    if(!e.target.matches('.answer-form textarea'))return;
    const form=e.target.form, custom=form.querySelector('[data-custom]');
    if (!custom) return;
    const options=[...form.querySelectorAll('.decision-options input:not([data-custom])')];
    const selected=options.filter(o=>o.checked).map(o=>o.value).join('\n');
    if (selected && e.target.value===selected)return;
    custom.checked=true;
    options.forEach(o=>o.checked=false);
    form.dataset.customDraft=e.target.value;
  });
  function sectionContents(x) {
    if(!x)return '<p>Looking up the project’s question details…</p>';
    const rows=[['What you’re deciding',x.request],['What this unlocks',x.unlock],['If you decline or wait',x.consequence]];
    return '<dl>'+rows.filter(([,text])=>text).map(([title,text])=>'<div><dt>'+title+'</dt><dd>'+esc(text)+'</dd></div>').join('')+'</dl>';
  }
  async function explain(panel,q,card) {
    const run=String(Number(panel.dataset.run||0)+1);
    panel.dataset.run=run;
    const active=()=>panel.isConnected && !panel.hidden && panel.dataset.run===run;
    panel.innerHTML=sectionContents(q.explanation);
    if(q.explanation?.complete)return;
    const notice=document.createElement('p');
    notice.className='meta';notice.setAttribute('role','status');
    notice.textContent='Checking for saved context…';panel.append(notice);
    try{
      for(let poll=0; poll<12 && active();poll++){
        const result=await window.ObservatoryOwnerCommand({action:'question.explain',group:card.dataset.group,project:card.dataset.project,id:q.id,revision:q.revision});
        if(!active())return;
        if(result.explanation){
          q.explanation=result.explanation;
          panel.innerHTML=sectionContents(q.explanation);panel.append(notice);
        }
        if(result.status!=='pending'){
          if(result.status==='unavailable')throw Error(result.message||'Additional context is currently unavailable.');
          notice.remove();return;
        }
        notice.textContent=result.message||'Preparing a short explanation from the project notes…';
        await new Promise(done=>setTimeout(done,4000));
      }
      if(!active())return;
      notice.textContent='The explanation is still being prepared. ';
    }catch(err){
      if(!active())return;
      notice.textContent=(err.message||'The project service is unavailable.')+' ';
    }
    const retry=document.createElement('button');retry.type='button';retry.textContent='Check again';
    retry.onclick=()=>explain(panel,q,card);notice.append(retry);
  }
  document.addEventListener('click', e=>{
    const trigger=e.target.closest('[data-decision-toggle]');
    if(!trigger)return;
    const card=trigger.closest('.question'), answer=trigger.dataset.decisionToggle==='answer';
    const panel=card.querySelector(answer?'.answer-form':'.decision-explanation');
    panel.hidden=!panel.hidden;
    trigger.setAttribute('aria-expanded',String(!panel.hidden));
    if(answer)trigger.textContent=panel.hidden?'Answer question':'Hide answers';
    if(answer || panel.hidden)return;
    const p=records().find(p=>p.group===card.dataset.group && p.id===card.dataset.project);
    const q=p?.questions.find(q=>q.id===card.dataset.ref);
    if(q)void explain(panel,q,card);
  });
  return {questionText,answerFields,toggles};
})();
