# PowerShell 网页终端

简体中文 · [English](README.md)

用手机浏览器连接电脑上的 Windows PowerShell 5.1。终端在 Windows 本机运行，Tailscale Serve 提供仅限 tailnet 的 HTTPS 入口。网页右上角可以切换中英文。

## 给配置 Agent 的清单

替用户配置 Windows 网页终端时，请按这份清单执行。

1. **先主动询问快捷项。** 问用户希望添加哪些快捷命令和常用文字，按钮是否需要自定义名称，以及哪一类可以留空。敏感文字可以让用户在本机填写。实际内容保存在 Git 忽略的 `shortcuts.local.json`，仓库里的示例使用通用占位内容。
2. **配置并测试一键启动。** 为实际使用终端的 Windows 用户运行 `setup.ps1`。在该用户主目录的 PowerShell 中运行 `.\web-terminal.ps1`，确认它能启动服务并显示手机访问地址。服务已运行时再执行一次，确认它能直接显示地址。
3. **配置自动启动。** 将 Windows 的 Tailscale 服务设为**自动启动**，开启 **Run Unattended**，再用后台模式 `tailscale serve --bg` 把私有 HTTPS 入口转发到 `127.0.0.1` 上的本机后端。检查 **PowerShell Web Terminal** 计划任务会在该用户登录 Windows 时以普通用户权限启动后端。Tailscale 和 Serve 随开机启动，PowerShell 后端在用户登录后启动。
4. **验证并交付。** 用 `tailscale serve status` 确认入口仅限 tailnet，再用同一个 tailnet 里的手机检查网页和快捷按钮。把实际 HTTPS 地址和启动命令交给用户，并说明是否验证过重启后的启动和手机访问。

## 在另一台电脑上安装

1. 准备 Windows 11、[Node.js 24 LTS](https://nodejs.org/) 和 [Tailscale](https://tailscale.com/docs/install/windows)。Windows 自带 PowerShell 5.1。电脑和手机需要加入同一个 tailnet。默认使用电脑登录 Tailscale 的账号授权访问。
2. 克隆或下载这个仓库，放到固定位置。在安装软件后重新打开 PowerShell，进入仓库目录运行下列命令。请用平时登录 Windows 的账户运行。

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
   ```

3. 如果 Tailscale 输出了授权链接，打开链接启用 Serve 所需的 HTTPS 后，再运行安装命令。手机保持 Tailscale 已连接，在浏览器打开脚本最后显示的 HTTPS 地址。关掉 Wi-Fi、用手机流量试一次，输入 `hostname` 后点「发送」。

默认本地端口为 `7681`，HTTPS 入口为 `443`。已有服务占用端口时，可以指定其他端口。手机用另一个 Tailscale 账号时，可以加 `-Login '你的 Tailscale 登录名'` 指定唯一允许的账号。这是手机的 Tailscale 登录名，与 Windows 用户名无关。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -Port 7682 -HttpsPort 8443
```

## 日常使用

- 电脑开机并登录 Windows 后，在用户主目录的 PowerShell 里运行 `.\web-terminal.ps1` 即可启动网页终端并查看手机访问地址。如果计划任务已经启动服务，这条命令会直接显示地址。
- 点底部输入条展开多行编辑框，可以写命令，也可以向当前的 SSH 或其他交互程序发送普通文本。「仅粘贴」把文本贴进当前会话，「发送」还会按 Enter。收起编辑框时会保留草稿。电脑上可以直接点终端输入，也可以在编辑框用 Shift+Enter 换行。
- 在 tmux 里点「脱离 tmux」会发送默认前缀 Ctrl+B，再发送 d，会话继续在后台运行。
- 「滚轮 ↑ / ↓」可以滚动终端历史。应用开启鼠标模式时，按钮会在你上次点过的终端位置发送鼠标滚轮事件。tmux 可用 `tmux set -g mouse on` 开启鼠标支持。
- 网页为这台电脑开一个 PowerShell 会话。同一时刻一个网页控制会话。手机切网络或关网页后，PowerShell 进程继续运行；重连时显示近期输出。退出 PowerShell 后，可以点「连接」开启新会话。
- Windows 登录时，「PowerShell Web Terminal」计划任务会启动网页服务。锁屏后可继续使用。电脑重启后要先登录 Windows，之前的 PowerShell 进程也需要重新启动。出门前保持电脑开机、连接网络且不进入睡眠。
- 服务使用当前 Windows 用户的常规权限运行，PowerShell 会加载该账户已有的配置文件，包括其中的 Conda 初始化。配置文件有问题时，可以加 `-NoProfile` 重新安装。需要 PowerShell 7 时，可先安装它，再用 `-PowerShell7` 重新运行配置脚本。
- 后端只监听 `127.0.0.1`，并校验 Tailscale Serve 提供的登录名。 [Tailscale Serve 身份校验](https://tailscale.com/docs/features/tailscale-serve)

## 快捷命令和快捷文字

把 `shortcuts.example.json` 复制为 `shortcuts.local.json`，编辑后重新运行安装脚本。`command` 按钮会把命令填入编辑框，你可以修改再发送。`text` 按钮会把文字直接输入当前终端，按 Enter 前保持在当前提示处。用在密码提示时，先确认终端正在等待输入；普通终端程序可能回显所输文字。

`shortcuts.local.json` 由 Git 忽略，换电脑时可以私下复制这份文件。网页只接收快捷文字的标签，内容由本机服务写入终端。

## 排查和移除

用 `tailscale serve status` 检查转发状态。连接失败时，先在手机确认 Tailscale 和账号，再在 Windows 任务计划程序确认任务是否运行。服务日志在仓库里的 `.run\server.log` 和 `.run\server-error.log`。直接访问本机 `http://127.0.0.1:7681` 收到 `403` 是正常的，请通过 Serve 的 HTTPS 地址访问。

要停用，在 PowerShell 执行下面的命令。若安装时指定了其他 HTTPS 端口，替换 `443` 即可。

```powershell
tailscale serve --https=443 off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\stop.ps1
Unregister-ScheduledTask -TaskName 'PowerShell Web Terminal' -Confirm:$false
```

每台电脑的配置保存在本地 `config.local.json`。Git 会忽略配置、运行日志和依赖目录。换电脑时克隆仓库并重新跑安装脚本即可。

移动端交互参考了 [claude-web-terminal](https://github.com/hqsandbox/claude-web-terminal)。终端使用 [xterm.js](https://github.com/xtermjs/xterm.js) 和 [node-pty](https://github.com/microsoft/node-pty)。
