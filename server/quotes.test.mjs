import assert from 'node:assert/strict';
import test from 'node:test';
import { makeQuoteService, parseTencent, quote } from './quotes.mjs';
const at='2026-12-10T14:30:00Z';
test('calculates both changes, but never invents a reference or trade time',()=>{
  assert.equal(quote(110,100,at,'x','base').pct,10);
  assert.equal(quote(110,null,at,'x','base').change,null);
  assert.equal(quote(110,100,null,'x','base').status,'unavailable');
});
test('Coinbase loads current trade independently from chart; repeat calls reuse data',async()=>{
  let requests=0;
  const service=makeQuoteService({env:{},http:async url=>{requests++;return {ok:true,json:async()=>url.endsWith('/ticker')?{price:'110',time:at}:{open:'100'}};}});
  const symbols=['COINBASE:BTCUSD','LSE:VOD','NASDAQ:SOXX'];
  const results=await service(symbols);
  assert.equal(results[symbols[0]].pct,10);
  assert.equal(results[symbols[1]].status,'not_supported');
  assert.equal(results[symbols[2]].status,'not_configured');
  await service(symbols); assert.equal(requests,2);
});
test('Alpaca batches requested symbols without a configured allowlist and returns IEX trade time and prior close',async()=>{
  const service=makeQuoteService({env:{APCA_API_KEY_ID:'test',APCA_API_SECRET_KEY:'test',QUOTE_US_SYMBOLS:'QQQ'},http:async (url,opts)=>{
    assert.match(url,/feed=iex/);assert.equal(new URL(url).searchParams.get('symbols'),'AAPL,QQQ');assert.equal(opts.headers['APCA-API-KEY-ID'],'test');
    return {ok:true,json:async()=>({QQQ:{latestTrade:{p:210,t:at},prevDailyBar:{c:200}},AAPL:{latestTrade:{p:115,t:at},prevDailyBar:{c:100}}})};
  }});
  const data=await service(['NASDAQ:QQQ','NASDAQ:AAPL']);
  assert.equal(data['NASDAQ:QQQ'].pct,5);
  assert.equal(data['NASDAQ:AAPL'].pct,15);
});

test('Shanghai feed preserves quote timestamp and ETF precision',async()=>{
  const f=Array(33).fill(''); f[2]='510300'; f[3]='4.093'; f[4]='4.069'; f[30]='20261210161448';
  const line='v_sh510300="'+f.join('~')+'";';
  assert.deepEqual(parseTencent(line,[['SSE:600519','sh600519']]),{});
  const service=makeQuoteService({env:{},http:async url=>{
    assert.equal(url,'https://qt.gtimg.cn/q=sh510300');
    return {ok:true,arrayBuffer:async()=>new TextEncoder().encode(line)};
  }});
  const result=(await service(['SSE:510300']))['SSE:510300'];
  assert.equal(result.status,'ok'); assert.equal(result.price,4.093);
  assert.equal(result.currency,'CNY'); assert.equal(result.at,'2026-12-10T08:14:48.000Z');
  assert.ok(Math.abs(result.change-.024)<1e-9);
});

test('Alpaca request budget caps cache misses and resets after one minute',async()=>{
  let calls=0, now=0;
  const service=makeQuoteService({clock:()=>now,env:{APCA_API_KEY_ID:'mock',APCA_API_SECRET_KEY:'mock'},http:async ()=>{
    calls++;return {ok:true,json:async()=>({})};
  }});
  for(let i=0;i<120;i++)await service(['NASDAQ:TEST'+i]);
  assert.equal((await service(['NASDAQ:TEST120']))['NASDAQ:TEST120'].status,'rate_limited');
  await service(['NASDAQ:TEST0']);
  assert.equal(calls,120);
  now=60_001;
  await service(['NASDAQ:TEST120']);
  assert.equal(calls,121);
});
