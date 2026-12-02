# 部署说明（本机实操补充）

> 这是官方 `README.md` 之外的**本机部署补充**，重点记录换电脑最容易踩的坑。

## 一、环境准备

| 依赖 | 版本 | 用途 |
|---|---|---|
| Python | 3.10+ | 控制台 + 注册机（用项目内 `.venv`） |
| Node.js | ≥ 22 | 网关 |
| Chromium | 自动下载 | 注册（可选） |

```powershell
# 1) Python 依赖
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m patchright install chromium

# 2) 网关依赖（Node）
cd vendor\quick-gateway
npm install
cd ..\..
```

## 二、配置

```powershell
copy config.example.json config.json
```

填好 `config.json` 后即可启动。以下文件**已在 `.gitignore` 排除，不会被提交**：
`config.json`、`data/*`（密钥/会话/账本）、`cf_token`、`_pat.txt`、`logs/`、`.venv/`、`node_modules/`。

## 三、一键启停

| 文件 | 作用 |
|---|---|
| `start-all.bat` | 启动 网关(3426) + 控制台(8787)，后台**隐藏运行**，窗口自动关 |
| `stop-all.bat` | 按端口精准关停，窗口自动关 |

启动后浏览器打开：http://127.0.0.1:8787

## 四、⚠️ 换电脑必看：node 路径要改

`start-all.bat` 顶部**写死**了 node.exe 的完整路径：

```bat
set "NODE=D:\Program Files\Loomy\resources\node-runtime\node.exe"
```

- 这是**本机**（Loomy 自带运行时）的路径。**换到别的电脑，必须改成那台机器的 node.exe 完整路径**，否则网关起不来。
- 查路径：命令行执行 `where node.exe`，把**第一行**填进 `NODE`。
- **为什么写死全路径**：`Start-Process -FilePath 'node'`（不带路径和扩展名）在部分环境会报 *"系统找不到指定的文件"*；用**完整路径最稳**（这也是当初踩的坑）。
- 那台电脑若没装 Node → 去 https://nodejs.org 装 LTS，再用 `where node.exe` 取路径。

> 控制台侧用的是项目内 `.venv\Scripts\python.exe`（脚本已按相对路径处理），换机只要重新建一次 `.venv` 即可。

### 编辑 bat 的注意

两个 `.bat` 是 **GBK(cp936) 编码 + CRLF 行尾**。用编辑器改时**不要存成 UTF-8**，否则 cmd 会解析错位（报一堆半截命令）。用记事本/Notepad++ 保存为 ANSI 或 GBK。

## 五、代理（可选）

`start-all.bat` 给控制台设了出站代理（用于访问被污染的 `*.workers.dev`）：

```bat
set "HTTP_PROXY=http://127.0.0.1:10808"
set "HTTPS_PROXY=http://127.0.0.1:10808"
set "NO_PROXY=127.0.0.1,localhost,::1"
```

- 端口按你自己的代理改；**`NO_PROXY` 必须保留**，否则面板调本机网关会被一起代理掉。
- 不需要代理就把这三行删掉。

## 六、日志与排查

- 网关：`logs\gateway.out.log` / `logs\gateway.err.log`
- 控制台：`logs\panel.out.log` / `logs\panel.err.log`
- 调用账本（含每次调用的状态/耗时/错误）：`GET http://127.0.0.1:3426/calls`

## 七、本地已做的补丁（从上游更新代码后注意）

| 文件 | 改动 |
|---|---|
| `vendor/quick-gateway/lib/translate.mjs` | `renderDelta()` 里 `userCap` → `USER_TURN_CAP`，修掉 `ReferenceError: userCap is not defined`（会导致 502 + 账号误冷却） |
| `vendor/quick-gateway/bin/serve-oauth.mjs` | 失败时把错误正文记进调用账本，便于定位 |

> 这两处是直接改的 vendored 代码。**重新拉取/覆盖上游代码后会被还原**，需要重新应用。
