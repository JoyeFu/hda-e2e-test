# HarmonyOS Developer Suite 端到端回归

**首次接手项目请先阅读 [环境配置与首次运行](docs/环境配置与首次运行.md)**。仓库不包含被测插件。先安装依赖和待测插件，准备 VS Code，再运行 `npm.cmd test -- -g "UI-01 "` 验证未登录首页。

本机使用 Windows x64、VS Code 1.150.0、Node 24、DevEco Studio 6.1.1.300。独立配置加载本机插件，不修改源码或添加标识。HOST 和 SCHEMA 用例额外加载 probe 观察扩展，检查宿主注册、配置或语言服务。常规 UI 用例通过真实工作台与嵌套 Webview 交互。

## 插件版本升级

执行 `npm.cmd run plugin:info` 查看被测版本、实际路径和对照基线。默认从当前用户的 .vscode/extensions 识别唯一安装。多版本并存、安装在其他位置或需要固定版本时，在同一 PowerShell 会话中指定插件根目录。

```powershell
# 示例路径，请换成实际的新版本安装目录
$env:EXT_PATH = 'D:\extensions\harmony-suite-0.3.0'
npm.cmd run plugin:info
npm.cmd test -- -g "UI-01 "
npm.cmd run contracts
```

跨版本回归保留旧基线，便于发现新增、移除和变更。升级基线前请阅读[版本切换与清单复核](docs/环境配置与首次运行.md#6-插件升级与基线切换)。

## 目录与版本管理

所有命令从仓库根目录执行。首次安装步骤见下节。

[代码架构设计](docs/代码架构设计.md) 介绍测试分组、工作台启动、宿主观测、离线消息模拟和报告生成，并以 UI-05 演示完整执行过程。

### 源码与文档

```text
harmonyos-developersuite-e2e/
├── artifacts/                本地运行产物，打开 index.html 查看
├── tests/                    按测试职责归类
│   ├── desktop/              工作台与未登录界面
│   │   ├── suite.spec.ts     助手侧栏与工具栏
│   │   ├── login.spec.ts     未登录访问
│   │   ├── commands.spec.ts  命令面板
│   │   ├── menus.spec.ts     右键菜单
│   │   ├── keyboard.spec.ts  键盘操作
│   │   └── appearance.spec.ts 主题与侧栏恢复
│   ├── host/                 宿主、开发环境与语言服务
│   │   ├── host.spec.ts      注册、配置、路由和语言服务
│   │   ├── environment.spec.ts  DevEco 配置
│   │   └── language.spec.ts  语言模式与代码片段
│   ├── authenticated/        账号、Agent、会话、聊天、日志、设置、模型和上下文
│   │   └── *.auth.ts         独立登录态测试，不进入常规测试组
│   ├── contracts/            安装包契约测试
│   │   └── contracts.cjs     插件清单与配置检查
│   ├── unit/                 测试工程自身的单元测试
│   │   └── extension.unit.cjs  插件版本发现与选择
│   └── support/              公共测试代码
│       ├── AuthFixture.ts    登录态复用、前置条件与录制范围
│       ├── fixture.ts        工作台启动、样本和环境清理
│       ├── SuitePage.ts      页面定位和常用操作
│       ├── caseInfo.ts       优先级、清单关联和报告说明
│       ├── record.ts         录屏
│       ├── wide.ts           助手区域布局
│       └── deepseek.ts       模型交互验证
├── data/                     生成用例目录的输入
│   ├── baseline.json         选择对照清单版本
│   ├── inventory-0.2.5.csv   插件功能清单基线
│   └── scenarios.psv         人工验收场景
├── docs/                     测试方案、编写规范和三份 CSV
├── scripts/                  工具脚本
│   ├── vscode.cjs            自动定位和检查 Code.exe
│   ├── extension.cjs         解析插件安装位置和基线
│   ├── inventory.cjs         提取插件清单
│   ├── catalog.cjs           生成用例目录与覆盖映射
│   ├── gallery.cjs           生成录像回归报告
│   └── viewer.html           回归报告模板
├── auth/                     本机凭据配置与登录流程
├── probe/                    VS Code 宿主观察扩展
├── audit/                    审计、协议检查、离线界面与批量录制
├── playwright.config.ts      常规与 LSP 测试配置
├── auth.config.ts            登录态测试配置
├── cleanup.ps1               清理测试样本的残留进程
├── package.json              npm 命令和依赖
├── package-lock.json         锁定依赖版本
└── tsconfig.json             TypeScript 检查配置
```

[测试方案](docs/测试方案.md) 说明验收范围。[自动化用例](docs/自动化用例.csv)、[业务验收用例](docs/业务验收用例.csv) 和 [覆盖映射](docs/覆盖映射.csv) 由 catalog 生成，随代码提交。

### 查看测试结果

**打开 [artifacts/index.html](artifacts/index.html)**，根据报告名称和更新时间选择要查看的内容。首次检出还没有报告时，运行 `npm.cmd run reports` 创建导航页。此命令也可在手动移动报告后刷新入口，不会执行测试。

| 想看什么 | 在导航页选择 |
| --- | --- |
| 最近一次桌面测试的通过、失败和断言 | 最近一次桌面测试 |
| 多套测试的汇总结果及功能覆盖 | 综合审计 |
| 桌面录像和步骤说明 | 桌面录像回放 |
| 批量录制的视频和分项结果 | 最近一批综合录像 |
| 查找单个视频、排查失败原因 | 全部录像、原始结果、运行日志 |

所有执行产物都在 artifacts/，各报告按自己的生成时间更新，可能来自不同批次。

```text
artifacts/
├── index.html     统一入口
├── reports/       Playwright、综合审计和桌面录像回放报告
├── recordings/    按批次保存的录像、原始帧和批次报告
├── results/       JSON 摘要、桌面附件、登录态结果和审计数据
└── logs/          手动保存的终端输出和审计阶段日志
```

本目录由 Git 忽略，可能包含本机路径、截图、配置和测试样本，分享前只选取需要的脱敏报告。.runtime/ 仅用于运行环境与持久化登录配置。普通测试默认向终端输出，手动保存日志时请指定目录。PowerShell 示例：

```powershell
New-Item -ItemType Directory -Force artifacts/logs | Out-Null
npm.cmd test -- -g "UI-05 " 2>&1 | Tee-Object -FilePath "artifacts/logs/ui-05-$(Get-Date -Format yyyyMMdd-HHmmss).log"
```

新增测试请参照 [新增用例规范](docs/新增用例规范.md)。修改测试或场景后运行 `npm.cmd run catalog`，检查 docs 下三份 CSV 的变化。提交前运行 `npm.cmd run check` 和 `npm.cmd run contracts`。运行环境、登录凭据、日志、录像和执行报告保留在本机。

## 测试进程自动清理

桌面和登录态用例关闭工作台后，夹具按本次样本的完整路径匹配 harmony-acp 进程，结束后复查。整轮结束时 Playwright 再检查本仓库测试输出中的样本和当前用户临时目录下的旧版 suite-e2e-XXXXXX/sample 样本，只清理父进程已退出的匹配项。

强制关闭终端可能导致收尾钩子没有执行，此时可在根目录运行 `npm.cmd run cleanup:agents` 补查。清理命令只结束匹配的进程，不删除 .runtime、登录态、样本、日志或报告。普通项目的 Agent 不在匹配范围内。

## 在 PowerShell 运行

首次运行先执行 `npm.cmd run vscode:info` 查看实际使用的 VS Code 路径和版本。已安装 VS Code 时通常无需配置。桌面、登录态、审计和批量录制都会在启动前检查。显式设置的 CODE_EXE 无效时会停止并提示修正，避免误测其他版本。

按[新机指南](docs/环境配置与首次运行.md)准备环境。CODE_EXE、EXT_PATH、DEVECO_HOME 可指定 VS Code、插件和 DevEco 根目录。录制依赖 PATH 中的 FFmpeg、微软雅黑字体及可交互桌面。

- npm.cmd run check 检查 TypeScript。
- npm.cmd run test:unit 验证进程清理、编辑器路径和插件版本选择逻辑，无需启动 VS Code。
- npm.cmd run contracts 执行 191 项包级检查，含 175 项清单基线、1 项数量和唯一性、15 项配置正反例。不会触发 Webview 消息或后端操作。
- npm.cmd test 跑 16 条真实工作台与宿主用例。npm.cmd test -- -g HOST-01 复现注册差异。
- npm.cmd run record 录制默认桌面套件。即使出现失败也请在命令结束后单独运行 npm.cmd run gallery，将最近一次完整 JSON 报告及录像生成 `artifacts/reports/回归报告.html`。默认运行会刷新 `artifacts/results/run-summary.json` 和 `artifacts/reports/playwright/`，请先备份所需证据。不要在普通无录制运行后覆盖已归档的录像报告。
- npm.cmd run catalog 读取 Playwright 用例和 data/scenarios.psv，生成自动化用例、业务验收用例和覆盖映射。按验收编号保留状态与证据。清单序号固定对应 data/inventory-0.2.5.csv 数据行，升级时先复核行序与映射。

## 一键回归并录屏

在工程根目录执行 **npm.cmd run record:all**。Windows 需可交互桌面、Edge、FFmpeg 和 Playwright 录制依赖。首次安装后若缺少 WebM 编码器，执行 npx.cmd playwright install ffmpeg。

- 默认运行类型检查、静态契约、协议扫描、登录桥接自检、非 LSP 桌面用例、登录后 UI、编辑器引用、DeepSeek 双模型回显以及离线 Webview 套件。默认包含两条真实模型请求，按服务商计费。使用 npm.cmd run record:all -- --no-live 跳过真实模型回显。
- 优先复用独立测试账号。登录态过期时正常全量运行会进入授权流程，需要时请在独立窗口完成验证码或授权。账号、授权、密钥表单等敏感阶段不录制。离线 Webview 使用虚拟数据，包含模拟登录和设置界面。静态任务只记录结果。
- 每批结果位于 artifacts/recordings/all-时间戳/，时间戳使用 UTC。打开该批的 index.html 搜索用例、筛选失败或缺录像项并播放。桌面视频为 MP4，离线视频为 WebM。迁移报告时保留 videos 子目录。原始工作台可能包含通知，分享前请审查。
- 用例失败仍会继续后续套件，失败或录像缺失时返回非零退出码。当前命令只运行已实现的自动化用例，不自动执行人工验收清单，不启动云端签名或发布。
- npm.cmd run record:all -- --smoke 仅抽查录制链路。选取 UI-01、登录态复用、文件引用、W05、W15、W33，包含已知失败样例，不调用真实模型。不要并行启动多个登录态测试。

## 当前验收范围

按用户要求排除语言服务。默认桌面套件、审计、静态检查和验收报告不包含 ArkTS 语言服务、JSON Schema、语法或片段检查。保留的语言专项脚本需另行显式触发。仍然使用 .ets 作为附件和选区样本，检查的是助手接收上下文。DevEco 作为构建工具的配置入口仍在业务范围。

- npm.cmd run audit 依次执行类型检查、静态检查、四向协议盘点、桌面、登录态、引用与离线界面检查，并汇总 artifacts/reports/audit/index.html。按结果返回非零状态。审计不发起模型请求、真实云测、签名或上架。先准备好测试用户的持久化登录和模型配置。
- npm.cmd run test:reuse 复用登录态检查向导、输入、模式列表、模型设置及表单取消。使用此前配置的两种 DeepSeek Flash 模型。
- npm.cmd run test:context 在真实工作台右键添加文件和选区，通过临时消息监听核对路径及界面可见结果，不向模型发送文件。
- npm.cmd run test:webview 在本机无头 Edge 中载入插件原始 main.js 和 index.css，拦截页面网络，模拟宿主与会话消息，运行 72 个离线用例。使用合成账号及虚拟模型配置，离线结果不能代表真实 API 可用。
- npm.cmd run audit:protocol 解析安装包四个方向的 TypeScript 消息联合体，按 type 或 cmd 去重。字段列表不展开嵌套类型，不将一个顶层帧算成一个完整业务功能。
- npm.cmd run audit:report 根据最近一轮审计的本地结果生成报告，需保留原始附件。node audit/validate.cjs 在 Edge 中检查表格数量、筛选及搜索。既往录像批次和data/ 下的原始清单保留作参考。
- 业务验收表包含原 52 组非语言服务流程的 114 条正反向步骤及 18 条新增检查，共 132 条。执行场景、关联用例和主流程验收状态分开记录。完整闭环需要工程、服务和设备三侧的证据，不能按 UI 回放通过数折算。

配置目录、扩展目录与样本目录按用例分离。仅样本配置关闭工作区信任提示。测试进程清理范围见上文。用户级 Agent 状态仍可能共享。录像仅包含工作台，系统原生窗口与音频不在录像中。artifacts/recordings 下含原始帧、日志和样本，请勿分享整个目录。真实账号请使用独立系统用户并关闭敏感阶段录制。

## 单账号登录后回归

登录态测试见 [tests/authenticated](tests/authenticated/)。每条用例串行启动独立工作台，复用同一份测试登录配置。未满足首次向导、模型配置等条件的用例会显示跳过原因。测试启动失败、登录失效或断言不符合预期时会报告失败。

| 命令 | 选择的用例 |
| --- | --- |
| `npm.cmd run auth:list` | 列出 8 个模块的 13 条用例，不启动桌面 |
| `npm.cmd run login` | SIGNED-LOGIN-01，必要时进入授权 |
| `npm.cmd run test:authenticated` | 先执行 login，再执行下面的 reuse 组 |
| `npm.cmd run test:reuse` | 账号菜单、向导、模式、输入、日志、模型列表与表单取消、新建会话、首次配置，共 9 条 |
| `npm.cmd run test:context` | SIGNED-CTX-01 整文件和 SIGNED-CTX-02 代码选区，分别检查消息和可见引用 |
| `npm.cmd run test:deepseek` | SIGNED-AI-01 依次发送两次真实请求，可能计费。保留为一条用例以验证新会话隔离 |

单独验证模型表单取消和选区引用时可执行：

```powershell
npm.cmd run test:reuse -- -g "SIGNED-MODEL-02"
npm.cmd run test:context -- -g "SIGNED-CTX-02"
```

需要单独录制时使用 `npm.cmd run record:reuse -- -g "SIGNED-SESSION-01"` 或 `npm.cmd run record:context`，结果写入 artifacts/recordings/auth-时间戳/。仅录制标记为允许的场景，在这些场景的操作断言失败时尝试保存失败截图。分享前检查画面中的通知和工程信息。

每次运行更新 artifacts/results/auth/ 下对应模式的 JSON 摘要，包含编号、状态、来源文件和跳过原因。单条筛选也会覆盖该模式的上一份摘要。普通登录态执行不截屏、不录制。批量录制只对允许录制的用例分别生成视频。账号和密钥相关页面保持关闭录制。

在本机终端进入工程目录，执行 npm.cmd run auth:configure，按提示输入有权使用的华为测试账号和密码。密码输入不回显。Windows PowerShell Export-Clixml 使用当前 Windows 用户和计算机保护密码，用户名在 XML 中可读。凭据位于 %LOCALAPPDATA%\HarmonySuiteE2E\login.xml，请勿分享。建议用独立的低权限测试账号。不要在聊天或命令行参数里提供密码。

执行 npm.cmd run test:authenticated。这个命令会复用 .runtime/auth/profile 中的插件登录态，未登录才尝试一次授权。更换测试账号前先在独立测试插件里退出旧账号，仅更改凭据不会切换现有会话。未配置凭据时可以直接手动登录。测试启动独立 Edge，验证插件授权地址、客户端、权限范围、回调及应用名称后尝试填写并点击“授权并登录”。该按钮涉及关联账号、头像昵称以及 AG Connect 应用开发调试权限。请只在同意授权时运行。验证码、二次确认、隐私协议或表单变化由用户在窗口中处理，最长等待 5 分钟。若插件状态未恢复，先检查浏览器及插件窗口。不会自动重复提交。

登录后界面组不发送模型请求，也不启动云测、签名或发布。登录套件独立运行，关闭截图、录像、重试和跟踪。默认 npm test 仍跑原来的独立未登录及宿主用例。系统默认浏览器不会被修改。请勿并发运行登录套件，避免同一回调端口和用户目录冲突。

- npm.cmd run auth:check 只报告插件登录状态。命令执行成功不代表账号已登录。
- npm.cmd run auth:preview 从未登录页打开真实授权页面，核对表单，不读密码、不提交。
- npm.cmd run auth:selftest 使用临时虚拟账号验证本地存取、离线表单和授权地址校验。
- npm.cmd run login 仅登录并验证账号菜单。
- 如需取消自动填写，请删除上述专用 login.xml 文件。删除文件不会撤销已授予的权限或清除插件登录态。

### 未配置模型时的验证

npm.cmd run test:reuse 使用持久化的独立测试配置。若未登录则直接失败，不填写凭据。已登录且出现「未配置模型」时，检查首次向导、去配置按钮、模型和添加入口，切换关联应用、基础配置，再返回模型页。此路径不执行会话工具栏或日志菜单检查。模型就绪后改走账号菜单与工具栏分支。test:authenticated 也会根据界面选择分支。两种命令均不会自动选择模型、填写模型密钥或发送提示词。

### DeepSeek Flash 真实回显

使用独立测试用户配置中已有的模型，运行 npm.cmd run test:deepseek。需要录制聊天区域时运行 npm.cmd run record:deepseek，原始工作台录像在 artifacts/recordings/deepseek.mp4。每轮会向 DeepSeek 发送两次简短的真实请求，可能产生费用。默认 npm test 不执行这些请求。登录、模型表单不录制。工作台录像可能显示其他通知，分享前请审阅。

配置前提为有效登录态、已启用的 DeepSeek 供应商 deepseek/deepseek-flash、名为 DeepSeek Flash E2E 的自定义 OpenAI 兼容模型（https://api.deepseek.com，deepseek-flash）。仅在插件设置中管理密钥，勿写入源码、报告或命令行。轮换时更新两处。没有设置模型时先通过插件模型设置配置。

用例在独立样本工程内使用手动审批，新建会话后确认模型选择和回复区的完整随机回显。第二次新建会话，验证上一轮回复已清空再切换自定义模型。结束时选择供应商 Flash 并恢复测试前审批模式。不判定其他模式的代码生成能力。2026-12-14 首次实测及重启复跑均通过。


