# TCS 接入方自适配指南

> **TCS 已迁至[光湖官方代码仓库](https://guanghu.chat/tcs/repo/)**
>
> 此处保留历史版本，已停止同步。请从光湖官网获取最新源码、协议和接入说明。
>
> [引擎官网](https://guanghu.chat/tcs/) · [源码下载与 Git 克隆](https://guanghu.chat/tcs/repo/) · [自适配指南](https://guanghu.chat/tcs/repo/SELF-ADAPT.md.html) · [机器协议](https://guanghu.chat/tcs/repo/raw/protocol.json) · [申请条件](https://guanghu.chat/tcs/repo/ADMISSION.md.html)

**先选任务，再适配自己的环境。** 官方提供公共设施、版本、身份登记、接口约定与验收依据。接入方 AI 负责检查宿主、编写适配代码、配置依赖、验证和升级。人决定资料归属、接入范围和授权。无需等待官方为某款软件制作插件。

## 1　取代码和正式字段

在[光湖官方仓库](https://guanghu.chat/tcs/repo/)下载源码 ZIP，或使用该页的 Git 克隆命令。记录提交号，按 SHA256SUMS 检查文件。读取 [world.json](world.json) 和 [protocol.json](protocol.json)。以 integration.architecture 核对世界、域、引擎、版本和架构摘要。编号精确匹配，不按域序号拼接。

| 目标 | 自检名称 | protocol.json 中的定义 | 需要核实 |
| --- | --- | --- | --- |
| 只读样例 | kb | tools | kb.read，样例库与个人项目隔离 |
| 浏览世界协作区 | world | integration.profiles.world | 当前项目连接的 world_browse，浏览不进私人项目 |
| 维护独立项目 | project | project.tools | 已登记的工作区、项目读写授权、修订和预览 |
| 新建办公室协作文档 | live | integration.profiles.live | 另行勾选共同编辑，跨工作区逐页授权 |

只有离线需求时，参阅[可选本机内核](DEPLOY.md)。无需部署官方服务。官方登记和世界规则由官方维护，个人笔记不回写公共设施。当前在线协作只支持同一所有者名下获准工作区中的新建文档。

## 2　适配和配置

接入方读取本机实际版本、可用接口、授权回调与存储能力。支持原生 MCP 的宿主可以直接配置。其他宿主由接入方实现传输与字段转换。远程请求统一走登记服务的 /mcp，遵循 transport 和 auth 的版本协商、OAuth、PKCE 和回调约束。服务地址从已核验登记取得。没有远程资格时用合成输入做离线测试。不要自行建立第二个服务入口。

工具名只映射到一个实际句柄，逐项保留 inputSchema 的字段类型、必填项、范围和附加字段限制。工具列表以实际授权发现结果为准。未发现的操作保持关闭。不得通过扩大授权、访问数据库或借用其他工作区凭据补齐能力。

## 3　自行验收

任意语言均可解析协议。仓库附带 Node.js 24 离线对照程序，四种自检名称任选其一。以下命令展示格式，合成样例不代表真实宿主已通过。

```sh
node check.mjs world --example > example.json
node check.mjs world < example.json
```

将 example.json 替换为宿主实测报告。architecture 取自核验过的正式登记，protocol 为项目协议版本，profile 为任务名。tools 数组逐项提供实际发现的 name、inputSchema 和本地唯一句柄别名 handle。只交字段说明和别名，不填凭据、会话或业务正文。compatible 只表示所选能力组的结构一致，失败时按 errors 修正本机映射。未实现整组时仅声明已验证子集。

授权后再用临时数据验收。世界浏览验证首页、检索和无权限拒绝。项目写入验证预览、提交、查证、读回和版本冲突。共同编辑验证未分享不可读、两端合并、撤权即停。结果记录宿主版本、提交号、能力范围、存储位置和未验项。详细动作见 [AI 手册](AI.md)。

## 4　按资格申请与升级

正式接入按[准入说明](ADMISSION.md)办理。当前为邀请制，正式登记和授权独立核验。未受邀可下载和自测，不发送真实申请或提交凭据。普通浏览不自动注册。

官方发布新版后，接入方比较提交和协议差异，按影响重跑同一组验收。新增权限由授权人决定。失配时停止受影响的操作，保留本地资料，不回退旧编号。当前发布增加世界浏览与共同编辑字段说明和离线对照程序，原项目协议主版本保持不变。
