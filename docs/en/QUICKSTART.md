# Hongdou Transfer · English quick start

**English** | [简体中文 README](../../README.md) | [Illustrated setup guide](https://sena-no2.github.io/phone-pc-transfer/en/installation.html) | [Security and limitations](SECURITY_AND_LIMITATIONS.md)

This guide is for the **optional browser direct-transfer app (v0.2.1 patch release of the source preview)**. It does not use iCloud and does not cover the original iCloud Shortcut.

> No Windows one-click installer exists for v0.2.1 yet. You run the real service from source with Node.js 20+. There is nothing to install with `npm install`, and no product account to register.

**Why this route:** it does not call iCloud, so received files stay in a local folder on your PC instead of using iCloud storage. The phone page offers separate **Take a photo** and **Record a video** entries; with an empty draft, the capture is sent to the PC automatically when the system camera returns. The app does not itself add that capture to your phone's gallery or recompress photos and videos: files are transferred as original bytes, without resampling or transcoding. Device or camera-app settings may still save their own gallery copy or choose the capture format before handing the file to the browser.

## What you need

| Item | Requirement |
| --- | --- |
| PC | Windows 10/11 x64 that can run Node.js 20 or newer |
| Phone | iPhone or Android with a current system browser; no app install |
| Network | Phone and PC on the same trusted Wi-Fi/LAN, **or** both on the same Tailscale private network |

Only use this app on a trusted network. Do not expose port `18766` to the public internet. For the full threat model, read [Security boundaries and known limitations](SECURITY_AND_LIMITATIONS.md).

## 1. Install Node.js 20+

1. Open the official download page: <https://nodejs.org/en/download>.
2. Download the **LTS Windows Installer (.msi), x64**.
3. Run the installer, accept the license, keep the default options and make sure adding Node.js to `PATH` stays enabled, then finish.
4. If the installer asks to restart, save your work and restart before continuing. Open a new PowerShell window after installation.

This project bundles no installers. Do not use an unofficial repackaged Node.js build.

## 2. Check the tools

Open a new PowerShell window (right-click Start → Terminal or Windows PowerShell):

```powershell
node --version
npm --version
```

`node --version` must print `v20.x.x` or higher. `npm --version` only needs to print a version; npm is installed together with Node.js.

If PowerShell says it cannot recognize `node`, close every terminal, open a new one, and try again. If it still fails, rerun the official installer with the PATH option enabled.

## 3. Get the source

Choose one method and keep the files in a fixed folder such as `D:\phone-pc-transfer`.

**A. Download ZIP (no Git required)**

1. Open <https://github.com/sena-no2/phone-pc-transfer>.
2. Choose **Code → Download ZIP**.
3. Right-click the archive → Extract All to a fixed folder. Do not run commands from inside the ZIP preview window.

**B. Clone with Git**

```powershell
git clone https://github.com/sena-no2/phone-pc-transfer.git D:\phone-pc-transfer
```

If your path contains spaces, keep the double quotes when changing directory. Enter the folder that directly contains `package.json` and `src`, not an extra nested folder:

```powershell
cd "D:\phone-pc-transfer"
dir
```

You should see `package.json`, `src`, `docs`, and `tests`.

## 4. Optional self-test, then start the service

Still in the same PowerShell window:

```powershell
# Optional environment check; uses temporary folders and random ports
npm test

# Start the local service. Keep this window open.
npm start
```

The optional self-test should report tests 7, pass 7, fail 0 for v0.2.1 (measured locally on this patch). The service is ready when you see `红豆传输已启动` and a note that access addresses are redacted. **Rendered addresses are intentionally not printed here or written to logs**, so a missing URL in the output is normal, not an error.

Keep this first terminal running. It is now the service. To stop it later, press `Ctrl+C` there.

## 5. Get the private addresses

Open a **second** PowerShell window, enter the same source folder, and run:

```powershell
cd "D:\phone-pc-transfer"
node src/access.cjs --show
```

The helper prints private addresses on this PC. They contain long random tokens. Output looks like this, with tokens replaced by dots:

```text
PC workbench (this PC only):  http://127.0.0.1:18766/a/••••••••••••••••
Phone (trusted LAN):          http://192.168.1.20:18766/p/••••••••••••••••
```

Those dots and example IP are placeholders, not usable credentials. Your actual output contains real tokens and perhaps several network interfaces. Treat the addresses like passwords: do not paste them into screenshots, chats, issues, or public logs.

- **PC workbench:** `/a/<admin-token>` accepts connections from your PC only. `127.0.0.1` on the phone would refer to the phone itself and cannot open this page.
- **Phone page:** `/p/<phone-token>` is the address to open on the phone. Use the PC’s actual LAN IP when both devices share a trusted Wi-Fi/LAN.

## 6. Open the desktop workbench

In the second terminal:

```powershell
node src/access.cjs --open-pc
```

The helper opens the private PC workbench in your default browser without printing the token. If the browser does not open automatically, copy the complete **PC workbench** address from `--show` into the PC browser. Use it only on that PC. The initial inbox is empty; screenshots in the documentation use synthetic records.

## 7. Connect the phone

1. Put both devices on the same trusted Wi-Fi/LAN. If the PC uses Ethernet, the phone may connect to the same router’s Wi-Fi. For remote use, see Tailscale below.
2. In the phone browser, open the complete **Phone** `/p/` address from the second terminal, including the whole token. Do not use `/a/`.
3. The Chinese interface appears on Chinese system locales. Non-Chinese phone locales receive English automatically, with no language pack. You can also append `?lang=en` to the private phone URL to request English or `?lang=zh` to request Chinese. Message contents and filenames are never translated.

No app install and no QR code are needed. The first time Node.js listens, Windows Firewall may ask for permission: allow it on **private networks only**, not public networks.

### Optional: access from another network with Tailscale

Tailscale is an independent third-party service, not bundled with this project.

1. Install Tailscale on both the PC and phone, sign in to the same tailnet, and keep both online.
2. On the PC run `tailscale ip -4`, or copy its Tailscale IPv4 from the tray icon. It usually looks like `100.x.x.x`.
3. In the phone’s `/p/` address, replace **only the host** LAN IP with that Tailscale IPv4. Keep the port (`18766` by default) and the private token unchanged. Mobile data on the phone is fine.
4. Keep the PC awake and the service running while transferring. This route stays inside your Tailscale private network and does not create a public endpoint.

**Automatic LAN return:** A phone page opened via Tailscale probes the PC’s LAN address in the background while idle. Once the phone is back on the same Wi-Fi and the LAN is reachable, it automatically switches to the same port and token path on the LAN origin and the status label becomes the local network. If the probe fails while away, the Tailscale address stays in use. The page is not reloaded while you are typing, while attachments are pending, during an upload, or while a preview is open; it switches after the draft is cleared or sending finishes. Only the access route changes. If a browser restricts LAN candidates, keep using the Tailscale address or enter the LAN address manually.

## 8. Verify with a real transfer

On the phone, enter a short text such as `Installation OK` and tap Send. A successful setup shows:

- a real circular progress indicator, then a green check mark and success confirmation on the phone;
- a new received text record in the PC workbench without reinstalling anything;
- a matching readable UTF-8 text file in the PC’s receive folder for items sent phone → PC.

Try a small photo or file next. PC → phone items appear in the phone’s pending list to download; phone → PC items are saved into the PC receive folder shown by the helper.

### Saving a received video on an iPhone

Sending a video from the PC to the phone does **not** put it in Photos automatically. The supported real-file route uses Safari’s native download:

1. Open the private address in a **normal Safari tab**, open the received video, and tap **Download video to Files** at the bottom of the preview.
2. The app fetches the complete original and hands it to Safari as a same-origin Blob download. When it finishes, open **Files → Downloads** to find the real original video. It does not appear in Photos through this route.
3. **To keep it in Photos:** open the video in Files → tap Share → **Save Video**. This is a manual iOS step; the app does not write to the photo library.
4. Photos and other files use the same real-file download buttons, labelled Download photo to Files and Download file to Files. **A standalone home-screen icon has no Safari download interface:** it only shows How to download video / How to download and explains the Safari steps. It does not fetch the whole file or open a preview. To recreate the icon, open Hongdou Transfer in Safari → Share → Add to Home Screen, and turn off **Open as Web App**. If the new icon still opens full-screen, use a Safari tab.

Automated tests cover the button labels, same-origin Blob handoff on a normal page, no fetch from a standalone entry, and error recovery. **The final system download sheet, actual destination, and home-screen toggle have not been accepted on a physical iPhone.** See [Security boundaries and known limitations](SECURITY_AND_LIMITATIONS.md).

## Stop and restart later

- Stop: go to the first terminal and press `Ctrl+C` (closing that window also stops the service).
- Restart: open PowerShell, `cd` into the source folder, run `npm start`, then in another terminal run `node src/access.cjs --open-pc`. Reuse the same private phone address on the same network.
- Node.js and the extracted source stay installed. You do not need to repeat the installation. Runtime data and received files are preserved across restarts.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| PowerShell cannot find `node` or `npm` | Close all terminals, open a fresh one, or rerun the official Node.js LTS installer with PATH enabled. |
| Phone cannot open the page | Confirm the service terminal is still running; the phone is on the PC’s Wi-Fi without client isolation; the URL is `/p/` with the PC LAN IP, not `127.0.0.1` or `/a/`. For Tailscale, both devices must be online in the same tailnet and the host must be the PC’s `100.x.x.x` address. On first firewall prompt allow private networks only. |
| The desktop page did not open | Run `node src/access.cjs --open-pc` again in the second terminal, or paste the complete loopback `/a/` address into the PC browser. It cannot be opened from the phone. |
| Startup says the port is in use | Default port is `18766`. An existing instance is the most common cause; locate the original window instead of starting another. Only if another program owns the port should someone who understands the environment stop or reconfigure it. |
| First inbox is empty | Expected. There are no seeded demo records or fake progress. A record appears after a real transfer arrives. |

For visual walkthroughs, screenshots, and more background, open the [English illustrated tutorial](https://sena-no2.github.io/phone-pc-transfer/en/installation.html). For the complete security model and test scope, read [Security boundaries and known limitations](SECURITY_AND_LIMITATIONS.md).
