// Test games between our own training checkpoints, for admins. match-games.json lies outside the public web folder.
const fs = require('node:fs/promises');
const path = require('node:path');

exports.file = path.join(__dirname,'match-games.json');

exports.serve = async function(res,headers) {
  const json = (status,text) => {
    res.writeHead(status,{...headers,'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(text);
  };
  try {
    json(200,await fs.readFile(exports.file,'utf8'));
  } catch (error) {
    console.error('Matches',error.message);
    json(503,JSON.stringify({error:'The test games are unavailable. Try again.'}));
  }
};
