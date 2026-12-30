#!/usr/bin/env node
'use strict';

// Pick easy puzzles whose first move only takes material, for two beginner pages:
//   hanging  the captured piece has no defender and nothing is lost for it
//   trades   the capture is taken back, but the captured piece was worth more
// DATABASE_URL=… node database/beginner-puzzles.js   reads lichess_puzzles, writes web/training/beginner-puzzles.json
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { Client } = require('pg');
const web = path.join(__dirname, '../web');
const rules = {};
vm.createContext(rules);
vm.runInContext(fs.readFileSync(path.join(web, 'src/chess-rules.js'), 'utf8'), rules);
const value = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const perKind = { hanging: 150, trades: 100 };

function classify({ fen, moves }) {
  const [setup, capture, reply] = moves.split(' ');
  const before = rules.boardgen(fen), target = capture.slice(2, 4);
  // Taking back is neither a hanging piece nor a trade the learner starts.
  if (setup.slice(2, 4) === target && before[target].p !== ' ' || capture.length > 4) return null;
  const position = rules.ucifen(setup, fen, before, {}).f, board = rules.boardgen(position);
  const mover = board[capture.slice(0, 2)].p, taken = board[target].p;
  if (!(value[taken] >= 3)) return null;
  const after = rules.ucifen(capture, position, board, {}).f;
  if (!rules.mg(after).some(move => move.slice(2, 4) === target)) return board[reply.slice(2, 4)].p === ' ' ? ['hanging', taken] : null;
  return reply.slice(2, 4) === target && value[mover] < value[taken] ? ['trades', mover + taken] : null;
}

async function main() {
  const client = new Client(process.env.DATABASE_URL);
  await client.connect();
  const { rows } = await client.query(`SELECT puzzle_id AS id, fen, moves FROM lichess_puzzles
    WHERE rating <= 1200 AND popularity >= 85 AND nb_plays >= 200 AND string_to_array(themes, ' ') @> ARRAY['short']
      AND NOT (string_to_array(themes, ' ') && ARRAY['mate', 'sacrifice'])
    ORDER BY rating, puzzle_id`);
  await client.end();
  const kinds = {}, picked = { hanging: [], trades: [] };
  for (const row of rows) {
    const [set, kind] = classify(row) || [];
    if (!set || (kinds[set + ' ' + kind] || 0) >= perKind[set]) continue;
    kinds[set + ' ' + kind] = (kinds[set + ' ' + kind] || 0) + 1;
    picked[set].push(row.id);
  }
  console.log(rows.length, 'read', kinds);
  fs.writeFileSync(path.join(web, 'training/beginner-puzzles.json'), JSON.stringify(picked) + '\n');
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { classify };
