// The latest finished selfplay training game, for admins. The training relay on this
// host keeps it in memory, replaced every second (chessil-engine, tools/az/relay.sh).
const fs = require('node:fs/promises');

exports.file = '/dev/shm/chessil-selfplay.json';

exports.serve = async function(res,headers) {
  const json = (status,data) => {
    res.writeHead(status,{...headers,'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(data));
  };
  try {
    const {finished,result,reason,fen,moves} = JSON.parse(await fs.readFile(exports.file,'utf8'));
    json(200,{age:Math.max(0,Date.now()-finished),result,reason,fen,moves});
  } catch (error) {
    if (error.code==='ENOENT') return json(404,{error:'No training game has arrived yet.'});
    console.error('Selfplay',error.message);
    json(503,{error:'The training game is unavailable. Try again.'});
  }
};
