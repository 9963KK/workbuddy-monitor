# WorkBuddy Monitor 自动验收

在包含下列两个提交的完整 Git checkout 根目录运行。无需先安装当前分支的 npm 依赖。

```sh
npm run acceptance
```

使用 Linux、libseccomp.so.2、Python 3.10+、Git、tar、Node 24.22.3+（24.x）和 npm 11。为临时目录预留至少 5 GB，首次需下载官方 CLI 依赖。浅克隆缺少输入提交时请先获取完整历史。命令只读取两个固定提交，不验证未提交的工作区变动。

| 输入 | Git SHA |
| --- | --- |
| A 原版 | 49fb318219a965cdfd3fd091f7a2f4ab837d53ad |
| B 兼容性修复 | 2d7b8b466dbeea75c69a72fd61677a28834235c9 |

输出目录为每次运行单独创建的 `acceptance-results/<run>/`，终端最后一行给出 JSON 路径。保留 report.json、各版本 npm 日志和 CLI 配置输出即可复核。CI 应始终保存该目录，保留命令退出码。

* **1 FAIL** 出现准入收窄、准入与自检冲突、候选组件失败或其他回归。失败优先于环境阻塞。旧版组件的已知失败作为对照记录。
* **2 BLOCKED** 缺少必需的测试能力、无法安装或运行、没有执行到真实候选 CLI 配置或阴性对照未检出。不能判为通过。
* **0 PASS** 必需检查全部满足。仅表示所列范围通过。未发布的正式版记 SKIP，桌面和完整 Web 不计入这个门槛。
* **INFO** 两版固有的缺失日志显示问题。**REJECT** 表示 npm 或 CLI 明确拒绝，具体错误见日志。

## 如何读矩阵

1. `git archive` 后分别 `npm pack`，在全新目录执行 npm 严格 peer 安装。若 ERESOLVE，记录 REJECT，再用 legacy-peer-deps 单独安装以继续检查配置。后一步不改变先前结果。
2. host 列按官方 `@deepseek-ai/dsh-app-boot/src/plugin-compatibility.ts` 中适用于这两个清单的规则计算。优先 engines.dsh，否则检查 DSH peer，使用 includePrerelease。对实际安装版本另直接运行包内 TypeScript 的 evaluatePluginCompatibility（只重定位 semver 导入），结果在 actualGate，差异算失败。RC.3 原版允许、候选拒绝是固定阴性对照。0.2.4-beta.1 为合成样本。没有版本时 gate 为 null。
3. badge 为安装包的 envStatus，单独进程中注入版本并模拟必要能力。旧版依据 verifiedOk 映射。未知版本删除变量。真实 CLI 运行前不传 DSH_VERSION，通过退出钩子记录进程所见值。不要把注入测试当作宿主实际提供版本。
4. 每版独立安装官方 CLI，每组 A/B 创建不同 HOME、DSH_HOME、Web profile。执行 --version 和 web --dump-config，再将安装产物挂入临时 profile 的依赖和 bundles，检查合成配置包含插件。CLI 能组合配置不保证插件已激活。可设置如 `DSH_BIN_0_3_0_rc_4=/absolute/node_modules/@deepseek-ai/dsh/lib/bin.js` 指向可信的完整 npm 安装树。版本中的点和横线均改成下划线。依赖包仍须可取得，未提供的版本不借用相邻版本。
5. 组件层运行安装包导出的 apply 和客户端模块，模拟 Cordis、路由、附件、计费和 SSE。React 测试渲染器加载面板和徽标，DOM 查询模拟选中 WorkBuddy 模型。验证路由注销与重启、模型发现、工具往返、缓存用量、图片数据 URL 及失败占位。定时签到回调被截断。24h 样本是临时文件，积分和用量都是合成值。缺失日志的 100% 余量不能当作官方额度。
6. 下载阶段只使用公开 npm registry，关闭 lifecycle 脚本、audit 和更新提示。运行阶段只传最小环境，Linux seccomp 禁止创建网络套接字和发起连接，无法加载过滤器就停止。完整 Web 服务需要监听端口，标 BLOCKED。未执行桌面、真实登录、签到、模型请求或跨设备计费。不要在验收环境中加入真实凭据。

本工具固定 CLI、LLM、semver 和 React 测试依赖版本，传递依赖仍由 npm 解析。修改验收基准或版本支持政策时，请独立复核并更新阴性对照，保留原始失败证据。
