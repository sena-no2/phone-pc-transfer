# Security boundaries, verification status, and known limitations

**English** | [Quick start](QUICKSTART.md) | [Illustrated tutorial](https://sena-no2.github.io/phone-pc-transfer/en/installation.html) | [简体中文验证摘要](../验证与已知限制.md)

**Applies to:** Hongdou Transfer (红豆传输) **v0.2.1 patch release of the open-source preview**.

This repository contains two independent workflows. Evidence for one must not be treated as validation of the other. This page summarizes the public security model and verification limits without disclosing private tokens, personal paths, or internal logs. It is a practical transparency document, not a security certification or legal advice.

## 1. Trust model and security boundaries

### Intended deployment

- The browser app is for **personal or small trusted environments**: a PC and phone on the same trusted LAN/Wi-Fi or on the same Tailscale private network.
- The service defaults to plain HTTP on port `18766`. Tailscale can protect the network path between its peers, but the app itself provides **no application-layer end-to-end encryption**.
- There is **no built-in public relay, NAT traversal, public HTTPS ingress, account system, multi-tenant isolation, or public-internet hardening**. Do not forward the port on your router, expose it through a public reverse proxy, or place it on untrusted public Wi-Fi.
- The browser app is meant for one owner operating their own PC and phone. It is not designed for anonymous users, hostile LANs, or multi-user collaboration.

### Tokens and private URLs

- The **admin token** in `/a/<admin-token>` is for the PC workbench. That endpoint accepts only loopback/local access and must not be exposed to the phone or other machines.
- The **phone token** in `/p/<phone-token>` is a bearer credential for the phone-side permissions. Anyone who obtains the full private URL may be able to act as that side while the service is reachable.
- Treat both tokens and full URLs as passwords. Do not send them in chats, screenshots, screen recordings, public issues, or logs. The service deliberately redacts private addresses from standard output and runtime logs.
- `node src/access.cjs --show` prints secrets only for the person at the PC. `node src/access.cjs --open-pc` opens the local workbench without echoing its token. The tutorial’s masked dots are not valid credentials.
- If a private address leaks, stop the service and review the access configuration/data directory before sharing access again. Never attach a real runtime directory when asking for help.

### Data handling

- Text, photos, files, drafts, history, and pending copies are processed locally on your PC and in your browser. The browser app does not rely on an external CDN, analytics script, translation service, cloud relay, or npm runtime package.
- Phone → PC items are written to the configured PC receive folder. PC → phone items are staged as pending copies for the phone to download. Files are kept locally until you remove them under your own retention practices.
- Text is stored as readable UTF-8 and attachments as original bytes. Transfers may include sensitive content: only send to recipients and devices you trust.
- The project provides **no malware scanning, content moderation, data-loss prevention, encryption-at-rest layer, or secure deletion guarantee**. Use your own endpoint protection and backups. Do not run untrusted files or third-party scripts from a receive folder.
- The demo screenshots use synthetic data and masked hostnames. A fresh installation starts with an empty inbox and no seeded demo records.

### Platform and supply chain

- The browser edition runs as one Node.js process using built-in modules only and declares **no third-party production npm dependencies**. `npm install` is not required to run it. Node.js must be obtained from official channels.
- The original iCloud Shortcut is separate: it depends on Apple iCloud, iPhone Shortcuts, and official iCloud for Windows. The signed artifact was issued by an independent third party, Shortcuty. See [LICENSING.md](../../LICENSING.md) for third-party boundaries; it is currently in Chinese.
- This is a volunteer open-source preview with no warranty, bug bounty, or guaranteed response time. Do not use it as the only copy of important files.

## 2. Verification status — original iCloud Shortcut

### Completed

- The public files `发送到iCloud手机发送.shortcut`, `send-to-icloud.cherri`, `build_final.py`, and `sign_request.mjs` were compared with the source project; sizes and SHA-256 checksums are recorded in [`icloud-shortcut/SHA256SUMS.txt`](../../icloud-shortcut/SHA256SUMS.txt). The release hygiene check recomputes them.
- The signed `.shortcut` is 27,366 bytes, starts with the `AEA1` container header, and has SHA-256 `06204e660bd9dfdd121ee1604fccd68706dcdbe422ce1543a7142ac8fa0f36af`. The original project passed static structure checks and was signed through `https://sign.shortcuty.app/sign`. It was not rebuilt or re-signed for this release.
- Public notes were sanitized to remove maintainer-specific paths and local user IDs.

### Not yet verified / important risks

- **No physical-iPhone acceptance test has been completed for import, execution, Share Sheet authorization, file writing, or synchronization with Windows iCloud Drive.** A third-party signature is not Apple notarization and may be rejected on some iOS versions.
- The original environment targeted iPhone 17 Pro Max / iOS 27.2.1 with Windows iCloud Drive. Other iPhone hardware, iOS releases, Windows releases, and iCloud for Windows versions are not covered.
- iCloud is the actual transport for this route. Both sides must use the correct Apple/iCloud configuration, with matching `手机发送` directories and working sync. Paused sync, wrong folders, low storage, expired login, or signature restrictions can cause failures; these paths have not been exhaustively tested on physical devices.
- Apple ID sign-in, two-factor authentication, passwords, and device authorization must be completed by the owner in official Apple interfaces. Never delegate credentials or one-time codes to an AI or developer.
- Ordinary use of the signed artifact does not require Node.js. Rebuilding from Cherri source is optional and involves Python 3, Cherri v3, Node.js, and the Shortcuty service; rebuild steps and that service’s availability, terms, and privacy practices are outside this release’s verification.

The original shortcut notes are available in Chinese at [`icloud-shortcut/使用说明.md`](../../icloud-shortcut/使用说明.md).

## 3. Verification status — browser direct transfer

### What has been exercised

- **Automated tests:** `npm test` uses Node’s built-in test runner, temporary data/inbox directories, and random free loopback ports. It does not read or write the owner’s real data. The local v0.2.1 result is **7 tests, 7 passed, 0 failed**. Four integration/real-function checks cover two-way transfers, byte-for-byte integrity, staged uploads and SSE progress, failure retry/idempotency, atomic commit, authorization boundaries, corrupt-history protection, restart persistence, and sensitive-log isolation. Three focused iOS-download checks execute the real functions from app.js in a Node vm sandbox: the normal-page video button fetches the original, hands a same-origin Blob and filename to a download anchor, and reports Files > Downloads without claiming Photos saving; a standalone home-screen entry returns Safari guidance before any fetch and triggers no download or preview; a failed download reports an error and restores the button. These tests do not validate Apple devices, iOS Safari, actual Files/Photos behavior, Tailscale connectivity, or the iCloud Shortcut.
- **Headless real-browser checks:** isolated Edge/Chromium sessions loaded the real local service in desktop and simulated mobile viewports and exercised rendering, input, attachment queues, sending/completed states, draft recovery, previews, copying, filtering, keyboard behavior, scrolling, and the English interface. Screenshots come from these isolated sessions with synthetic data; they are not proof of every physical device behavior.
- **Automatic return from Tailscale to LAN:** an isolated service on a temporary port and data directories was opened through the PC’s actual Tailscale IPv4 in headless Edge emulating a 390×844 touch phone. Its Tailscale phone state advertised exactly one valid private LAN candidate; loopback and admin state did not advertise candidates. With all LAN probes blocked, the page stayed usable on the Tailscale origin and `跨网私连` label past the first probe. After unblocking, an unsent draft was typed and kept intact while the page stayed on Tailscale for 16.5 seconds, covering a 15-second retry. In a second run from the Tailscale page, clearing the draft and firing `online` switched automatically to the real LAN IPv4 on the same port and `/p/<phone-token>` path in about 1.2 seconds; the title, phone side, token path and loaded fonts were preserved and the label became `局域网`. The LAN probe returned HTTP 200 `image/gif`; browser exceptions and console errors were 0. This used real PC network interfaces with headless Chromium, not a physical iPhone/Safari.
- **Documentation regression:** the interface tour and illustrated tutorial were checked in headless Edge at desktop and 390 px widths for overflow, resource loading, external requests, dialogs, and runtime errors. They are static HTML pages hosted from this repository through GitHub Pages with no external fonts, scripts, trackers, or CDN requests. The English pages follow the same self-contained approach.
- **Clipboard behavior:** both documentation AI-instruction copy buttons were verified with real clipboard read-back, including the legacy `execCommand("copy")` fallback and a visible manual-copy path when automated copying is blocked. This is browser testing, not a guarantee for every browser or embedded WebView.
- **Remote CI:** GitHub Actions runs `npm test` and `npm run check:release` on Windows with Node.js 20.x and 22.x. The v0.2.0 release validation completed successfully. The v0.2.1 patch cites only its local test run here; remote CI for this patch is not claimed until the hosting platform actually runs it. The release hygiene check audits files and checks for known secret/private-path patterns; it is not a mathematical guarantee that every possible sensitive string is absent.
- **PWA metadata:** both PC and phone responses keep the visible page title `红豆传输`; added home-screen metadata changes only the default installed shortcut label to `豆传`. This is not an application security control.

### Not fully verified or explicitly unsupported

#### Installation and networking

- **No rebuilt Windows one-click installer exists for v0.2.1.** Historical 0.1.0 binaries/build artifacts are not in the public source tree and must not be treated as v0.2.1 release assets. Install from source as documented.
- Automated browser checks are not a full physical-device end-to-end test. Real iPhone/Android handsets have previously informed layout and touch work, but real-device file transfers across every state are still a manual acceptance area.
- Real two-device LAN transfers and remote transfers from a phone on mobile data over Tailscale still require human validation on trusted hardware. The guides document expected setup and troubleshooting, not a claim that every route was already tested on physical devices.
- There is no public HTTPS endpoint, account system, NAT traversal, cloud relay, offline message/file delivery when both or either peer is unreachable, or multi-user collaboration. Do not port-forward the service as a substitute for these missing features.
- Installer signing, automatic updates, silent upgrades, and data-migration rehearsals have not been verified as release gates. There is no auto-updater.

#### Platform and interaction

- Windows 10/11 x64 is the primary validated browser-app platform. Other desktop operating systems, tray integration, file-manager actions, and installation scripts are outside the v0.2.1 preview scope.
- Mobile layouts were checked in simulated 360–440 px viewports. Native Safari chrome, floating toolbars, font rasterization, virtual keyboards, photo/native file pickers, download/share behavior, and gestures across different OS versions still need physical-device confirmation.
- **Saving a received video on an iPhone is not yet physically accepted (key v0.2.1 boundary).** The intended route is **normal Safari tab → Download video to Files in the video preview → Safari native download → real original in the Files app under Downloads**; to put it in Photos, open it in Files → Share → Save Video manually. Automated checks execute the actual downloadButton/saveOnIOS functions in a Node vm sandbox, but that sandbox has no iOS Safari, iOS filesystem, or real Files/Photos apps. It cannot prove each iOS version’s download sheet, final storage location, Share’s Save Video option, or behavior after refresh/backgrounding. A standalone home-screen icon shows instructions only and does not claim a successful download; the actual location of the Open as Web App toggle and how an old icon is replaced also need a physical device. The docs therefore present this as the implemented, script-tested recommended route, not as completed real-device acceptance.
- Desktop actions that open or reveal a folder in File Explorer are suppressed in automated test mode; tests cover privilege branches and returned status, not every animated or localized real desktop window.
- Browser private-mode quotas, insufficient storage, iOS background eviction, and multiple tabs editing the same draft concurrently are not exhaustively tested. Drafts live in browser storage and do **not** mean the PC has already received the file or message.

#### Capacity and failure recovery

- Design limits are **2 GiB per file/attempt, at most 20 attachments per message/attempt, and 1 MiB of text**. Automated tests use controlled boundary requests. They do not prove successful completion of a real 2 GiB write, a full disk, externally locked files, changed permissions, or every weak-network large-file failure.
- Slow or restricted networks change timing and may prevent connections entirely; no guarantee is made for every carrier, proxy, or Tailscale policy. Pending/retry features reduce duplicate submissions but do not make unreachable peers reachable.
- There is no application-layer end-to-end encryption, antivirus engine, content moderation, or multi-device account recovery. Those are explicit non-goals for this preview, not hidden features.

## 4. Public release checks

- Public repository: <https://github.com/sena-no2/phone-pc-transfer>.
- English docs hub: <https://sena-no2.github.io/phone-pc-transfer/en/>. Chinese docs hub: <https://sena-no2.github.io/phone-pc-transfer/>.
- Run locally: `npm test` and `npm run check:release`. Both passed for v0.2.0, and CI runs both on Windows / Node.js 20.x and 22.x. For this v0.2.1 patch, local `npm test` passed 7/7; the release-hygiene result is the one actually recorded in the patch delivery.
- The v0.2.0 main/tag release was checked. v0.2.1 is a follow-up patch on that line of source; branch, commit, CI, and any tag or release status should be read from the hosting platform. This is an open-source preview: passing current automated tests is not a warranty of production suitability.

## 5. Reporting and feedback

- First identify which workflow you use. For the browser app, include only sanitized OS/Node versions, reproduction steps, expected/actual behavior, and redacted screenshots or logs.
- **Never submit** access tokens, full private URLs, real received/sent content, raw runtime logs, Apple credentials, verification codes, or personal files.
- For a vulnerability, follow [SECURITY.md](../../SECURITY.md) and prefer the repository hosting platform’s private vulnerability reporting entry (GitHub **Security → Report a vulnerability**) once available. If that entry is not enabled, ask the maintainer through a private channel you can verify. Do not open a public issue with exploit details or live secrets.
- For ordinary bugs or feature requests, use the repository issue templates: <https://github.com/sena-no2/phone-pc-transfer/issues>.

[English quick start](QUICKSTART.md) · [Illustrated setup](https://sena-no2.github.io/phone-pc-transfer/en/installation.html) · [English docs hub](https://sena-no2.github.io/phone-pc-transfer/en/) · [GitHub repository](https://github.com/sena-no2/phone-pc-transfer)
