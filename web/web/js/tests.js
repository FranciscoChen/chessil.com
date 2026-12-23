(() => {
  const el = (tag,props={},...children) => {
    const node = Object.assign(document.createElement(tag),props);
    node.append(...children.filter(child=>child!=null));
    return node;
  };
  const post = async (url,body={}) => {
    const response = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw Error(data.error || 'Request failed. Try again.');
    return data;
  };

  const form = document.querySelector('[data-new-test]');
  if (form) {
    const error = form.querySelector('[data-form-error]');
    const tuning = form.querySelector('[data-spsa]');
    form.elements.kind.onchange = () => { tuning.hidden = tuning.disabled = form.elements.kind.value!=='spsa'; };
    // A fast tune plays a fifth of the games.
    form.elements.tc.onchange = () => { form.elements.games.value = form.elements.tc.value==='fast' ? 12000 : 60000; };
    fetch('/admin/api/tests/repository').then(response=>response.json()).then(({repository})=>{
      if (!repository || form.elements.repo.value) return;
      form.elements.repo.value = repository;
      form.elements.remember.checked = true;
      form.elements.branch.focus();
    }).catch(()=>{});
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      button.disabled = true;
      error.hidden = true;
      try {
        const {id} = await post('/admin/api/tests',{...Object.fromEntries(new FormData(form)),remember:form.elements.remember.checked});
        location.href = '/admin/tests?id='+id;
      } catch (failure) {
        error.textContent = failure.message;
        error.hidden = false;
        button.disabled = false;
      }
    };
    return;
  }

  const main = document.querySelector('[data-tests]');
  if (!main) return;
  const selected = Number(new URL(location.href).searchParams.get('id')) || null;
  const bound = Math.log(19);
  const groups = {active:['active'],paused:['paused'],finished:['finished','stopped'],failed:['failed']};
  let filter = 'active', tests = [];

  const sign = x => (x>0 ? '+' : x<0 ? '−' : '')+Math.abs(x).toFixed(1);
  const elo = s => s<=0 ? -Infinity : s>=1 ? Infinity : -400*Math.log10(1/s-1);
  const erf = x => {
    const t = 1/(1+.3275911*Math.abs(x));
    const y = 1-((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);
    return Math.sign(x)*y;
  };
  // Pentanomial estimate over pairs: mean score, its standard error and Elo.
  function estimate(bins) {
    const n = bins.reduce((a,b)=>a+b,0);
    if (!n) return null;
    const mean = bins.reduce((sum,count,i)=>sum+count*i/4,0)/n;
    const se = Math.sqrt(bins.reduce((sum,count,i)=>sum+count*(i/4-mean)**2,0)/n/n);
    const format = x => Number.isFinite(x) ? sign(x) : x>0 ? '+∞' : '−∞';
    return {elo:format(elo(mean)),interval:format(elo(mean-1.96*se))+' … '+format(elo(mean+1.96*se)),
      los:se ? (50*(1+erf((mean-.5)/se/Math.SQRT2))).toFixed(1)+'%' : '—'};
  }
  const title = test => test.repo+' @ '+test.ref;
  const stateLabel = test => test.state==='finished' ? test.result : test.state==='active' ? test.phase || 'queued' : test.state;

  function actions(test) {
    const list = test.state==='active' ? ['pause','stop'] : test.state==='paused' ? ['resume','stop'] :
      ['stopped','failed'].includes(test.state) ? ['resume'] : [];
    return list.map(action=>el('button',{className:'ui-button '+(action==='stop'?'ui-danger':'ui-secondary'),
      textContent:action[0].toUpperCase()+action.slice(1),
      onclick:async event=>{
        if (action==='stop' && !confirm('Stop test '+test.id+'?')) return;
        event.target.disabled = true;
        try { await post(`/admin/api/tests/${test.id}/${action}`); }
        catch (failure) { alert(failure.message); }
        refresh();
      }}));
  }

  function renderList() {
    const rows = tests.filter(test=>groups[filter].includes(test.state));
    main.querySelector('[data-list]').replaceChildren(...rows.map(test=>el('tr',{},
      el('td',{},el('a',{href:'?id='+test.id,textContent:'#'+test.id+' '+title(test)}),el('br'),
        el('small',{textContent:stateLabel(test)+' · '+test.tc+' · '+new Date(test.created).toLocaleString()})),
      el('td',{textContent:(2*test.pairs).toLocaleString()+' · '+test.ldw.slice().reverse().join('-')}),
      el('td',{textContent:test.kind==='spsa' ? `SPSA ${Math.floor(100*test.pairs/test.target)}%` : (estimate(test.bins)?.elo ?? '—')+' · '+test.llr.toFixed(2)}),
      el('td',{textContent:test.host || '—'}),
      el('td',{},el('div',{className:'ui-actions'},...actions(test))))));
    main.querySelector('[data-list-status]').textContent = rows.length ? '' : 'No '+filter+' tests';
  }

  function renderHosts(hosts) {
    const live = hosts.filter(host=>host.live && host.online);
    const cores = live.reduce((sum,host)=>sum+host.cores,0);
    const slots = live.reduce((sum,host)=>sum+host.slots,0);
    const used = live.reduce((sum,host)=>sum+host.used,0);
    main.querySelector('[data-fleet="cores"]').textContent = `${cores} cores · ${slots-used}/${slots} free`;
    main.querySelector('[data-fleet="workers"]').textContent = `${live.length}/${hosts.length} workers`;
    main.querySelector('[data-fleet="status"]').textContent = hosts.some(host=>host.live) ? 'Coordinator online' : 'Coordinator offline';
    main.querySelector('[data-hosts]').replaceChildren(...hosts.map(host=>el('tr',{},
      el('td',{},el('code',{textContent:host.host})),el('td',{textContent:host.cores}),
      el('td',{textContent:host.used+' / '+host.slots}),
      el('td',{textContent:!host.live ? 'Stale' : host.online ? (host.used ? 'Busy' : 'Idle') : 'Offline'}))));
  }

  const download = main.querySelector('[data-download]');
  download.onsubmit = event => {
    event.preventDefault();
    const url = `/admin/api/tests/${selected}/${Number(download.elements.pair.value)}.pgn`;
    // Sessions finish pairs out of order, so a pair number may not be scored yet.
    fetch(url,{method:'HEAD'}).then(response=>{ if (response.ok) location.href = url; else alert('That pair has not been played yet'); });
  };

  // SPSA: progress, the parameter table and each parameter's path as a share of its range.
  function renderSpsa(test) {
    const tuning = test.kind==='spsa';
    const card = main.querySelector('[data-detail] [data-spsa]');
    const table = main.querySelector('[data-spsa-params]');
    main.querySelector('[data-detail] [data-sprt]').hidden = tuning;
    card.hidden = table.hidden = !tuning;
    if (!tuning) return;
    const {A,alpha,gamma,params,history} = test.spsa;
    const put = (name,value) => { card.querySelector(`[data-spsa-field="${name}"]`).textContent = value; };
    put('progress',(100*test.pairs/test.target).toFixed(1)+'%');
    put('games',(2*test.pairs).toLocaleString()+' / '+(2*test.target).toLocaleString());
    put('constants',`${A} · ${alpha} · ${gamma}`);
    const k = Math.max(1,test.pairs);
    table.querySelector('tbody').replaceChildren(...params.map(p=>el('tr',{},
      el('td',{},el('code',{textContent:p.name})),el('td',{textContent:p.start}),
      el('td',{},el('strong',{textContent:p.theta.toFixed(2)})),el('td',{textContent:p.min+' … '+p.max}),
      el('td',{textContent:(p.c_end*(test.target/k)**gamma).toFixed(2)}))));
    const svg = card.querySelector('[data-spsa-chart]');
    const ns = 'http://www.w3.org/2000/svg';
    const shares = params.map((p,i)=>history.map(point=>[point[0],(point[i+1]-p.start)/(p.max-p.min)]));
    const top = Math.max(.01,...shares.flat().map(([,y])=>Math.abs(y)));
    const x = pair => 600*pair/test.target, y = share => 110-100*share/top;
    const axis = document.createElementNS(ns,'line');
    Object.entries({x1:0,x2:600,y1:110,y2:110,stroke:'currentColor','stroke-opacity':.3}).forEach(([key,value])=>axis.setAttribute(key,value));
    svg.replaceChildren(axis,...shares.map((points,i)=>{
      const line = document.createElementNS(ns,'polyline');
      line.setAttribute('points',points.map(([pair,share])=>x(pair).toFixed(1)+','+y(share).toFixed(1)).join(' '));
      line.setAttribute('fill','none');
      line.setAttribute('stroke',`hsl(${i*137.5%360} 65% 50%)`);
      line.setAttribute('stroke-width',1.5);
      const name = document.createElementNS(ns,'title');
      name.textContent = params[i].name;
      line.append(name);
      return line;
    }));
  }

  function renderDetail() {
    const test = tests.find(item=>item.id===selected);
    const detail = main.querySelector('[data-detail]');
    detail.hidden = !test;
    if (!test) {
      main.querySelector('[data-spsa-params]').hidden = true;
      return;
    }
    const field = name => detail.querySelector(`[data-field="${name}"]`);
    const stat = (name,value) => { detail.querySelector(`[data-stat="${name}"]`).textContent = value; };
    field('state').textContent = 'Test #'+test.id+' · '+stateLabel(test);
    field('title').textContent = title(test);
    field('tc').textContent = test.tc;
    field('phase').textContent = test.host ? 'on '+test.host : new Date(test.updated).toLocaleString();
    field('error').textContent = test.error || '';
    field('error').hidden = !test.error;
    field('bounds').textContent = `nElo [${test.elo0}, ${test.elo1}] · α = β = 5%`+(test.info ? ' · '+test.info : '');
    field('seed').textContent = test.seed;
    const github = (repo,sha,label) => el('a',{href:`https://github.com/${repo}/commit/${sha}`,textContent:label+' '+sha.slice(0,8)});
    renderSpsa(test);
    download.hidden = test.kind==='spsa';
    if (test.kind==='spsa') field('sources').replaceChildren(github(test.repo,test.sha,test.ref),' · bench '+test.bench+' · θ + cₖδ (Test) vs. θ − cₖδ (Base)');
    else field('sources').replaceChildren(github(test.repo,test.sha,test.ref),' · bench '+test.bench+' vs. ',
      github('official-stockfish/Stockfish',test.base_sha,'master'),' · bench '+(test.base_bench ?? '—'));
    field('clock').textContent = test.clock ? `Scaled clock ${test.clock} · ${Math.round(test.nps).toLocaleString()} NPS base bench` : '';
    detail.querySelector('[data-actions]').replaceChildren(...actions(test));
    const games = 2*test.pairs, [losses,draws,wins] = test.ldw;
    stat('games',games.toLocaleString());
    stat('pairs',test.pairs.toLocaleString());
    stat('score',games ? (100*(wins+draws/2)/games).toFixed(2)+'%' : '—');
    stat('wins',wins); stat('draws',draws); stat('losses',losses);
    for (const [name,count] of [['wins',wins],['draws',draws],['losses',losses]])
      detail.querySelector(`.archive-wdl [data-outcome="${name}"]`).style.setProperty('--fraction',games ? 100*count/games+'%' : '0%');
    const estimated = estimate(test.bins);
    stat('elo',estimated?.elo ?? '—'); stat('interval',estimated?.interval ?? '—'); stat('los',estimated?.los ?? '—');
    stat('llr',test.llr.toFixed(3));
    const marker = detail.querySelector('[data-marker]');
    marker.hidden = !test.pairs;
    marker.style.setProperty('--position',100*Math.max(0,Math.min(1,(test.llr+bound)/(2*bound)))+'%');
    const top = Math.max(...test.bins,1);
    test.bins.forEach((count,i)=>{
      const bin = detail.querySelector(`[data-bin="${i}"]`);
      bin.querySelector('dd').textContent = count;
      bin.style.setProperty('--fraction',100*count/top+'%');
    });
    const input = download.elements.pair;
    if (test.pairs) input.disabled = download.querySelector('button').disabled = false;
  }

  for (const button of main.querySelectorAll('[data-filter]')) button.onclick = () => {
    filter = button.dataset.filter;
    for (const other of main.querySelectorAll('[data-filter]')) other.setAttribute('aria-pressed',other===button);
    renderList();
  };

  async function refresh() {
    try {
      const response = await fetch('/admin/api/tests');
      if (!response.ok) throw Error();
      const data = await response.json();
      tests = data.tests;
      const opened = tests.find(test=>test.id===selected);
      if (opened && !refresh.done) {
        filter = Object.keys(groups).find(key=>groups[key].includes(opened.state));
        for (const button of main.querySelectorAll('[data-filter]')) button.setAttribute('aria-pressed',button.dataset.filter===filter);
      }
      refresh.done = true;
      renderHosts(data.hosts);
      renderList();
      renderDetail();
    } catch { main.querySelector('[data-fleet="status"]').textContent = 'Unavailable'; }
  }
  refresh();
  setInterval(()=>{ if (!document.hidden) refresh(); },10000);
})();
