/* Descriptive statistics; same explicit rules as the independent Python module. */
(function(root){
 function quantile(a,p){if(!a.length)return null;const b=[...a].sort((x,y)=>x-y),i=(b.length-1)*p,k=Math.floor(i);return b[k]+(b[Math.min(k+1,b.length-1)]-b[k])*(i-k);}
 function ranks(a){const order=a.map((_,i)=>i).sort((i,j)=>a[i]-a[j]),out=Array(a.length);for(let i=0;i<order.length;){let j=i+1;while(j<order.length&&a[order[j]]===a[order[i]])j++;for(let k=i;k<j;k++)out[order[k]]=(i+j-1)/2+1;i=j;}return out;}
 function correlation(a,b){if(a.length<2)return null;const ma=a.reduce((x,y)=>x+y,0)/a.length,mb=b.reduce((x,y)=>x+y,0)/b.length;let va=0,vb=0,cov=0;for(let i=0;i<a.length;i++){va+=(a[i]-ma)**2;vb+=(b[i]-mb)**2;cov+=(a[i]-ma)*(b[i]-mb);}return va&&vb?cov/Math.sqrt(va*vb):null;}
 function populationSummary(cells,window=365,q=.75,fraction=.25){
  const v=cells.map(c=>c.reports),n=cells.map(c=>c.nights),threshold=quantile(v,q),limit=Math.floor(window*fraction),high=cells.length>=4?cells.filter(c=>c.reports>=threshold):[],flagged=high.filter(c=>c.nights<=limit);
  return {active_cells:cells.length,reports:v.reduce((a,b)=>a+b,0),median_nights:quantile(n,.5),pearson:correlation(v,n),spearman:correlation(ranks(v),ranks(n)),volume_quantile:q,volume_threshold:threshold,night_fraction:fraction,night_limit:limit,high_volume_cells:high.length,flagged_cells:flagged.length,flagged_fraction:cells.length?flagged.length/cells.length:null,flagged_high_volume_fraction:high.length?flagged.length/high.length:null,flagged_reports:flagged.reduce((a,c)=>a+c.reports,0),screen_available:cells.length>=4,flagged_ids:flagged.map(c=>c.id).sort()};
 }
 function peerSummary(cells){const eligible=cells.filter(c=>c.reports>=100).sort((a,b)=>a.reports-b.reports||a.id.localeCompare(b.id)),flagged=[];let assessed=0;
  for(const c of eligible){const peers=eligible.filter(p=>p.id!==c.id&&p.reports>=.8*c.reports&&p.reports<=1.2*c.reports).map(p=>p.nights);if(peers.length<5)continue;assessed++;const median=quantile(peers,.5);if(c.nights<=.5*median)flagged.push({cell:c.id,reports:c.reports,nights:c.nights,peer_count:peers.length,peer_median_nights:median});}
  return {eligible_cells:eligible.length,assessed_cells:assessed,unassessed_cells:eligible.length-assessed,flagged_cells:flagged.length,flagged_fraction:assessed?flagged.length/assessed:null,flagged};
 }
 root.populationSummary=populationSummary;root.peerSummary=peerSummary;if(typeof module!=='undefined')module.exports={populationSummary,peerSummary,quantile,ranks,correlation};
})(globalThis);
