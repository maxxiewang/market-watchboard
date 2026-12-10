'use client';

import { useEffect, useRef, useState } from 'react';
import { initial, markets, normalize, parseWatchlist } from './watchlist.mjs';
const key = 'market-watchboard.v1';
const ranges = [['日线','D'],['周线','W'],['月线','M']];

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
        {Object.entries(markets).map(([id,label])=><section key={id} className="group">
          <h3>{label}</h3>
          {state.items.filter(x=>x.market===id).map(x=><div key={x.symbol} className={'symbol-row'+(x.symbol===state.active?' selected':'')}>
            <button className="symbol" aria-pressed={x.symbol===state.active} onClick={()=>save(state.items,x.symbol)}><strong>{x.symbol.split(':')[1]}</strong><span>{x.name}</span></button>
            <button className="remove" aria-label={'移除 '+x.symbol} onClick={()=>remove(x.symbol)}>×</button>
          </div>)}
          {!state.items.some(x=>x.market===id) && <p className="empty-group">还没有标的</p>}
        </section>)}
      </aside>
      <section className="panel detail">
        {active ? <>
          <div className="detail-head"><div><div className="market-name">{markets[active.market]}</div><h2>{active.name}</h2><div className="code">{active.symbol}</div></div>
            <div className="controls"><div className="ranges" aria-label="K 线周期">{ranges.map(([label,id])=><button key={id} aria-pressed={interval===id} onClick={()=>setInterval(id)}>{label}</button>)}</div>
            <a href={'https://www.tradingview.com/chart/?symbol='+encodeURIComponent(active.symbol)} target="_blank" rel="noopener noreferrer">在 TradingView 打开 ↗</a></div>
          </div>
          <Chart key={active.symbol+interval} symbol={active.symbol} interval={interval}/>
          <footer>行情与图表由 <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView</a> 提供。可用范围和延迟依交易所而异。</footer>
        </> : <p className="empty">添加一个标的，开始看图。</p>}
      </section>
    </div>
  </main>;
}
