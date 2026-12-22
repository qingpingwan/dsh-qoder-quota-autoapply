# Qoder 额度自动申请（多账户版）

## 功能

- **多账户映射**：在设置页「Qoder额度」把每个 Qoder 账号（来自 dsh-connect-qoder 的账号库）
  与一个北大校园账号一一对应，可启用/停用、改密码、删除。
- **额度监控**：定时（默认每 30 分钟）读取每个映射对应 Qoder 账号的剩余积分，口径为
  **个人坐席 base + 加量包 addon + 组织资源包 org 的剩余合计**。
- **用量上限**：总使用量（base+addon+org 已用合计）超过 `maxTotalUsage`（默认 41000）后不再申请。
- **自动申请**：某映射余额低于阈值（默认 1000）且 autoSubmit 开启（默认开启）时，用对应校园账号
  经北大统一身份认证（IAAA，RSA 加密密码）登录 `wsyy.pku.edu.cn`，按「保存表单 → 发起流程」
  提交「Qoder额度申请」（app_id 575，每次 +2000 Credit，当月有效）。
- **自动续期**：每次提交前重新登录拿新会话（约 24h 有效），无需浏览器、无需扫码。
- **单次提交锁存**：余额低于阈值提交一次后即锁定，不再重复提交；直到余额回升到阈值以上（获得新额度）才解锁，允许下一轮申请。锁存持久化，重启不丢。
- **自适应检查频率**：任一启用映射余额低于 `fastThreshold`（默认 1500）时按 `fastCheckIntervalMinutes`（默认 3 分钟）检查；否则按 `checkIntervalMinutes`（默认 10 分钟）。

## 设置页「Qoder额度」

- 全局：自动提交开关、定时检查开关、阈值、检查间隔、提交冷却、申请事由。
- 账户映射表：Qoder 账号 ↔ 校园学工号、剩余积分、是否低于阈值、启用开关、上次提交时间，
  以及「预检 / 立即申请 / 改密码 / 删除」操作。
- 添加映射：选 Qoder 账号 + 填校园学工号 + 密码 → 先验证登录成功再保存。

## 后台运行

本插件不向对话暴露任何工具：定时检查在后台自动执行，所有操作（查看余额、立即检查、预检、立即申请、改密码）都在设置页「Qoder额度」完成。

## 配置项

`enabled`、`autoSubmit`（默认 true）、`threshold`（默认 1000）、`maxTotalUsage`（默认 41000）、`checkIntervalMinutes`（默认 10）、
`fastCheckIntervalMinutes`（默认 3）、`fastThreshold`（默认 1500）、`appId`（默认 575）、`reason`、`qoderRegion`（cn/global）、
`accounts`（映射数组：`qoderAccountId` / `pkuUsername` / `enabled`）。

密码存凭据记录 `qoder-quota-autoapply/pku-<学工号>`，不进配置文件。
Qoder PAT 直接读 `~/.dsh/.qoder-accounts.<region>.json`（dsh-connect-qoder 账号库）。

## 限制

- 仅支持国内版 Qoder 与北大 wsyy 的 app_id 575 事项；学校改版后需更新表单字段。
- IAAA 若触发短信/OTP/图形验证码，自动登录会失败并提示手动处理。
- 扫码登录未实现（按需求只做密码自动续期）。