(() => {
  const put = (id,value) => {document.getElementById('show-'+id).textContent=value;};
  const url = new URL(location.href);
  const run = url.searchParams.get('run');
  const query = run ? '?'+new URLSearchParams({run}) : '';
  const menu = document.getElementById('show-run');
  const runLabels = ({es:['Actual','Archivada'],zh:['当前','已归档'],en:['Current run','Archived']})[document.documentElement.lang.slice(0,2)] || ['Current run','Archived'];
  let archived = Boolean(run);
  menu.onchange = () => {
    if (menu.value) url.searchParams.set('run',menu.value);
    else url.searchParams.delete('run');
    location.href = url.href;
  };
  async function loadRuns() {
    const response = await fetch('/api/show/runs');
    if (!response.ok) throw Error();
    const {current,runs} = await response.json();
    archived = Boolean(run && run !== current);
    menu.add(new Option(runLabels[0],''));
    for (const item of runs) {
      if (item.series === current) continue;
      const name = item.series.replace(/-stc-1$/, '').replaceAll('-', ' ');
      menu.add(new Option(name+' · '+new Date(item.updated).toLocaleDateString(),item.series));
    }
    if (archived) menu.value = run;
    document.getElementById('show-run-field').hidden = false;
  }
  const form = document.getElementById('show-download');
  const input = form.elements.pair;
  form.onsubmit = event => {
    event.preventDefault();
    location.href='/api/show/'+Number(input.value)+'.pgn'+query;
  };
  async function refresh() {
    try {
      const response = await fetch('/api/show'+query);
      if (!response.ok) throw Error();
      const {checkpoint:s,updated,fleet,buffered} = await response.json();
      if (!s) {put('status','Waiting'); return;}
      const totals = s.ldw.slice(), bins = s.bins.slice();
      for (let i=0;i<s.pending.length;i+=2) {
        const a=s.pending[i].points,b=s.pending[i+1].points;
        totals[a]++; totals[b]++; bins[a+b]++;
      }
      put('status',s.decision || (archived ? runLabels[1] : Date.now()-Date.parse(updated)>300000 ? 'Stale' : 'Running'));
      put('games',s.pair*2);
      put('pairs',s.pair);
      put('score',s.pair ? (50*(totals[2]+totals[1]/2)/s.pair).toFixed(2)+'%' : '—');
      ['losses','draws','wins'].forEach((id,i)=>put(id,totals[i]));
      put('time',new Date(updated).toLocaleString());
      put('seed',s.seed);
      const labels = ({es:['Partidas simultáneas','pares en espera','Último par'],zh:['并行对局','待计分对局组','上一组'],en:['Match slots','pairs awaiting scoring','Last pair']})[document.documentElement.lang.slice(0,2)] || ['Match slots','pairs awaiting scoring','Last pair'];
      if (fleet && !archived) put('fleet',labels[0]+' '+fleet.active+'/'+fleet.capacity+' · '+buffered+' '+labels[1]);
      put('clock',s.tc ? labels[2]+' · '+s.tc+' · '+Math.round(s.nps).toLocaleString()+' NPS' : '—');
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
  loadRuns().catch(()=>{}).then(()=>{
    document.getElementById('show-build').hidden = archived;
    refresh();
    if (!archived) setInterval(()=>{if (!document.hidden) refresh();},15000);
  });
})();
