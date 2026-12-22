# dsh-qoder-quota-autoapply

DeepSeek Harness 插件：监控 Qoder 积分余额，低于阈值时自动向北大网上服务大厅（wsyy.pku.edu.cn）提交「Qoder额度申请」。

A DeepSeek Harness plugin that watches Qoder credit balances and automatically submits the PKU service-hall "Qoder额度申请" (quota application) when credits run low.

## 功能 / Features

- **多账户映射**：把每个 Qoder 账号（来自 `dsh-connect-qoder` 的账号库）与一个北大校园账号一一对应。
- **额度监控**：定时读取每个账号剩余积分，口径为 **个人坐席 base + 加量包 addon + 组织资源包 org 的剩余合计**。
- **自动申请**：余额低于阈值（默认 1000）且开启自动提交时，用对应校园账号经北大统一身份认证（IAAA，RSA 加密密码）登录 wsyy，按「保存表单 → 发起流程」提交申请（app_id 575，每次 +2000 Credit，当月有效）。
- **用量上限**：总使用量超过 `maxTotalUsage`（默认 41000）后不再申请。
- **自动续期**：每次提交前重新登录拿新会话，纯 HTTP，无需浏览器、无需扫码。
- **单次提交锁存**：低于阈值提交一次后锁定，余额回升到阈值以上才解锁再申请（持久化）。
- **自适应检查频率**：余额低于 `fastThreshold`(1500) 时每 3 分钟检查，否则每 10 分钟。
- **设置页「Qoder额度」**：管理映射、阈值、用量上限、自动提交开关；支持添加（先验证登录）/ 改密码 / 启用停用 / 删除。

## 安装 / Install

**直接从 GitHub 安装（推荐）/ Install straight from GitHub (recommended):**

```bash
dsh plugin --profile web add github:qingpingwan/dsh-qoder-quota-autoapply
```

把 `web` 换成你的 profile 名（如 `desktop` / `tui`）。或在 DSH Web GUI 的 **插件 / Plugins** 页以安装规格安装：

```
github:qingpingwan/dsh-qoder-quota-autoapply
```

更新到 GitHub 最新版 / Update to the latest GitHub commit:

```bash
dsh plugin --profile web update github:qingpingwan/dsh-qoder-quota-autoapply
```

也可克隆后以本地目录安装 / Or clone and install as a local directory:

```bash
git clone https://github.com/qingpingwan/dsh-qoder-quota-autoapply.git
dsh plugin --profile web add ./dsh-qoder-quota-autoapply
```

依赖 `dsh-connect-qoder`（提供 Qoder 账号库 PAT）。校园密码存于 DSH 凭据库，不进配置。安装后在设置页「Qoder额度」添加账户映射（仓库自带配置为空 `accounts: []`，不含任何个人账号）。

## 配置 / Config

| 字段 | 默认 | 说明 |
|---|---|---|
| `enabled` | true | 启用定时检查 |
| `autoSubmit` | true | 低于阈值自动提交 |
| `threshold` | 1000 | 触发阈值（剩余积分） |
| `maxTotalUsage` | 41000 | 总用量上限，超过不再申请 |
| `checkIntervalMinutes` | 10 | 常规检查间隔 |
| `fastCheckIntervalMinutes` | 3 | 低额度检查间隔 |
| `fastThreshold` | 1500 | 快速检查阈值 |
| `appId` | 575 | 事项 id |
| `reason` | 使用ai进行agent社会模拟从而开展调查研究 | 申请事由 |
| `qoderRegion` | cn | Qoder 区域 |
| `accounts` | [] | 映射数组 `{qoderAccountId, pkuUsername, enabled}` |

## 后台运行 / Background only

不向对话暴露任何工具。定时检查在后台自动执行；查看余额、立即检查、预检、立即申请、改密码等操作全部在设置页「Qoder额度」完成。

No model-facing tools. Checks run on a background timer; everything (balance view, check now, pre-check, apply now, password change) is done in the "Qoder额度" settings page.

## 限制 / Limitations

- 仅支持国内版 Qoder 与北大 wsyy 的 app_id 575 事项；学校改版后需更新表单字段。
- IAAA 若触发短信/OTP/图形验证码，自动登录会失败并提示手动处理。
- 未实现扫码登录（仅密码自动续期）。

## 许可 / License

MIT