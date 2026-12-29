const test = require('node:test');
const assert = require('node:assert/strict');
const {latest,previous} = require('../../shared/show-series');
const { nextMatch } = require('../development-games');
const { parseJob } = require('../../engine/sf');

test('a development opening is played with both colors under the same clock', () => {
  const first = nextMatch({series:previous.id,pair:500,leg:1});
  assert.equal(first.series,latest.id);
  assert.equal(first.policy,latest.policy);
  assert.equal(first.pair,1);
  assert.equal(first.leg,1);
  assert.equal(first.seconds,10);
  assert.equal(first.increment,0.1);
  const second = nextMatch({...first,builds:['old']},'60+0.6');
  assert.equal(second.opening,first.opening);
  assert.equal(second.seconds,10);
  assert.equal(second.hybrid,'b');
  assert.equal(second.builds,undefined);
  const third = nextMatch(second,'60+0.6');
  assert.equal(third.hybrid,'w');
  assert.equal(third.seconds,60);
  assert.equal(third.increment,0.6);
  assert.notEqual(third.opening,first.opening);
});

test('engine workers distinguish real game clocks from fixed-budget practice requests', () => {
  const limits = 'abcdef123-1-b 9900 10000 100 100 7500 0 7 ';
  const match = parseJob(limits+'clock e2e4');
  assert.equal(match.matchClock,true);
  assert.equal(match.elo,0);
  assert.equal(match.moves,'e2e4');
  assert.equal(parseJob(limits+'e2e4').matchClock,undefined);
});
