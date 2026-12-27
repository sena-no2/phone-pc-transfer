# Hongdou Transfer · One repository, two ways to send

**English** | [简体中文](README.md)

**Between two devices, share in a moment.** This project collects two independent workflows: the original **iCloud Shortcut** and an optional **browser direct-transfer** app. Pick one and follow only that route.

> **v0.2.0 open-source preview · MIT License.** The iCloud Shortcut is a signed original project that has passed static checks but has not yet been tested by importing and running it on a physical iPhone. The browser app is a run-from-source preview; no rebuilt Windows one-click installer is included. See [Security boundaries and known limitations](docs/en/SECURITY_AND_LIMITATIONS.md).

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
| Best for | Continuing an existing iPhone Share Sheet workflow | Direct transfers with real progress, previews, history, and per-side controls |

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

- **Two-way transfer of text, photos, and arbitrary files.** Phone → PC items are saved into the PC receive folder. PC → phone items are staged as pending copies for the phone to download. Text is stored as readable UTF-8; attachments keep their original bytes.
- **Real progress and recoverable failures.** Upload progress comes from the bytes sent by the browser plus server-sent events from the service. Interrupted transfers keep drafts or pending queues, and the same attempt can be retried idempotently without duplicate submissions.
- **Visible state backed by real data.** Idle, sending, committed, failed, unread, and read states come from the service, filesystem, or browser persistence. There are no seeded demo records and no fake success.
- **Designed for two screens.** The desktop is a compact Clay Mono workbench. The phone UI is touch-first and supports Chinese plus an automatic English interface for non-Chinese system locales. Both sides use the same real business logic with no frontend framework, bundler, or external CDN.
- **Lightweight and local-first.** One Node.js process uses built-in modules only, with zero third-party production dependencies. Data, history, and pending files stay on your PC.

### Supported network setups

| Scenario | How the phone connects | Requirements |
| --- | --- | --- |
| **Same trusted Wi-Fi / LAN (default)** | `http://<PC-LAN-IP>:18766/p/<phone-token>` | Both devices can reach each other on one trusted router; the PC stays awake and the service keeps running. |
| **Different networks via Tailscale** | Replace only the host with the PC’s Tailscale IPv4, for example `http://100.x.x.x:18766/p/<phone-token>` | Tailscale is installed on both devices, both sign in to the same tailnet, and both stay online. Mobile data on the phone can work. |
| **Arbitrary public internet** | Not supported in v0.2.0 | There is no built-in relay, NAT traversal, or public HTTPS endpoint. |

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

- **Automated tests:** `npm test` runs four integration/real-function tests with temporary data and inbox directories on ephemeral loopback ports. Local result for v0.2.0: **4 passed, 0 failed**. GitHub Actions on Windows with Node.js **20.x** and **22.x** passed the tests and release-hygiene check.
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
