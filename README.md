# StreamX — Live Streaming Platform

Go live from the browser (no OBS needed), with real-time chat, reactions and a streamer dashboard.
Frontend: React 19 + Vite + React Router. Backend: Express 5 + Socket.IO + MySQL. Video: WebRTC (peer-to-peer).

## Features

- **Modern UI** — dark design system (Inter font, Lucide icons), top navigation with search,
  collapsible sidebar with followed and live channels, skeleton loading, toasts, dialogs, fully responsive.
- **Accounts & profiles** — register/login (bcrypt + JWT), profile bio, change password, rate-limited auth.
- **Channels & follows** — public channel pages (`/channel/:username`) with follower counts, live banner
  and past broadcasts; follow/unfollow; followed channels appear in the sidebar with live status.
- **Studio** — camera & mic with live device switching, screen sharing, mic level meter,
  **local recording** (downloads a .webm), automatic **live thumbnails**, health/bitrate metrics,
  edit stream details, share link, hidden/regenerable stream key, end-of-stream summary.
- **Watch page** — auto-connect and reconnect, play/pause, volume, fullscreen, picture-in-picture,
  **theatre mode**, **stats overlay** (resolution, fps, bitrate, latency, packet loss),
  keyboard shortcuts (K, M, F, T, I), emoji reactions, follow and share.
- **Live chat** — login required to chat, @mentions (highlighted for you), emoji picker, history on join.
- **Moderation** (channel owner) — delete messages, pin a message, time out (10 min) or ban users,
  slow mode (5–60 s); manage bans in Settings.
- **Browse / Home** — featured live stream, live grid with real thumbnails, search, category filters,
  sort by viewers or recency, auto-refresh.
- **Creator dashboard** — live viewers, total streams, broadcast time, peak viewers; search/filter,
  open studio, copy link, delete (with confirmation).

## One-click start (Windows)

Double-click **StreamX** on your Desktop, or **Start StreamX.bat** in this folder. It:

1. starts MySQL from XAMPP if it isn't running,
2. installs packages on the first run,
3. builds the web app (only when the code has changed),
4. starts one server for the app and API on port 5000, or the next free port if 5000 is busy,
5. opens StreamX in your browser.

Keep the StreamX window open while you use the app. Press **O** to reopen the browser, and press **S**
or close the window to stop StreamX. **Stop StreamX.bat** also stops it. Logs are in `logs/`.

## Phone app for viewers (Expo Go)

The `mobile/` folder holds the StreamX viewer app, built with Expo (SDK 58). It lets viewers browse live
streams, watch with chat and reactions, follow channels, and get a **notification when a followed
channel goes live**.

1. Start StreamX (Desktop icon). The window shows the "Phone app" address.
2. Double-click **Start Mobile App.bat** and keep its window open.
3. On the phone (same Wi-Fi as the PC): install **Expo Go**, then scan the QR code (iPhone: Camera app).
4. In the app, connect to the address shown (for example `http://192.168.1.10:5050`).

Go-live alerts arrive while the app is open or running in the background.

## Running locally

1. Start MySQL (e.g. XAMPP) and create an empty database called `streamx`.
   Tables and columns are created automatically on first start.
2. Backend:
   ```
   cd backend
   copy .env.example .env      # then set DB_PASSWORD and a long random JWT_SECRET
   npm install
   npm start                   # http://localhost:5000
   ```
3. Frontend (in the project root):
   ```
   npm install
   npm run dev                 # http://localhost:5173
   ```
   To use a different backend URL, create `.env` from `.env.example` and set `VITE_API_URL`.

## Notes

- WebRTC sends video directly from the streamer to each viewer, which suits small audiences
  (roughly up to 10–20 viewers depending on upload speed). Larger audiences need a media server (SFU).
- Viewers on strict networks may need a TURN server: set `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`.
- Camera access requires `localhost` or HTTPS.
