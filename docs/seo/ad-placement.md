# 广告位规划（AdSense 已接好开关，默认关闭）

所有广告位统一用 `web/src/components/AdSlot.astro`：固定标签（9 种语言的“广告”）、预留高度、主题自适应、无阴影/实线边框（避免被当成内容）。广告 ID 从构建环境变量读取（`web/src/config/monetization.js`），没配置或格式不对时不加载任何 AdSense 脚本，广告位保持隐藏。

## 开启步骤

TODO(owner)：以下 ID 都要等 AdSense 审核通过后从后台复制，仓库里没有任何真实 ID。

1. **先决定欧洲怎么投放。** 在欧洲经济区、英国和瑞士投放个性化广告，必须使用 Google 认证的同意管理平台（CMP）；没有的话，流量只可能获得非个性化广告或受限广告（[Google 说明](https://support.google.com/adsense/answer/13554116)）。站内的 `consent.js` 是自建弹窗，没有经过认证。想在这些地区投个性化广告，可以改用 AdSense 后台自带的“隐私权和消息”。
2. **更新隐私政策。** 9 种语言的隐私政策和服务条款目前都写着 AdSense“默认禁用且不加载”，开启当天要一起改（`LegalTrustPages.astro`、`privacy.astro`、`terms.astro`）。
3. **打开 `/ads.txt`。** 在根目录 `wrangler.toml` 的 `[vars]` 里取消注释 `ADSENSE_PUBLISHER_ID`，填入 `pub-` 加 16 位数字。要写在这个文件里：只在 Cloudflare 后台添加的普通变量，会被下一次 `wrangler deploy` 清掉。其他广告网络的记录写进 `ADS_TXT_EXTRA_LINES`，一行一条，格式不对的行会被忽略。
4. **配置广告单元。** 在 GitHub 仓库 Settings → Secrets and variables → Actions → Variables 添加：

   | 变量 | 值 | 对应 placement |
   |---|---|---|
   | `PUBLIC_ADSENSE_CLIENT` | `ca-pub-` 加 16 位数字 | 全站脚本 |
   | `PUBLIC_ADSENSE_SLOT_AFTER_DETECTOR` | 广告单元 ID | `after-detector-results` |
   | `PUBLIC_ADSENSE_SLOT_AFTER_METHODOLOGY` | 广告单元 ID | `after-methodology` |
   | `PUBLIC_ADSENSE_SLOT_ARTICLE_RAIL` | 广告单元 ID | `article-rail` |
   | `PUBLIC_ADSENSE_SLOT_ARTICLE_INLINE` | 广告单元 ID | `article-inline` |

   只填部分单元也可以，没填的位置继续隐藏。
5. **重新部署并检查。** 手动触发 `deploy-web.yml`，然后确认 `curl https://www.aicheck365.com/ads.txt` 返回 200，页面里能看到 `ins.adsbygoogle`。

关闭广告：清空 `PUBLIC_ADSENSE_CLIENT` 后重新部署。本地在 `npm run build` 前设置同名环境变量即可预览。

## 当前位置

| placement | 页面 | 形态 | 说明 |
|---|---|---|---|
| `after-detector-results` | 首页 | 横幅，≥90px | 检测器区块之后，隔着“历史记录”，不贴上传区和结果卡 |
| `after-methodology` | 首页（含 `/en/`、`/de/`） | 横幅，≥90px | 方法论之后，所有核心内容读完 |
| `article-rail` | 文章页（SynthID、Claude） | 300×250/600 粘性侧栏 | 仅 ≥1181px 显示，随阅读固定 |
| `article-inline` | 文章页 | 正文内横幅，≥250px | 仅 ≤1180px 显示（侧栏隐藏时），置于对比表之前 |

同一屏最多出现一个大尺寸广告：宽屏用侧栏，窄屏用正文内。

## 规则

- 首屏和上传区附近不放广告；`#tool-inspector` 内不放广告（`tests/consent-ads.spec.js` 已固化）。
- 不紧贴 CTA 按钮、检测结果卡、表单控件，避免误点击。
- 空占位默认状态：当 `<AdSlot>` 默认插槽未传入真实广告或合作方卡片内容时，组件渲染 `data-ad-state="empty"`，并由 `polish.css`（`.ad-slot[data-ad-state="empty"] { display: none; }`）隐藏，防止合作方/品牌审核（如 Impact 审核）和普通访客看到空白斜纹“ADVERTISEMENT”占位框；`lang-init.js` 也只监听非空激活槽位（`.ad-slot:not([data-ad-state="empty"])`，并暴露 `window.__AICHECK_OBSERVE_AD_SLOTS__`），避免向 GA4 误报 `ad_viewable`。
- 激活与预留高度：一旦接入 AdSense（`ins.adsbygoogle`）或向默认插槽填入合作方卡片，组件会输出 `data-ad-state="active"` 并恢复可见展示，保留边框、标签及预留高度（常规横幅 `min-height >= 90px`，矩形/`ins.adsbygoogle` 为 `250px`），减少版面跳动（CLS）。
- Consent Mode v2 已在 `Base.astro` 配置；欧盟地区默认拒绝，用户选择后更新。

## 后续可加

- 平台指南页（`LocalizedContentPage.astro`）正文中段一个 `article-inline`；该模板 6700 行，改动前先抽出文章版式。
- 博客索引第二行与第三行卡片之间加一个信息流位（`in-feed`），用 `.blog-grid` 的 `grid-column: 1 / -1`。
