export const markets = { us: '美股 / ETF', cn: 'A 股 / 场内基金', crypto: '加密货币' };
export const initial = [
  { symbol:'NASDAQ:SOXX', name:'半导体 ETF', market:'us' },
  { symbol:'NASDAQ:QQQ', name:'纳斯达克 100 ETF', market:'us' },
  { symbol:'SSE:510300', name:'沪深 300 ETF', market:'cn' },
  { symbol:'SSE:600519', name:'贵州茅台', market:'cn' },
  { symbol:'COINBASE:BTCUSD', name:'比特币 / 美元', market:'crypto' },
  { symbol:'COINBASE:ETHUSD', name:'以太坊 / 美元', market:'crypto' },
];
export function normalize(symbol) {
  const value = typeof symbol === 'string' ? symbol.trim().toUpperCase() : '';
  return /^[A-Z0-9_]{1,18}:[A-Z0-9._!-]{1,32}$/.test(value) ? value : null;
}
export function parseWatchlist(raw) {
  try {
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) return initial;
    const seen = new Set();
    return items.filter(item => {
      if (!item || typeof item.name !== 'string' || !Object.hasOwn(markets, item.market) || item.symbol !== normalize(item.symbol) || !item.symbol || seen.has(item.symbol)) return false;
      seen.add(item.symbol);
      return true;
    });
  } catch { return initial; }
}

export const MAX_WATCHLIST = 100;
export const QUOTE_BATCH_SIZE = 20;
export function quoteBatches(items) {
  return Object.keys(markets).flatMap(market => {
    const symbols = items.filter(x=>x.market===market).map(x=>x.symbol);
    const batches = [];
    for(let i=0;i<symbols.length;i+=QUOTE_BATCH_SIZE) batches.push(symbols.slice(i,i+QUOTE_BATCH_SIZE));
    return batches;
  });
}
