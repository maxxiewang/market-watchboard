# 跨市场自选

用 Next.js 和 TradingView 官方图表小部件做的个人跨市场看板。美股 / ETF、A 股 / 场内基金、加密货币可放在同一个观察列表，切换日线、周线、月线。

## 运行

需 Node.js 20.9 或以上；推荐当前受支持的 LTS。

```bash
npm ci
npm run dev
```

打开 http://localhost:3000 。`npm test` 测试自选数据逻辑；`npm run build` 生成可静态托管的 `out/`。

- 添加标的时填 TradingView 的完整代码，例如 `NASDAQ:SOXX` 或 `COINBASE:BTCUSD`。
- 自选和上次选择只保存在当前浏览器，不上传，无后端、无 API 密钥。加载图表需要能访问 TradingView。
- 小部件不保证所有标的都可嵌入，行情可能延迟。右上角有跳转至 TradingView 的链接。不接券商、不下单，也不显示场外基金的日净值。
