"use strict";
const ReadingInbox=(()=>{
  const outbound=(url,text)=>/^https:\/\/[^\s]+$/.test(url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(text)+' ↗</a>':esc(text);
  const doi=p=>outbound("https://doi.org/"+p.doi,p.title);
  const count=book=>Object.values(book||{}).reduce((a,r)=>a+r.unread,0);
  function context(p,tab,guest=false){
    const refs=p.foundations||[];
    if(!refs.length)return "";
    const [index,heading]=({
      validation:[2,"How to check the results"],guide:[1,"A method to compare"],explainability:[0,"What shapes the result"],
      progress:[0,"Key input to check"],workflow:[1,"Research to build on"],timing:[1,"When comparing implementations"],
      review:[2,"A question for review"]
    })[tab]||[0,"Key input to check"];
    const lead=refs[index]||refs[0],others=refs.filter(x=>x!==lead);
    const card=x=>'<p><b>'+esc(x.kind)+'</b> · '+outbound(x.url,x.title)+'<br>'+esc(x.role)+'</p>';
    const papers=(p.relatedReading||[]);
    const target={guide:/model|method|simulat|framework/,validation:/validat|compar|evaluat|uncertaint|observ|accuracy/,
      explainability:/sensitiv|effect|impact|drivers|uncertaint/,timing:/comput|efficien|accelerat|scal|algorithm/,
      workflow:/model|framework|review|compar/,review:/review|validat|uncertaint|evaluat/}[tab];
    const featured=target&&papers.find(x=>target.test(x.title.toLowerCase()));
    const related=papers.filter(x=>x!==featured);
    return '<section class="reading-context"><div class="eyebrow">'+heading+'</div><div>'+card(lead)+(featured?'<p class="std-reading"><small>Related study · '+esc(featured.date.slice(0,4))+'</small><br>'+doi(featured)+'</p>':'')+'</div>'+(globalThis.ModelStudy?.methods(p,lead)||"")+'<details><summary>Related methods, data, and papers</summary>'+
      others.map(card).join("")+(related.length?'<h4>Related reading</h4><p>Recent literature for comparison. Inclusion does not establish use in this version.</p><ul>'+
      related.map(x=>'<li>'+doi(x)+' ('+esc(x.date.slice(0,4))+')</li>').join("")+'</ul>':'')+
      (guest?'':'<a href="'+href("reading",p.id)+'">Open reading inbox</a>')+'</details></section>';
  }
  function place(root,p,tab,guest=false){
    const content=context(p,tab,guest);
    if(!content)return;
    const anchor=root.querySelector(tab==="guide"?".guide-lead":tab==="validation"?".validation-report .interpretation, .validation-report > section":tab==="explainability"?"#explainability > h2":"nav.tabs");
    if(anchor)anchor.insertAdjacentHTML("afterend",content);
    else root.insertAdjacentHTML("beforeend",content);
  }
  const checkLink=id=>href('shared-research',id);
  function reuse(row){
    const applied=row.reuse||[];
    return '<h3>Use reported by this project</h3><p>These records cover the whole project. A matching file confirms the recorded version. It cannot establish the scientific result or its use in a particular paper.</p>'+
      (applied.map(x=>'<article><small>'+esc(x.origin)+' · '+esc(x.kind)+'</small><h3><a href="'+checkLink(x.item)+'">'+esc(x.title)+'</a></h3>'+
       '<p><a href="'+checkLink(x.record)+'">'+esc(x.application)+'</a></p><p>Original · '+esc(x.originalCheck)+'<br>Reuse record · '+esc(x.applicationCheck)+'</p></article>').join("")||'<p>No linked reuse records yet.</p>');
  }
  function mount(root,book,id,send,changed){
    const ids=Object.keys(book);
    if(!ids.length){root.textContent="Waiting for the first literature search.";return;}
    let subject=ids.includes(id)?id:ids[0],mode='unread',order='rank',pending=false,filter='',kind='';
    root.innerHTML='<div class="read-bar"><label>Model or paper<select data-subject></select></label>'+
      '<label>Show<select data-mode><option value="unread">Unread</option><option value="read">Read</option><option value="all">All papers</option><option value="listed">Matched in project</option><option value="uses">Reported reuse</option><option value="assets">Product and research leads</option></select></label>'+
      '<label>Sort by<select data-sort><option value="rank">Recommended</option><option value="date">Newest</option><option value="cited">Most cited</option></select></label></div>'+
      '<div data-filter hidden><label>Find a resource<input type="search" placeholder="Try NOAA, wind, or soil moisture"></label><label>Resource type<select><option value="">All types</option></select></label></div>'+
      '<p role="status"></p><div data-results></div>';
    const find=sel=>root.querySelector(sel),select=find('[data-subject]'),status=find('[role=status]'),list=find('[data-results]');
    function render(){
      select.innerHTML=['climatecheck','academic'].map(group=>'<optgroup label="'+(group==='academic'?'Academic':'ClimateCheck')+'">'+ids.filter(k=>book[k].group===group).map(k=>'<option value="'+esc(k)+'">'+book[k].unread+' · '+esc(book[k].name)+'</option>').join("")+'</optgroup>').join("");
      select.value=subject;
      const r=book[subject],items=r.papers.filter(x=>mode==="listed"?r.evidence?.[x.doi]:mode==="all"||Boolean(x.read)===(mode==="read"));
      find('[data-sort]').disabled=['assets','uses'].includes(mode);
      find('[data-filter]').hidden=mode!=='assets';
      if(order==="date")items.sort((a,b)=>b.date.localeCompare(a.date));
      if(order==="cited")items.sort((a,b)=>b.cited-a.cited);
      const p=records().find(p=>p.id===r.project);
      let h='<div class="reading-title"><h2>'+esc(r.name)+'</h2><p>'+r.unread+' unread · '+r.papers.filter(x=>x.read).length+' read · Searched '+esc(r.searched||"recently")+'</p></div>';
      if(mode==="uses")h+=reuse(r);
      else if(mode==="assets"){
        const assets=[...(p?.foundations||[]).map(x=>({...x,origin:'Model guide',reference:x.url})),...(r.inventory||[]),...(r.materials||[])];
        const kinds=[...new Set(assets.map(x=>x.kind.toLowerCase()))].sort();
        const types=find('[data-filter] select');
        types.innerHTML='<option value="">All types</option>'+kinds.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");
        if(!kinds.includes(kind))kind='';
        types.value=kind;
        const terms=filter.toLowerCase().trim().split(/\s+/);
        const results=assets.filter(x=>(!kind||x.kind.toLowerCase()===kind)&&terms.every(t=>[x.origin,x.title,x.reference,x.role,x.kind].join(" ").toLowerCase().includes(t)));
        h+='<p>'+results.length+' of '+assets.length+' leads. Check coverage, rights, independence, and processing cost before adoption.</p>'+
          results.map(x=>'<article><small>'+esc(x.kind)+' · '+esc(x.origin)+'</small><h3>'+(x.id?'<a href="'+checkLink(x.id)+'">'+esc(x.title)+'</a>':outbound(x.reference||"",x.title))+'</h3><p>'+esc(x.role||"")+'</p></article>').join("")+
          '<h3>Shared work</h3>'+(r.links||[]).map(l=>'<article>'+l.projects.map(k=>{const peer=records().find(p=>p.id===k);return peer?'<a href="'+href(peer.group,k)+'">'+esc(peer.name)+'</a>':esc(k);}).join(" · ")+'<p>'+esc(l.check)+'</p></article>').join("")+'<a href="#shared-research">Explore shared research</a>';
      }else{
        if(mode==="listed")h+='<p>'+(r.savedEvidence?"Last saved scan. ":"")+'Exact DOI matches in the working document or a project inventory. A match alone does not confirm use, and references without a DOI may be missed.</p>';
        h+=items.map(x=>'<article class="read-row"><div><small>'+esc(x.term)+' · '+esc(x.date.slice(0,4))+'</small>'+(r.evidence?.[x.doi]?'<span class="reading-match">'+(r.savedEvidence?'Saved · ':'')+esc(r.evidence[x.doi])+'</span>':'')+'<h3>'+doi(x)+'</h3><p>'+esc(x.author)+' · '+esc(x.journal)+'</p><small>'+x.cited+' citations · '+esc(x.index)+' · Checked '+esc(x.checked)+'</small></div>'+
          '<label><input type="checkbox" data-doi="'+esc(x.doi)+'" '+(x.read?'checked':'')+'> Read</label></article>').join("")||'<p>No papers in this view.</p>';
        if(r.unread<5)h+='<p>The next automatic search will look for additional matches. Previously read papers stay in the archive.</p>';
      }
      list.innerHTML=h;
    }
    function merge(response){
      if(!root.isConnected)return;
      for(const [k,v] of Object.entries(response.queues))if(book[k])Object.assign(book[k],v);
      changed();render();
    }
    find('[data-filter] input').oninput=e=>{filter=e.target.value;render();};
    find('[data-filter] select').onchange=e=>{kind=e.target.value;render();};
    select.onchange=()=>{filter=kind=find('[data-filter] input').value="";subject=select.value;history.replaceState(history.state,"",href("reading",subject));render();};
    find('[data-mode]').onchange=e=>{mode=e.target.value;render();};
    find('[data-sort]').onchange=e=>{order=e.target.value;render();};
    list.onchange=async e=>{
      const input=e.target;
      if(!input.dataset.doi)return;
      if(pending){input.checked=!input.checked;return;}
      pending=true;input.disabled=true;status.textContent="Saving…";
      try{
        const response=await send({action:"reading.mark",subject,doi:input.dataset.doi,read:input.checked});
        merge(response);status.textContent="Saved.";
      }catch(error){input.checked=!input.checked;status.textContent=error.message;}
      finally{input.disabled=false;pending=false;}
    };
    render();
    let interacted=false;
    root.addEventListener("change",()=>{interacted=true;},{capture:true,once:true});
    send({action:"reading.list"}).then(r=>{if(!interacted)merge(r);}).catch(()=>{if(!interacted)status.textContent="Showing the last synced reading list.";});
  }
  return {mount,count,context,place};
})();
