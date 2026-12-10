import { normalize } from '../app/watchlist.mjs';
const US = new Set(['NASDAQ','NYSE','AMEX','NYSEARCA','CBOE','BATS']);
const US_TICKER = /^[A-Z][A-Z0-9]{0,14}(?:[.-][A-Z0-9]{1,6})?$/;
const canonical = value => normalize(value);
const num = value => value == null || value === '' ? NaN : Number(value);
export function quote(price, prev, date, source, basis, currency = 'USD') {
  const p = num(price), base = num(prev), t = new Date(date);
  if (!Number.isFinite(p) || p <= 0 || !date || !Number.isFinite(+t)) return {status:'unavailable',source};
  const delta = Number.isFinite(base) && base > 0 ? p-base : null;
  return {status:'ok',price:p,change:delta,pct:delta===null?null:100*delta/base,at:t.toISOString(),source,basis,currency};
}
export function parseTencent(body, pairs) {
  const data={};
  const requested=new Map(pairs.map(([symbol,id])=>[id,symbol]));
  for(const m of body.matchAll(/^v_(sh[0-9]{6}|sz[0-9]{6})="([^"\r\n]*)";?\r?$/gm)) {
    const [,id,line]=m;
    const symbol=requested.get(id);
    const f=line.split('~'), t=f[30];
    if(!symbol || f[2]!==id.slice(2) || !/^\d{14}$/.test(t)) continue;
    const stamp=t.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/,'$1-$2-$3T$4:$5:$6+08:00');
    data[symbol]=quote(f[3],f[4],stamp,'腾讯财经（公开网页行情）','上一交易日收盘','CNY');
  }
  return data;
}
export function makeQuoteService({http=fetch,env=process.env,clock=Date.now}={}) {
  const cache = new Map(), pending = new Map(), alpacaCalls = [];
  function useAlpacaQuota() {
    const now = clock();
    while(alpacaCalls.length && now-alpacaCalls[0]>=60_000) alpacaCalls.shift();
    if(alpacaCalls.length>=120) throw Error('alpaca_rate_limited');
    alpacaCalls.push(now);
  }
  const get = async (url,headers) => {
    const r = await http(url,{headers,signal:AbortSignal.timeout(9000),redirect:'error'});
    if (!r.ok) throw Error('provider');
    return r.json();
  };
  function cached(key,ttl,load) {
    const old=cache.get(key);
    if(old && old.until>clock()) return Promise.resolve(old.data);
    if(pending.has(key)) return pending.get(key);
    if(pending.size>=24) return Promise.reject(Error('busy'));
    const p=Promise.resolve().then(load).then(data=>{
      if(cache.size>=250) cache.delete(cache.keys().next().value);
      cache.set(key,{data,until:clock()+ttl});return data;
    }).finally(()=>pending.delete(key));
    pending.set(key,p);
    return p;
  }
  return async function load(symbols) {
    const result = {};
    const jobs=[], stocks=[], china=[];
    for(const s of [...new Set(symbols.map(canonical).filter(Boolean))].slice(0,20)) {
      const [ex,ticker]=s.split(':');
      const product=ex==='COINBASE' ? /^([A-Z0-9]{2,12})(USD)$/.exec(ticker) : null;
      if(product) {
        const base='https://api.exchange.coinbase.com/products/'+product[1]+'-USD';
        jobs.push((async()=>{
          try {
            const [a,b]=await Promise.all([
              cached(base+'/ticker',8000,()=>get(base+'/ticker')),
              cached(base+'/stats',30000,()=>get(base+'/stats')).catch(()=>null),
            ]);
            result[s]=quote(a.price,b?.open,a.time,'Coinbase','滚动 24 小时');
          } catch { result[s]={status:'unavailable',source:'Coinbase'}; }
        })());
      } else if((ex==='SSE'||ex==='SZSE') && /^\d{6}$/.test(ticker)) {
        china.push([s,(ex==='SSE'?'sh':'sz')+ticker]);
      } else if(US.has(ex)) {
        if(!US_TICKER.test(ticker)) result[s]={status:'not_supported'};
        else if(!env.APCA_API_KEY_ID || !env.APCA_API_SECRET_KEY) result[s]={status:'not_configured',source:'Alpaca IEX'};
        else stocks.push([s,ticker]);
      } else result[s]={status:'not_supported'};
    }
    if(china.length) jobs.push((async()=>{
      const url='https://qt.gtimg.cn/q='+china.map(([,id])=>id).sort().join(',');
      try {
        const snapshots=await cached(url,27000,async()=>{
          const r=await http(url,{signal:AbortSignal.timeout(9000),redirect:'error'});
          if(!r.ok) throw Error('provider');
          const bytes=await r.arrayBuffer();
          if(bytes.byteLength>128*1024)throw Error('size');
          return parseTencent(new TextDecoder('gb18030').decode(bytes),china);
        });
        for(const [s] of china) result[s]=snapshots[s]??{status:'unavailable',source:'腾讯财经'};
      } catch {for(const [s] of china) result[s]={status:'unavailable',source:'腾讯财经'};}
    })());
    if(stocks.length) jobs.push((async()=>{
      const ticks=[...new Set(stocks.map(([,ticker])=>ticker))].sort().join(',');
      const url='https://data.alpaca.markets/v2/stocks/snapshots?'+new URLSearchParams({symbols:ticks,feed:'iex'});
      try {
        const snapshots=await cached(url,14000,()=>{
          useAlpacaQuota();
          return get(url,{'APCA-API-KEY-ID':env.APCA_API_KEY_ID,'APCA-API-SECRET-KEY':env.APCA_API_SECRET_KEY});
        });
        for(const [s,t] of stocks) {
          const row=snapshots[t];
          result[s]=quote(row?.latestTrade?.p,row?.prevDailyBar?.c,row?.latestTrade?.t,'Alpaca IEX','上一交易日收盘');
        }
      } catch (err) {
        const status=err?.message==='alpaca_rate_limited'?'rate_limited':'unavailable';
        for(const [s] of stocks) result[s]={status,source:'Alpaca IEX'};
      }
    })());
    await Promise.all(jobs);
    return result;
  };
}
