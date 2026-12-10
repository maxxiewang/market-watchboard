import assert from 'node:assert/strict';
import test from 'node:test';
import { initial, normalize, parseWatchlist } from './watchlist.mjs';
test('normalizes qualified symbols and rejects malformed input', () => {
  assert.equal(normalize(' sse:510300 '), 'SSE:510300');
  for (const input of ['510300','NASDAQ:X<script>','A:B:C',null]) assert.equal(normalize(input),null);
});
test('loads defaults, preserves an empty watchlist and deduplicates valid entries',()=>{
  assert.deepEqual(parseWatchlist(null),initial);
  assert.deepEqual(parseWatchlist('[]'),[]);
  assert.deepEqual(parseWatchlist(JSON.stringify([initial[0],null,initial[0],{...initial[1],market:'constructor'}])),[initial[0]]);
});
