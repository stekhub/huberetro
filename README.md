# HubeRetro

Peer-to-peer Scrum retrospectives in a single HTML file. No server, no sign-up: the board lives in the host's browser and syncs to everyone else over WebRTC.

**▶ Live app: https://stekhub.github.io/huberetro/**

## How it works

1. **Create** — open the app without a link, enter your name. A new retro is created and you are its admin. Share the invite link that appears.
2. **Join** — anyone who opens the invite link (`?session=…`) enters a name and lands on the board as a participant.
3. **Collect** — everyone adds notes to **Good** and **Bad**. The admin can start a session timer.
4. **Vote** — the admin starts voting. Every participant gets **3 votes** for Good/Bad notes; votes can be taken back. The voting timer ends voting automatically, or the admin ends it early.
5. **Act** — when voting ends, notes are ranked by votes and the **Action** column unlocks for action items. "Copy summary" puts the whole retro on the clipboard as Markdown.

## Architecture

- One file: [`index.html`](index.html) (HTML, CSS and JS inline).
- [PeerJS](https://peerjs.com/) handles WebRTC. The admin's tab acts as the host: it holds the board state, validates every action (phases, vote limits, admin rights) and sends each participant a personal view after every change.
- The public PeerJS server is used only to set up connections; notes and votes travel directly between browsers.
- The host's board is kept in `sessionStorage`, so reloading the admin tab resumes the retro and participants reconnect automatically.

**Keep the admin tab open** for the duration of the retro — when it closes, the board is gone.

## Run locally

Any static server works, for example:

```powershell
python -m http.server 5173
```

Then open http://localhost:5173. Invite links only work for others if the page is served somewhere they can reach (such as GitHub Pages); `file://` links do not.

## Origin

A browser-only rewrite of the original Spring Boot + Thymeleaf HubeRetro app, with the same flow: admin creates, participants join by link, collect → vote → act.
