"use strict";
window.DeliveryBoard=(()=>{
  const personal=['Reminder only','Delivered','Archived'];
  const states=['Planned','In progress','Needs input','For review','Provisional',...personal];
  const stages=['Watch','Evaluate','Pilot','In use','Set aside'];
  const types=['Project','Subproject','Product','Paper','Task','Subproduct'];
  const kinds=['Dataset','Model','Code','Paper','Method','Other'];
  const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Denver'}).format(new Date());
  const date=s=>s?new Date(s.slice(0,10)+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'No deadline';
  const open=r=>!['Delivered','Archived'].includes(r.status);
  const remaining=r=>Math.round((Date.parse(r.due)-Date.parse(day()))/86400000);
  function when(r){
    const d=remaining(r);
    return !open(r)?r.status:!r.due?'Unscheduled':d<0?Math.abs(d)+'d overdue':d===0?'Due today':d===1?'Due tomorrow':d+' days left';
  }
  const ordered=rows=>Object.values(rows||{}).filter(open).sort((a,b)=>(a.due||'z').localeCompare(b.due||'z'));
  const changes=b=>Object.values(b?.sources||{}).filter(r=>{const m=b.checks?.[r.id];return m?.changed&&r.seen!==m.digest;});
  function summary(b){
    const rows=ordered(b?.items).filter(r=>!['Reminder only','Provisional'].includes(r.status)), first=rows.find(r=>r.due), count=changes(b).length;
    if(!first&&!count)return '';
    const due=first?rows.filter(r=>r.due===first.due):[];
    return '<div class="delivery-note">'+(first?'<a href="#deliveries"><span>Next deadline · '+date(first.due)+'</span><strong>'+esc(first.title)+(due.length>1?' and '+(due.length-1)+' more':'')+'</strong><span>'+when(first)+' →</span></a>':'')+
      (count?'<a href="#watchlist"><span>Product watchlist</span><strong>'+count+(count===1?' changed page':' changed pages')+' to review</strong><span>Inspect →</span></a>':'')+'</div>';
  }
  // Steps of a provisional review cycle are drafts under one deliverable, so the menu count leaves them out.
  function badge(b){const el=document.getElementById('delivery-count');if(el)el.textContent=ordered(b?.items).filter(r=>!(r.status==='Provisional'&&r.parent)).length||'';}
  const link=(u,title='Open reference')=>/^https:\/\/[^\s]+$/.test(u||'')?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(title)+' ↗</a>':'';
  const pill=t=>'<span class="db-pill">'+esc(t)+'</span>';
  const options=(a,value)=>a.map(o=>{const [v,t]=Array.isArray(o)?o:[o,o];return '<option value="'+esc(v)+'"'+(value===v?' selected':'')+'>'+esc(t)+'</option>';}).join('');
  function discover(book,projects){
    const found=new Map();
    for(const [id,row] of Object.entries(book)){
      if(row.group!=='climatecheck')continue;
      const refs=projects.find(p=>p.id===id)?.foundations||[];
      const groups=[...(row.inventory||[]),...(row.materials||[]),...refs.map(a=>({...a,reference:a.url})),
        ...(row.papers||[]).map(p=>({...p,kind:'Paper',reference:'https://doi.org/'+p.doi}))];
      for(const ref of groups){
        if(!ref.title)continue;
        const u=/^https:\/\/[^\s]+$/i.test(ref.reference||'')?ref.reference:'';
        const key=(u||ref.id||ref.title).toLowerCase().replace(/\/$/,'');
        const type=/dataset|archive|data layer/i.test(ref.kind)?'Dataset':/code|software|github/i.test(ref.kind+' '+u)?'Code':/model/i.test(ref.kind)?'Model':/paper|article/i.test(ref.kind)||/doi\.org/.test(u)?'Paper':/method/i.test(ref.kind)?'Method':'Other';
        if(!found.has(key))found.set(key,{title:ref.title,link:u,kind:type,models:[],status:'Watch',notes:ref.role||'',origin:ref.origin||ref.index||'Model guide'});
        // Peer models share leads for reading. Tag the model that recorded the lead, or else the model listing it.
        const named=/^climatecheck\/([a-z0-9][a-z0-9_-]*)$/.exec(ref.origin||'')?.[1];
        found.get(key).models.push(named&&Object.hasOwn(book,named)&&book[named].group==='climatecheck'?named:id);
      }
    }
    return Array.from(found.values()).map(r=>({...r,models:[...new Set(r.models)]})).sort((a,b)=>kinds.indexOf(a.kind)-kinds.indexOf(b.kind)||a.title.localeCompare(b.title));
  }
  function mount(root,data,route,id,send){
    const source=route==='watchlist',group=source?'sources':'items',book=data.readingInbox||{},projects=data.projects||[];
    const names=Object.fromEntries(Object.entries(book).map(([k,v])=>[k,v.name]));
    const models=Object.keys(book).filter(s=>book[s].group==='climatecheck');
    const label=k=>names[k]||k||'Standalone';
    // ClimateCheck models first, then papers, each alphabetical by displayed name.
    const subjects=Object.keys(book).sort((a,b)=>(book[a].group!=='climatecheck')-(book[b].group!=='climatecheck')||label(a).localeCompare(label(b)));
    const board=()=>data.deliveryBoard||{}, rows=()=>board()[group]||{};
    const leads=source?discover(book,projects):[];
    let mode='current',subject=names[id]?id:'',query='',kind='',limit=24;
    root.innerHTML=heading('Workspace',source?'Product watchlist':'Deliverables',source?
        'Follow new datasets, research, models, and code. Compare coverage, rights, and validation before adopting a source.':
        'Plan work by model, paper, or standalone project. Each deliverable can have its own deadline and supporting work.')+
      '<div class="db-top"><div class="db-tabs" role="group" aria-label="View"></div><button class="primary" data-add>'+(source?'Add resource':'New deliverable')+'</button></div>'+
      '<div data-metrics class="db-metrics"></div><div class="db-filter"><label>Search<input type="search" placeholder="'+(source?'CMIP7, water levels, fire…':'Deliverable or project…')+'"></label><label>Project<select data-subject>'+
      options([['','All projects'],...(source?models:subjects).map(k=>[k,label(k)]),...(source?[]:[['-','Standalone']])],subject)+'</select></label><label>'+(source?'Resource':'Status')+'<select data-kind>'+
      options([['','All'],...(source?kinds:states)],'')+'</select></label></div><p data-msg role="status"></p><div data-list></div><p class="meta">'+
      (source?'The three pinned public pages are checked daily for text changes. A change prompts review. It does not establish a data release. Discovery also draws on project inventories, shared research, and reading queues.':
      'Dates use Denver time. Editing a personal target leaves the Studio deadline unchanged. Choose Reminder only to keep an item in Deliverables and out of the project’s work queue. Provisional deadlines wait for your review and stay out of the AIW. Switch a deliverable to Planned to send it, with its provisional steps, to its project; Archived drops them together.')+'</p>';
    const find=q=>root.querySelector(q), msg=find('[data-msg]'), list=find('[data-list]');
    const tabs=source?[['current','Following'],['discover','Discover'],['changes','Changed']]:[['current','Open'],['soon','Within 30 days'],['done','Delivered & archived']];
    const controls=find('.db-tabs');
    controls.innerHTML=tabs.map(([v,t])=>'<button data-view="'+v+'">'+esc(t)+'</button>').join('');
    function draw(){
      const b=board(),all=Object.values(rows()), tasks=ordered(b.items);
      const stats=source?[[all.length,'Following'],[leads.filter(l=>l.kind==='Dataset').length,'Dataset leads'],[changes(b).length,'Changed pages']]:
        [[tasks.length,'Open'],[tasks.filter(r=>remaining(r)>=0&&remaining(r)<=7).length,'Due in 7 days'],[tasks.filter(r=>remaining(r)<0).length,'Overdue']];
      find('[data-metrics]').innerHTML=stats.map(([n,t])=>'<div><b>'+n+'</b><span>'+t+'</span></div>').join('');
      controls.querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.view===mode)));
      const candidates=mode==='discover'?leads:mode==='changes'?changes(b):all;
      const filtered=candidates.filter(r=>{
        if(!source){
          if((mode==='done')===open(r)||mode==='soon'&&!(remaining(r)<=30))return false;
          if(subject&&subject!==(r.subject||'-'))return false;
        }else if(subject&&!r.models.includes(subject))return false;
        return (!kind||kind===(source?r.kind:r.status))&&[r.title,r.notes,r.kind,r.link,r.task,r.status,label(r.subject),...(r.models||[]).map(label)].join(' ').toLowerCase().includes(query);
      });
      if(!source)filtered.sort((a,b)=>(a.due||'z').localeCompare(b.due||'z')||Number(!!a.parent)-Number(!!b.parent));
      list.replaceChildren();
      const info=document.createElement('p');info.className='meta';info.textContent=filtered.length+(filtered.length===1?' result':' results');list.append(info);
      if(filtered.length===0)list.insertAdjacentHTML('beforeend','<div class="panel">'+(mode==='changes'?'No outstanding page changes.':'No matching records. Try a different filter.')+'</div>');
      for(const r of filtered.slice(0,limit)){
        const el=document.createElement('article'),check=b.checks?.[r.id], parent=b.items?.[r.parent];
        const seen=check?.changed&&r.seen!==check.digest;
        const child=tasks.filter(q=>q.parent===r.id);
        const registered=b.tracker?.[r.task];
        const saved=source&&all.find(a=>(a.link&&a.link===r.link)||a.title===r.title);
        const paths=r.subject?.split('/')||[], go=paths.length>1?href('article-workflow',r.subject):href('climatecheck',r.subject);
        el.className='panel db-row'+(remaining(r)<0&&open(r)?' is-late':'')+(parent?' db-child':'');
        const context=source?r.kind+' · '+(r.origin||r.status):(r.kind+' · '+(r.task||r.status));
        el.innerHTML='<div><div class="eyebrow">'+esc(context)+'</div>'+(parent?'<div class="db-parent">↳ '+esc(parent.title)+'</div>':'')+
          '<h3>'+esc(r.title)+'</h3><div class="db-tags">'+(source?r.models.map(m=>pill(label(m).split(' · ').pop())).join(''):(r.subject?'<a href="'+esc(go)+'">'+esc(label(r.subject))+'</a>':pill('Standalone'))+pill(r.status))+'</div>'+
          (r.notes?'<p>'+esc(r.notes)+'</p>':'')+
          (child.length?'<p class="meta">'+child.length+' open underneath · '+esc(child.map(c=>c.title).join(', '))+'</p>':'')+
          (check?'<p class="meta">'+(check.unavailable?'Page check unavailable. Retrying. ':'')+(check.checked?'Checked '+date(check.checked)+' · ':'')+(seen?'Page changed. Review the linked record.':check.changed?'Change reviewed':'Monitoring daily')+'</p>':'')+
          (registered?'<p class="meta">Studio · '+esc(r.task+' / '+r.step)+' · '+esc(registered.status.replace(/_/g,' '))+(r.due!==registered.due?' · Studio due '+date(registered.due):'')+'</p>':'')+
          link(r.link)+'</div><div class="db-side">'+(source?'':'<strong>'+date(r.due)+'</strong><span>'+when(r)+'</span>'+(r.start?'<small>Start · '+date(r.start)+'</small>':''))+'</div>';
        function add(text,fn){const btn=document.createElement('button');btn.textContent=text;btn.onclick=fn;el.lastChild.append(btn);}
        if(mode==='discover')add(saved?'View tracked':'Track resource',()=>edit(saved||r));
        else{
          add('Edit',()=>edit(r));
          if(!source&&open(r))add('Add subproduct',()=>edit({subject:r.subject,parent:r.id,kind:'Subproduct',due:r.due,start:day(),status:r.status==='Reminder only'?r.status:states[0]}));
          if(seen)add('Mark checked',()=>commit({...r,reviewed:check.digest}));
        }
        list.append(el);
      }
      if(filtered.length>limit){const more=document.createElement('button');more.textContent='Show 24 more';more.onclick=()=>{limit+=24;draw();};list.append(more);}
      badge(b);
    }
    let busy=false;
    async function commit(r,dialog){
      if(busy)return;
      busy=true;msg.textContent='Saving…';
      try{
        const result=await send({action:'board.save',collection:group,...r});
        data.deliveryBoard={...result,tracker:board().tracker};
        if(dialog)dialog.close();
        mode=source?'current':open(r)?'current':'done';
        query=kind=subject='';find('input').value=find('[data-kind]').value=find('[data-subject]').value='';
        msg.textContent='Saved to your private workspace.';draw();
      }catch(e){msg.textContent=e.message;if(dialog)dialog.querySelector('[role=status]').textContent=e.message;}
      finally{busy=false;}
    }
    function edit(r){
      const d=document.createElement('dialog');d.className='delivery-ui db-edit';
      const field=(label,key,type='text',extra='')=>'<label>'+label+'<input name="'+key+'" type="'+type+'" value="'+esc(r[key]||'')+'" '+extra+'></label>';
      const pick=(title,key,choices)=>'<label>'+title+'<select name="'+key+'">'+options(choices,r[key]||'')+'</select></label>';
      const locked=!!r.task;
      d.innerHTML='<form><div class="eyebrow">Private workspace</div><h2>'+(r.id?'Edit ':'Add ')+(source?'resource':'deliverable')+'</h2>'+
        field('Title','title','text','required maxlength="220"')+'<div class="db-pair">'+pick('Type','kind',source?kinds:types)+pick('Status','status',source?stages:r.id==='categories'?personal:states)+'</div>'+
        (source?'<fieldset><legend>Relevant models</legend>'+models.map(k=>'<label><input type="checkbox" name="models" value="'+esc(k)+'" '+(r.models?.includes(k)?'checked':'')+'>'+esc(label(k))+'</label>').join('')+'</fieldset>':
          (locked?'<p>'+esc(label(r.subject))+' · '+esc(r.task)+'</p>':pick('Model or paper','subject',[['','Standalone'],...subjects.map(k=>[k,label(k)])])+pick('Parent deliverable','parent',[['','None'],...Object.values(rows()).filter(p=>p.id!==r.id&&open(p)).map(p=>[p.id,p.title])]))+
          '<div class="db-pair">'+field('Start','start','date')+field(locked?'Personal target':'Due','due','date')+'</div>')+
        field('Public link (optional)','link','url','maxlength="800" '+(r.reference?'readonly':''))+
        '<label>Next step, evidence, or limits<textarea name="notes" rows="4" maxlength="2400">'+esc(r.notes||'')+'</textarea></label>'+
        '<p class="meta">'+(source?'Active notes go to the relevant projects.':'Reminder only stays in your inbox. Provisional stays here, out of the AIW, until you switch it to Planned. Other open items go to the selected project.')+' Leave credentials and private review links out.</p><p role="status"></p><div class="db-top"><button type="button">Cancel</button><button class="primary">Save</button></div></form>';
      root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.querySelector('button').onclick=()=>d.close();
      const f=d.querySelector('form'),fields=f.elements;
      if(!source&&!locked)fields.namedItem('parent').onchange=()=>{const par=rows()[fields.namedItem('parent').value];if(par)fields.namedItem('subject').value=par.subject;};
      f.onsubmit=e=>{
        e.preventDefault();const values=new FormData(f);
        const payload={...Object.fromEntries(values.entries()),id:r.id||crypto.randomUUID(),revision:r.revision||0};
        if(source)payload.models=values.getAll('models');
        if(locked)Object.assign(payload,{subject:r.subject,parent:r.parent});
        commit(payload,d);
      };
      d.showModal();
    }
    controls.onclick=e=>{if(e.target.dataset.view){mode=e.target.dataset.view;limit=24;draw();}};
    find('[data-add]').onclick=()=>edit(source?{models:subject?[subject]:[]}:{subject:subject==='-'?'':subject,start:day()});
    find('[data-subject]').onchange=e=>{subject=e.target.value;draw();};
    find('[data-kind]').onchange=e=>{kind=e.target.value;draw();};
    find('input').oninput=e=>{query=e.target.value.toLowerCase().trim();draw();};
    draw();
    const initial=data.deliveryBoard;
    send({action:'board.list'}).then(v=>{if(root.isConnected&&!busy&&data.deliveryBoard===initial){
      data.deliveryBoard={...v,tracker:initial?.tracker};draw();
    }}).catch(()=>{if(root.isConnected)msg.textContent='Showing the saved snapshot. Connect to the receiver to edit.';});
  }
  return {mount,summary,badge,discover};
})();
