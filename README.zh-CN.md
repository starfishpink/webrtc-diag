# WebRTC Diag

[![在线体验](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-starfishpink.github.io%2Fwebrtc--diag-brightgreen)](https://starfishpink.github.io/webrtc-diag/zh/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-206%20passing-brightgreen.svg)](tests)
[![Status](https://img.shields.io/badge/status-early%20alpha-orange.svg)](#状态)
[![Astro + Vue](https://img.shields.io/badge/Astro%207%20%2B%20Vue%203-TypeScript-1f5fd6.svg)](https://astro.build)

[English](README.md) | **简体中文**

一个完全在浏览器里运行的 WebRTC 诊断工具：找出连接失败的原因，并把一次诊断变成可以发给同事、客服或 TURN 服务商的报告。无需账号、无后端、不上传任何数据——采集、规则判定、渲染和分享都在浏览器标签页内完成。

**在线体验：** <https://starfishpink.github.io/webrtc-diag/zh/> · **English:** <https://starfishpink.github.io/webrtc-diag/>

## 为什么做这个

WebRTC 通话连不上时，常用工具是割裂的：

- `chrome://webrtc-internals`（Firefox 是 `about:webrtc`）只在出问题的浏览器里展示原始统计，不做任何解释。
- 官方的 Trickle ICE 示例只打印原始候选日志，不告诉你它们意味着什么。
- Google 的 `test.webrtc.org` 排障页面已经下线多年。
- 生产级监控平台面向大规模团队，不适合处理一张支持工单。

WebRTC Diag 把支持工程师手工会做的检查跑一遍，用确定性规则解读结果，生成一份别人也能读懂的诊断报告：状态、结论、建议，以及支撑每条结论的证据。

## 特性

- **零后端** —— 纯静态站点，所有逻辑在客户端运行；无账号、无 Cookie、无埋点。
- **ICE 与 STUN** —— 候选收集、`srflx` 发现、mDNS 主机候选识别、`onicecandidateerror` 错误码（如 `401` / `438`）以及收集超时。
- **NAT 行为** —— 对比两个 STUN 服务器对同一本地端口返回的映射端口，推断锥型或对称型 NAT（仅作推断，不下绝对结论）。
- **TURN 可达性与中继转发** —— 分别通过 UDP、TCP、TLS 做中继分配探测，对凭据失败、DNS 失败、服务器错误和不可达给出不同结论。当分配成功时，再用两个只走中继的对等连接通过 TURN 服务器交换 DataChannel 流量，验证转发确实可用（往返时延、吞吐与选中的候选对类型）。
- **编解码器能力** —— 视频/音频发送能力，包括 VP8 / Opus 检查。
- **回环基线** —— 同页面两个对等连接之间的 DataChannel 往返时延与吞吐，明确标注为浏览器协议栈基线，不代表网速。
- **设备检查（可选）** —— 麦克风与摄像头分别探测，没有摄像头时会报告“未检测到摄像头”，而不是误判为权限问题或泛化失败。
- **确定性规则引擎** —— 17 个规则函数、46 个稳定 finding id，核心链路不接 AI；结论可复现、有单元测试。
- **中英双语，始终跟随查看者语言** —— 界面、落地页和报告文案均支持中英文（`/` 与 `/zh/`）。分享链接和对端链接会按查看者当前语言重新计算结果；切换页面语言时会立即按新语言重算并保留报告，而不是丢弃已有结果。
- **容错的地址输入** —— STUN 服务器或 TURN 地址可以按任意写法粘贴（`host`、`host:port`、逗号或换行分隔、IPv6、内联 `user:pass@`），离开输入框时自动整理成规范写法。自动格式化开关默认开启，可手动关闭以保留原始文本；无法识别的条目会就地标红并阻止运行，直到改好为止。
- **可分享报告** —— 可打印/导出 PDF、下载 JSON，或分享一条只携带打码后运行参数的短链接；分享页会用这些参数重算报告。
- **双报告对比** —— 导入对方导出的报告 JSON、分享链接或对比链接，得到逐项对比：同一检查对齐（TURN 结果按传输方式配对）、按严重程度标出状态变化、证据差异，以及运行环境与输入参数差异。可以互换方向、复制对比链接（打开即直接显示对比）、导出对比 JSON，或复制 Markdown 摘要。对比全程在浏览器本地完成。

## 检查内容

| 检查项 | 能告诉你什么 |
| --- | --- |
| 运行环境 | 是否安全上下文，`RTCPeerConnection` 与 `getUserMedia` 是否可用 |
| ICE 候选收集 | 是否出现 host、`srflx`、`relay` 候选，以及哪些 STUN 服务器有响应 |
| 候选错误 | `onicecandidateerror` 错误码，如 `401` / `438`（TURN 凭据）或超时 |
| NAT 行为 | 网络看起来是锥型还是对称型，由同一本地端口的两次 STUN 查询推断 |
| TURN 可达性 | UDP / TCP / TLS 的中继分配结果，以及经中继的 DataChannel 端到端转发实测；不同失败原因分别给出结论 |
| 回环媒体路径 | 本地两个对等连接之间的 DataChannel 往返时延与吞吐 |
| 编解码器能力 | 当前浏览器可发送的格式：VP8、VP9、AV1、Opus 等 |
| 设备检查（可选） | 仅在用户授权后检测麦克风与摄像头可用性 |

## 工作原理

```text
浏览器 API            归一化              规则                渲染
─────────────         ─────────           ─────               ──────
RTCPeerConnection ─┐
getStats()        ─┼─► RunDocument ──► findings[] ──► ReportDocument ──► HTML 报告
getCapabilities   ─┤   (类型化 JSON)    (类型化 JSON)  (类型化 JSON)     ├─ 打印 → PDF
getUserMedia(opt) ─┘                                                  ├─ 下载 JSON
                                                                      └─ URL fragment（参数）
```

1. **采集** —— 只调用标准浏览器 API，原始地址只保留在内存中。
2. **归一化** —— 把事件折叠成一份类型化的 `RunDocument`。
3. **判定** —— 确定性规则把它转成 findings：状态、结论、建议与证据。
4. **渲染与分享** —— 报告在本地渲染。分享链接只存一个紧凑的打码参数元组（`v=3`）；打开分享页时用参数还原 `RunDocument`、重跑同一套规则，重建出完全一致的报告。旧的 `v=1` 报告链接与 `v=2` 参数链接仍可解码。对方导出的 JSON 或分享链接可以直接导入，与本机报告并排对比。

核心链路刻意不接 AI——原因见 [docs/architecture.md](docs/architecture.md)。

## 快速开始

### 在线使用

打开 <https://starfishpink.github.io/webrtc-diag/zh/>，按需填写 TURN 服务器，勾选要做的检查，点击 **运行诊断**。通常 5–15 秒完成。

### 本地运行

需要 Node.js 20 或更高版本。

```bash
git clone https://github.com/starfishpink/webrtc-diag.git
cd webrtc-diag
npm install
npm run dev        # 本地开发服务器，通常是 http://localhost:4321/webrtc-diag/
```

### 脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动 Astro 开发服务器 |
| `npm run build` | 构建静态站点到 `dist/` |
| `npm run preview` | 本地预览生产构建 |
| `npm test` | 运行 Vitest 测试（206 个用例） |
| `npm run typecheck` | 对 TypeScript 核心、测试与 `.vue` 组件做类型检查（`tsc --noEmit` + `vue-tsc`） |
| `npm run typecheck:vue` | 只跑 `.vue` 组件检查（`scripts/typecheck-vue.mjs`） |

## 测试

- `tests/rules.test.ts` —— 规则用例、措辞断言、不变量（`validateFindings`）、确定性、中文文案、设备探测的各个分支，以及 TURN 中继转发实测的结论分支。
- `tests/turn-url.test.ts` —— 地址归一化与格式化：STUN / TURN 的接受与拒绝表、IPv6、端口边界、内联凭据、幂等性、非法片段保持原样，以及自动格式化开关。
- `tests/report.test.ts` —— 脱敏、报告构建、分享参数往返（含中继转发结果）、旧 `v=1` / `v=2` 链接兼容、体积预算、损坏/篡改负载、语言字段处理、按查看者语言重算、对比链接、报告 JSON 校验。
- `tests/compare.test.ts` —— 检查对齐、状态/证据差异、元信息差异、JSON 与分享链接导入、按查看者语言解码的对端链接、导入失败原因。
- `tests/compare-export.test.ts` —— 对比 JSON 导出结构、互换方向、Markdown 摘要表格与证据行、标签本地化与转义。
- `tests/collect.test.ts` —— 候选解析、传输方式分类、ICE 服务器分组、中继转发测试编排、IP/URL/文本打码。

```bash
npm test
npm run typecheck
npm run build
```

## 项目结构

```text
webrtc-diag/
├─ LICENSE                        # MIT 协议
├─ README.md                      # 英文 README
├─ README.zh-CN.md                # 中文 README（本文件）
├─ docs/                          # 公开文档
│  ├─ architecture.md             # 数据流、模块边界、隐私模型
│  ├─ report-schema.md            # 报告 JSON 结构与分享参数格式
│  ├─ rules.md                    # 规则契约、措辞规范、规则表
│  └─ development.md              # 范围、里程碑、测试、已知缺口
├─ src/
│  ├─ pages/                      # Astro 页面：index、report、zh/index、zh/report
│  ├─ layouts/Base.astro          # 公共外壳、语言切换、元信息
│  ├─ components/                 # Landing.astro + Vue 岛屿（工具、报告、对比、分享报告）
│  ├─ i18n/                       # 中英文界面与落地页文案
│  ├─ styles/global.css
│  └─ lib/                        # 与框架无关的 TypeScript 核心
│     ├─ collect/                 # 浏览器 API 封装与纯函数辅助（含地址格式化）
│     ├─ compare/                 # 报告导入、双报告对比与导出
│     ├─ normalize/types.ts       # RunDocument、Finding、ReportDocument
│     ├─ rules/                   # 规则表、引擎、不变量、双语文案
│     └─ report/                  # 脱敏、构建、分享参数编码（含对比链接）
├─ tests/                         # Vitest 测试与夹具
└─ public/                        # favicon、.nojekyll
```

## 文档

- [架构](docs/architecture.md) —— 数据流、模块职责、隐私规则。
- [报告结构](docs/report-schema.md) —— 报告 JSON 结构与分享参数元组。
- [规则](docs/rules.md) —— 规则契约、措辞规范、完整规则表。
- [开发计划](docs/development.md) —— 里程碑、技术选型、已知缺口。

## 隐私模型

这些是设计中的硬性要求，不是可选项：

1. TURN 凭据只用于本次探测，不存储、不记录日志，也不会进入报告或分享链接。
2. IP 地址在报告生成前就已打码（`203.0.113.x`、`2001:db8::x`）；原始候选地址不会写入结论或分享参数。
3. 无埋点、无 Cookie、无账号；报告页带有 `noindex`。
4. 只有用户主动勾选设备检查时才会请求媒体权限，拿到后立刻停止所有轨道。
5. 分享链接把参数放在 URL fragment 中，正常导航时不会发送到服务器。

## 浏览器支持与限制

- 支持 HTTPS 或 `localhost`（安全上下文）下较新的 Chrome、Edge、Firefox 与 Safari。
- 各浏览器暴露的内部字段不同：字段名和错误码以浏览器实际提供的为准，缺失的值会报告为“未观测到”，而不是猜测。
- NAT 类型来自两次 STUN 查询的推断；浏览器不会发送 RFC 5780 change-request 探测。
- 回环测试只衡量本机浏览器协议栈，不代表公网速度。
- TURN 中继转发实测把两个对等连接都放在同一个浏览器标签页里、经由配置的 TURN 服务器互通，验证的是分配、权限与转发链路，不是网速测试，也不是跨设备通话测试。
- 已用自动化 Playwright 对生产构建完成多引擎验证：Chromium 159（70 项）、Firefox 162（70 项，含假摄像头设备检测，以及对着本地 TURN 服务器的中继转发与 401 路径）、WebKit 27.2（49 项，覆盖布局、表单、分享/对比，以及 WebRTC 不可用时的降级——Windows 版 WebKit 不带 WebRTC，Safari 本身也无法在 Windows 上运行）。
- 已知缺口：CI 冒烟覆盖 Chromium、Firefox、WebKit 三个引擎的 UDP 中继、DataChannel 中继与凭据处理，但不含 TURN-TLS 与媒体采集（中继与 401 认证路径已在 Chromium 中对着真实 coturn 4.5.2 的 UDP/TCP/TLS 验证通过，在 Firefox 中覆盖 UDP/TCP——Firefox 未实现 TURN over TLS；并对着公共中继实测了 400/701 真实错误路径；TLS 用自签证书对着本地 coturn 验证了成功路径，并用真实 CA 证书对着公共中继验证了 400/401 错误路径）；Safari 真机以及它对 TURN 凭据被拒时静默不报错的行为，在 Linux WebKit 构建之外仍未验证。详见 [docs/development.md](docs/development.md)。

## 参与贡献

欢迎提 Issue 和 Pull Request。提交 PR 前请：

1. 跑通 `npm test`、`npm run typecheck` 和 `npm run build`。
2. 保持规则引擎的确定性，为新增或修改的规则补充测试用例。
3. 不要引入埋点、追踪，或任何会把运行数据发送到服务器的代码路径。

## 状态

早期 alpha（`0.1.0`）。MVP 已上线：采集器（含 TURN 中继转发实测）、确定性规则、双语报告页、无后端的分享链接，以及本地双报告对比。短链接与更多浏览器验证属于后续工作。

## 许可证

[MIT](LICENSE) © 2026 starfishpink
