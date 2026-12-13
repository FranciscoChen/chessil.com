// Normalized pentanomial test, following Fishtest stats/LLRcalc.py and
// stats/stat_util.py. A sample is the combined score of a color-reversed pair.
const scores = [0, .25, .5, .75, 1];
const sum = xs => xs.reduce((a,b) => a+b, 0);

function likelihood(counts, nElo) {
  const target = nElo * Math.SQRT2 * Math.log(10) / 800;
  const observed = counts.map(c => c / sum(counts));
  let p = scores.map(() => .2);
  for (let iteration = 0; iteration < 10; iteration++) {
    const mean = sum(scores.map((s,i) => s*p[i]));
    const sd = Math.sqrt(sum(scores.map((s,i) => p[i]*(s-mean)**2)));
    const a = scores.map(s => s-.5-target*sd*(1+((mean-s)/sd)**2)/2);
    let lo = -1/Math.max(...a), hi = -1/Math.min(...a);
    for (let i=0; i<60; i++) {
      const x = (lo+hi)/2;
      if (sum(a.map((v,j) => observed[j]*v/(1+x*v))) > 0) lo=x;
      else hi=x;
    }
    const next = observed.map((v,i) => v/(1+(lo+hi)/2*a[i]));
    const change = Math.max(...next.map((v,i) => Math.abs(v-p[i])));
    p = next;
    if (change < 1e-9) break;
  }
  return sum(p.map((v,i) => counts[i]*Math.log(v)));
}

function update(state, games) {
  if (state.decision || games.length !== 32) throw Error('Expected one STC batch');
  for (let i=0; i<32; i+=2) {
    const [first,second] = games.slice(i,i+2);
    if (!first.fen || first.fen !== second.fen || first.white !== 'V12' || second.white !== 'Base'
        || first.black !== 'Base' || second.black !== 'V12') throw Error('Invalid opening pair');
    state.bins[first.points+second.points]++;
    for (const game of [first,second]) state.ldw[game.points]++;
  }
  const counts = state.bins.map(n => n || .001);
  state.llr = likelihood(counts,2)-likelihood(counts,0);
  // Correct both boundaries for overshoot, once per 16 pairs.
  for (const side of [-1,1]) {
    const record = state.records[side] ||= {peak:0,squares:0};
    const delta = side*state.llr-record.peak;
    if (delta>0) {
      record.peak = side*state.llr;
      record.squares += delta*delta;
    }
    const limit = Math.log(19)-(record.peak ? record.squares/(2*record.peak) : 0);
    if (side<0) state.lower = -limit;
    else state.upper = limit;
    if (side*state.llr>limit) state.decision = side<0 ? 'rejected' : 'accepted';
  }
  state.batch++;
  if (state.batch>=25000 && !state.decision) state.decision='inconclusive';
}

function parse(pgn) {
  return pgn.split(/(?=^\[Event ")/m).filter(game => game.trim()).map(game => {
    const tags = Object.fromEntries([...game.matchAll(/^\[(\w+) "([^"]*)"\]/gm)].map(m=>[m[1],m[2]]));
    const score = ['0-1','1/2-1/2','1-0'].indexOf(tags.Result);
    if (score<0) throw Error('Unfinished game');
    return {fen:tags.FEN,white:tags.White,black:tags.Black,points:tags.White==='V12'?score:2-score};
  });
}
module.exports = {update,parse,likelihood};
