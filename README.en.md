# Hongdou Transfer: Phone to PC, without leaving an extra copy on your phone.

**English** | [简体中文](README.md)

**Browser direct transfer — your phone sends, your PC keeps.** Use your phone browser to hand text, photos, videos, and files straight to Hongdou Transfer on your PC: **no iCloud or cloud-drive relay, no account**, and attachments are saved to your computer as original bytes. After a confirmed send, the app **does not keep an extra content copy on your phone or build a separate phone-only transfer archive** — the transfer records and previewable originals live on your PC.

> **Where this promise ends:** “no extra copy” means the app keeps none after a confirmed send; it does not wipe your phone. The original photos, videos, and files you pick remain on your phone; your system camera may save its own copy of an in-page capture, and an unfinished draft stays in your browser so it can recover, then clears after confirmed success. This is the headline for the optional **browser direct-transfer** route below. The repository also keeps the original **iCloud Shortcut**, which still depends on iCloud; the two workflows are independent.

> **v0.2.1 patch release of the open-source preview · MIT License.** The iCloud Shortcut is a signed original project that has passed static checks but has not yet been tested by importing and running it on a physical iPhone. The browser app is a run-from-source preview; no rebuilt Windows one-click installer is included. See [Security boundaries and known limitations](docs/en/SECURITY_AND_LIMITATIONS.md).

## Quick links

| I want to… | Open this |
| --- | --- |
| Set up the browser app quickly | [English quick start](docs/en/QUICKSTART.md) |
| Follow screenshots and step-by-step instructions | [Illustrated setup guide](https://sena-no2.github.io/phone-pc-transfer/en/installation.html) |
| Read the security model, test scope, and limits | [Security boundaries and known limitations](docs/en/SECURITY_AND_LIMITATIONS.md) |
| Browse the English docs hub | [English docs](https://sena-no2.github.io/phone-pc-transfer/en/) |
| Read the full Chinese manual | [开源使用说明书](docs/开源说明书.md) |

## Choose the right workflow

| | **Original · iCloud Shortcut** | **Optional · Browser direct transfer** |
| --- | --- | --- |
| How it sends | iPhone Share Sheet → Shortcut → iCloud Drive `手机发送` folder → Windows iCloud Drive sync | Phone browser → local Node.js service on the PC → receive folder on the PC |
| iCloud required? | **Yes. iCloud is the transport itself.** | **No.** It does not call iCloud or change your iCloud login. |
| Requirements | iCloud for Windows, signed Shortcut on iPhone, iCloud Drive sync enabled | Windows 10/11 x64, Node.js 20 or newer, a modern phone browser, and a trusted local network or Tailscale private network |
| Cloud storage and phone gallery | Uses iCloud Drive sync and the associated iCloud storage | **No iCloud storage used**: attachments are saved to a local folder on your PC. In-page captures go straight back to the PC, and the app does not itself save an extra copy to your phone's Photos library. |
| Best for | Continuing an existing iPhone Share Sheet workflow | Direct transfers with real progress, previews, history, per-side controls, and no extra cloud or gallery copy from in-page capture |

Do not mix the two routes. Installing the browser app never requires installing, signing in to, or removing iCloud for Windows.

## Original · iCloud Shortcut

The original project is archived publicly in [`icloud-shortcut/`](icloud-shortcut/). Its data path is:

```text
iPhone Share Sheet
  → shortcut "发送到iCloud手机发送"
  → iCloud Drive / 手机发送
  → iCloud sync
  → Windows iCloud Drive / 手机发送
```

- **iCloud is necessary.** This route does not use the Node.js service.
- It accepts plain text, links, and media such as photos and videos from the system Share Sheet, names items by type and timestamp, and saves them to iCloud Drive. It does not scrape web pages, run OCR, or guarantee rich-text preservation.
- The original delivery targeted iPhone 17 Pro Max / iOS 27.2.1 with Windows iCloud Drive. Other iPhone models, iOS versions, and Windows iCloud versions still need real-device validation.
- The bundled `.shortcut` was signed through the third-party Shortcuty service (AEA1 container; SHA-256 `06204e660bd9dfdd121ee1604fccd68706dcdbe422ce1543a7142ac8fa0f36af`). The original source and signature container passed static checks. **Import, permission prompts, execution, and iCloud sync have not been verified on a physical device**, and third-party signatures may not be accepted by every iOS version.
- Source and helpers remain in the repository: `send-to-icloud.cherri`, `build_final.py`, `sign_request.mjs`, the signed `.shortcut`, and [`SHA256SUMS.txt`](icloud-shortcut/SHA256SUMS.txt). Rebuilding requires Cherri v3, Python 3, Node.js, and a signing service; ordinary users do not need to rebuild anything.
- Apple ID sign-in, two-factor authentication, and passwords must be handled only by you in Apple’s official interfaces. Never give them to an AI or another third party. The original usage notes are currently in Chinese: [iCloud Shortcut guide](icloud-shortcut/使用说明.md).

## Optional · Browser direct transfer

The rest of this README describes the **optional browser app**, not the iCloud Shortcut. Its UI is implemented by the real source in this repository. Screenshots were captured in isolated test environments using synthetic data and masked hostnames.

### What it does

- **Shoot in the page, send to your PC, keep the gallery clean.** The phone page offers separate `Take a photo` and `Record a video` entries that request the system camera. With no existing draft, the captured file is sent to the PC receive folder automatically when the camera returns. The app does not itself save that captured copy to the phone's Photos library; sending an existing gallery item does not delete the original. A camera app or device that saves its own copy does so under its own settings.
- **No second compression of photos or videos.** Attachments are uploaded and saved as the original file bytes: the app does not resample, transcode, lower resolution, or reduce bitrate. The capture format chosen by the phone or browser before handing the file over (for example JPEG/HEIC or MP4/MOV) is a device behavior, not compression by Hongdou Transfer. Large originals simply take as long as their real upload requires.
- **No iCloud storage used; data stays on your own PC.** The browser app does not call iCloud. Text, photos, videos, and files from the phone go into the PC receive folder (by default under your local Documents folder; do not place the receive folder inside iCloud Drive, OneDrive, or another sync folder). PC → phone items are staged as pending copies for the phone to download. Only if you deliberately put the receive folder in a sync folder will that service decide whether to upload it.
- **Two-way transfer of text, photos, and arbitrary files.** Text is stored as readable UTF-8 and attachments keep their original bytes. If a draft already contains text or attachments, a new capture is only appended to the queue and waits for your confirmation before anything is sent; old drafts are never sent silently.
- **Real progress and recoverable failures.** Upload progress comes from the bytes sent by the browser plus server-sent events from the service. Interrupted transfers keep drafts or pending queues, and the same attempt can be retried idempotently without duplicate submissions.
- **Visible state backed by real data.** Idle, sending, committed, failed, unread, and read states come from the service, filesystem, or browser persistence. There are no seeded demo records and no fake success.
- **Designed for two screens.** The desktop is a compact Clay Mono workbench. The phone UI is touch-first and supports Chinese plus an automatic English interface for non-Chinese system locales; the desktop defaults to Chinese and can switch to a real English interface from its actions menu. Both sides use the same real business logic with no frontend framework, bundler, or external CDN.
- **Lightweight and local-first.** One Node.js process uses built-in modules only, with zero third-party production dependencies. Data, history, and pending files stay on your PC.

### Saving PC → phone videos

**No automatic Photos import — and no fake “Saved to Photos” message.** The real working route is to let **Safari download the original file into the Files app**:

1. Open the private Hongdou Transfer address in a **normal Safari tab** on iPhone, then open a video sent from your PC in the received list.
2. Tap **“Download video to Files”** at the bottom of the video preview. The app fetches the original file and hands it to Safari for download without navigating the current page to a file preview.
3. When the download finishes, open the system **Files app → Downloads**. The real original video is there. Through this route it does **not** appear in Photos automatically.
4. **To put it in your photo library:** open that video in Files → tap Share → **Save Video**. iOS adds it to Photos through the system share sheet; this is a manual step, not something Hongdou Transfer does for you.

Photos and other files are likewise handed to Safari for saving to Files: the buttons in a normal page say “Download photo to Files” and “Download file to Files”.

**A standalone home-screen icon (including an older full-screen shortcut) has no Safari download interface.** From those entry points the page does not download the real original; it only shows **“How to download video”** or **“How to download”** with instructions to use Safari. This avoids consuming data before promising a save destination that the standalone app cannot reach. To recreate the shortcut, open Hongdou Transfer in a normal Safari tab → Share → **Add to Home Screen**, and turn off **Open as Web App**. If the new icon still opens full-screen, use a Safari tab instead. Automated tests cover the UI contract and script behavior, but the actual system download sheet, destination, and home-screen toggle have **not yet been accepted on a physical iPhone**; see [Security boundaries and known limitations](docs/en/SECURITY_AND_LIMITATIONS.md).

### Supported network setups

| Scenario | How the phone connects | Requirements |
| --- | --- | --- |
| **Same trusted Wi-Fi / LAN (default)** | `http://<PC-LAN-IP>:18766/p/<phone-token>` | Both devices can reach each other on one trusted router; the PC stays awake and the service keeps running. |
| **Different networks via Tailscale** | Replace only the host with the PC’s Tailscale IPv4, for example `http://100.x.x.x:18766/p/<phone-token>` | Tailscale is installed on both devices, both sign in to the same tailnet, and both stay online. Mobile data on the phone can work. |
| **Arbitrary public internet** | Not supported in v0.2.1 | There is no built-in relay, NAT traversal, or public HTTPS endpoint. |

**Automatic LAN return:** If the phone page was opened through the PC’s Tailscale address and later returns to the same Wi-Fi, it can switch itself back to the PC’s LAN address while idle (no message being typed, no pending attachments, no upload in progress, and no preview open). A reachable LAN probe reloads the same port and token path on the LAN origin and the status label becomes the local network; an unreachable probe keeps the Tailscale origin unchanged. Busy pages are never reloaded, so drafts stay put. A home-screen shortcut that still points at Tailscale corrects itself after opening and becoming idle. This changes only the access route, not uploads, stored files, history, or video previews; automatic return on a physical iPhone/Safari still needs manual validation.

Tailscale is a separate third-party networking service, not a dependency bundled with this project. It protects the private network path, but the app itself is still served over HTTP without application-layer end-to-end encryption. Do not port-forward the service to the public internet.

### Quick start (browser app)

Requirements: Windows 10/11 x64, Node.js 20+, and a trusted LAN or Tailscale private network. Python, Docker, a database, and `npm install` are not required.

```powershell
# 1. Download the repository ZIP or clone it, then enter the folder
git clone https://github.com/sena-no2/phone-pc-transfer.git phone-pc-transfer
cd phone-pc-transfer

# 2. Check Node.js 20+ (optional: run the self-tests)
node --version

# 3. Keep this window running: start the local service
npm start
```

Open a **second** PowerShell window in the same folder:

```powershell
# Show private addresses on this PC only (tokens stay local)
node src/access.cjs --show

# Or open the desktop workbench in the default local browser
node src/access.cjs --open-pc
```

- `/a/<admin-token>` is the desktop workbench and accepts loopback connections only. Never open it from the phone.
- `/p/<phone-token>` is for the phone. Replace the example PC IP with the LAN or Tailscale IPv4 shown by the access helper; do not use `127.0.0.1` on the phone.
- Addresses contain private access tokens. Treat them like passwords and do not put them in screenshots, issues, chats, or public logs.
- Stop with `Ctrl+C` in the service window. Run `npm start` again to reuse the same source and persistent data.

For every screen, expected output, troubleshooting, and Tailscale details, see the [English quick start](docs/en/QUICKSTART.md) or the [illustrated tutorial](https://sena-no2.github.io/phone-pc-transfer/en/installation.html).

## Verification and project status

- **Automated tests:** npm test runs **7 automated tests** with Node’s built-in runner, temporary data/inbox directories, and ephemeral loopback ports. Local result for the v0.2.1 patch: **7 passed, 0 failed**. The 4 integration/real-function checks cover two-way transfers and recovery; 3 focused iOS-download checks cover the real same-origin Blob handoff on a normal page, honest guidance without fetching on a standalone home-screen app, and failure recovery. GitHub Actions also runs the suite and release-hygiene check on Windows with Node.js **20.x** and **22.x**; CI for the v0.2.0 release passed, while the v0.2.1 result cited here is local only.
- **Release hygiene:** `npm run check:release` audits tracked public files, required notices, upstream Shortcut hashes, token patterns, and private-data boundaries.
- **Browser coverage:** desktop and simulated mobile viewports, real upload progress, retries, persistence, previews, clipboard behavior, keyboard interaction, and English UI were exercised in isolated headless Chromium/Edge. This is not a substitute for testing every physical phone, Safari build, or real network.
- **Known gaps:** no rebuilt signed one-click Windows installer yet; no updater; real LAN and Tailscale transfers on physical test devices still need human validation; the original iCloud Shortcut awaits real-device import and sync acceptance. Read the complete [security boundaries and known limitations](docs/en/SECURITY_AND_LIMITATIONS.md).

## Security essentials

- Intended only for **trusted devices on the same trusted LAN or the same Tailscale private network**. The preview has no account system, public relay, application-layer end-to-end encryption, malware scanning, content moderation, or multi-user recovery.
- The admin token is for the PC loopback UI only. The phone token grants access to the phone side; treat both as passwords.
- Do not expose port `18766` through router port-forwarding or a public reverse proxy. If Windows Firewall asks on first listen, allow Node.js on private networks only.
- Use synthetic or non-sensitive data when filing an issue. Never post real tokens, full private URLs, received files, raw logs, Apple credentials, or one-time codes. Report security vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Repository layout

```text
phone-pc-transfer/
├─ icloud-shortcut/        Original iCloud Shortcut source, signed artifact, checksums, notes
├─ src/                    Optional browser app: Node.js service and real UI
├─ tests/                  Node test-runner integration and real-function tests
├─ docs/                   Chinese manuals, English docs under docs/en/, screenshots
├─ scripts/                Release hygiene checks
├─ .github/                CI workflow and issue/PR templates
├─ LICENSE / LICENSING.md  MIT license and third-party boundaries
└─ package.json
```

Do not commit real runtime files such as `连接配置.json`, `收发记录.json`, service logs, inbox contents, access URLs, or personal files. Run `npm run check:release` before publishing changes.

## Contributing, security, and license

- Contributions are welcome: read [CONTRIBUTING.md](CONTRIBUTING.md) (Chinese), run `npm test` and `npm run check:release`, and never include real user data.
- Report security issues privately; see [SECURITY.md](SECURITY.md) (Chinese). Please do not open a public issue containing exploit details or secrets.
- Original code and project documentation are released under the [MIT License](LICENSE), Copyright (c) 2026 sena-no2. Third-party services, trademarks, embedded fonts, and upstream iCloud Shortcut boundaries are described in [LICENSING.md](LICENSING.md). The project is not distributed through npm; `"private": true` only prevents accidental npm publication.

[简体中文 README](README.md) · [English quick start](docs/en/QUICKSTART.md) · [Illustrated guide](https://sena-no2.github.io/phone-pc-transfer/en/installation.html) · [Security and limits](docs/en/SECURITY_AND_LIMITATIONS.md)
