# WorkBuddy Monitor

在 DeepSeek Harness 里查看 WorkBuddy 积分和套餐，切换直连账号，也可把 WorkBuddy 用作模型供应商。

## 0.5.4-alpha.1 预发布

- 精确增加 Harness `0.4.1-alpha.2`、Cordis `4.3.1-alpha.3` 和 Schemastery `3.21.1-alpha.3` 的准入和依赖声明；未修改运行时实现或放宽其他预发布版本。隔离验收覆盖实际 CLI、Web 指标与路由、模型选择及模拟图像请求；未使用真实账号，也未验证原生桌面。

- 本预发布使用 npm `alpha` 标签，不替换稳定版 0.5.4（`latest`）。Harness 0.4.1-alpha.2 的 Web profile 可通过 `dsh plugin --profile web add workbuddy-monitor@0.5.4-alpha.1 --save-exact` 精确安装。稳定版用户无需更新；其他 profile 请使用对应名称。

## 0.5.4 更新

- 正式支持企业账号额度及当前 JWT 企业身份修复；明确无限额度时显示「不限」，不显示虚构百分比。
- 新增模型倍率、标签、拥堵状态、按模型设置推理档位与 WorkBuddy 来源标识。
- 自动签到跳过企业账号及非活动个人账号；免费额度耗尽后默认不自动切付费，显式开启后仅使用实际触顶账号并在重试前检查取消与配置。
- 修复多账号模型元数据缓存隔离和切号竞态；远程图标使用统一安全边界。内置素材的来源与再分发说明见下文。
- 兼容 Harness 0.4.1-alpha.1 和此前已验证的版本。感谢 [@leliu 的 PR #3](https://github.com/9963KK/workbuddy-monitor/pull/3) 与 [PR #4](https://github.com/9963KK/workbuddy-monitor/pull/4)。

## 0.5.3-alpha.1 预发布

- 支持企业账号积分：严格解析额度，明确无限额度时显示「不限」；刷新令牌和切换账号时使用当前 JWT 的企业 ID。感谢 [@leliu 的 PR #3](https://github.com/9963KK/workbuddy-monitor/pull/3)。
- 此版本通过 npm 的 `alpha` 标签安装，不覆盖稳定版 `latest`。此版本的 SemVer 低于 0.5.3，自动更新不会将稳定版切换为 alpha；可用 `npm install workbuddy-monitor@0.5.3-alpha.1` 精确安装。

- 精确增加 Harness `0.4.1-alpha.1`、Cordis `4.3.1-alpha.1` 和 Schemastery `3.21.1-alpha.1` 的兼容声明，避免 npm 严格依赖解析与宿主准入拒绝。现有运行逻辑不变，未放宽其他预发布版本。
- 新版的隔离 Web 验收通过，未使用真实账号或模型调用，未验证原生桌面端。

## 0.5.3 更新

- 精确增加 Harness `0.4.0-rc.2` 的兼容声明，解决 npm 严格依赖安装和宿主准入拒绝；现有 Cordis 与 Schemastery 的稳定版范围已涵盖该宿主依赖。
- 新候选通过 9 个真实 CLI 版本回归及 rc.2 隔离 Web 验收。未放宽未验证的其他预发布版本；0.5.2 及之前版本不支持 rc.2。

## 0.5.2 更新

- 在 0.5.1 基础上补回 Harness `0.4.0-alpha.1` 的精确兼容声明。当前 Harness `0.4.0-rc.1` 的支持由 0.5.1 提供。
- 补充该宿主实际安装的 Cordis `4.2.2-alpha.4` 精确 peer 范围，避免 npm 严格依赖解析冲突；未放宽其他预发布版本。
- 验收矩阵新增该官方 CLI，兼容范围仍不等于原生桌面验证。感谢 [@leliu 的 PR #2](https://github.com/9963KK/workbuddy-monitor/pull/2)。

## 0.5.1 更新

- 增加对 Harness 0.3.0-rc.5 和 0.4.0-rc.1 的精确兼容声明，解决 npm 依赖安装冲突和 0.4.0-rc.1 宿主跳过插件的问题。
- 两个新版本已通过隔离 Web 实测，原有积分、账号切换、模型与图片功能不变。未验证原生桌面端，也不承诺未来预发布版兼容。

## 0.5.0 更新

- 改进 Harness 0.3.0-rc.3 和 rc.4 的模型发现、图片附件与版本识别。
- 支持固定账号和自动轮询，固定账号失败时不会换号。感谢 [@leliu 的 PR #1](https://github.com/9963KK/workbuddy-monitor/pull/1)。
- 单环显示所选账号的官方积分，移除无法按账号区分的本地 24 小时估算。

以上功能从 0.5.0 起提供。请在 [npm 版本列表](https://www.npmjs.com/package/workbuddy-monitor?activeTab=versions) 核对可安装版本。仍在使用 0.4.0 的用户可在新版可用后通过插件管理器更新。

## 安装与登录

安装 npm 已发布版本：

```bash
dsh plugin add workbuddy-monitor
```

在 **设置 → WorkBuddy 用量 → ＋ 添加账号** 中完成登录。也可在插件安装目录运行 `node lib/login.js 账号备注名`。登录令牌保存在本机 `~/.config/dsh-workbuddy-credits/`，可自动刷新。请勿分享这个目录、授权链接或包含真实账号信息的截图。

## 看懂积分单环

选择 WorkBuddy 模型后，输入框旁的圆环显示**所标账号的剩余积分比例**。悬停查看账号与明细，设置页可查看套餐。直连数据来自 WorkBuddy 官方计费接口。缺少总额时只显示积分数，缺少余额时显示未知，接口失败时提示不可用。

本机日志无法可靠区分账号，也看不到其他设备的消耗，因此已移除 24 小时 token 估算。收到限流时仍处理服务端错误。

![RC.4 Web 模拟账号 Other QA 剩余 20% 的单环与积分明细](docs/screenshots/credits-web.png)

## 多账号怎么用

| 直连模式 | 如何选择 | 请求失败时 | 面板与徽标 |
| --- | --- | --- | --- |
| 固定使用 | 点击「使用此账号」 | 保留错误，不会切换到其他账号 | 显示指定账号 |
| 自动轮流 | 多账号默认模式，也可点「恢复自动轮流」 | 按请求轮换，认证失败、余额不足、限流或连接失败时可能尝试下一账号 | 只显示标注的账号，余额不汇总，刷新不改变请求顺序 |

若希望只消耗一个账号的额度，请选固定使用。命令行可运行 `node lib/switch.js` 查看账号，加账号 ID 固定使用，加 `--auto` 恢复轮询。

![RC.4 Web 设置页的两个模拟账号与固定使用按钮](docs/screenshots/accounts-web.png)

以上截图均来自隔离 Web 验收，使用合成账号和积分。可选的每日自动签到会尝试为已登录的各账号领取积分，独立于模型路由。启用本机 Magpie 接入后，模型和监控改走网关，直连切号规则只适用于直连模式。

## 免费额度用完后切换付费线路

直连模式下，WorkBuddy 免费模型的每日免费额度用完时会返回 6004。默认**不会**自动切到付费线路；可在 **设置 → WorkBuddy 用量 → 免费额度用完后自动切换付费线路** 中显式开启（持久化在 `mode.json` 的 `paidFallback`）。

- 开启后仅在能确认服务端 `ModelRateLimitCap` 双线路配置时，用**实际返回 6004 的同一个账号**切换到同模型的付费线路重试一次（仅限尚未输出任何内容时）；`paidId` 按该账号当前企业的配置解析，不会改用其他账号。
- 未开启、请求被取消（abort）、无法识别账号、配置缺失/异常，或走 Magpie 接入时都不会自动切付费，只返回 WorkBuddy 免费额度已用完的提示。
- 付费线路也返回 6004 时不再重试，直接提示额度已用完。

## 模型图标来源

模型列表中的品牌图标来自 [WorkBuddy](https://www.workbuddy.cn) 官方客户端（`app.asar`）内嵌的图标资源，经单色化/负形处理后仅用于在模型选择器中标识对应模型；图标版权归各品牌所有，本项目不主张拥有或授予该等图标的再分发授权，如需再分发请先确认各品牌许可。未收录品牌的远程图标统一受控：仅允许 WorkBuddy 官方图标域（`download.codebuddy.cn`，HTTPS）、默认端口且无用户信息，抓取时禁用重定向/凭据/引荐并流式限制大小（64KB），校验通过后以 data:/object URL 渲染，不再让浏览器直连远程 URL；徽标图标只接受本机 `data:image/svg+xml;base64`。任何不合规或失败一律回退为本地默认图标。

## Harness 兼容性

以下为当前产品代码的验收记录；其他版本的 Web 记录沿用前次验收。Web 使用官方宿主、隔离配置和模拟计费与模型服务。

| Harness | npm 严格安装、CLI 启动与配置 | Web 操作 |
| --- | --- | --- |
| 0.2.2-rc.5 | 通过 | 未测 |
| 0.2.3-alpha.4 | 通过 | 未测 |
| 0.3.0-rc.2 | 通过 | 未测 |
| 0.3.0-rc.3 | 通过 | 通过 |
| 0.3.0-rc.4 | 通过 | 通过 |
| 0.3.0-rc.5 | 通过 | 通过 |
| 0.4.0-alpha.1 | 通过 | 通过 |
| 0.4.0-rc.1 | 通过 | 通过 |
| 0.4.0-rc.2 | 通过 | 通过 |
| 0.4.1-alpha.1 | 通过 | 通过 |
| 0.4.1-alpha.2 | 通过 | 通过 |

Web 验收覆盖切号、积分单环、模型列表、图片字节、禁用与重启。0.4.0-alpha.1、0.4.0-rc.1、0.4.0-rc.2、0.4.1-alpha.1 与 0.4.1-alpha.2的隔离 Web 验收额外确认未认证的诊断读取、面板读取与账号切换请求均返回 401。此前的兼容性候选另做过 Mac 开发版和真实账号测试，单环版本未重跑这两项。正式版 0.2.2 和 0.3.0 在本轮验收时无法获取，均跳过。

宿主准入范围为 `>=0.2.0 <0.3.0`（包含范围内预发布版），另明确列出表中已测试的预发布版本，包括 0.3.0-rc.5、0.4.0-alpha.1、0.4.0-rc.1、0.4.0-rc.2、0.4.1-alpha.1 与 0.4.1-alpha.2。正式版 0.3.0、0.4.0 及尚未测试的 0.4 系列不在范围内。自检的「已验证」来自插件清单的精确版本列表，目前仅含历史版本 0.2.2，且要求必要接口齐全。上表所列预发布版显示「兼容范围内，未验证」属于预期行为。无法识别运行版本时显示未知。

## 测试与贡献

使用完整 Git 历史和 Linux 环境，详见[验收指南](https://github.com/9963KK/workbuddy-monitor/blob/master/acceptance/README.md)。

```bash
npm ci --legacy-peer-deps --ignore-scripts
npm test
python3 -m unittest discover -s ci
npm run acceptance -- --candidate HEAD
```

验收使用已提交的 HEAD。提交 PR 时请附宿主版本、复现步骤和脱敏测试结果。感谢 [@leliu](https://github.com/leliu) 在 [PR #1](https://github.com/9963KK/workbuddy-monitor/pull/1) 贡献 RC.4 适配和账号切换。

## 维护者发布流程

1. 在 npm 的 `workbuddy-monitor` 包设置中配置 [Trusted Publisher](https://docs.npmjs.com/trusted-publishers/)。选择 GitHub Actions，Owner 为 `9963KK`，Repository 为 `workbuddy-monitor`，Workflow filename 为 `publish.yml`，Environment 留空。允许直接 `npm publish`，无需 dist-tag 管理权限或长期 token。建议在 GitHub 限制 `v*` 标签的创建和更新权限。
2. 发布工作流使用 GitHub 托管的 Ubuntu、Node 24.24.0 和随附 npm 11.21.3。npm OIDC 至少要求 Node 22.14.0 和 npm 11.5.1。PR 与普通分支推送只验收。
3. 真实发布须先由维护者确认。更新版本和锁文件，在 master 验收通过后，才推送与包版本完全一致的新标签。稳定标签 `vX.Y.Z` 必须高于 npm `latest`，发布到 `latest`；编号 alpha 标签 `vX.Y.Z-alpha.N` 必须与当前稳定版基号相同且编号高于现有 alpha，发布到 `alpha`，不修改 `latest`。工作流拒绝非 master 历史中的提交、已发布版本及不符合标签策略的版本，再次验收并校验同一压缩包，附带 provenance。
4. 若需 npm 端人工批准，可另行改用 `npm stage publish` 并在 npm 仅允许暂存。当前工作流采用直接发布，没有暂存审批环节。

## License

MIT
