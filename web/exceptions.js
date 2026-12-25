// Positions our engine still misjudges after a second of search, where Stockfish and Lc0 agree, for admins.
// exceptions.json lies outside the public web folder; values are from White's side.
const fs = require('node:fs/promises');
const path = require('node:path');

exports.file = path.join(__dirname,'exceptions.json');

exports.serve = async function(res,headers) {
  const json = (status,text) => {
    res.writeHead(status,{...headers,'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(text);
  };
  try {
    json(200,await fs.readFile(exports.file,'utf8'));
  } catch (error) {
    console.error('Exceptions',error.message);
    json(503,JSON.stringify({error:'The positions are unavailable. Try again.'}));
  }
};
