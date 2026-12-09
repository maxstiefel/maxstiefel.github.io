/* Owner-only view. Measurements are retrieved through the encrypted owner channel. */
window.ComputeUsage = (() => {
  const hosts = {laptop: 'Laptop', studio: 'Mac Studio'};
  const metrics = {
    cpu: ['CPU busy', '%', 'Share of all logical CPU cores in use when sampled.'],
    cpuEstimated: ['CPU estimate', '%', 'Historical estimate from the sum of recent process CPU readings, divided by the number of logical cores.'],
    gpu: ['GPU busy', '%', 'Share of GPU time in use reported by the accelerator.'],
    memoryGiB: ['Memory in use', 'GiB', 'Physical memory less free, inactive, and speculative memory.'],
    swapGiB: ['Swap used', 'GiB', 'Space the operating system uses on disk for memory pages.'],
    diskFree: ['Disk space available', 'GiB', 'Available space on each mounted volume. APFS volumes can share capacity.'],
    diskUsed: ['Disk space used', 'GiB', 'Space used on each mounted volume.'],
    diskCapacity: ['Disk capacity', 'GiB', 'Total reported capacity of each mounted volume.']
  };
  const intervals = {'5m': '5 minutes', hour: '1 hour', day: '1 day', week: '1 week', month: '1 month'};
  const maxSpacing = {'5m': 300, hour: 3600, day: 90000, week: 608400, month: 2682000};
  const hostColor = {laptop:'#14725b', studio:'#4357a0'};
  const patterns = ['', '8 3', '2 3', '9 3 2 3', '5 3 2 3', '12 3 2 3 2 3'];
  function linePattern(result,line) {
    const [metric,drive]=line.metric.split(':');
    if(!drive)return line.host==='studio'?'8 3':'';
    const volumes=[...new Set(result.series.filter(s=>s.host===line.host&&s.metric.startsWith(metric+':')).map(s=>s.metric))].sort();
    return patterns[volumes.indexOf(line.metric)%patterns.length];
  }
  function legend(result,lines) {
    return '<ul class="cu-legend" aria-label="Chart legend">'+lines.map(line=>{
      const swatch='<svg aria-hidden="true" viewBox="0 0 40 12"><line x1="1" y1="6" x2="39" y2="6" stroke="'+hostColor[line.host]+'" stroke-width="3" stroke-dasharray="'+linePattern(result,line)+'"/></svg>';
      return '<li>'+swatch+esc(label(line))+'</li>';
    }).join('')+'</ul>';
  }
  const dateFormat = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short'});
  const fmtDate = t => dateFormat.format(new Date(t * 1000));
  const fmtNumber = n => n.toLocaleString(undefined, {maximumFractionDigits: 1});
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const label = line => hosts[line.host] + (line.metric.includes(':') ? ' · ' + line.metric.slice(line.metric.indexOf(':') + 1) : '');
  function localInput(t) {
    const d = new Date(t * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,16);
  }
  function plot(result, lines, metric, unit) {
    const width = 840, height = 225, left = 59, right = 17, top = 16, bottom = 38;
    const points = lines.flatMap(line => line.points);
    const peak = Math.max(1, ...points.map(p => p[4]));
    const size = 10 ** Math.floor(Math.log10(peak));
    const ceiling = unit === '%' ? 100 : Math.ceil(peak / size / .25) * size * .25;
    const x = stamp => left + (width-left-right) * (Math.max(stamp,result.start)-result.start)/(result.end-result.start);
    const y = value => height-bottom - (height-bottom-top)*value/ceiling;
    const axis = Array.from({length:5}, (_,i) => {
      const value = ceiling*i/4, h = y(value);
      return '<line x1="'+left+'" y1="'+h+'" x2="'+(width-right)+'" y2="'+h+'" class="cu-grid"/><text x="'+(left-9)+'" y="'+(h+4)+'" text-anchor="end">'+esc(fmtNumber(value))+'</text>';
    }).join('');
    const long = result.end-result.start >= 48*3600;
    const tickFmt = new Intl.DateTimeFormat(undefined,long ? {month:'short',day:'numeric'} :
      {hour:'numeric',minute:'2-digit'});
    const dates = [0,.25,.5,.75,1].map((pct,index) => {
      const stamp = result.start+(result.end-result.start)*pct;
      return '<text x="'+x(stamp)+'" y="'+(height-12)+'" text-anchor="'+(index===0?'start':index===4?'end':'middle')+'">'+esc(tickFmt.format(new Date(stamp*1000)))+'</text>';
    }).join('');
    const traces = lines.map(line => {
      const color=hostColor[line.host], name=label(line);
      let last, path='';
      for (const p of line.points) {
        path += (last === undefined || p[0]-last > maxSpacing[result.bucket] ? 'M':'L') + x(p[0]).toFixed(1) + ',' + y(p[2]).toFixed(1);
        last=p[0];
      }
      const dots=line.points.map(p => '<circle cx="'+x(p[0]).toFixed(1)+'" cy="'+y(p[2]).toFixed(1)+'" r="2.5" fill="'+color+'"><title>'+esc(name+' · '+fmtDate(p[0])+' · '+fmtNumber(p[2])+' '+unit+' · '+p[1]+' observations')+'</title></circle>').join('');
      return '<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="2.1" stroke-dasharray="'+linePattern(result,line)+'"/>'+dots;
    }).join('');
    return '<svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(metrics[metric][0]+' over time. Values are also available in the measurement table.')+'">'+axis+dates+traces+'</svg>';
  }
  function draw(area, data, metric, selectedHost, drive) {
    const unit=metrics[metric][1];
    const lines=data.series.filter(s => s.metric.split(':')[0]===metric && (!selectedHost || s.host===selectedHost)
      && (!metric.startsWith('disk') || !drive || s.metric.slice(s.metric.indexOf(':')+1)===drive));
    const title='<h2>'+esc(metrics[metric][0])+'</h2>';
    if (!lines.length) {
      area.innerHTML=title+'<p class="cu-empty">No measurements for this selection. Choose a different metric, host, or date range.</p>';
      return;
    }
    const summary=lines.map(line => {
      const point=line.points[line.points.length-1];
      return '<div class="cu-stat" style="--cu-line:'+hostColor[line.host]+'"><span>'+esc(label(line))+'</span><strong>'+esc(fmtNumber(point[5]))+' <small>'+unit+'</small></strong><time>Latest · '+esc(fmtDate(point[6]))+'</time></div>';
    }).join('');
    area.innerHTML=title+'<p class="cu-description">'+esc(metrics[metric][2])+'</p><div class="cu-stats">'+summary+'</div>'+
      legend(data,lines)+'<div class="cu-chart">'+plot(data,lines,metric,unit)+'</div>'+
      '<p class="cu-help">Each point averages observed five-minute intervals. Gaps indicate missing observations. Daily, weekly, and monthly intervals begin at midnight in Denver.</p>'+
      '<details class="cu-details"><summary>Measurements and ranges</summary><div class="cu-table"></div></details>';
    const details=area.querySelector('details');
    details.addEventListener('toggle',()=>{
      const dest=details.querySelector('.cu-table');
      if(!details.open || dest.firstChild)return;
      const ordered=lines.flatMap(line=>line.points.map(p=>({name:label(line),p}))).sort((a,b)=>b.p[0]-a.p[0]||a.name.localeCompare(b.name));
      const body=ordered.map(({name,p})=>'<tr><th scope="row">'+esc(fmtDate(p[0]))+'</th><td>'+esc(name)+'</td><td>'+fmtNumber(p[2])+'</td><td>'+fmtNumber(p[3])+'</td><td>'+fmtNumber(p[4])+'</td><td>'+p[1]+'</td></tr>').join('');
      dest.innerHTML='<table><caption>'+esc(metrics[metric][0]+' ('+unit+'), grouped by '+intervals[data.bucket])+'</caption><thead><tr><th>Interval starts</th><th>Host / drive</th><th>Mean</th><th>Minimum</th><th>Maximum</th><th>Observations</th></tr></thead><tbody>'+body+'</tbody></table>';
    });
  }
  function mount(root) {
    if (!root || root.dataset.computeMounted) return;
    root.dataset.computeMounted='1';
    root.classList.add('compute-history');
    root.innerHTML='<header class="cu-heading"><h1>Compute usage</h1><p>Explore CPU, GPU, memory, and storage measurements across the laptop and Mac Studio.</p></header>'+
      '<form class="cu-form"><div class="cu-presets" aria-label="Time range">'+[['1','Hour'],['24','Day'],['168','Week'],['720','30 days'],['hours','Past hours'],['custom','Dates']].map(([v,l])=>'<button type="button" data-range="'+v+'" aria-pressed="'+(v==='24')+'">'+l+'</button>').join('')+'</div>'+
      '<div class="cu-range"><label data-custom-hours hidden>Past hours<input type="number" min="1" max="876000" step="1" value="48" name="hours"></label><label data-custom-date hidden>From<input type="datetime-local" name="from"></label><label data-custom-date hidden>Until<input type="datetime-local" name="until"></label><label>Chart interval<select name="bucket"><option value="auto">Automatic</option>'+Object.entries(intervals).map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select></label><button type="submit">Update chart</button></div></form>'+
      '<div class="cu-view"><div class="cu-fields"><label>Metric<select name="metric"><option value="all">All metrics</option>'+Object.entries(metrics).map(([k,d])=>'<option value="'+k+'">'+d[0]+'</option>').join('')+'</select></label><label>Host<select name="host"><option value="">Both Macs</option><option value="laptop">Laptop</option><option value="studio">Mac Studio</option></select></label><label data-drive hidden>Volume<select name="drive"></select></label></div>'+
      '<p class="cu-status" role="status"></p><div class="cu-result"></div><details class="cu-details cu-coverage" hidden><summary>Recording history</summary><div></div></details></div>';
    root.querySelector('[name="metric"]').value='cpu';
    let range='24',result=null,req=0;
    const form=root.querySelector('form'), status=root.querySelector('.cu-status');
    const field=name=>root.querySelector('[name="'+name+'"]');
    const seedEnd=Math.floor(Date.now()/1000);
    field('from').value=localInput(seedEnd-86400);
    field('until').value=localInput(seedEnd);
    function redraw() {
      if(!result)return;
      const metric=field('metric').value,host=field('host').value, drives=field('drive');
      const selected=drives.value;
      const volumes=[...new Set(result.series.filter(s=>(metric==='all'?s.metric.startsWith('disk'):s.metric.startsWith(metric+':'))&&(!host||s.host===host)).map(s=>s.metric.slice(s.metric.indexOf(':')+1)))].sort();
      drives.innerHTML='<option value="">All volumes</option>'+volumes.map(v=>'<option>'+esc(v)+'</option>').join('');
      if(volumes.includes(selected))drives.value=selected;
      root.querySelector('[data-drive]').hidden=metric!=='all'&&!metric.startsWith('disk');
      const area=root.querySelector('.cu-result');
      const charts=(metric==='all'?Object.keys(metrics):[metric]).map(key=>{
        const chart=document.createElement('section');
        chart.className='cu-metric';
        draw(chart,result,key,host,drives.value);
        return chart;
      });
      area.replaceChildren(...charts);
    }
    async function refresh() {
      const seq=++req, endNow=Math.floor(Date.now()/1000)+1;
      root.querySelector('.cu-coverage').hidden=true;
      let end=endNow, start=end-(range==='hours'?Number(field('hours').value):Number(range))*3600;
      if(range==='custom'){
        start=Date.parse(field('from').value)/1000; end=Date.parse(field('until').value)/1000;
      }
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=end||start<=0){
        result=null;root.querySelector('.cu-result').replaceChildren();status.textContent='Enter a valid range with the end after the start.';return;
      }
      const dims={action:'compute.history',start,end,bucket:field('bucket').value};
      status.textContent='Loading measurements…';root.querySelector('.cu-result').setAttribute('aria-busy','true');
      try {
        const data=await window.ObservatoryOwnerCommand(dims);
        if(seq!==req||!root.isConnected)return;
        if(data.error)throw new Error(data.error);
        result=data;
        status.textContent=fmtDate(start)+' – '+fmtDate(end)+' · '+intervals[data.bucket]+' intervals';
        const coverage=root.querySelector('.cu-coverage');
        coverage.querySelector('div').innerHTML=Object.entries(hosts).map(([id,name])=>{
          const dates=data.available?.[id];
          return '<p><strong>'+name+'</strong> · '+(dates ? esc(fmtDate(dates[0])+' through '+fmtDate(dates[1])) : 'No measurements available')+'</p>';
        }).join('');
        coverage.hidden=false;
        redraw();
      } catch(err) {
        if(seq!==req)return;
        result=null;root.querySelector('.cu-result').replaceChildren();
        status.textContent=err.message || 'Measurements could not be loaded.';
      } finally {
        if(seq===req)root.querySelector('.cu-result').removeAttribute('aria-busy');
      }
    }
    form.addEventListener('click',event=>{
      const button=event.target.closest('[data-range]');
      if(!button)return;
      range=button.dataset.range;
      for(const b of form.querySelectorAll('[data-range]'))b.setAttribute('aria-pressed',String(b===button));
      for(const control of form.querySelectorAll('[data-custom-date]')){
        control.hidden=range!=='custom';control.querySelector('input').disabled=control.hidden;
      }
      const hours=form.querySelector('[data-custom-hours]');
      hours.hidden=range!=='hours';field('hours').disabled=hours.hidden;
      if(range==='custom')field('from').focus();
      else if(range==='hours')field('hours').focus();
      else refresh();
    });
    form.addEventListener('submit',event=>{event.preventDefault();refresh();});
    form.querySelector('[name="bucket"]').addEventListener('change',refresh);
    root.querySelector('.cu-fields').addEventListener('change',redraw);
    refresh();
  }
  return {mount};
})();
