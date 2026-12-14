/* NYC After Dark. D3 views; aggregation runs in a web worker. */
'use strict';
const $=id=>document.getElementById(id), fmt=d3.format(','), pct=d3.format('.1%');
const params=new URLSearchParams(location.search), baseline=params.get('mode')==='baseline';
document.documentElement.dataset.mode=baseline?'baseline':'dashboard';
let pendingCell=params.get('cell')||'';
const taskLocations=[['X',params.get('locX')],['Y',params.get('locY')]].filter(([,id])=>id&&/^-?\d+:-?\d+$/.test(id));
const taskWidth=+(params.get('width')||500),taskBorough=params.get('borough')||'MANHATTAN';
function taskLabel(id){return view&&view.width===taskWidth&&view.borough===taskBorough?taskLocations.find(([,key])=>key===id)?.[0]:null;}
function areaLabel(id){const label=taskLabel(id);return label?'Area '+label+' · grid ID '+id:'Map area · grid ID '+id;}
function renderTaskLocations(){
 const box=$('task-location-buttons'),linked=$('linked-task-buttons');box.replaceChildren();linked.replaceChildren();$('task-locations').hidden=!taskLocations.length;linked.hidden=!taskLocations.length;
 for(const [label,id] of taskLocations){for(const target of [box,linked]){const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='Area '+label+' · ID '+id;button.setAttribute('aria-pressed',String(selected===id&&!!taskLabel(id)));button.disabled=!taskLabel(id)||!view.cells.some(c=>c.id===id);button.onclick=()=>{choose(id);$('cell-search-status').textContent=areaLabel(id)+' selected.';};target.append(button);}}
 if(taskLocations.length&&(!taskLabel(taskLocations[0][1])||taskLocations.some(([,id])=>!view.cells.some(c=>c.id===id)))){const note=document.createElement('p');note.className='hint';note.textContent='A disabled study area has no retained reports under these filters, or the task borough/cell width changed. Restore the task filters to compare its original areas.';box.append(note);}
}
function findArea(){
 if(!view)return;
 const raw=$('cell-search').value.trim().replace(/^(?:cell|grid\s*id|id)\s*/i,'').replace(/\s/g,'').replace(/[−–]/g,'-');
 if(!/^-?\d+:-?\d+$/.test(raw)){$('cell-search-status').textContent='Enter a grid ID such as 4:12 or -1:22. Use a colon between the two numbers.';$('cell-search').setAttribute('aria-invalid','true');return;}
 const id=raw.split(':').map(Number).join(':');
 if(!view.cells.some(c=>c.id===id)){$('cell-search-status').textContent='No retained reports for grid ID '+id+' under the applied filters ('+view.borough+', '+view.width+' m, '+view.start+' to '+view.end+'). Check the ID, cell width and filters. Your previous selection is unchanged.';$('cell-search').setAttribute('aria-invalid','true');return;}
 $('cell-search').removeAttribute('aria-invalid');choose(id);$('cell-search-status').textContent=areaLabel(id)+' selected. The linked charts and exact tables now show this area.';
 (baseline?$('selection-text'):$('comparison')).scrollIntoView({block:'start',behavior:'smooth'});
}

const worker=new Worker('worker.js');
let meta,view,selected='',request=0,mapTransform=d3.zoomIdentity,syncing=false,benchmark;
let renderTimer,viewMs=0;
let mapFrame;
const tooltip=$('tooltip');
const filter=()=>({start:$('start').value,end:$('end').value,borough:$('borough').value,category:$('category').value,width:+$('width').value});
function status(text,error=false){$('status').textContent=text;$('status').className=error?'error':'';}
function showTip(event,text){tooltip.textContent=text;tooltip.hidden=false;tooltip.style.left=Math.min(event.clientX+14,innerWidth-300)+'px';tooltip.style.top=Math.min(event.clientY+14,innerHeight-115)+'px';}
function hideTip(){tooltip.hidden=true;}
function tipCell(c){if(baseline)return `${areaLabel(c.id)}: ${fmt(c.reports)} reports. Inspect the nightly table for individual dates.`;return `${areaLabel(c.id)}: ${fmt(c.reports)} reports on ${c.nights} of ${view.window_nights} nights (${pct(c.recurrence)}). Busiest night: ${c.peak_night}, ${c.peak} reports (${pct(c.peak_share)} of this cell's total).`;}
function update(){
  const f=filter();
  if(f.start>f.end||f.start<'2025-01-01'||f.end>'2025-12-31'||!f.start||!f.end){status('Choose a valid evening-date range within 2025.',true);return;}
  $('apply').disabled=true;status('Updating linked views…');
  worker.postMessage({type:'filter',filter:f,id:++request});
}
worker.onmessage=({data})=>{
  if(data.type==='ready'){
    meta=data.meta;
    for(const cat of meta.categories){const opt=new Option(cat,cat);$('category').add(opt);}
    const a=meta.audit;
    $('audit').textContent=`Snapshot: ${fmt(a.source_rows)} source rows; ${fmt(a.retained_rows)} nighttime rows retained. Retrieved ${meta.provenance.retrieved_at_utc.slice(0,10)}.`;
    for(const id of ['borough','category','width','start','end']){const value=params.get(id);if(value){const el=$(id);if(el.tagName==='SELECT'){if([...el.options].some(o=>o.value===value))el.value=value;}else if(/^2025-\d{2}-\d{2}$/.test(value))el.value=value;}}
    if(baseline){$('map-heading').textContent='Report volume';$('nightly-details').open=true;$('walkthrough').hidden=true;document.querySelector('.skip').href='#maps';}
    if(taskLocations.length)$('walkthrough').hidden=true;
    update();
  }else if(data.type==='view'&&data.id===request){
    const old=view;
    view=data.view;viewMs=data.ms;
    if(old&&(old.borough!==view.borough||old.width!==view.width)){mapTransform=d3.zoomIdentity;selected='';}
    if(pendingCell){selected=pendingCell;pendingCell='';}
    if(!view.cells.some(c=>c.id===selected))selected='';
    render();$('apply').disabled=false;
    status(`${fmt(view.total)} retained reports · ${view.start} through ${view.end} evening dates · 2025 snapshot`);
    window.__afterDark={view,meta,filter:filter(),aggregationMs:viewMs};
  }else if(data.type==='error'){
    $('apply').disabled=false;status(data.message+' Serve this folder over HTTP in a current browser.',true);
  }
};
worker.onerror=()=>status('The data worker failed to load. Serve the dist folder over HTTP, not file://.',true);
worker.postMessage({type:'load'});
fetch('data/population.json').then(r=>{if(!r.ok)throw Error('Benchmark unavailable');return r.json();}).then(data=>{benchmark=data;if(view)renderBoroughs();}).catch(()=>{$('borough-scope').textContent='The fixed borough benchmark could not be loaded. The live filters still support all five boroughs.';});
$('cell-search-form').addEventListener('submit',e=>{e.preventDefault();findArea();});
$('filters').addEventListener('submit',e=>{e.preventDefault();update();});
$('reset').onclick=()=>{HTMLFormElement.prototype.reset.call($('filters'));$('scale').value='linear';$('scatter-scale').value='linear';$('sort').value='reports';selected='';mapTransform=d3.zoomIdentity;update();};
$('clear').onclick=()=>choose('');
$('cell-select').onchange=e=>choose(e.target.value);
$('sort').onchange=renderTable;
$('scale').onchange=renderMaps;
$('scatter-scale').onchange=renderScatter;
$('map-metric').onchange=()=>{const nights=$('map-metric').value==='nights';$('volume-article').hidden=nights;$('nights-article').hidden=!nights;renderMaps();};
$('map-reset').onclick=()=>{mapTransform=d3.zoomIdentity;renderMaps();};
$('show-selected').onclick=()=>focusSelectedMap(true);
$('export').onclick=()=>{
  if(!view)return;
  const rows=view.cells.map(c=>({cell:c.id,first_evening:view.start,last_evening:view.end,borough:view.borough,category:view.category,cell_width_m:view.width,reports:c.reports,reporting_nights:c.nights,window_nights:view.window_nights,recurrence_fraction:c.recurrence,busiest_night:c.peak_night,busiest_night_reports:c.peak,busiest_night_share:c.peak_share,volume_p75:view.population.volume_threshold,night_limit:view.population.night_limit,threshold_screen:view.population.flagged_ids.includes(c.id),similar_volume_screen:view.peers.flagged.some(p=>p.cell===c.id)}));
  const blob=new Blob([d3.csvFormat(rows)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='after-dark-cell-summary.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function choose(id){hideTip();selected=id;renderSelection();renderTimeline();renderHeatmap();renderScatter();renderTable();d3.selectAll('.cell').classed('selected',d=>d.id===selected);renderMapSelection();keepSelectionInView();renderExactData();window.__afterDark.selected=selected;}
function render(){
  $('cell-search-status').textContent='Lookup uses the applied filters above. Enter a grid ID or select a task location.';
  renderWidthComparison();
  renderPopulation();renderBoroughs();
  $('count').textContent=fmt(view.total);$('active').textContent=`${view.active_nights} / ${view.window_nights}`;$('cell-count').textContent=fmt(view.cells.length);
  const select=$('cell-select');select.replaceChildren(new Option('Entire filtered area',''));
  for(const c of [...view.cells].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true})))select.add(new Option(`${areaLabel(c.id)} · ${fmt(c.reports)} reports${baseline?'':' · '+c.nights+' nights'}`,c.id));
  renderMaps();renderSelection();renderTimeline();renderHeatmap();renderScatter();renderTable();renderExactData();
}
function renderWidthComparison(){
  const body=$('width-comparison');body.replaceChildren();
  $('width-scope').textContent=`${view.borough==='ALL'?'All NYC':view.borough} · ${view.category==='ALL'?'All noise categories':view.category} · ${view.start} to ${view.end} · ${view.window_nights} calendar nights`;
  for(const row of view.width_comparison){
    const tr=document.createElement('tr');
    const th=document.createElement('th');th.scope='row';
    const button=document.createElement('button');button.type='button';button.className='secondary';
    button.textContent=fmt(row.width)+' m';button.setAttribute('aria-label',`Show ${row.width} meter cells on the maps`);
    button.setAttribute('aria-pressed',String(row.width===+view.width));
    button.onclick=()=>{for(const k of ['start','end','borough','category'])$(k).value=view[k];$('width').value=row.width;update();};
    th.append(button);tr.append(th);
    for(const value of [fmt(row.total),fmt(row.cells),row.median_nights===null?'No active cells':fmt(row.median_nights),fmt(row.flagged)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}
    body.append(tr);
  }
}
function renderPopulation(){
 const p=view.population,peers=view.peers;
 $('relationship-text').textContent=p.spearman===null?'Correlation unavailable: fewer than two varying observations.':`Volume and nights are related: Spearman ρ = ${p.spearman.toFixed(3)} across ${fmt(p.active_cells)} active cells. This describes ranks, not causation or an independent measure of noise.`;
 $('screen-text').textContent=p.screen_available?`Threshold screen: ${fmt(p.flagged_cells)} / ${fmt(p.active_cells)} active cells (${pct(p.flagged_fraction)}) have ≥ ${d3.format(',.2~f')(p.volume_threshold)} reports and ≤ ${p.night_limit} reporting nights. ${fmt(p.high_volume_cells)} cells meet the volume threshold.`:'Threshold screen unavailable: at least four active cells are required.';
 $('peer-text').textContent=`Similar-volume check: ${peers.flagged_cells} / ${peers.assessed_cells} assessed cells have at most half their peers’ median reporting nights. ${peers.eligible_cells} cells have at least 100 reports; ${peers.unassessed_cells} lack five comparable peers. See definitions below.`;
 const box=$('screen-cells');box.replaceChildren();
 for(const [title,cells] of [['Threshold-screen matches',view.cells.filter(c=>p.flagged_ids.includes(c.id))],['Similar-volume matches',peers.flagged.map(p=>view.cells.find(c=>c.id===p.cell))]]){
  const paragraph=document.createElement('p');paragraph.className='match-list';const strong=document.createElement('strong');strong.textContent=title+': ';paragraph.append(strong);
  if(!cells.length)paragraph.append('None in this scope.');
  for(const c of cells.slice(0,8)){const button=document.createElement('button');button.className='secondary';button.textContent=`${c.id}: ${fmt(c.reports)} reports / ${c.nights} nights`;button.onclick=()=>choose(c.id);paragraph.append(button);}
  if(cells.length>8)paragraph.append(` Showing 8 of ${cells.length}; Download CSV includes all matches.`);box.append(paragraph);
 }
}
function renderBoroughs(){
 if(!benchmark||!view)return;const body=$('borough-rows');body.replaceChildren();
 $('borough-scope').textContent=`Fixed benchmark: all categories, all 365 evening dates in 2025, ${fmt(view.width)} m cells. Date/category filters above do not change these benchmark rows.`;
 for(const row of benchmark.borough_widths.filter(r=>r.width_m===+view.width)){
  const tr=document.createElement('tr'),th=document.createElement('th');th.scope='row';const button=document.createElement('button');button.className='secondary';button.textContent=row.borough==='ALL'?'All NYC':row.borough.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());button.onclick=()=>{HTMLFormElement.prototype.reset.call($('filters'));$('borough').value=row.borough;$('width').value=row.width_m;selected='';update();$('comparison').scrollIntoView({block:'start',behavior:'smooth'});};th.append(button);tr.append(th);
  for(const text of [fmt(row.reports),fmt(row.active_cells),row.spearman===null?'—':row.spearman.toFixed(3),`${row.flagged_cells} / ${row.active_cells} (${pct(row.flagged_fraction)})`]){const td=document.createElement('td');td.textContent=text;tr.append(td);}body.append(tr);
 }
}
function renderSelection(){
  $('cell-select').value=selected;
  $('find-cell').disabled=false;$('cell-search').value=selected;$('cell-search').removeAttribute('aria-invalid');renderTaskLocations();
  const c=view.cells.find(c=>c.id===selected);
  $('show-selected').disabled=!c;
  $('map-selection').textContent=c?`${areaLabel(c.id)} · ${fmt(c.reports)} reports${baseline?'':' on '+c.nights+' nights'} · outlined on the map`:'Entire filtered area · select a scatterplot point, map area, or grid ID to highlight its location.';
  const reference=view.borough==='MANHATTAN'&&+view.width===500&&view.category==='ALL'&&view.start==='2025-01-01'&&view.end==='2025-12-31';
  for(const [id,cell] of [['example-a','3:-8'],['example-b','1:0']])$(id).setAttribute('aria-pressed',String(reference&&selected===cell));
  $('comparison-scope').textContent=`${view.borough==='ALL'?'All NYC':view.borough} · ${view.start} to ${view.end} · ${view.category} · ${fmt(view.width)} m · ${c?'Selected '+(taskLabel(selected)?'Area '+taskLabel(selected):reference&&selected==='3:-8'?'A':reference&&selected==='1:0'?'B':selected)+': '+fmt(c.reports)+' reports / '+c.nights+' nights':'Select a cell to inspect its timing'}`;
  $('selection-text').replaceChildren();
  if(c){const strong=document.createElement('strong');strong.textContent=areaLabel(c.id)+': ';$('selection-text').append(strong,baseline?`${fmt(c.reports)} reports. See individual evenings in the nightly table.`:`${fmt(c.reports)} reports on ${c.nights} of ${view.window_nights} nights (${pct(c.recurrence)}). Busiest night accounts for ${pct(c.peak_share)}.`);}
  else $('selection-text').textContent=view.total?'Showing the entire filtered area. Select a cell to inspect its recurrence and timing.':'No retained reports match these filters. Change the category, borough, or date range.';
}
function legend(id,color,max,unit,log=false){
  const container=$(id);container.replaceChildren();
  const low=document.createElement('span');low.textContent='0';
  const gradient=document.createElement('span');gradient.className='gradient';gradient.style.background=`linear-gradient(to right,${d3.range(11).map(i=>color(log?Math.expm1(i/10*Math.log1p(max)):i/10*max)).join(',')})`;
  const high=document.createElement('span');high.textContent=`${max>=10?fmt(Math.round(max)):d3.format('.2f')(max)} ${unit}${log?' (log1p)':''}`;
  container.append(low,gradient,high);
}
function renderMaps(){
  if(!view)return;
  const W=($('volume-article').hidden?$('nights-map').clientWidth:$('volume-map').clientWidth)||600,H=420,margin=25;
  let bounds;
  if(view.cells.length){
    const xs=view.cells.map(c=>c.x),ys=view.cells.map(c=>c.y);
    bounds=[d3.min(xs)-1300,d3.max(xs)+1300,d3.min(ys)-1300,d3.max(ys)+1300];

  }else bounds=[-6000,8000,-6000,15000];
  const [xmin,xmax,ymin,ymax]=bounds,k=Math.min((W-margin*2)/(xmax-xmin),(H-margin*2)/(ymax-ymin));
  const px=x=>W/2+(x-(xmin+xmax)/2)*k,py=y=>H/2-(y-(ymin+ymax)/2)*k;
  mapFrame={W,H,px,py};
  const linear=$('scale').value==='linear',maxReports=d3.max(view.cells,c=>c.reports)||1,maxNights=d3.max(view.cells,c=>c.nights)||1;
  const colors=[linear?d3.scaleSequential(d3.interpolateYlOrBr).domain([0,maxReports]):d3.scaleSequential(t=>d3.interpolateYlOrBr(t)).domain([0,Math.log1p(maxReports)]),d3.scaleSequential(d3.interpolateBlues).domain([0,maxNights])];
  const colorVolume=n=>colors[0](linear?n:Math.log1p(n));
  legend('volume-legend',colorVolume,maxReports,'reports',!linear);legend('nights-legend',colors[1],maxNights,'nights');
  const svgs=[];
  ['volume-map','nights-map'].forEach((id,index)=>{
    const svg=d3.select('#'+id).attr('viewBox',`0 0 ${W} ${H}`);svg.selectAll('*').remove();svgs.push(svg);
    const clip=id+'-clip';svg.append('defs').append('clipPath').attr('id',clip).append('rect').attr('width',W).attr('height',H);
    const world=svg.append('g').attr('clip-path',`url(#${clip})`).append('g').attr('class','world').attr('transform',mapTransform);
    for(const shape of meta.boundaries){
      const path=shape.rings.map(r=>'M'+r.map(([x,y])=>`${px(x)},${py(y)}`).join('L')+'Z').join('');
      world.append('path').attr('d',path).attr('fill','#f4f3ec').attr('fill-rule','evenodd').attr('stroke','#a3b2b6').attr('stroke-width',.65).attr('vector-effect','non-scaling-stroke');
    }
    const radius=view.width/Math.sqrt(3);
    world.selectAll('.cell').data(view.cells).join('path').attr('class',c=>'cell'+(c.id===selected?' selected':''))
      .attr('d',c=>'M'+d3.range(6).map(i=>{const a=(60*i-30)*Math.PI/180;return `${px(c.x+radius*Math.cos(a))},${py(c.y+radius*Math.sin(a))}`;}).join('L')+'Z')
      .attr('fill',c=>index?colors[1](c.nights):colorVolume(c.reports))
      .on('mousemove',(e,c)=>showTip(e,tipCell(c))).on('mouseleave',hideTip).on('click',(e,c)=>{if(!e.defaultPrevented)choose(c.id);})
      .append('title').text(tipCell);
    const labels=[['MANHATTAN',-73.966,40.802],['BROOKLYN',-73.95,40.65],['QUEENS',-73.81,40.74],['BRONX',-73.87,40.86],['STATEN ISLAND',-74.15,40.58]];
    for(const [text,lon,lat] of labels){const x=(lon+74)*111320*Math.cos(40.75*Math.PI/180),y=(lat-40.75)*111320;
      if(x>xmin&&x<xmax&&y>ymin&&y<ymax)world.append('text').attr('class','borough-label').attr('x',px(x)).attr('y',py(y)).attr('text-anchor','middle').attr('paint-order','stroke').attr('stroke','#f7f6f1').attr('stroke-width',3/mapTransform.k).attr('font-weight',700).style('font-size',12/mapTransform.k+'px').text(text);
    }
    const bar=1000*k;
    world.append('path').attr('d',`M${px(xmin+700)},${py(ymin+400)}h${bar}`).attr('stroke','#172e3b').attr('stroke-width',2);
    world.append('text').attr('x',px(xmin+700)).attr('y',py(ymin+400)-6).text('1 km');
    svg.append('text').attr('x',W-25).attr('y',22).attr('font-weight',700).text('N ↑');
    if(!view.total)svg.append('text').attr('class','empty-label').attr('x',W/2).attr('y',H/2).attr('text-anchor','middle').text('No retained reports');
  });
  const zoom=d3.zoom().scaleExtent([1,12]).on('zoom',event=>{
    if(syncing)return;syncing=true;mapTransform=event.transform;
    for(const svg of svgs){svg.select('.world').attr('transform',mapTransform);svg.property('__zoom',mapTransform);svg.selectAll('.borough-label').style('font-size',12/mapTransform.k+'px').attr('stroke-width',3/mapTransform.k);}
    syncing=false;renderMapSelection();
  });
  svgs.forEach(svg=>svg.call(zoom).call(zoom.transform,mapTransform).on('dblclick.zoom',null));
  renderMapSelection();
}
function selectionCallout(svg,cx,cy,text,W,H,className){
  const boxWidth=Math.min(W-16,text.length*7.3+24),boxHeight=30;
  const bx=Math.max(8,Math.min(W-boxWidth-8,cx+24)),by=cy>58?cy-49:Math.min(H-boxHeight-8,cy+23);
  const g=svg.append('g').attr('class',className).attr('pointer-events','none').attr('aria-hidden','true');
  const leader=`M${cx},${cy}L${Math.max(bx,Math.min(bx+boxWidth,cx+24))},${by+boxHeight/2}`;
  g.append('path').attr('d',leader).attr('fill','none').attr('stroke','white').attr('stroke-width',6);
  g.append('path').attr('d',leader).attr('fill','none').attr('stroke','#102f3d').attr('stroke-width',2);
  g.append('circle').attr('class','selection-halo').attr('cx',cx).attr('cy',cy).attr('r',11).attr('fill','none').attr('stroke','white').attr('stroke-width',7);
  g.append('circle').attr('cx',cx).attr('cy',cy).attr('r',10).attr('fill','none').attr('stroke','#102f3d').attr('stroke-width',3);
  g.append('rect').attr('x',bx).attr('y',by).attr('width',boxWidth).attr('height',boxHeight).attr('rx',5).attr('fill','#102f3d').attr('stroke','white').attr('stroke-width',2);
  g.append('text').attr('x',bx+12).attr('y',by+20).style('fill','white').style('font-size','13px').attr('font-weight',700).text(text);
}
function selectedLabel(){return 'Selected · '+(taskLabel(selected)?'Area '+taskLabel(selected):selected);}
function renderMapSelection(){
  if(!mapFrame)return;const c=view.cells.find(c=>c.id===selected),{W,H,px,py}=mapFrame;
  for(const id of ['volume-map','nights-map']){
    const svg=d3.select('#'+id);svg.selectAll('.map-selection-callout,.map-task-label').remove();
    if(taskLocations.length&&view.borough===taskBorough&&+view.width===taskWidth){
      for(const [label,tid] of taskLocations){
        const tc=view.cells.find(cell=>cell.id===tid);if(!tc)continue;
        const [tx,ty]=mapTransform.apply([px(tc.x),py(tc.y)]);
        if(tx>=0&&tx<=W&&ty>=0&&ty<=H){
          const g=svg.append('g').attr('class','map-task-label').attr('pointer-events','none').attr('aria-hidden','true');
          g.append('circle').attr('cx',tx).attr('cy',ty).attr('r',11).attr('fill','#102f3d').attr('stroke','white').attr('stroke-width',2);
          g.append('text').attr('x',tx).attr('y',ty+4.5).attr('text-anchor','middle').style('fill','white').style('font-size','12px').attr('font-weight',800).text(label);
        }
      }
    }
    if(!c)continue;
    const [x,y]=mapTransform.apply([px(c.x),py(c.y)]);
    if(x>=0&&x<=W&&y>=0&&y<=H)selectionCallout(svg,x,y,selectedLabel(),W,H,'map-selection-callout');
    else svg.append('g').attr('class','map-selection-callout').append('text').attr('x',12).attr('y',H-12).attr('font-weight',700).style('fill','#102f3d').text('Selection off-screen · use Show selected area');
  }
}
function focusSelectedMap(zoomIn=false){
  const c=view?.cells.find(c=>c.id===selected);if(!c||!mapFrame)return;
  const {W,H,px,py}=mapFrame,k=zoomIn?Math.max(3,mapTransform.k):mapTransform.k;
  mapTransform=d3.zoomIdentity.translate(W/2-k*px(c.x),H/2-k*py(c.y)).scale(k);renderMaps();
}
function keepSelectionInView(){
  const c=view?.cells.find(c=>c.id===selected);if(!c||!mapFrame)return;
  const {W,H,px,py}=mapFrame,[x,y]=mapTransform.apply([px(c.x),py(c.y)]);
  if(x<20||x>W-20||y<20||y>H-20)focusSelectedMap();
}
function chart(id,height=240){const width=$(id).clientWidth||600;const svg=d3.select('#'+id).attr('viewBox',`0 0 ${width} ${height}`);svg.selectAll('*').remove();return{svg,width,height};}
const focus=()=>view.cells.find(c=>c.id===selected)||view;
function renderTimeline(){
  const {svg,width:W,height:H}=chart('timeline'),m={left:44,right:16,top:12,bottom:37},c=focus();
  const data=view.days.map((day,i)=>({date:d3.utcParse('%Y-%m-%d')(day),day,value:c.daily[i]}));
  const start=data[0].date,end=d3.utcDay.offset(data.at(-1).date,1);
  const x=d3.scaleUtc().domain([start,end]).range([m.left,W-m.right]),y=d3.scaleLinear().domain([0,d3.max(c.daily)||1]).nice().range([H-m.bottom,m.top]);
  svg.append('g').attr('transform',`translate(0,${H-m.bottom})`).call(d3.axisBottom(x).ticks(Math.max(2,Math.floor(W/100))).tickFormat(d=>d3.utcFormat('%b %d')(d)+(d.getUTCFullYear()!==2025?' ’'+String(d.getUTCFullYear()).slice(2):'')));
  svg.append('g').attr('transform',`translate(${m.left},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(d3.format('~s')));
  svg.append('text').attr('x',m.left).attr('y',10).text('Reports');
  svg.selectAll('.night-bar').data(data).join('rect').attr('class','night-bar').attr('x',d=>x(d.date)).attr('y',d=>y(d.value)).attr('width',Math.max(.5,(W-m.left-m.right)/data.length-.2)).attr('height',d=>H-m.bottom-y(d.value)).attr('fill','#177b88');
  const brush=d3.brushX().extent([[m.left,m.top],[W-m.right,H-m.bottom]]).on('end',event=>{
    if(!event.sourceEvent||!event.selection)return;
    const [a,b]=event.selection;if(b-a<3)return;
    const lo=Math.max(0,Math.min(data.length-1,Math.floor((a-m.left)/(W-m.left-m.right)*data.length)));
    const hi=Math.max(lo,Math.min(data.length-1,Math.ceil((b-m.left)/(W-m.left-m.right)*data.length)-1));
    $('start').value=view.days[lo];$('end').value=view.days[hi];update();
  });
  svg.append('g').attr('class','brush').call(brush).on('mousemove',e=>{const xx=d3.pointer(e)[0],i=Math.max(0,Math.min(data.length-1,Math.floor((xx-m.left)/(W-m.left-m.right)*data.length)));showTip(e,`${data[i].day} evening: ${fmt(data[i].value)} reports${selected?' in cell '+selected:' across the filtered area'}. Drag to filter dates.`);}).on('mouseleave',hideTip);
  const max=d3.max(c.daily)||0,peak=view.days[c.daily.lastIndexOf(max)];
  $('peak-note').textContent=max?`${selected?'Selected cell':'Entire filtered area'} · Busiest night: ${peak}, ${fmt(max)} reports (${pct(max/(c.reports||view.total))} of total).`:'No retained reports in the selected period.';
}
function renderHeatmap(){
  $('heatmap-selection').textContent=selected?areaLabel(selected)+' · '+fmt(focus().reports)+' reports on '+focus().nights+' nights':'Entire filtered area · click a scatterplot point to inspect one area';
  const {svg,width:W}=chart('heatmap'),c=focus(),m={left:43,right:6,top:8,bottom:30};
  const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],hours=['18','19','20','21','22','23','00','01','02','03','04','05'];
  const values=c.hours.map((n,i)=>({w:Math.floor(i/12),h:i%12,n,value:view.weekdays[Math.floor(i/12)]?n/view.weekdays[Math.floor(i/12)]:null}));
  const x=d3.scaleBand().domain(d3.range(12)).range([m.left,W-m.right]).padding(.06),y=d3.scaleBand().domain(d3.range(7)).range([m.top,206]).padding(.07);
  const max=d3.max(values,d=>d.value)||1,color=d3.scaleSequential(d3.interpolatePuBuGn).domain([0,max]);
  svg.append('g').attr('transform','translate(0,210)').call(d3.axisBottom(x).tickFormat(i=>hours[i]).tickSize(0));
  svg.append('g').attr('transform',`translate(${m.left-5},0)`).call(d3.axisLeft(y).tickFormat(i=>weekdays[i]).tickSize(0));svg.selectAll('.domain').remove();
  svg.selectAll('.hour').data(values).join('rect').attr('class','hour').attr('x',d=>x(d.h)).attr('y',d=>y(d.w)).attr('width',x.bandwidth()).attr('height',y.bandwidth()).attr('fill',d=>d.value===null?'#b9c0c3':color(d.value)).on('mousemove',(e,d)=>showTip(e,`${weekdays[d.w]} evening, ${hours[d.h]}:00 clock hour: ${d.n} reports across ${view.weekdays[d.w]} matching evening dates. ${d.value===null?'No matching dates':d3.format('.2f')(d.value)+' reports per matching date'}.`)).on('mouseleave',hideTip).append('title').text(d=>`${weekdays[d.w]} ${hours[d.h]}h: ${d.n} reports; ${d.value===null?'unavailable':d3.format('.2f')(d.value)+' per matching date'}`);
  svg.append('text').attr('x',W/2).attr('y',239).attr('text-anchor','middle').text('Local clock hour (18:00–05:59)');
  legend('hour-legend',color,max,'reports / matching evening');
}
function renderScatter(){
  const {svg,width:W,height:H}=chart('scatter',390),m={left:55,right:25,top:W<450?48:28,bottom:46},log=$('scatter-scale').value==='log';
  const x=(log?d3.scaleSymlog():d3.scaleLinear()).domain([0,d3.max(view.cells,c=>c.reports)||1]).nice().range([m.left,W-m.right]);
  const y=d3.scaleLinear().domain([0,view.window_nights]).range([H-m.bottom,m.top]);
  svg.append('g').attr('transform',`translate(0,${H-m.bottom})`).call(d3.axisBottom(x).ticks(5).tickFormat(d3.format('~s')));
  svg.append('g').attr('transform',`translate(${m.left},0)`).call(d3.axisLeft(y).ticks(Math.min(5,view.window_nights)).tickFormat(d3.format('d')));
  svg.append('text').attr('x',m.left).attr('y',12).text('Distinct reporting nights');
  svg.append('text').attr('x',W/2).attr('y',H-2).attr('text-anchor','middle').text('Reports'+(log?' (symlog scale)':''));
  const flagged=new Set(view.population.flagged_ids),p=view.population;
  if(p.screen_available){svg.append('path').attr('d',`M${x(p.volume_threshold)},${m.top}V${H-m.bottom}M${m.left},${y(p.night_limit)}H${W-m.right}`).attr('fill','none').attr('stroke','#a65b19').attr('stroke-dasharray','5 4').attr('opacity',.8);svg.append('text').attr('x',W-m.right).attr('y',W<450?32:18).attr('text-anchor','end').text(`Screen: ≥ ${d3.format(',.2~f')(p.volume_threshold)} reports; ≤ ${p.night_limit} nights`);}
  svg.selectAll('.point').data(view.cells).join('path').attr('class','point').attr('transform',c=>`translate(${x(c.reports)},${y(c.nights)})`).attr('d',c=>d3.symbol().type(flagged.has(c.id)?d3.symbolDiamond:d3.symbolCircle).size(c.id===selected?130:flagged.has(c.id)?65:38)()).attr('fill',c=>flagged.has(c.id)?'#a95117':'#307184').attr('fill-opacity',c=>c.id===selected?1:.45).attr('stroke',c=>c.id===selected?'#101820':flagged.has(c.id)?'#66330b':'none').attr('stroke-width',c=>c.id===selected?2.5:1).style('cursor','pointer').on('mousemove',(e,c)=>showTip(e,tipCell(c))).on('mouseleave',hideTip).on('click',(e,c)=>choose(c.id));
  const reference=view.borough==='MANHATTAN'&&+view.width===500&&view.category==='ALL'&&view.start==='2025-01-01'&&view.end==='2025-12-31';
  if(reference)for(const [id,label] of [['3:-8','A'],['1:0','B']]){const c=view.cells.find(c=>c.id===id);if(c)svg.append('text').attr('x',x(c.reports)+10).attr('y',y(c.nights)+4).attr('font-weight',800).style('font-size','16px').text(label);}
  if(taskLocations.length&&view.borough===taskBorough&&+view.width===taskWidth){
    for(const [label,tid] of taskLocations){
      const tc=view.cells.find(cell=>cell.id===tid);if(!tc)continue;
      const tx=x(tc.reports),ty=y(tc.nights),left=tx>m.left+30;
      const g=svg.append('g').attr('class','scatter-task-label').attr('pointer-events','none').attr('aria-hidden','true');
      g.append('circle').attr('cx',tx).attr('cy',ty).attr('r',6.5).attr('fill','none').attr('stroke','#102f3d').attr('stroke-width',2);
      g.append('text').attr('x',left?tx-10:tx+10).attr('y',ty+4).attr('text-anchor',left?'end':'start').attr('paint-order','stroke').attr('stroke','white').attr('stroke-width',4).style('fill','#102f3d').style('font-size','14px').attr('font-weight',800).text(label);
    }
  }
  const chosen=view.cells.find(c=>c.id===selected);if(chosen)selectionCallout(svg,x(chosen.reports),y(chosen.nights),selectedLabel(),W,H,'scatter-selection-callout');
  if(!view.total)svg.append('text').attr('x',W/2).attr('y',H/2).attr('text-anchor','middle').text('No retained reports');
}
function renderTable(){
  if(!view)return;const sort=$('sort').value,rows=[...view.cells].sort((a,b)=>b[sort]-a[sort]||b.reports-a.reports).slice(0,10),body=$('ranking');body.replaceChildren();
  for(const c of rows){const row=document.createElement('tr');row.className=c.id===selected?'selected':'';const name=document.createElement('td'),button=document.createElement('button');button.textContent=areaLabel(c.id);button.setAttribute('aria-label','Inspect '+areaLabel(c.id));button.onclick=()=>choose(c.id);name.append(button);row.append(name);for(const value of [fmt(c.reports),`${c.nights} / ${view.window_nights}`,pct(c.peak_share)]){const td=document.createElement('td');td.textContent=value;row.append(td);}body.append(row);}
  if(!rows.length){const row=body.insertRow();const td=row.insertCell();td.colSpan=4;td.textContent='No retained reports match these filters.';}
}
window.addEventListener('resize',()=>{clearTimeout(renderTimer);renderTimer=setTimeout(()=>{if(view)render();},150);});

// Exact tables give keyboard and assistive-technology users the plotted values.
function renderExactData(){
  const c=focus(), body=$('daily-table');body.replaceChildren();
  $('nightly-caption').textContent=(selected?'Cell '+selected:'Entire filtered area')+' · '+view.start+' to '+view.end;
  view.days.forEach((day,i)=>{const row=body.insertRow();row.insertCell().textContent=day;row.insertCell().textContent=fmt(c.daily[i]);});
  const hours=$('hours-table');hours.replaceChildren();
  c.hours.forEach((n,i)=>{const w=Math.floor(i/12),den=view.weekdays[w],row=hours.insertRow();for(const value of [['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][w],String((i%12+18)%24).padStart(2,'0')+':00',fmt(n),den,den?d3.format('.3f')(n/den):'—'])row.insertCell().textContent=value;});
}
$('daily-export').onclick=()=>{if(!view)return;const c=focus(),rows=view.days.map((day,i)=>({evening_date:day,reports:c.daily[i],cell:selected||'ALL',borough:view.borough,category:view.category,cell_width_m:view.width}));const url=URL.createObjectURL(new Blob([d3.csvFormat(rows)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='nyc-after-dark-nightly.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
for(const [id,cell] of [['example-a','3:-8'],['example-b','1:0']])$(id).onclick=()=>{HTMLFormElement.prototype.reset.call($('filters'));pendingCell=cell;$('scale').value='linear';mapTransform=d3.zoomIdentity;update();};
