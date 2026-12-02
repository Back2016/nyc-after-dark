/* Pure aggregation shared by the browser worker and automated verification. */
(function (root) {
  function aggregate(data, filter) {
    const {start, end, borough, category, width} = filter;
    const first = data.days.indexOf(start), last = data.days.indexOf(end);
    if (first < 0 || last < first || ![250,500,1000].includes(+width)) throw Error('Choose an evening-date range within 2025.');
    const b = data.boroughs.indexOf(borough), cat = data.categories.indexOf(category);
    if ((b < 0 && borough !== 'ALL') || (cat < 0 && category !== 'ALL')) throw Error('Unknown filter.');
    const cellColumn = {250:3, 500:4, 1000:5}[width], catalog = data.cells[width];
    const cells = new Map(), daily = Array(last-first+1).fill(0), hours = Array(84).fill(0);
    const categories = {}, weekdays = Array(7).fill(0);
    for (let i=first;i<=last;i++) weekdays[(i+2)%7]++;
    let total = 0;
    for (const row of data.records) {
      const [day, c, bo] = row;
      if (day < first || day > last || (b >= 0 && b !== bo) || (cat >= 0 && cat !== c)) continue;
      const idx = row[cellColumn], n=row[7], hour=row[6], dow=(day+2)%7;
      let cell = cells.get(idx);
      if (!cell) {
        const [id,x,y] = catalog[idx];
        cell={id,x,y,reports:0,nights:0,daily:Array(last-first+1).fill(0),hours:Array(84).fill(0)};
        cells.set(idx,cell);
      }
      cell.reports+=n; cell.daily[day-first]+=n; cell.hours[dow*12+hour]+=n;
      daily[day-first]+=n; hours[dow*12+hour]+=n; total+=n;
      categories[data.categories[c]]=(categories[data.categories[c]]||0)+n;
    }
    for (const cell of cells.values()) {
      cell.nights=cell.daily.filter(n=>n>0).length;
      cell.recurrence=cell.nights/daily.length;
      cell.peak=Math.max(...cell.daily);
      cell.peak_share=cell.peak/cell.reports;
      // Match Python's deterministic tie break: latest equally busy night.
      cell.peak_night=data.days[first+cell.daily.lastIndexOf(cell.peak)];
    }
    return {...filter, window_nights:daily.length, days:data.days.slice(first,last+1),
      cells:[...cells.values()].sort((a,b)=>b.reports-a.reports||(a.id<b.id?-1:a.id>b.id?1:0)),
      daily,hours,categories,total,weekdays,active_nights:daily.filter(n=>n>0).length};
  }
  root.aggregate=aggregate;
  if(typeof module!=='undefined') module.exports={aggregate};
})(globalThis);
