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
- 自选和上次选择只保存在当前浏览器。Docker 版通过后端提供价格；页面图表需要能访问 TradingView。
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
- 美股若要显示报价，在 NAS 项目目录的私有 `.env` 里设置 `APCA_API_KEY_ID`、`APCA_API_SECRET_KEY`（或直接设置 `watchboard` 容器环境变量）。只用 Alpaca IEX，非全市场行情；不要把密钥提交到 Git，公网使用建议先设置 Cloudflare Access。
- 币价显示「暂不可用」表示后端没拿到有效报价，不能仅凭页面判断是 DNS、连接超时还是上游 HTTP 错误。有已知可用的出站代理时，可在私有 `.env` 设置 `HTTPS_PROXY`（容器可达的地址，不能用容器自身的 `127.0.0.1` 指代 NAS）。Cloudflare Tunnel 不代理容器发往行情源的请求。如果腾讯行情需要保持直连，可将 `qt.gtimg.cn` 加入 `NO_PROXY`，同时保留 `localhost,127.0.0.1`。
- 沪深 A 股和场内 ETF 试用腾讯财经公开网页行情，约 30 秒读取一批；显示源时间、人民币现价和相对昨收的涨跌。它不是交易所直连、没有稳定性或实时性承诺，建议仅个人查看。场外基金净值不使用这个接口。
- 观察列表最多 100 只，每批最多 20 只。美股股票和 ETF 不设代码白名单；Alpaca 每容器每分钟最多请求 120 次（缓存命中不计），公网使用建议先启用 Access。
- 报价与 K 线来自不同数据源，可能不一致。报价接口失败时不会把旧报价标成实时。
- `npm run build && npm start` 在本机启动包含报价接口的版本，默认端口 3082；Docker 容器仍然使用 80。

## 仅本人从外网访问（公有代码，私有服务）

1. 在 Cloudflare Zero Trust 创建 **Self-hosted** Access 应用，只匹配看板的确切主机名，路径留空（保护整站及 API）。Allow 规则只填自己的邮箱，可用邮箱一次性验证码。不要加 Everyone、Bypass 或通配其他主机名。先在无痕窗口确认未登录时只显示 Cloudflare 登录页。
2. 在 NAS 的 Docker 网络页面找到现有 cloudflared 所连接的网络名称。用本库的 **compose.private.yaml 替换看板项目的 Compose**（不要作为覆盖文件与原来的端口映射合并）。在项目目录的 .env 填 CLOUDFLARED_NETWORK=实际网络名称。这个配置在现有网络中添加看板，不创建新 Tunnel，也不会向 NAS 映射端口。
3. 只更新看板 hostname 的 Tunnel 路由，Service URL 填 http://market-watchboard-private:80。在该路由的 Access 设置启用 Protect with Access，填 team name 和该 Access 应用的 AUD 标签，由 cloudflared 在回源前再校验 JWT。不要改 NAS 管理或日历路由，不开放路由器端口。
4. 验收：无痕未登录打开看板主页和 /api/quotes 都应要求登录；自己的邮箱登录后两者正常；旧 NAS 局域网映射端口不再提供看板。看板容器仍监听容器自身的 80。原 NAS 上其他服务的端口不应变动。

不能立即配置 Access 时，先删除看板的 Published application route（只操作看板，不操作其他路由），需要时再加回。私有部署没有浏览器直接访问 NAS IP 的入口，这是预期行为。配置报价密钥时仅保存在 NAS 的私有环境变量里，勿提交 Git。参考：[自托管应用](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [回源 Access 校验](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/origin-parameters/#access).
