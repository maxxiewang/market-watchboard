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

## 绿联 NAS / Docker Compose

GitHub Actions 会构建并验证 `linux/amd64` 容器，再发布到 GHCR。

1. 在 NAS 项目目录放入仓库里的 `compose.yaml`，从绿联 Docker「项目」导入。
2. 默认映射 NAS 端口 `3082` 到容器 `80`。如果已占用，在同目录建 `.env`，写入 `WATCHBOARD_PORT=3083`（或其他可用端口）。
3. 启动后打开 `http://NAS内网IP:3082`。不要为只在家访问的项目添加路由器端口转发。

通过 SSH 也可执行：

```sh
docker compose pull
docker compose up -d
docker compose ps
```

如 GHCR 未开匿名访问或 NAS 拉取超时，到 GitHub Actions 的成功运行页下载 `market-watchboard-nas-amd64`，解压外层 ZIP，把其中的 `compose.yaml` 和 `market-watchboard-linux-amd64.tar.gz` 放到 NAS，再执行：

```sh
docker load -i market-watchboard-linux-amd64.tar.gz
docker compose up -d --pull never
```

不需要数据库或 NAS 数据卷。自选存在浏览器，同一个地址和端口更新容器时会保留，改域名或端口则会分开。

### 报价表

- 默认通过 NAS 服务请求 Coinbase 的 BTCUSD / ETHUSD 最新成交，前台窗口每 12 秒刷新；涨跌按滚动 24 小时。这是最新成交轮询，不是逐笔流。
- 美股若要显示报价，给 Compose 的 `watchboard` 服务设置 `APCA_API_KEY_ID`、`APCA_API_SECRET_KEY`，可选 `QUOTE_US_SYMBOLS`（逗号分隔，默认 `SOXX,QQQ`）。只用 Alpaca IEX，非全市场行情；不要把密钥提交到 Git，公网使用建议先设置 Cloudflare Access。
- 沪深 A 股和场内 ETF 试用腾讯财经公开网页行情，约 30 秒读取一批；显示源时间、人民币现价和相对昨收的涨跌。它不是交易所直连、没有稳定性或实时性承诺，建议仅个人查看。场外基金净值不使用这个接口。
- 报价与 K 线来自不同数据源，可能不一致。报价接口失败时不会把旧报价标成实时。
- `npm run build && npm start` 在本机启动包含报价接口的版本，默认端口 3082；Docker 容器仍然使用 80。
