importScripts('aggregate.js','population.js');
let dataset;
self.onmessage=async ({data})=>{
  try {
    if(data.type==='load'){
      const response=await fetch('data/snapshot.json.gz');
      if(!response.ok) throw Error('The bundled data snapshot could not be loaded.');
      const bytes=await response.arrayBuffer();
      const arr=new Uint8Array(bytes);
      const text=arr[0]===31&&arr[1]===139
        ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
        : new TextDecoder().decode(bytes);
      dataset=JSON.parse(text);
      const {records,cells,...meta}=dataset;
      self.postMessage({type:'ready',meta,bytes:bytes.byteLength});
    }else{
      const started=performance.now();
      const view=aggregate(dataset,data.filter);
      view.population=populationSummary(view.cells,view.window_nights);
      view.peers=peerSummary(view.cells);
      // Compare identical filters at every supported width; only compact summaries cross the worker boundary.
      view.width_comparison=[250,500,1000].map(width=>{
        const v=width===+data.filter.width?view:aggregate(dataset,{...data.filter,width});
        const nights=v.cells.map(c=>c.nights).sort((a,b)=>a-b), n=nights.length;
        const population=width===+data.filter.width?view.population:populationSummary(v.cells,v.window_nights);
        return {width,total:v.total,cells:n,median_nights:n?(n%2?nights[(n-1)/2]:(nights[n/2-1]+nights[n/2])/2):null,flagged:population.flagged_cells,spearman:population.spearman};
      });
      self.postMessage({type:'view',id:data.id,view,ms:performance.now()-started});
    }
  }catch(error){self.postMessage({type:'error',id:data.id,message:error.message});}
};
