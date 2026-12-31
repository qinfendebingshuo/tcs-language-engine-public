# 可选的本机内核部署和验证

> **TCS 已迁至[光湖官方代码仓库](https://guanghu.chat/tcs/repo/)**
>
> 此处保留历史版本，已停止同步。请从光湖官网获取最新源码、协议和接入说明。
>
> [引擎官网](https://guanghu.chat/tcs/) · [源码下载与 Git 克隆](https://guanghu.chat/tcs/repo/) · [自适配指南](https://guanghu.chat/tcs/repo/SELF-ADAPT.md.html) · [机器协议](https://guanghu.chat/tcs/repo/raw/protocol.json) · [申请条件](https://guanghu.chat/tcs/repo/ADMISSION.md.html)

仅连接官方设施时，按[自适配说明](SELF-ADAPT.md)实现客户端即可。下文仅针对选择部署本机内核的接入方。

这是单机单用户的结构存储内核。安装 Node.js 24 后先运行 `node --version` 和 `node demo.mjs`。SQLite 的实验性提示可与 JSON 结果分开读取。每次部署保留获取的提交号，按平台选择 `shasum -a 256 -c SHA256SUMS` 或 `sha256sum -c SHA256SUMS` 核对文件。清单用于检查文件一致性，来源仍需独立核实。

## 持久保存

把代码目录和数据目录分开。在当前用户独享的空目录运行。以下是 POSIX shell 示例，其他环境按本机命令处理同一份 JSON。engine.mjs 从标准输入读取一个 JSON 对象，标准输出为一份本地结果，出错时以非零状态退出。

```sh
ENGINE="$PWD/engine.mjs"
umask 077
mkdir -m 700 ./my-local-project
cd ./my-local-project
echo '{"op":"info"}' | node "$ENGINE"
echo '{"op":"preview","base":0,"reason":"首篇日志","operations":[{"action":"create","id":"p1","form":"page","kind":"日志","text":"第一次试跑"}]}' | node "$ENGINE"
```

AI 核对预览只有 p1 新增，再用同一变更体将 op 改为 commit，增加 expect 字段并填入实际预览 hash。执行下列读回。需要完整自动化示例时查看 [demo.mjs](demo.mjs)。

```sh
echo '{"op":"get","id":"p1"}' | node "$ENGINE"
echo '{"op":"find","kind":"日志"}' | node "$ENGINE"
echo '{"op":"verify"}' | node "$ENGINE"
```

- 已有数据时先核对 info.revision，不能假定 base=0。查看旧版时在查询传 at。批量编辑采用 edit、move、remove，定义和管理关系采用 define、link、unlink。
- 数据保存于当前工作目录的 `.tcs-local/project.sqlite`，包含完整历史快照，未加密。不同用户和工作区使用独立受控目录，禁止把目录上传到公共仓库、开放为网络服务或导入真实密钥。
- 停止写入后备份整个数据目录。升级前在副本验证 info、verify 和关键页面，原件保持不动。故障时停止写入，先确定最后保存的修订再处理。
- 本地 JSON 使用 op，返回 local=true，不是世界服务回执。远端仅由所属域编译器核权。旧工具或版本不符时不能把本地成功当成远端成功。

## 独立程序接入

内核模块在 src/kb，提供页面、块、视图、关系、历史快照、独立工作区和回执可见性。Node 存储实现见 tools/sqlite.mjs。浏览器环境可参考 src/kb/indexeddb.mjs，自行复核当前宿主的持久性和来源隔离。不要把工作区管理句柄交给未核权页面或模型。远程接入先阅读 [AI.md](AI.md) 和 [ADMISSION.md](ADMISSION.md)。
