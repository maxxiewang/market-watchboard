'use client';

import { useEffect, useRef, useState } from 'react';
import { initial, markets, normalize, parseWatchlist } from './watchlist.mjs';
const key = 'market-watchboard.v1';
const ranges = [['日线','D'],['周线','W'],['月线','M']];
const fmt = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const cnyFmt = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:3});
const clock = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const mood = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const signed = (n, suffix='', format=fmt) => n == null ? '—' : (n>0?'+':'') + format.format(n) + suffix;
const statusText = {not_configured:'待配置',not_enabled:'未启用',not_supported:'未接源',unavailable:'暂不可用'};

function QuoteCells({ quote, failed, loading }) {
  if(failed || !quote || quote.status!=='ok') {
    const label=failed?'报价离线':quote ? statusText[quote.status] : loading?'读取中':'未接源';
    return <><span className="quote-muted" title={quote?.source}>{label}</span><span className="quote-muted">—</span><span className="quote-muted">—</span></>;
  }
  const decimals = quote.currency==='CNY' ? cnyFmt : fmt;
  const age = Date.now() - Date.parse(quote.at);
  const detail = quote.source+' · '+clock.format(new Date(quote.at))+' 北京时间';
  return <>
    <span className="quote-price" title={detail}>{decimals.format(quote.price)}{age>300000 && <sup className="old" aria-label="报价时间距现在超过五分钟">○</sup>}</span>
    <span className={mood(quote.change)} title={quote.basis}>{signed(quote.change,'',decimals)}</span>
    <span className={mood(quote.pct)} title={quote.basis}>{signed(quote.pct,'%')}</span>
  </>;
}

function Chart({ symbol, interval }) {
  const host = useRef(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const el = host.current;
    const widget = document.createElement('div');
    widget.className = 'tradingview-widget-container__widget';
    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.async = true;
    script.textContent = JSON.stringify({
      symbol, interval, timezone:'Asia/Shanghai', theme:'dark', style:'1', locale:'zh_CN',
      allow_symbol_change:false, autosize:true, hide_top_toolbar:false, hide_legend:false,
    });
    script.onerror = () => setError(true);
    el.append(widget, script);
    return () => { script.onerror = null; el.replaceChildren(); };
  }, [symbol, interval]);
  return <div className="chart-frame">
    <div className="tradingview-widget-container" ref={host} />
    {error && <p role="status" className="chart-error">图表未能加载。可以用右上角链接到 TradingView 查看。</p>}
  </div>;
}

export default function Page() {
  const [state, setState] = useState({items:initial, active:initial[0].symbol});
  const [interval, setInterval] = useState('D');
  const [chartOpen, setChartOpen] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [quotes, setQuotes] = useState({});
  const [groupErrors, setGroupErrors] = useState({});
  const quoteSymbols = JSON.stringify(Object.keys(markets).map(market=>[
    market,state.items.filter(x=>x.market===market).slice(0,20).map(x=>x.symbol),
  ]));
  useEffect(()=>{
    const groups = JSON.parse(quoteSymbols).filter(([,symbols])=>symbols.length);
    if(!groups.length)return;
    let stopped=false;
    const controller=new AbortController();
    const busy=new Set();
    async function refresh(market,symbols){
      if(busy.has(market) || document.hidden)return;
      busy.add(market);
      try {
        const url='/api/quotes?'+new URLSearchParams({symbols:symbols.join(',')});
        const res=await fetch(url,{signal:controller.signal,cache:'no-store'});
        if(!res.ok) throw Error('quote');
        const data=await res.json();
        if(!stopped){
          setQuotes(prev=>({...prev,...Object.fromEntries(symbols.map(s=>[s,data[s]]))}));
          setGroupErrors(prev=>({...prev,[market]:false}));
        }
      } catch {if(!stopped)setGroupErrors(prev=>({...prev,[market]:true}));}
      finally {busy.delete(market);}
    }
    function refreshAll(){for(const [market,symbols] of groups)void refresh(market,symbols);}
    refreshAll();
    const timer=setInterval(refreshAll,12000);
    document.addEventListener('visibilitychange',refreshAll);
    return ()=>{stopped=true;controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',refreshAll);};
  },[quoteSymbols]);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const ready = useRef(false);

  useEffect(() => {
    if (ready.current) return;
    ready.current = true;
    try {
      const items = parseWatchlist(localStorage.getItem(key));
      const saved = localStorage.getItem(key+'.active');
      setState({items, active:items.some(x=>x.symbol===saved) ? saved : items[0]?.symbol});
    } catch {}
  }, []);

  function save(items, active) {
    setState({items, active});
    try { localStorage.setItem(key, JSON.stringify(items)); localStorage.setItem(key+'.active', active ?? ''); } catch {}
  }
  function add(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const symbol = normalize(data.get('symbol'));
    const market = data.get('market');
    if (!symbol || !Object.hasOwn(markets, market)) return setError('请输入 TradingView 的代码，例如 NASDAQ:SOXX。');
    if (state.items.length>=20) return setError('自选最多 20 只。');
    if (state.items.some(x => x.symbol===symbol)) return setError('这个标的已在自选里。');
    const name = String(data.get('label') || '').trim() || symbol.split(':')[1];
    save([...state.items,{symbol, name, market}],symbol);
    setEditing(false);
    setError('');
  }
  function remove(symbol) {
    const items = state.items.filter(x=>x.symbol!==symbol);
    save(items, state.active===symbol ? items[0]?.symbol : state.active);
  }
  const active = state.items.find(x=>x.symbol===state.active);
  const selectedQuote=active&&!groupErrors[active.market]&&quotes[active.symbol];
  return <main className="shell">
    <header className="top"><div><div className="eyebrow"><i/> MARKET WATCHBOARD</div><h1>跨市场自选</h1></div><span className="badge">自选仅保存在此浏览器</span></header>
    <div className="grid">
      <aside className="panel watch">
        <div className="watch-head"><h2>观察列表 <span>{state.items.length}</span></h2><button className="add" aria-expanded={editing} aria-controls="add-instrument" onClick={()=>{setEditing(!editing);setError('');}}>{editing?'收起':'+ 添加'}</button></div>
        {editing && <form onSubmit={add} id="add-instrument">
          <label>TradingView 代码<input name="symbol" required placeholder="NASDAQ:SOXX" maxLength={51}/></label>
          <label>备注名（选填）<input name="label" placeholder="半导体 ETF" maxLength={36}/></label>
          <label>分组<select name="market">{Object.entries(markets).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
          {error && <p role="alert" className="error">{error}</p>}
          <button type="submit" className="save">加入自选</button>
        </form>}
        <div className="quote-head quote-grid" aria-hidden="true"><span>代码</span><span>最新价</span><span>涨跌额</span><span>涨跌幅</span><span /></div>
        {Object.entries(markets).map(([id,label])=><section key={id} className="group">
          <h3><button className="group-toggle" aria-expanded={!collapsed[id]} aria-controls={'group-'+id} onClick={()=>setCollapsed({...collapsed,[id]:!collapsed[id]})}>{collapsed[id]?'▸':'▾'} {label}</button></h3>
          <div id={'group-'+id} hidden={!!collapsed[id]}>
          {state.items.filter(x=>x.market===id).map(x=><div key={x.symbol} className={'symbol-row quote-grid'+(x.symbol===state.active?' selected':'')}>
            <button className="symbol" title={x.name} aria-label={'查看 '+x.name+' '+x.symbol} aria-pressed={x.symbol===state.active} onClick={()=>{save(state.items,x.symbol);setChartOpen(true);}}><strong>{x.symbol.split(':')[1]}</strong></button>
            <QuoteCells quote={quotes[x.symbol]} failed={!!groupErrors[id]} loading={true}/>
            <button className="remove" aria-label={'移除 '+x.symbol} onClick={()=>remove(x.symbol)}>×</button>
          </div>)}
          {!state.items.some(x=>x.market===id) && <p className="empty-group">还没有标的</p>}
          </div>
        </section>)}
        <p className="quote-note">○ 表示报价时间距现在超过五分钟，可能已休市。加密涨跌按 24 小时，美股按前收盘。</p>
      </aside>
      <section className="panel detail">
        {active ? <>
          <div className="detail-head"><div><div className="market-name">{markets[active.market]}</div><h2>{active.name}</h2><div className="code">{active.symbol}</div>
            {selectedQuote?.status==='ok' && <div className="quote-meta">{selectedQuote.source} · 报价时间 {clock.format(new Date(selectedQuote.at))} 北京时间</div>}</div>
            <div className="controls"><div className="ranges" aria-label="K 线周期">{ranges.map(([label,id])=><button key={id} aria-pressed={interval===id} onClick={()=>{setInterval(id);setChartOpen(true);}}>{label}</button>)}</div>
            <a href={'https://www.tradingview.com/chart/?symbol='+encodeURIComponent(active.symbol)} target="_blank" rel="noopener noreferrer">在 TradingView 打开 ↗</a></div>
          </div>
          {chartOpen
            ? <Chart key={active.symbol+interval} symbol={active.symbol} interval={interval}/>
            : <div className="chart-empty"><p>报价不会等图表加载。</p><button className="add" onClick={()=>setChartOpen(true)}>加载图表</button></div>}
          <footer>行情与图表由 <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView</a> 提供。可用范围和延迟依交易所而异。</footer>
        </> : <p className="empty">添加一个标的，开始看图。</p>}
      </section>
    </div>
  </main>;
}
