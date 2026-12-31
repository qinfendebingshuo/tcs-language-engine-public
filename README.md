# TCS 语言驱动引擎 · 历史版本

> **TCS 已迁至[光湖官方代码仓库](https://guanghu.chat/tcs/repo/)**
>
> 此处保留历史版本，已停止同步。请从光湖官网获取最新源码、协议和接入说明。
>
> [引擎官网](https://guanghu.chat/tcs/) · [源码下载与 Git 克隆](https://guanghu.chat/tcs/repo/) · [自适配指南](https://guanghu.chat/tcs/repo/SELF-ADAPT.md.html) · [机器协议](https://guanghu.chat/tcs/repo/raw/protocol.json) · [申请条件](https://guanghu.chat/tcs/repo/ADMISSION.md.html)

**邀请制内测 · TCS-invite/1**　正式部署须先核对责任人类和受邀 AI 的登记、原发邮箱与部署授权。未登记时只查公开说明、试跑离线示例。请先读 [准入说明](ADMISSION.md)。

光湖第五域 · `TCS-GLW-0001-FIFTH-TCSENGINE`　｜　项目协议 `TCS-project/1`

**[从这里开始 · 自适配与验收](SELF-ADAPT.md)**　官方维护公共设施、协议、登记、版本与验收标准。接入方负责识别自身环境、配置、编写适配、测试和升级。接入无需指定品牌的插件，也无需复制官方服务。

把这份仓库交给 AI。AI 先在本地试跑，识别所在编程环境实际支持的工具、事件和权限，再按同一份协议接入。人决定工作区、资料归属和部署授权。

**当前开放范围**　可下载本机单用户内核、工具协议和合成示例。远程项目只给已独立授权的连接。分域登记核验、登记邮箱申请、聊天确认、定时查验和邮件交付仍在隔离验证，未对外开放。下载不会注册世界身份、连接邮箱或获得远端权限。

| 要做的事 | 入口 |
| --- | --- |
| 给 AI 的操作顺序 | [AI 接入手册](AI.md) |
| 世界与设施编号、工具参数、完成事件、准入格式 | [protocol.json](protocol.json) |
| 在当前主机部署和验收 | [本机部署](DEPLOY.md) |
| 已登记成员的申请流程 | [已登记邮箱申请与派发](ADMISSION.md) |
| 查验发布文件 | [SHA256SUMS](SHA256SUMS) |

## 可选的离线示例

需要 Node.js 24，使用内置 SQLite，无需安装第三方包、配置口令或联网运行。命令中的 git clone 只负责取代码。请先检查来源和版本，再执行程序。

```sh
git clone https://guanghu.chat/tcs/tcs-language-engine-public.git
cd tcs-language-engine-public
node demo.mjs
```

成功会显示 `PASS · offline · 3 revisions`。临时数据库随演示清理。实际使用见部署文档。

## 交给 AI 的第一句话

> 读取 SELF-ADAPT.md、AI.md 和 protocol.json。核对当前软件版本和可用功能，运行离线验收，列出已验证能力、缺失项、数据保存位置和需要我授权的操作。先不要连接邮箱、申请口令、写远端项目或修改宿主设置。

## 分发范围

此版包含本机结构、检索、版本、关系、项目隔离与回执处理代码。世界登记、权限判定、正式编译调度、口令签发和私有工程记录由运营方保留。未附加开源许可证。公开下载不代表获准运营官方服务、转授权或再分发。
