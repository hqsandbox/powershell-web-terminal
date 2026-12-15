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

- After turning the PC on and signing in to Windows, run `.\web-terminal.ps1` from your home folder in PowerShell. It starts the terminal and prints the address to open on your phone. If the scheduled task has already started the service, it just prints the address.
- Tap the input bar to open the multiline editor. You can write commands or send plain text to the active SSH session or other interactive program. **Paste only** sends the text; **Send** also presses Enter. Collapsing the editor keeps your draft. On a desktop, you can type directly in the terminal or use Shift+Enter for a new line in the editor.
- In tmux, **Detach tmux** sends the default prefix Ctrl+B followed by d and leaves the session running in the background.
- The page opens one PowerShell session on the PC. Only one page controls it at a time. The process keeps running while you switch networks or close the page, and recent output is replayed on reconnect. If you exit PowerShell, select **Connect** to start a new session.
- The **PowerShell Web Terminal** scheduled task starts the service when you sign in to Windows. Locking the PC leaves the service running. After a reboot, sign in to Windows to start the service again. A reboot also ends the old PowerShell session. Leave the PC awake and online when you go out.
- The service runs with your regular Windows user permissions and loads your existing Windows PowerShell profile, including Conda if configured there. If the profile causes a problem, rerun setup with `-NoProfile`. To use PowerShell 7, install it and rerun setup with `-PowerShell7`.
- The backend listens on `127.0.0.1` and checks the login supplied by Tailscale Serve. [Tailscale Serve identity checks](https://tailscale.com/docs/features/tailscale-serve)

## Command and text shortcuts

Copy `shortcuts.example.json` to `shortcuts.local.json`, edit it, and rerun setup. A `command` button fills the editor so you can review and send the command. A `text` button types a saved string into the current terminal prompt and leaves Enter for you to press. If using a shortcut at a password prompt, check the prompt first. Other interactive programs may echo the text.

Git ignores `shortcuts.local.json`. To migrate your shortcuts, copy that file privately. The page receives the label for a text shortcut, and the backend types the saved value into the terminal.

## Troubleshooting and removal

Run `tailscale serve status` to check the route. If the phone cannot connect, check its Tailscale connection and account, then check the task in Windows Task Scheduler. The service logs are `.run\server.log` and `.run\server-error.log` in the repository. Opening `http://127.0.0.1:7681` directly should return `403`. Use the HTTPS address that Serve provides.

To remove the route and scheduled task, run the following in PowerShell. Substitute your chosen HTTPS port if you used a port other than `443`.

```powershell
tailscale serve --https=443 off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\stop.ps1
Unregister-ScheduledTask -TaskName 'PowerShell Web Terminal' -Confirm:$false
```

Machine settings live in `config.local.json`. Git ignores local configuration, logs, and installed dependencies. Clone the repository and rerun setup on each new computer.

The mobile interaction is inspired by [claude-web-terminal](https://github.com/hqsandbox/claude-web-terminal). The terminal uses [xterm.js](https://github.com/xtermjs/xterm.js) and [node-pty](https://github.com/microsoft/node-pty).
