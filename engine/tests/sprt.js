// Pentanomial SPRT over color-reversed pairs, α = β = 5%, normalized Elo bounds.
const {likelihood} = require('../show/sprt');
const bound = Math.log(19);

function llr(bins,elo0,elo1) {
  const counts = bins.map(n => n || .001);
  return likelihood(counts,elo1)-likelihood(counts,elo0);
}

// Returns the points of the test engine in each game of one pair: 0, 1 or 2 halves.
function readPair(pgn) {
  const games = pgn.split(/(?=^\[Event ")/m).filter(game => game.trim()).map(game => {
    const tags = Object.fromEntries([...game.matchAll(/^\[(\w+) "([^"]*)"\]/gm)].map(m=>[m[1],m[2]]));
    const score = ['0-1','1/2-1/2','1-0'].indexOf(tags.Result);
    if (score<0) throw Error('Unfinished game');
    return {fen:tags.FEN,white:tags.White,black:tags.Black,points:tags.White==='Test'?score:2-score};
  });
  const [a,b] = games;
  if (games.length!==2 || !a.fen || a.fen!==b.fen || a.white!=='Test' || a.black!=='Base' ||
      b.white!=='Base' || b.black!=='Test') throw Error('Wrong pair');
  return games.map(game => game.points);
}

module.exports = {bound,llr,readPair};
