"use strict";
const ReadingInbox=(()=>{
  const outbound=(url,text)=>/^https:\/\/[^\s]+$/.test(url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(text)+' ↗</a>':esc(text);
  const doi=p=>outbound("https://doi.org/"+p.doi,p.title);
  const count=book=>Object.values(book||{}).reduce((a,r)=>a+r.unread,0);
  function context(p,tab,guest=false){
    const refs=p.foundations||[];
    if(!refs.length)return "";
    const [lead,...others]=[...refs.slice(tab==="validation"?2:tab==="guide"?1:0),...refs.slice(0,tab==="validation"?2:tab==="guide"?1:0)];
    const card=x=>'<p><b>'+esc(x.kind)+'</b> · '+outbound(x.url,x.title)+'<br>'+esc(x.role)+'</p>';
    const papers=(p.relatedReading||[]);
    return '<section class="reading-context"><div>'+card(lead)+'</div><details><summary>Research behind the model</summary>'+
      others.map(card).join("")+(papers.length?'<h4>Related reading</h4><p>Recent literature for comparison. Inclusion does not establish use in this version.</p><ul>'+
      papers.map(x=>'<li>'+doi(x)+' ('+esc(x.date.slice(0,4))+')</li>').join("")+'</ul>':'')+
      (guest?'':'<a href="'+href("reading",p.id)+'">Open reading inbox</a>')+'</details></section>';
  }
  function mount(root,book,id,send,changed){
    const ids=Object.keys(book);
    if(!ids.length){root.textContent="Waiting for the first literature search.";return;}
    let subject=ids.includes(id)?id:ids[0],mode='unread',order='rank',pending=false;
    root.innerHTML='<div class="read-bar"><label>Model or paper<select data-subject></select></label>'+
      '<label>Show<select data-mode><option value="unread">Unread</option><option value="read">Read</option><option value="all">All papers</option><option value="assets">Product and research leads</option></select></label>'+
      '<label>Sort by<select data-sort><option value="rank">Recommended</option><option value="date">Newest</option><option value="cited">Most cited</option></select></label></div>'+
      '<p role="status"></p><div data-results></div>';
    const find=sel=>root.querySelector(sel),select=find('[data-subject]'),status=find('[role=status]'),list=find('[data-results]');
    function render(){
      select.innerHTML=['climatecheck','academic'].map(group=>'<optgroup label="'+(group==='academic'?'Academic':'ClimateCheck')+'">'+ids.filter(k=>book[k].group===group).map(k=>'<option value="'+esc(k)+'">'+book[k].unread+' · '+esc(book[k].name)+'</option>').join("")+'</optgroup>').join("");
      select.value=subject;
      const r=book[subject],items=r.papers.filter(x=>mode==="all"||Boolean(x.read)===(mode==="read"));
      find('[data-sort]').disabled=mode==='assets';
      if(order==="date")items.sort((a,b)=>b.date.localeCompare(a.date));
      if(order==="cited")items.sort((a,b)=>b.cited-a.cited);
      const p=records().find(p=>p.id===r.project);
      let h='<div class="reading-title"><h2>'+esc(r.name)+'</h2><p>'+r.unread+' unread · '+r.papers.filter(x=>x.read).length+' read · Searched '+esc(r.searched||"recently")+'</p></div>';
      if(mode==="assets"){
        h+='<p>Check coverage, rights, independence, and processing cost before adopting a resource. The project record tracks actual use.</p>'+
          (p?.foundations||[]).map(x=>'<article><strong>'+esc(x.kind)+' · '+outbound(x.url,x.title)+'</strong><p>'+esc(x.role)+'</p></article>').join("")+
          (r.inventory?.length?'<details><summary>Project catalogs · '+r.inventory.length+' leads</summary><p>These links come from related project inventories. Check the original record for access terms, current availability, and suitability.</p>'+
            r.inventory.map(x=>'<article><strong>'+esc(x.kind)+' · '+outbound(x.reference,x.title)+'</strong><p>'+esc(x.origin)+' · '+esc(x.index)+'</p></article>').join("")+'</details>':'')+
          '<h3>Shared methods, datasets, and code</h3>'+
          (r.materials||[]).map(x=>'<article><strong>'+esc(x.kind)+' · '+esc(x.title)+'</strong><p>'+esc(x.origin)+' · '+outbound(x.reference||"",x.reference||"")+'</p></article>').join("")+
          '<h3>Shared work</h3>'+(r.links||[]).map(l=>'<article>'+l.projects.map(k=>{const peer=records().find(p=>p.id===k);return peer?'<a href="'+href(peer.group,k)+'">'+esc(peer.name)+'</a>':esc(k);}).join(" · ")+'<p>'+esc(l.check)+'</p></article>').join("")+'<a href="#shared-research">Explore shared research</a>';
      }else{
        h+=items.map(x=>'<article class="read-row"><div><small>'+esc(x.term)+' · '+esc(x.date.slice(0,4))+'</small><h3>'+doi(x)+'</h3><p>'+esc(x.author)+' · '+esc(x.journal)+'</p><small>'+x.cited+' citations · '+esc(x.index)+' · Checked '+esc(x.checked)+'</small></div>'+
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
    select.onchange=()=>{subject=select.value;history.replaceState(null,"",href("reading",subject));render();};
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
  return {mount,count,context};
})();
