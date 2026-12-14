# HubeRetro

Scrum retrospectives in a single HTML file. No sign-up: the board lives in the admin's browser and syncs to everyone else either **peer-to-peer (WebRTC)** or through a small **Cloudflare relay**.

**▶ Live app: https://stekhub.github.io/huberetro/**

## How it works

1. **Create** — open the app without a link, enter your name, and pick a connection type and a layout (see below). A new retro is created and you are its admin. Share the invite link that appears.
2. **Join** — anyone who opens the invite link enters a name and lands on the board as a participant. The link carries the admin's choices: `?session=<id>&via=webrtc|relay&ui=advanced|basic`.
3. **Collect** — everyone adds notes to **Good** and **Bad**. The admin can start a session timer.
4. **Vote** — the admin starts voting. Every participant gets **3 votes** for Good/Bad notes; votes can be taken back. The voting timer ends voting automatically, or the admin ends it early.
5. **Act** — when voting ends, notes are ranked by votes and the **Action** column unlocks for action items. "Copy summary" puts the whole retro on the clipboard as Markdown.

## Connection types

| | WebRTC | Cloudflare relay |
|---|---|---|
| How | Browsers connect directly via [PeerJS](https://peerjs.com/) | Browsers connect to a [Cloudflare Worker](worker/) over WebSocket (port 443) |
| Server needed | None (public PeerJS servers set up the connection) | The Worker in [`worker/`](worker/), deployed to your Cloudflare account |
| Company networks | Often blocked (needs UDP / port 3478) | Works wherever normal HTTPS works |
| Data path | Directly between browsers | Encrypted to Cloudflare, forwarded, not stored |

Either way, the **admin's tab holds the board**: it validates every action (phases, vote limits, admin rights) and sends each participant their view. **Keep the admin tab open** for the duration of the retro. Reloading it resumes the retro; participants reconnect automatically.

## Layouts

| | Advanced | Basic |
|---|---|---|
| Look | Glass panels, animated background, particles, full-screen phase announcements | Flat, solid panels with the same colours and structure |
| Effects | Blur, glow, confetti, continuous animations | None; only short fades |
| For | Recent hardware | Older or weaker hardware, remote desktops |

The admin picks the layout when creating the retro and it becomes the default for everyone who joins. Each person can still switch their own device with the ✦ button in the header.

## Deploying the Cloudflare relay

The relay is a Worker with one [Durable Object](https://developers.cloudflare.com/durable-objects/) per retro. It runs on Cloudflare's free plan.

1. Create a free account at [dash.cloudflare.com](https://dash.cloudflare.com).
2. Log in and deploy from the `worker` folder:
   ```powershell
   cd worker
   npm install
   npx wrangler login
   npx wrangler deploy
   ```
   On the first deploy, pick your `workers.dev` subdomain. The output shows the address, e.g. `https://huberetro-relay.<subdomain>.workers.dev`.
3. In [`index.html`](index.html), set `RELAY_URL` to that address with `wss://` instead of `https://`, and push. Until then the Cloudflare option is disabled on the create screen.

If you host the page somewhere other than `https://stekhub.github.io`, add that origin to `ALLOWED_ORIGINS` in [`worker/wrangler.toml`](worker/wrangler.toml) and deploy again.

**What the relay protects against:** only pages from the allowed origins may connect; each message is capped at 64 KB and each room at 80 participants; the first admin of a room registers a secret key, so nobody else can take over as admin; idle rooms are forgotten after 3 days. Your Cloudflare login stays on your machine — no credentials are in this repo.

## Run locally

Static page:
```powershell
python -m http.server 5173
```
Local relay (on `ws://127.0.0.1:8787`, which pages on `localhost` use automatically):
```powershell
cd worker; npm install; npx wrangler dev --port 8787
```
Then open http://localhost:5173. Invite links only work for others if the page is served somewhere they can reach (such as GitHub Pages); `file://` links do not.

## Origin

A browser-only rewrite of the original Spring Boot + Thymeleaf HubeRetro app, with the same flow: admin creates, participants join by link, collect → vote → act.
