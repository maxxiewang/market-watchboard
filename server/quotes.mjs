import { normalize } from '../app/watchlist.mjs';
const US = new Set(['NASDAQ','NYSE','AMEX','NYSEARCA','CBOE','BATS']);
const canonical = value => normalize(value);
const num = value => value == null || value === '' ? NaN : Number(value);
export function quote(price, prev, date, source, basis, currency = 'USD') {
  const p = num(price), base = num(prev), t = new Date(date);
  if (!Number.isFinite(p) || p <= 0 || !date || !Number.isFinite(+t)) return {status:'unavailable',source};
  const delta = Number.isFinite(base) && base > 0 ? p-base : null;
  return {status:'ok',price:p,change:delta,pct:delta===null?null:100*delta/base,at:t.toISOString(),source,basis,currency};
}
export function makeQuoteService({http=fetch,env=process.env,clock=Date.now}={}) {
  const cache = new Map(), pending = new Map(), allowed = new Set((env.QUOTE_US_SYMBOLS||'SOXX,QQQ').split(',').map(s=>s.trim().toUpperCase()));
  const get = async (url,headers) => {
    const r = await http(url,{headers,signal:AbortSignal.timeout(4500),redirect:'error'});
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
    const jobs=[], stocks=[];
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
      } else if(US.has(ex)) {
        if(!env.APCA_API_KEY_ID || !env.APCA_API_SECRET_KEY) result[s]={status:'not_configured',source:'Alpaca IEX'};
        else if(!allowed.has(ticker)) result[s]={status:'not_enabled',source:'Alpaca IEX'};
        else stocks.push([s,ticker]);
      } else result[s]={status:'not_supported'};
    }
    if(stocks.length) jobs.push((async()=>{
      const ticks=[...new Set(stocks.map(([,ticker])=>ticker))].sort().join(',');
      const url='https://data.alpaca.markets/v2/stocks/snapshots?'+new URLSearchParams({symbols:ticks,feed:'iex'});
      try {
        const snapshots=await cached(url,14000,()=>get(url,{'APCA-API-KEY-ID':env.APCA_API_KEY_ID,'APCA-API-SECRET-KEY':env.APCA_API_SECRET_KEY}));
        for(const [s,t] of stocks) {
          const row=snapshots[t];
          result[s]=quote(row?.latestTrade?.p,row?.prevDailyBar?.c,row?.latestTrade?.t,'Alpaca IEX','上一交易日收盘');
        }
      } catch { for(const [s] of stocks) result[s]={status:'unavailable',source:'Alpaca IEX'}; }
    })());
    await Promise.all(jobs);
    return result;
  };
}
