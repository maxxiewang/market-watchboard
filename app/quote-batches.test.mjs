import assert from 'node:assert/strict';
import test from 'node:test';
import { quoteBatches, MAX_WATCHLIST } from './watchlist.mjs';
test('quotes past the original 20-symbol cap in separate market batches',()=>{
  const items=Array.from({length:MAX_WATCHLIST-1},(_,i)=>({market:'us',symbol:'NASDAQ:T'+i}));
  items.push({market:'cn',symbol:'SSE:510300'});
  const batches=quoteBatches(items);
  assert.deepEqual(batches.map(x=>x.length),[20,20,20,20,19,1]);
  assert.deepEqual(batches.flat(),items.map(x=>x.symbol));
});
