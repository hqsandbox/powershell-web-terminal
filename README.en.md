# PowerShell Web Terminal

[简体中文](README.md) · English

Open Windows PowerShell 5.1 from your phone's browser. The terminal runs on your Windows PC, and Tailscale Serve provides a private HTTPS address inside your tailnet. Switch languages from the upper-right corner of the page.

## Set up another computer

1. Install [Node.js 24 LTS](https://nodejs.org/) and [Tailscale](https://tailscale.com/docs/install/windows) on Windows 11. Windows includes Windows PowerShell 5.1. Join the same tailnet on your phone and PC. By default, the terminal grants access to the Tailscale account signed in on the PC.
2. Clone or download this repository into a permanent folder. Open a new PowerShell window after installing the prerequisites, go to that folder, and run the following as your usual Windows user.

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
   ```

3. If Tailscale prints an authorization link, open it to enable HTTPS for Serve and rerun setup. With Tailscale connected on your phone, open the HTTPS address shown at the end of setup. To test over cellular data, turn off Wi-Fi, send `hostname`, and check that the PC name appears.

The default local port is `7681` and the default HTTPS port is `443`. Choose other ports if either one is in use. If your phone uses a different Tailscale account, pass `-Login 'your Tailscale login'` to authorize that login instead. Use the phone's Tailscale login, which is independent of the Windows username.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -Port 7682 -HttpsPort 8443
```

## Daily use

- Type a command in the bottom input box and tap **Send**. The toolbar gives you Ctrl+C, Esc, Tab, arrow keys, and Enter. On a desktop, you can click the terminal and type directly.
- The page opens one PowerShell session on the PC. Only one page controls it at a time. The process keeps running while you switch networks or close the page, and recent output is replayed on reconnect. If you exit PowerShell, select **Connect** to start a new session.
- The **PowerShell Web Terminal** scheduled task starts the service when you sign in to Windows. Locking the PC leaves the service running. After a reboot, sign in to Windows to start the service again. A reboot also ends the old PowerShell session. Leave the PC awake and online when you go out.
- The service runs with your regular Windows user permissions and loads your existing Windows PowerShell profile, including Conda if configured there. If the profile causes a problem, rerun setup with `-NoProfile`. To use PowerShell 7, install it and rerun setup with `-PowerShell7`.
- The backend listens on `127.0.0.1` and checks the login supplied by Tailscale Serve. [Tailscale Serve identity checks](https://tailscale.com/docs/features/tailscale-serve)

## Troubleshooting and removal

Run `tailscale serve status` to check the route. If the phone cannot connect, check its Tailscale connection and account, then check the task in Windows Task Scheduler. The service logs are `.run\server.log` and `.run\server-error.log` in the repository. Opening `http://127.0.0.1:7681` directly should return `403`. Use the HTTPS address that Serve provides.

To remove the route and scheduled task, run the following in PowerShell. Substitute your chosen HTTPS port if you used a port other than `443`.

```powershell
tailscale serve --https=443 off
Stop-ScheduledTask -TaskName 'PowerShell Web Terminal'
Unregister-ScheduledTask -TaskName 'PowerShell Web Terminal' -Confirm:$false
```

Machine settings live in `config.local.json`. Git ignores local configuration, logs, and installed dependencies. Clone the repository and rerun setup on each new computer.

The mobile interaction is inspired by [claude-web-terminal](https://github.com/hqsandbox/claude-web-terminal). The terminal uses [xterm.js](https://github.com/xtermjs/xterm.js) and [node-pty](https://github.com/microsoft/node-pty).
