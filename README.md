# workbuddy-monitor

> 在 DeepSeek Harness 中查看 WorkBuddy 账号积分和套餐。
> Monitor WorkBuddy account credits in DeepSeek Harness.

## 功能

- **积分单环**：选择 WorkBuddy 模型后，输入框旁显示剩余积分比例。悬停查看账号与积分明细，设置页显示套餐。
- **多账号直连**：面板可添加账号。点「使用此账号」后只用指定账号，失败不会切换。点「恢复自动轮流」后按请求轮换，账号限流、余额不足或认证失败可换号。面板只显示标注账号的积分，刷新不会推进轮询。
- **命令行切换**：在插件安装目录执行 `node lib/switch.js` 查看账号，加账号 ID 固定使用，加 `--auto` 恢复轮询。
- **每日自动签到**：自动领取每日签到积分，显示「今日已签到 / 连续 N 天 / +N 积分/天」。
- **Magpie 接入开关**：检测到本机 Magpie 才可用；开启后模型与监控数据都走本机 Magpie。
- **环境自检**：显示本机 DSH 与插件版本，并检查所依赖的宿主接口是否仍在；DSH 升级后未验证会给出提示。
- **可选：WorkBuddy 模型供应商**：把 WorkBuddy 作为 DSH 模型直连使用（`/v2/chat/completions`），不经 Magpie。
- **完整模型能力**：目录按实测声明多模态（支持读图）与推理强度（`low / medium / high / max`），在模型选择器里直接切换。

## 截图

### 设置导航图标

![设置图标](docs/screenshots/settings-icon.png)

### 作为模型供应商（可选）

| 模型选择器里的 WorkBuddy 模型 | 直连对话 |
|---|---|
| ![模型列表](docs/screenshots/model-list.png) | ![对话](docs/screenshots/chat-direct.png) |

## 宿主兼容性

保留宿主原有的 `>=0.2.0 <0.3.0` 准入范围。宿主会将预发布版纳入比较，自检采用相同规则。npm 默认排除预发布版，因此另列出 0.2.2-rc.5、0.2.3-alpha.4、0.3.0-rc.2、0.3.0-rc.3 和 0.3.0-rc.4。通过准入仅表示符合范围。只有历史验证列表中的精确版本 0.2.2 在必要接口齐全时显示已验证。

自检基于当前进程的 profileContext.installAnchor 核对 DSH CLI 与 dsh-app-boot 的版本。缺少锚点时可读取进程提供的 DSH_VERSION。无法识别版本或安装信息不一致时显示未知。缺少必要接口或超出声明范围时显示不支持。

从源码 link 前先运行 `npm install --legacy-peer-deps` 安装运行依赖，再运行 `npm test`。通过插件管理器安装时由包管理器安装依赖。

## 安装

```bash
dsh plugin add workbuddy-monitor
```

首次使用需登录 WorkBuddy 账号：打开 **设置 → WorkBuddy 用量**，点「＋ 添加账号」，按提示在浏览器完成登录（令牌保存在本机、自动刷新）。也可用命令行：

```bash
node <插件安装目录>/lib/login.js 账号备注名
```

## 数据来源与说明

- 直连模式从 WorkBuddy 官方计费接口读取积分。缺少余额时显示未知，缺少总额时只显示可用积分。限流时保留服务端错误。
- 依赖 WorkBuddy 客户端接口，可能随官方版本变化；面板「环境自检」会在检测到不兼容时提示更新。
- 除「每日自动签到」（领取你自己账号的签到积分）外，本插件不修改账号状态。

## License

MIT
