"use strict";
const DecisionControls = (() => {
  function questionText(q) {
    const marker=q.text.search(/^\s*(?:\d+\.\s*)?(?:Decision|Unlocks|If deferred|Choices(?: \(select all that apply\))?):/im);
    const stem=marker>0 ? q.text.slice(0,marker).replace(/\s*What to do:\s*$/i,'').trim() : '';
    const heading='<h3 class="plain">'+esc(stem || q.text)+'</h3>';
    return stem ? heading+'<details><summary>Original question and instructions</summary><p class="plain">'+esc(q.text)+'</p></details>' : heading;
  }
  function answerFields(q, saved) {
    const options=q.choices || [];
    if (!options.length) return '<label>Your answer<textarea required maxlength="10000" placeholder="Write your decision and any conditions.">'+esc(saved)+'</textarea></label>';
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
    const instruction=groups.length?'Choose an answer for each item':q.multipleChoices?'Select all that apply':'Choose an answer';
    return '<fieldset class="decision-options"><legend>'+instruction+'</legend>'+choices+
      '<label class="decision-option"><input type="'+(q.multipleChoices?'checkbox':'radio')+'" name="decision-choice" data-custom value=""'+(saved&&!matched?' checked':'')+'><span>Custom response</span></label></fieldset>'+
      '<label>Your response<textarea required maxlength="10000" placeholder="Select an option or write your own response. You can add conditions here.">'+esc(saved)+'</textarea></label>';
  }
  function toggles(open) {
    return '<div class="decision-tools"><button type="button" data-decision-toggle="answer" aria-expanded="'+open+'">Answer question</button>'+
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
    if(radio===custom){
      for(const input of form.querySelectorAll('.decision-options input:not([data-custom])'))input.checked=false;
      field.value=form.dataset.customDraft||'';
      field.focus();
    } else {
      custom.checked=false;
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
    return '<dl>'+rows.filter(([,text])=>text).map(([title,text])=>'<div><dt>'+title+'</dt><dd>'+esc(text)+'</dd></div>').join('')+'</dl>'+
      (x.source?'<p class="meta">'+esc(x.source)+'</p>':'');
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
    if(answer || panel.hidden)return;
    const p=records().find(p=>p.group===card.dataset.group && p.id===card.dataset.project);
    const q=p?.questions.find(q=>q.id===card.dataset.ref);
    if(q)void explain(panel,q,card);
  });
  return {questionText,answerFields,toggles};
})();
