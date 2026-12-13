(() => {
  const put = (id,value) => {document.getElementById('show-'+id).textContent=value;};
  const form = document.getElementById('show-download');
  const input = form.elements.pair;
  form.onsubmit = event => {
    event.preventDefault();
    location.href='/api/show/'+Number(input.value)+'.pgn';
  };
  async function refresh() {
    try {
      const response = await fetch('/api/show');
      if (!response.ok) throw Error();
      const {checkpoint:s,updated} = await response.json();
      if (!s) {put('status','Waiting'); return;}
      const totals = s.ldw.slice(), bins = s.bins.slice();
      for (let i=0;i<s.pending.length;i+=2) {
        const a=s.pending[i].points,b=s.pending[i+1].points;
        totals[a]++; totals[b]++; bins[a+b]++;
      }
      put('status',s.decision || (Date.now()-Date.parse(updated)>300000 ? 'Stale' : 'Running'));
      put('games',s.pair*2);
      put('pairs',s.pair);
      put('score',s.pair ? (50*(totals[2]+totals[1]/2)/s.pair).toFixed(2)+'%' : '—');
      ['losses','draws','wins'].forEach((id,i)=>put(id,totals[i]));
      put('time',new Date(updated).toLocaleString());
      put('seed',s.seed);
      put('clock',s.tc ? s.tc+' · '+Math.round(s.nps).toLocaleString()+' NPS' : '—');
      put('batch','LLR @ '+s.batch*32);
      put('bins',bins.join(' · '));
      put('lower',(s.lower ?? -Math.log(19)).toFixed(3));
      put('upper',(s.upper ?? Math.log(19)).toFixed(3));
      put('llr',s.llr.toFixed(3));
      if (s.pair) {
        if (!input.max || (input.value===input.max && document.activeElement!==input)) input.value=s.pair;
        input.max=s.pair;
        input.disabled=form.querySelector('button').disabled=false;
      }
    } catch {put('status','Unavailable');}
  }
  refresh();
  setInterval(()=>{if (!document.hidden) refresh();},15000);
})();
