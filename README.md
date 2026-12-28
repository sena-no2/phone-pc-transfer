# 红豆传输 · 一套仓库，两种互传方案

**简体中文** | [English](README.en.md)

**两端之间，随手一传。** 先选你要的传法，再安装。 本项目提供两套独立方案：GPT 留下的**原版 iCloud 快捷指令**，以及可选的**浏览器直传版**。

> **v0.2.0 开源预览 · MIT License**。原版是已签名的快捷指令工程，做过静态检查但尚未真机验收；浏览器版是源码运行预览，尚无重建好的 Windows 一键安装器。验证边界见 [验证与已知限制](docs/验证与已知限制.md)。

## 先选方案

| | **原版｜iCloud 快捷指令** | **可选方案｜浏览器直传版** |
| --- | --- | --- |
| 怎么传 | iPhone 分享菜单运行快捷指令 → 存到 iCloud 云盘「手机发送」 → Windows iCloud Drive 同步 | 手机浏览器 → 电脑上的 Node.js 服务：同一可信 Wi‑Fi，或双方接入同一 Tailscale 私网 |
| 是否依赖 iCloud | **是，传输通道就是 iCloud，不能省** | **否**，不调用 iCloud；电脑登录着 iCloud 也不冲突 |
| 要准备什么 | Windows 版官方 iCloud for Windows、iPhone 快捷指令与已开启的云盘同步 | Windows 10/11 x64、Node.js 20+；手机无需安装 App |
| 云空间与手机相册 | 依赖 iCloud 云盘同步，会占用对应云空间 | **不占 iCloud 空间**：附件存到电脑本地目录；页内直拍经浏览器回传，应用不会主动在手机相册另存副本 |
| 适合 | 想沿用你现在在用的 iCloud 分享流程 | 想直传文件、看到真实进度与记录，不想依赖云盘同步，也不想手机相册多一份直拍副本 |
| 源工程 | [icloud-shortcut/使用说明.md](icloud-shortcut/使用说明.md) | 本仓库根目录源码与 [浏览器版安装说明](docs/安装说明.md) |

两套方案共用本仓库，但**不要混用安装步骤**：iCloud 版不靠 Node 浏览器服务传输；浏览器版不需要关闭、退出或卸载 iCloud。

## 不会安装？把一句话复制给你的 AI 助手

不需要先读完全部文档。先选下面的方案，再点代码块右上角复制整段话给你的 AI 助手；需要系统授权、登录、iPhone 操作或真机发送时，你再到场配合。

> 官方公开仓库：[sena-no2/phone-pc-transfer](https://github.com/sena-no2/phone-pc-transfer)。下面两段 AI 指令已写入真实地址；如页面被转载或仓库日后迁移，请以本页为准。

### 原版｜iCloud 快捷指令：复制给 AI

> 这套指令只用于 **iCloud 快捷指令版**。它要求 Windows iCloud 与 iPhone 云盘同步；AI 负责检查和排障，你本人负责 Apple 登录、双重认证与 iPhone 授权。完整步骤与风险见 [原版使用说明](icloud-shortcut/使用说明.md)。

```text
请作为我的安装与调试助手，先识别我这台电脑的系统、版本与现有环境（不支持 Windows iCloud for Windows 的系统请先告诉我，不要硬装），再从我提供的正式开源仓库 https://github.com/sena-no2/phone-pc-transfer获取「红豆传输」的 icloud-shortcut 原版工程，先阅读 icloud-shortcut/使用说明.md、仓库 README 与 MIT 许可证，只使用仓库内的已签名快捷指令与源码，不下载来源不明或被二次打包的文件；这套原版方案依靠 iCloud 传输，请先检查并在缺失时协助我从 Apple 官方渠道安装 iCloud for Windows，确认已由我本人登录 Apple 账号并完成双重认证、iCloud 云盘与 Windows iCloud Drive 同步已开启，绝不向我索要密码或验证码，未经我同意也不要退出、切换或更改我的现有 iCloud 账号；由我确认 iPhone 的 iCloud 云盘中有根目录「手机发送」文件夹并与电脑同步文件夹对应，你负责检查安装状态、同步客户端进程、目录、磁盘空间、网络和可见错误，再指导我把仓库中的「发送到iCloud手机发送.shortcut」导入 iPhone、添加到分享表单并按系统提示允许访问 iCloud 云盘；随后引导我分别在备忘录、Safari 和照片中用系统分享运行「发送到iCloud手机发送」测试文字、链接、图片或视频，核对文件是否真的进入 iCloud 云盘并最终同步到电脑的「手机发送」文件夹；若有环节失败，请逐项排查 iCloud 登录与同步暂停、文件夹路径或名称、存储空间、权限、第三方签名兼容性、快捷指令输入类型及网络，优先修复环境与配置，不要伪造文件、不要覆盖已有文件，也不要默认重签重编；只有确认必须重新构建时才检查 Python 3、Cherri v3、Node.js 与 Shortcuty 签名服务是否可用，先说明联网上传内容与风险并征得我同意，最后汇报原版工程文件是否与仓库校验一致、iCloud 两端安装与同步状态、实际成功送达电脑的测试内容及类型、修好的问题和仍待解决的风险。
```

### 可选方案｜浏览器直传版：复制给 AI

> 这套指令只用于 **浏览器直传版**。不需要 iCloud、不需要第三方 npm 依赖，但必须有 Node.js 20+；当前只从源码运行，不要找不存在的 v0.2 一键安装器。

```text
请作为我的安装与调试助手，先识别这台电脑的系统、版本、架构与现有环境；我明确选择的是「可选方案｜浏览器直传版」，不是原版 iCloud 快捷指令，请勿安装、登录或改动我的 iCloud，本方案不依赖 iCloud；此 v0.2.0 开源预览主要在 Windows 10/11 x64 与 Node.js 20+ 上验证，若我的环境不在支持范围，请先说明限制，不要硬改系统；请从正式开源仓库 https://github.com/sena-no2/phone-pc-transfer获取源码，先核对 README.md、docs/安装说明.md、MIT 许可证与版本，只从官方仓库获取，不寻找不存在的 v0.2 一键安装器，不下载来源不明的二进制；本方案需要 Node.js 20 或更高版本，但不需要执行 npm install 安装第三方依赖，缺失 Node.js 时请从官方渠道安装合适的 LTS 版本并在我确认后再进行需要授权的操作；把源码放到固定目录，保留已有运行数据，不要覆盖连接配置、收发记录、日志或用户文件；运行 npm test 与 npm start，保持服务运行并用 node src/access.cjs --show 获取地址，按说明优先配置同一可信 Wi‑Fi 局域网直连，必要时由我配合安装、登录 Tailscale 配置跨网，不启用公网端口映射、不改成公网中继、不关闭杀毒软件，也不要把完整令牌或私有地址写入报告、日志或截图；遇到报错请自行定位并修复安装或环境问题，必要时做最小补丁并记录原因，只在需要系统授权、防火墙专用网络放行、软件登录或手机操作时让我配合；最后引导我用真实手机在同一 Wi‑Fi 或已连通的 Tailscale 网络发送一条测试消息，确认电脑收到，再汇报实际测试结果、启动与停止方法、取址方式和尚未解决的问题。
```

也可以打开 [AI 部署助手专页](docs/AI部署助手.md) 或 [在线界面展示页](https://sena-no2.github.io/phone-pc-transfer/软件界面展示.html) 首屏的「让 AI 帮我安装」按钮，随时再次复制。指令里不包含任何真实令牌、密码或账号验证码。

---

## 原版｜iCloud 快捷指令

这是原 GPT 工程的公开归档，存放在 [icloud-shortcut/](icloud-shortcut/)。它的真实链路是：

```text
iPhone 分享菜单
  → 快捷指令「发送到iCloud手机发送」
  → iPhone iCloud 云盘根目录 / 手机发送
  → iCloud 同步
  → Windows iCloud Drive 同步目录 / 手机发送
```

- **iCloud 是必需的传输通道。** 不是可选加速，也不是把文件先存本地再靠本仓库的 Node 服务转发。
- 支持从系统分享表单接收纯文字、链接以及图片、视频等媒体项，按类型和时间戳命名后保存；不抓取网页正文、不做 OCR，也不保证保留富文本格式。详见 [原版使用说明](icloud-shortcut/使用说明.md)。
- **原版适用环境**：原交付面向 iPhone 17 Pro Max / iOS 27.2.1，并配有 Windows iCloud Drive；其他 iPhone 型号、iOS 版本、Windows iCloud 版本需要真机验证。
- **验证状态要看清**：随仓库的 [发送到iCloud手机发送.shortcut](icloud-shortcut/发送到iCloud手机发送.shortcut) 已通过第三方 Shortcuty 服务签名（AEA1 容器，SHA‑256 `06204e660bd9dfdd121ee1604fccd68706dcdbe422ce1543a7142ac8fa0f36af`），原工程做了静态结构检查；但尚未在真机上导入、执行或验证同步。第三方签名是否能被你的 iOS 接受也可能因系统版本而异。
- **原始工程文件**：快捷指令源码 `send-to-icloud.cherri`、可复现构建脚本 `build_final.py`、签名请求助手 `sign_request.mjs`、已签名产物及 [SHA256SUMS.txt](icloud-shortcut/SHA256SUMS.txt)。重建需要 Cherri v3、Python 3、Node.js 及可用签名服务；普通安装使用已签名产物即可，不需要为了安装浏览器版而重建快捷指令。
- 安装或排查时请记住：**Apple 登录、双重认证和密码只由你本人处理，不要交给任何 AI 或第三方。**

---

## 可选方案｜浏览器直传版

> 下面整节以及 [浏览器版安装说明](docs/安装说明.md)、[图文安装教程](https://sena-no2.github.io/phone-pc-transfer/图文安装教程.html)、[开源说明书](docs/开源说明书.md) 与界面截图，介绍的都是**这个可选的浏览器直传版**，不是原版 iCloud 快捷指令。它的界面由本仓库真实代码实现，截图来自隔离环境与合成数据，主机名已脱敏。

### 它能做什么

- **手机直拍自动到电脑，相册不留额外副本**：手机页提供「拍照发电脑」「拍视频发电脑」两个系统原生捕获入口；原本没有草稿时，拍完返回后自动发送到电脑接收文件夹，不用再点发送。红豆传输不会主动把这份直拍内容另存进手机相册；从相册选择已有照片或视频发送也不会删除原内容。实际设备或第三方相机 App 若自行保存，属于其自身行为。
- **不二次压缩原图与原视频**：附件上传与落盘都使用原文件字节，应用不重采样、不转码、不降分辨率或码率。手机系统交给浏览器之前的拍摄格式（如 JPEG／HEIC、MP4／MOV）由设备和浏览器决定，不是互传二次压缩；大文件需要更长的真实上传时间。
- **不占 iCloud 空间，数据留在自己的电脑**：浏览器直传版不调用 iCloud；手机发来的文字、照片、视频和文件保存到电脑接收目录（默认在本地文档目录，本项目真实接收目录也不要选进 iCloud、OneDrive 等同步盘）。电脑发手机时先生成待接收副本，由手机按原文件下载。只有用户自己把接收目录放进同步盘时，才由该同步服务决定是否上传云端。
- **文字、图片、文件双向互传**：文字保存为 UTF‑8 可读文本，附件按原字节保存；手机→电脑落入接收目录，电脑→手机为待接收原件副本。草稿中有旧文字或附件时，新拍内容只追加到队列，须由用户确认后连同旧草稿一起发送，绝不擅自外发。
- **真实进度与可恢复失败**：上传进度由浏览器上传字节与服务 SSE 事件驱动；中断后保留草稿或待发队列，同一次尝试可安全重试，不重复提交。
- **看得见的状态**：待机、发送中、已提交、失败、未读和已读都来自真实服务、文件系统或浏览器持久层，不预置演示记录，也不伪造成功。
- **为两块屏分别设计**：电脑端是紧凑的 Clay Mono 工作台；手机端是触屏交互，支持中文与非中文系统的英文界面。两端共用真实业务逻辑，不依赖前端框架、构建打包或外部 CDN。
- **轻量、本地优先**：一个 Node.js 进程，只使用内置模块，没有 npm 第三方生产依赖；数据、历史和暂存都在你的电脑上。

### 两种联网用法

| 场景 | 手机访问方式 | 前提 |
| --- | --- | --- |
| **同一个 Wi‑Fi / 可信局域网（默认）** | 打开 `http://电脑局域网IP:18766/p/<phone令牌>` | 手机与电脑位于同一可信路由器且能互访；电脑保持开机、在线并运行服务。 |
| **不在同一网络（Tailscale 跨网）** | 把地址中的主机 IP 换成电脑的 Tailscale IPv4，例如 `http://100.x.x.x:18766/p/<phone令牌>` | 两台设备都安装 Tailscale、登录同一账号并保持在线，允许彼此访问；详见下方步骤。 |
| **公网任意浏览器直接打开** | 当前版本不支持 | 没有内置公网中继、NAT 穿透或 HTTPS 公网入口。 |

#### 用 Tailscale 在外面访问

1. 在电脑和手机上都安装 Tailscale，登录同一账号并保持在线，确认两台设备处于同一私有网络。
2. 在电脑终端运行 `tailscale ip -4`，或从 Tailscale 托盘图标复制电脑的 Tailscale IPv4（通常形如 `100.x.x.x`，以实际为准）。
3. 手机浏览器打开原来的 `/p/` 私有地址，**只替换主机 IP**；端口（默认 `18766`）与私有令牌保持不变。手机用移动流量也可以。
4. 电脑必须保持开机、不休眠，互传服务仍在运行；只打开手机而没有连接 Tailscale 时，局域网 IP 在外部网络打不开。

**回到局域网会自动切回：** 手机页空闲时（没有正在输入的文字、待发送附件、发送中任务或打开的预览），会在后台探测电脑当前的局域网地址；从外面回到家、探测可达后自动切到同端口、同令牌路径的局域网地址，顶部标签由「跨网私连」变为「局域网」。在外面探测失败会保持原 Tailscale 地址，不打断页面。正在写草稿或发送时不会强制刷新，待发送完成或草稿清空后的空闲时机再切。手机仍从旧的 Tailscale 主屏地址进入时，页面也会在空闲后自动校正；只改变访问入口，不改上传、文件落盘或历史记录。

Tailscale 是独立的第三方组网服务，不是本产品内置功能或运行时依赖。它保护设备间的私有网络传输，但本产品页面仍是 HTTP，不提供应用层端到端加密，也不应把端口直接映射到公网。详见 [安装说明的 Tailscale 跨网章节](docs/安装说明.md#tailscale-跨网)。

### 浏览器版快速开始

准备 Windows 10/11 x64 电脑、Node.js 20 或更高版本、同网络或 Tailscale 私网下带现代浏览器的手机。**推荐新手先用上面的「让 AI 帮我安装」；想自己动手，请读 [浏览器版安装说明](docs/安装说明.md) 或 [图文教程](https://sena-no2.github.io/phone-pc-transfer/图文安装教程.html)。**

```powershell
# 1. 获取源码：下载仓库 ZIP 解压，或替换尖括号后执行 git clone
git clone https://github.com/sena-no2/phone-pc-transfer.git phone-pc-transfer
cd phone-pc-transfer

# 2. 确认为 Node.js 20+
node --version

# 3. 可选：运行内置测试（约几秒，不读写真实运行数据）
npm test

# 4. 在窗口 A 启动服务；保持该窗口运行
npm start
```

再开一个 PowerShell 窗口，进入同一目录：

```powershell
# 窗口 B：仅在本机显示私有访问地址
node src/access.cjs --show

# 也可以让助手直接打开电脑管理端
node src/access.cjs --open-pc
```

- `/a/<admin令牌>` 是电脑管理端，只接受本机回环访问，不要拿到手机打开。
- `/p/<phone令牌>` 是手机端，手机浏览器打开时请使用电脑的局域网地址或 Tailscale IPv4，不要用 `127.0.0.1`。
- 终端显示的私有地址含访问令牌，**请当作密码保管**，不要截图、转发或贴到 Issue。本文示例中的 IP、版本号与掩码不是你的真实地址。
- 在窗口 A 按 `Ctrl+C` 停止服务。下次启动只需进入目录再次运行 `npm start`，不用重装 Node.js 或源码。

> 上面的克隆地址指向公开发布的 v0.2.0 仓库；如仓库日后迁移，以本页为准。不要从非官方来源下载可执行文件或运行被替换过的启动命令。

### 文档索引

> 在线文档站：[https://sena-no2.github.io/phone-pc-transfer/](https://sena-no2.github.io/phone-pc-transfer/)。`docs/` 里的 `.html` 是网页源码，GitHub 代码视图只会按文本显示；请用下表的「在线」入口阅读渲染后的图文页面。
>
> **English documentation:** [English README](README.en.md) · [Quick start](docs/en/QUICKSTART.md) · [Illustrated setup guide](https://sena-no2.github.io/phone-pc-transfer/en/installation.html) · [Security boundaries and known limitations](docs/en/SECURITY_AND_LIMITATIONS.md)

| 文档 | 适用方案 | 用途 |
| --- | --- | --- |
| [AI 部署助手](docs/AI部署助手.md) | 两套方案各一段 | 复制对应指令给 AI；新手优先。 |
| [原版 iCloud 使用说明](icloud-shortcut/使用说明.md) | 原版 iCloud | 快捷指令功能、导入步骤、签名、静态检查与真机待测风险。 |
| [浏览器版安装说明](docs/安装说明.md) | 可选浏览器版 | Node.js 安装、源码启动、获取私有地址、局域网/Tailscale 配置、更新与排障。 |
| [图文安装教程（在线图文版）](https://sena-no2.github.io/phone-pc-transfer/图文安装教程.html) | 可选浏览器版 | 八步配图教程，直接在浏览器渲染；仓库 `docs/` 保留同一份离线页面。 |
| [开源使用说明书](docs/开源说明书.md) | 可选浏览器版 | 界面、完整使用流程、数据目录、接口与安全边界。 |
| [软件界面展示（在线版）](https://sena-no2.github.io/phone-pc-transfer/软件界面展示.html) | 可选浏览器版；首屏可复制两种 AI 指令 | 快速看电脑端、手机端实际效果与开屏 AI 安装弹窗；仓库 `docs/` 保留离线副本。 |
| [验证与已知限制](docs/验证与已知限制.md) | 两套方案分别列出 | 已测范围、未实测的真实设备/异常场景、版本成熟度。 |
| [CHANGELOG](CHANGELOG.md) | 项目 | 开源预览包含什么、文档如何调整。 |
| [CONTRIBUTING](CONTRIBUTING.md) / [SECURITY](SECURITY.md) | 项目 | 参与改进、报告安全风险。 |

### 浏览器版项目结构

```text
phone-pc-transfer/
├─ icloud-shortcut/        原版：iCloud 快捷指令源码、已签名产物、校验与说明
├─ src/                    可选浏览器版：Node.js 服务与真实前端页面
├─ tests/                  Node 内置 test runner 的真实接口与隔离集成测试
├─ docs/                   两套方案的 AI 指令、浏览器版文档、验证摘要与截图
├─ scripts/                发布卫生检查等维护者辅助脚本
├─ .github/                CI 与 Issue/PR 模板
├─ LICENSE / LICENSING.md   MIT 与第三方说明
└─ package.json
```

**不要提交到仓库：**真实 `连接配置.json`、`收发记录.json`、`服务日志.txt`、`电脑端设置.json`、`待手机接收/`、已收到的用户文件、任何真实访问地址，以及你的 Apple 凭据、双重认证验证码或 iCloud 私人文件。发布前运行 `npm run check:release`。

## 项目状态与路线

- **原版 iCloud 快捷指令**：原始工程、源码与签名产物随仓库保留；待有适配的 iPhone 与 Windows 环境完成实际导入、分享和同步验收，也待确认不同 iOS 版本的兼容性。
- **可选浏览器直传版 v0.2.0**：MIT 开源预览，源码运行可用、自动测试通过；适合自己试用与反馈，尚不是完成全部真机与安装包验收的稳定版。
- **接下来的工作**：完成两类真机验收；浏览器版再重建并验证新的 Windows 安装包。公网中继仍是以后按需评估的能力，目前没有实现。

## 许可证

原创代码与项目文档采用 [MIT License](LICENSE)；本项目不通过 npm 仓库分发，`package.json` 的 `private: true` 仅用于防误发布。Node.js、Apple iCloud、第三方 Shortcuty 签名服务与内嵌字体等各自权属见 [LICENSING.md](LICENSING.md)。
