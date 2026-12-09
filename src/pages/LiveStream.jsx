import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Activity, Eye, Maximize, Minimize, Pause, PictureInPicture2, Play, RectangleHorizontal,
  Share2, Users, Volume2, VolumeX, VideoOff,
} from "lucide-react";
import AppShell from "../components/AppShell";
import Avatar from "../components/Avatar";
import ChatPanel from "../components/ChatPanel";
import EmptyState from "../components/EmptyState";
import FollowButton from "../components/FollowButton";
import { apiFetch } from "../lib/api";
import { ICE_SERVERS, REACTIONS } from "../lib/constants";
import { formatCount, formatDuration, secondsSince } from "../lib/format";
import { createSocket, emitWithAck } from "../lib/socket";


const PHASE_TEXT = {
  connecting: { title: "Connecting...", text: "Joining the stream." },
  waiting: { title: "Waiting for the stream to start", text: "The video will start automatically when the creator goes live." },
  starting: { title: "Starting video...", text: "The creator is live — connecting you now." },
  reconnecting: { title: "Reconnecting...", text: "The connection dropped. Trying to restore the video." },
  ended: { title: "This stream has ended", text: "Thanks for watching!" },
};


// Sends a message to the StreamX Android app when running inside it.
function postToApp(message) {
  if (window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify(message));
    return true;
  }
  return false;
}


// Minimal wrapper used inside the mobile app (no site navigation).
// Links to other pages are handed to the app so it can open its own screens.
function EmbedShell({ children }) {

  useEffect(() => {

    const onClick = (e) => {
      const link = e.target.closest?.("a[href]");
      if (!link) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname.startsWith("/embed/")) return;
      e.preventDefault();
      if (!postToApp({ type: "navigate", path: url.pathname + url.search })) {
        window.location.href = url.href;
      }
    };

    document.addEventListener("click", onClick, true);

    return () => document.removeEventListener("click", onClick, true);

  }, []);

  return <div className="embed-shell">{children}</div>;

}


function LiveStream({ embedded = false }) {

  const Shell = embedded ? EmbedShell : AppShell;

  const { id } = useParams();

  const playerRef = useRef(null);
  const videoRef = useRef(null);
  const socketRef = useRef(null);
  const peerRef = useRef(null);        // { pc, pending, sender }
  const lastRejoinRef = useRef(0);
  const statsRef = useRef({ bytes: 0, at: 0 });
  const hideTimerRef = useRef(null);

  const [stream, setStream] = useState(null);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState("connecting");
  const [viewerCount, setViewerCount] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [followers, setFollowers] = useState(0);

  const [messages, setMessages] = useState([]);
  const [chat, setChat] = useState({ joined: false, canChat: false, canModerate: false, chatName: null, slowMode: 0, pinnedMessage: null });
  const [reactions, setReactions] = useState([]);

  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [theatre, setTheatre] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [shareLabel, setShareLabel] = useState("Share");


  // ========================================
  // STREAM INFO
  // ========================================

  const loadStream = useCallback(async (signal) => {
    try {
      const data = await apiFetch(`/api/streams/public/${id}`, { auth: true, signal });
      setStream(data.stream);
      setFollowers(data.stream.creatorFollowers);
      setError("");
    } catch (fetchError) {
      if (fetchError.name !== "AbortError") setError(fetchError.message);
    }
  }, [id]);


  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => loadStream(controller.signal), 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadStream]);


  // ========================================
  // WEBRTC + SIGNALING
  // ========================================

  useEffect(() => {

    const videoElement = videoRef.current;
    const socket = createSocket();

    socketRef.current = socket;


    const closePeer = () => {
      const entry = peerRef.current;
      if (entry) {
        entry.pc.ontrack = null;
        entry.pc.onicecandidate = null;
        entry.pc.onconnectionstatechange = null;
        entry.pc.close();
        peerRef.current = null;
      }
    };

    const clearVideo = () => {
      if (videoElement) videoElement.srcObject = null;
    };

    const tryPlay = () => {
      if (!videoElement) return;
      videoElement.play().catch((playError) => {
        if (playError.name === "NotAllowedError") {
          // Browsers block autoplay with sound until the user interacts.
          videoElement.muted = true;
          setMuted(true);
          setAutoplayBlocked(true);
          videoElement.play().catch(() => {});
        }
      });
    };


    const join = async () => {

      const ack = await emitWithAck(socket, "viewer:join", { streamId: Number(id) });

      if (!ack.ok) {
        setError(ack.message || "Could not join the stream.");
        return;
      }

      setChat({
        joined: true,
        canChat: ack.canChat,
        canModerate: ack.canModerate,
        chatName: ack.chatName,
        slowMode: ack.slowMode,
        pinnedMessage: ack.pinnedMessage,
      });
      setViewerCount(ack.viewerCount);
      setMessages(ack.history || []);

      if (ack.broadcasterOnline) {
        setPhase((p) => (p === "live" ? p : "starting"));
      } else {
        setPhase(ack.status === "Ended" ? "ended" : "waiting");
      }

    };


    // Ask the broadcaster for a fresh connection (at most every 3s).
    const rejoin = () => {
      const now = Date.now();
      if (now - lastRejoinRef.current < 3000) return;
      lastRejoinRef.current = now;
      closePeer();
      join();
    };


    socket.on("connect", join);

    socket.on("disconnect", () => {
      setChat((c) => ({ ...c, joined: false }));
      setPhase((p) => (p === "ended" ? p : "reconnecting"));
    });

    socket.on("viewer-count", ({ count }) => setViewerCount(count));


    socket.on("offer", async ({ offer, sender }) => {

      closePeer();

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const entry = { pc, pending: [], sender };

      peerRef.current = entry;
      statsRef.current = { bytes: 0, at: 0 };

      pc.ontrack = (event) => {
        const [remote] = event.streams;
        if (remote && videoElement && videoElement.srcObject !== remote) {
          videoElement.srcObject = remote;
          tryPlay();
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit("ice-candidate", { target: sender, candidate: event.candidate });
        }
      };

      pc.onconnectionstatechange = () => {
        if (peerRef.current !== entry) return;
        const state = pc.connectionState;
        if (state === "connected") setPhase("live");
        if (state === "disconnected") setPhase("reconnecting");
        if (state === "failed") {
          setPhase("reconnecting");
          rejoin();
        }
      };

      try {

        await pc.setRemoteDescription(new RTCSessionDescription(offer));

        for (const candidate of entry.pending.splice(0)) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socket.emit("answer", { target: sender, answer: pc.localDescription });

      } catch (offerError) {
        console.error(offerError);
      }

    });


    socket.on("ice-candidate", async ({ candidate, sender }) => {

      const entry = peerRef.current;

      if (!entry || entry.sender !== sender || !candidate) return;

      if (!entry.pc.remoteDescription) {
        entry.pending.push(candidate);
        return;
      }

      await entry.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});

    });


    socket.on("broadcaster-online", () => {
      setPhase((p) => (p === "live" ? p : "starting"));
      loadStream();
    });

    socket.on("broadcaster-offline", () => {
      closePeer();
      setPhase("reconnecting");
    });

    socket.on("stream-ended", () => {
      closePeer();
      clearVideo();
      setPhase("ended");
      loadStream();
    });

    socket.on("stream-updated", (changes) => {
      setStream((s) => (s ? { ...s, ...changes } : s));
    });

    socket.on("chat-message", (msg) => {
      setMessages((previous) => [...previous.slice(-199), msg]);
    });

    socket.on("chat-notice", (notice) => {
      setMessages((previous) => [...previous.slice(-199), { ...notice, type: "notice" }]);
    });

    socket.on("chat-deleted", ({ ids }) => {
      const removed = new Set(ids);
      setMessages((previous) => previous.filter((m) => !removed.has(m.id)));
    });

    socket.on("chat-settings", ({ slowMode, pinnedMessage }) => {
      setChat((c) => ({ ...c, slowMode, pinnedMessage }));
    });

    socket.on("reaction", ({ emoji, id: reactionId }) => {
      const left = 8 + Math.random() * 84;
      setReactions((previous) => [...previous.slice(-30), { emoji, id: reactionId, left }]);
      setTimeout(() => {
        setReactions((previous) => previous.filter((r) => r.id !== reactionId));
      }, 2600);
    });


    return () => {
      closePeer();
      clearVideo();
      socket.disconnect();
      socketRef.current = null;
    };

  }, [id, loadStream]);


  // ========================================
  // TIMERS
  // ========================================

  useEffect(() => {

    if (phase !== "live" || !stream?.startedAt) return;

    const tick = () => setElapsed(secondsSince(stream.startedAt));
    const first = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);

    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };

  }, [phase, stream?.startedAt]);


  // "Stats for nerds" overlay.
  useEffect(() => {

    if (!showStats) return;

    const measure = async () => {

      const pc = peerRef.current?.pc;
      const video = videoRef.current;

      if (!pc) {
        setStats(null);
        return;
      }

      try {

        const report = await pc.getStats();
        const next = { width: video?.videoWidth || 0, height: video?.videoHeight || 0 };

        report.forEach((s) => {
          if (s.type === "inbound-rtp" && s.kind === "video") {
            next.fps = s.framesPerSecond;
            next.packetsLost = s.packetsLost;
            next.jitter = s.jitter;
            const now = performance.now();
            const prev = statsRef.current;
            if (prev.at && s.bytesReceived >= prev.bytes) {
              next.kbps = Math.round(((s.bytesReceived - prev.bytes) * 8) / (now - prev.at));
            }
            statsRef.current = { bytes: s.bytesReceived, at: now };
          }
          if (s.type === "candidate-pair" && s.state === "succeeded" && s.currentRoundTripTime !== undefined) {
            next.rtt = Math.round(s.currentRoundTripTime * 1000);
          }
        });

        setStats(next);

      } catch {
        setStats(null);
      }

    };

    const first = setTimeout(measure, 0);
    const interval = setInterval(measure, 1000);

    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };

  }, [showStats]);


  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);


  useEffect(() => () => clearTimeout(hideTimerRef.current), []);


  // ========================================
  // PLAYER CONTROLS
  // ========================================

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    if (!video.muted && video.volume === 0) {
      video.volume = 0.5;
      setVolume(0.5);
    }
    setMuted(video.muted);
    setAutoplayBlocked(false);
  }, []);

  const changeVolume = (value) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = value;
    video.muted = value === 0;
    setVolume(value);
    setMuted(video.muted);
    if (value > 0) setAutoplayBlocked(false);
  };

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      playerRef.current?.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePictureInPicture = async () => {
    const video = videoRef.current;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (video && document.pictureInPictureEnabled) await video.requestPictureInPicture();
    } catch {
      // PiP not available for this video yet
    }
  };


  const revealControls = () => {
    setControlsVisible(true);
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3000);
  };


  // Keyboard shortcuts (ignored while typing).
  useEffect(() => {

    const onKey = (e) => {

      const tag = e.target.tagName;

      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();

      if (key === "k" || key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (key === "m") toggleMute();
      else if (key === "f") toggleFullscreen();
      else if (key === "t") setTheatre((v) => !v);
      else if (key === "i") setShowStats((v) => !v);

    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);

  }, [togglePlay, toggleMute, toggleFullscreen]);


  const share = async () => {
    const url = embedded ? `${window.location.origin}/live/${id}` : window.location.href;
    if (embedded && postToApp({ type: "share", url, title: stream?.title || "StreamX" })) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: stream?.title || "StreamX", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareLabel("Link copied");
    } catch (shareError) {
      if (shareError.name === "AbortError") return;
      setShareLabel("Copy failed");
    }
    setTimeout(() => setShareLabel("Share"), 2000);
  };


  const sendChat = (text) => {
    if (!socketRef.current) return Promise.resolve({ ok: false, message: "Not connected." });
    return emitWithAck(socketRef.current, "chat-message", { text });
  };

  const moderate = (event, payload) => {
    if (!socketRef.current) return Promise.resolve({ ok: false, message: "Not connected." });
    return emitWithAck(socketRef.current, event, payload);
  };

  const react = (emoji) => {
    socketRef.current?.emit("reaction", { emoji });
  };


  // ========================================
  // RENDER
  // ========================================

  if (error && !stream) {
    return (
      <Shell defaultCollapsed>
        <div className="page">
          <EmptyState icon={VideoOff} title="Stream unavailable" text={error}>
            <Link to="/browse" className="btn btn-primary">Browse live streams</Link>
          </EmptyState>
        </div>
      </Shell>
    );
  }


  const isLive = phase === "live";
  const overlay = PHASE_TEXT[phase];


  return (
    <Shell defaultCollapsed className="shell-watch">

      <div className={`watch ${theatre ? "theatre" : ""}`}>

        <div className="watch-main">

          <div
            className={`player ${fullscreen ? "is-fullscreen" : ""} ${!isLive || controlsVisible || paused ? "show-controls" : ""}`}
            ref={playerRef}
            onMouseMove={revealControls}
            onMouseLeave={() => setControlsVisible(false)}
          >

            <video
              ref={videoRef}
              autoPlay
              playsInline
              onClick={togglePlay}
              onDoubleClick={toggleFullscreen}
              onPlay={() => setPaused(false)}
              onPause={() => setPaused(true)}
              className={isLive ? "" : "hidden"}
            />

            {!isLive && overlay && (
              <div className="player-overlay">
                {phase === "ended" ? (
                  <span className="overlay-icon"><VideoOff size={30} /></span>
                ) : (
                  <span className="spinner" aria-hidden="true" />
                )}
                <h2>{overlay.title}</h2>
                <p>{overlay.text}</p>
                {phase === "ended" && (
                  <div className="overlay-actions">
                    {stream?.creator && (
                      <Link to={`/channel/${stream.creator}`} className="btn btn-secondary">Visit channel</Link>
                    )}
                    <Link to="/browse" className="btn btn-primary">Browse live streams</Link>
                  </div>
                )}
              </div>
            )}

            <div className="player-top">
              {isLive ? (
                <span className="badge badge-live">LIVE</span>
              ) : (
                <span className="badge badge-muted">{phase === "ended" ? "ENDED" : "OFFLINE"}</span>
              )}
              <span className="badge badge-glass"><Eye size={13} /> {formatCount(viewerCount)}</span>
            </div>

            {isLive && autoplayBlocked && (
              <button type="button" className="unmute" onClick={toggleMute}>
                <VolumeX size={16} /> Click to unmute
              </button>
            )}

            {showStats && (
              <div className="stats-overlay">
                <button type="button" onClick={() => setShowStats(false)} aria-label="Close stats">×</button>
                {stats ? (
                  <>
                    <span>Resolution</span><b>{stats.width}×{stats.height}</b>
                    <span>Frame rate</span><b>{stats.fps ?? "—"} fps</b>
                    <span>Bitrate</span><b>{stats.kbps ?? "—"} kbps</b>
                    <span>Latency (RTT)</span><b>{stats.rtt ?? "—"} ms</b>
                    <span>Packets lost</span><b>{stats.packetsLost ?? 0}</b>
                    <span>Jitter</span><b>{stats.jitter !== undefined ? `${Math.round(stats.jitter * 1000)} ms` : "—"}</b>
                  </>
                ) : (
                  <span className="span-all">No video connection yet.</span>
                )}
              </div>
            )}

            <div className="reaction-layer" aria-hidden="true">
              {reactions.map((r) => (
                <span key={r.id} className="floating-reaction" style={{ left: `${r.left}%` }}>{r.emoji}</span>
              ))}
            </div>

            {isLive && <div className="player-controls">

              <div className="pc-left">
                <button type="button" onClick={togglePlay} disabled={!isLive} aria-label={paused ? "Play (k)" : "Pause (k)"} title={paused ? "Play (k)" : "Pause (k)"}>
                  {paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />}
                </button>

                <div className="volume">
                  <button type="button" onClick={toggleMute} aria-label={muted ? "Unmute (m)" : "Mute (m)"} title={muted ? "Unmute (m)" : "Mute (m)"}>
                    {muted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={muted ? 0 : volume}
                    onChange={(e) => changeVolume(Number(e.target.value))}
                    aria-label="Volume"
                  />
                </div>

                {isLive && <span className="pc-time"><span className="dot-live" /> {formatDuration(elapsed)}</span>}
              </div>

              <div className="pc-right">
                <button type="button" className={showStats ? "on" : ""} onClick={() => setShowStats(!showStats)} aria-label="Stream stats (i)" title="Stream stats (i)">
                  <Activity size={19} />
                </button>
                {document.pictureInPictureEnabled && (
                  <button type="button" onClick={togglePictureInPicture} disabled={!isLive} aria-label="Picture in picture" title="Picture in picture">
                    <PictureInPicture2 size={19} />
                  </button>
                )}
                <button type="button" className={theatre ? "on" : ""} onClick={() => setTheatre(!theatre)} aria-label="Theatre mode (t)" title="Theatre mode (t)">
                  <RectangleHorizontal size={20} />
                </button>
                <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? "Exit fullscreen (f)" : "Fullscreen (f)"} title={fullscreen ? "Exit fullscreen (f)" : "Fullscreen (f)"}>
                  {fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
                </button>
              </div>

            </div>}

          </div>


          <section className="watch-info">

            <div className="watch-info-row">

              <Link to={stream?.creator ? `/channel/${stream.creator}` : "#"} aria-label="Creator channel">
                <Avatar name={stream?.creator || "?"} size="lg" live={isLive} />
              </Link>

              <div className="watch-titles">
                <h1>{stream?.title || "Loading stream..."}</h1>
                <div className="watch-sub">
                  {stream?.creator && <Link to={`/channel/${stream.creator}`} className="watch-creator">{stream.creator}</Link>}
                  {stream?.category && <Link to={`/browse?category=${encodeURIComponent(stream.category)}`} className="chip">{stream.category}</Link>}
                  {stream?.visibility === "Private" && <span className="chip">Unlisted</span>}
                </div>
              </div>

              <div className="watch-actions">
                {stream && !stream.isOwner && (
                  <FollowButton
                    key={stream.creator}
                    username={stream.creator}
                    initialFollowing={stream.following}
                    onChange={(result) => setFollowers(result.followers)}
                  />
                )}
                {stream?.isOwner && (
                  <Link to={`/studio/${stream.id}`} className="btn btn-secondary">Open studio</Link>
                )}
                <button type="button" className="btn btn-secondary" onClick={share}>
                  <Share2 size={16} /> {shareLabel}
                </button>
              </div>

            </div>

            <div className="reaction-bar" role="group" aria-label="Send a reaction">
              {REACTIONS.map((emoji) => (
                <button type="button" key={emoji} onClick={() => react(emoji)} disabled={!chat.joined} aria-label={`React ${emoji}`}>
                  {emoji}
                </button>
              ))}
              <span className="muted small">Shortcuts: K play · M mute · F fullscreen · T theatre · I stats</span>
            </div>

            <div className="about card">
              <h3>About {stream?.creator}</h3>
              <p className="muted about-meta">
                <Users size={14} /> {formatCount(followers)} {followers === 1 ? "follower" : "followers"}
              </p>
              {stream?.creatorBio && <p>{stream.creatorBio}</p>}
              {stream?.description && (
                <>
                  <h4>About this stream</h4>
                  <p className="pre">{stream.description}</p>
                </>
              )}
              {!stream?.creatorBio && !stream?.description && (
                <p className="muted">No description yet.</p>
              )}
            </div>

          </section>

        </div>

        <ChatPanel
          className="watch-chat"
          messages={messages}
          onSend={sendChat}
          onModerate={moderate}
          disabled={!chat.joined}
          canChat={chat.canChat}
          canModerate={chat.canModerate}
          chatName={chat.chatName}
          slowMode={chat.slowMode}
          pinnedMessage={chat.pinnedMessage}
          subtitle={`${formatCount(viewerCount)} ${viewerCount === 1 ? "viewer" : "viewers"}`}
        />

      </div>

    </Shell>
  );

}

export default LiveStream;
