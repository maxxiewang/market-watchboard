import assert from 'node:assert/strict';
import test from 'node:test';
import { makeQuoteService, quote } from './quotes.mjs';
const at='2026-12-10T14:30:00Z';
test('calculates both changes, but never invents a reference or trade time',()=>{
  assert.equal(quote(110,100,at,'x','base').pct,10);
  assert.equal(quote(110,null,at,'x','base').change,null);
  assert.equal(quote(110,100,null,'x','base').status,'unavailable');
});
test('Coinbase loads current trade independently from chart; repeat calls reuse data',async()=>{
  let requests=0;
  const service=makeQuoteService({env:{},http:async url=>{requests++;return {ok:true,json:async()=>url.endsWith('/ticker')?{price:'110',time:at}:{open:'100'}};}});
  const symbols=['COINBASE:BTCUSD','SSE:510300','NASDAQ:SOXX'];
  const results=await service(symbols);
  assert.equal(results[symbols[0]].pct,10);
  assert.equal(results[symbols[1]].status,'not_supported');
  assert.equal(results[symbols[2]].status,'not_configured');
  await service(symbols); assert.equal(requests,2);
});
test('Alpaca batches allowed symbols and returns IEX trade time and prior close',async()=>{
  const service=makeQuoteService({env:{APCA_API_KEY_ID:'test',APCA_API_SECRET_KEY:'test'},http:async (url,opts)=>{
    assert.match(url,/feed=iex/);assert.equal(opts.headers['APCA-API-KEY-ID'],'test');
    return {ok:true,json:async()=>({QQQ:{latestTrade:{p:210,t:at},prevDailyBar:{c:200}}})};
  }});
  const data=await service(['NASDAQ:QQQ','NASDAQ:AAPL']);
  assert.equal(data['NASDAQ:QQQ'].pct,5);
  assert.equal(data['NASDAQ:AAPL'].status,'not_enabled');
});
