"use strict";
let selectedCVSection = "";
let cvViewer;
function clearCVPreview() {
  cvViewer?.destroy();
  cvViewer=null;
}
window.addEventListener("pagehide",clearCVPreview);
function cvEntryTitle(row) {
  return /^https:\/\//.test(row.url||"") ? '<a rel="noopener noreferrer" target="_blank" href="'+esc(row.url)+'">'+esc(row.title)+'</a>' : esc(row.title);
}
function cvSectionEntries(section) {
  return '<h3>'+esc(section.name)+'</h3><div class="flow">'+section.entries.map(row=>'<article><p><strong>'+cvEntryTitle(row)+'</strong></p>'+
    (row.date||row.venue?'<p class="meta">'+esc([row.date,row.venue].filter(Boolean).join(' · '))+'</p>':'')+
    (row.detail?'<p>'+esc(row.detail)+'</p>':'')+'</article>').join('')+'</div>';
}
// Name the publication feeds the last check could not reach. Say nothing when every feed was reached.
function cvFeedStatus(feeds) {
  if(!feeds || typeof feeds!=="object" || Array.isArray(feeds))return "";
  const names=Object.keys(feeds).filter(name=>feeds[name]==="unavailable");
  if(!names.length)return "";
  const named=names.length<3 ? names.join(" and ") : names.slice(0,-1).join(", ")+", and "+names[names.length-1];
  return '<p class="warnings">Not reached at the last check: '+esc(named)+'.</p>';
}
function cvPage() {
  const intro = heading("Academic","Curriculum vitae","Appointments, publications, presentations, teaching, and service.");
  if (!data) return intro + lockline();
  const cv=data.cv;
  if(!cv?.sections?.length) return intro+'<p class="empty">The academic CV is unavailable in this snapshot.</p>';
  const section=cv.sections.find(s=>s.name===selectedCVSection) || cv.sections[0];
  selectedCVSection=section.name;
  const monitor=cv.monitor||{}, entries=monitor.candidates||[];
  let content=intro+'<section class="panel flow"><h2>'+esc(cv.name)+'</h2><p class="meta">Edition of '+esc(date(cv.updatedAt))+'</p>'+
    (cv.pdf?'<div class="published-pdf" data-cv-preview></div><button type="button" data-cv-pdf hidden>Download academic CV</button>':'')+'</section>'+
    '<details class="panel" data-cv-entries '+(cv.pdf?'':'open')+'><summary>Browse CV entries by section</summary>'+
    '<label>Read a section <select data-cv-section>'+cv.sections.map(s=>'<option value="'+esc(s.name)+'" '+(s===section?'selected':'')+'>'+esc(s.name)+'</option>').join("")+'</select></label>'+
    '<div data-cv-section-entries>'+cvSectionEntries(section)+'</div></details>';
  content+='<section class="panel flow"><div class="card-top"><h2>Activity record</h2><button type="button" data-cv-new>Record an activity</button></div>'+
    '<p>Record a completed conference visit, talk, publication, affiliation, or award. Saving it updates the editable CV and its PDF on the laptop.</p>'+
    (entries.length?'<h3>Items to confirm</h3>'+entries.map((c,i)=>'<article><p><strong>'+cvEntryTitle(c)+'</strong></p><p class="meta">'+esc(c.kind)+'</p>'+
       '<div class="methods-actions"><button type="button" data-cv-confirm="'+i+'">Review entry</button><button type="button" data-cv-dismiss="'+i+'">Dismiss</button></div></article>').join(""):'')+
    '<div data-cv-editor></div></section>';
  content+='<details class="panel"><summary>Publication monitoring</summary><p>New journal records with a matching author and institution enter the CV automatically. Other publication matches, organizer notices, and new presentation files can be reviewed here. Conferences attended without a public record can be entered above.</p>'+
    (monitor.checked ? '<p class="source">Last check · '+esc(date(monitor.checked))+'</p>':'')+
    cvFeedStatus(monitor.feeds)+'</details>';
  return content;
}
function wireCV() {
  const cv=data?.cv;
  if(!cv?.sections?.length || !document.querySelector('[data-cv-section]'))return;
  const q=s=>main.querySelector(s);
  q('[data-cv-section]').onchange=e=>{
    const section=cv.sections.find(item=>item.name===e.target.value);
    if(section){selectedCVSection=section.name;q('[data-cv-section-entries]').innerHTML=cvSectionEntries(section);}
  };
  const host=q('[data-cv-preview]'),download=q('[data-cv-pdf]');
  if(host){
    async function mount(){
      try{
        const bytes=await publishedPDFBytes(cv.pdf);
        if(!host.isConnected)return;
        cvViewer=ObservatoryPDF.mount(host,{bytes,title:cv.name+' · Curriculum vitae',filename:cv.filename});
        await cvViewer.ready;
      }catch{
        if(!host.isConnected)return;
        host.textContent='The formatted preview is unavailable. You can download the CV or browse its sections below.';
        download.hidden=false;
      }
    }
    download.onclick=async()=>{
      try{const bytes=await publishedPDFBytes(cv.pdf);if(download.isConnected)downloadPublishedPDF(bytes,cv.filename);}
      catch{announce('The CV could not be downloaded. Refresh the Observatory and try again.');}
    };
    mount();
  }
  async function send(button,packet,msg){
    button.disabled=true;
    try{
      const res=await window.ReviewerOwner.request(packet);
      if(!secret||!data)return;
      data.cv=res.cv;if(location.hash.split('/')[0]==='#cv')route();announce(msg);
    }catch(e){announce(e.message || 'The CV could not be updated.');}
    finally{button.disabled=false;}
  }
  function editor(candidate={}){
    const el=q('[data-cv-editor]');
    el.innerHTML='<form class="methods-form"><h3>CV entry</h3><label>Section <select name="section">'+cv.types.map(t=>'<option '+(t===candidate.section?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'+
      '<label>Title or activity <input required name="title" maxlength="600"></label><label>Organizer, institution, or publication <input required name="venue" maxlength="900"></label>'+
      '<label>Date completed <input required name="date" placeholder="YYYY, YYYY-MM, or YYYY-MM-DD" pattern="[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?"></label>'+
      '<label>Authors or additional details <textarea name="detail" rows="3" maxlength="4000"></textarea></label>'+
      '<label>Public link (optional) <input name="url" type="url" placeholder="https://"></label>'+
      '<label><span><input type="checkbox" required> I confirm this activity took place and this entry is accurate.</span></label>'+
      '<div class="methods-actions"><button type="submit" class="primary">Save to CV</button><button type="button" data-cv-cancel>Cancel</button></div></form>';
    const form=el.querySelector('form');
    for(const name of ['title','venue','detail','url','date'])form.elements[name].value=candidate[name]||'';
    if(!candidate.section)form.elements.section.value='Talks and conference presentations';
    form.onsubmit=e=>{
      e.preventDefault();
      return send(form.querySelector('[type=submit]'),{action:'cv.record',...Object.fromEntries(new FormData(form)),confirmed:true,revision:cv.revision,candidate:candidate.id||''},'CV and PDF updated.');
    };
    el.querySelector('[data-cv-cancel]').onclick=()=>el.replaceChildren();
    form.elements.title.focus();
  }
  q('[data-cv-new]').onclick=()=>editor();
  const candidates=cv.monitor?.candidates||[];
  main.querySelectorAll('[data-cv-confirm]').forEach(b=>b.onclick=()=>editor(candidates[Number(b.dataset.cvConfirm)]));
  main.querySelectorAll('[data-cv-dismiss]').forEach(b=>b.onclick=()=>send(b,{action:'cv.dismiss',candidate:candidates[Number(b.dataset.cvDismiss)].id},'CV suggestion dismissed.'));
}
