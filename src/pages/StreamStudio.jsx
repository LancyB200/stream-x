import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, CircleStop, Copy, ExternalLink, Eye, EyeOff, Gauge, Globe, KeyRound, Link2,
  Mic, MicOff, MonitorUp, MonitorX, Pencil, Power, Radio, RefreshCw, Users, Video, VideoOff, Wifi, WifiOff,
} from "lucide-react";
import ChatPanel from "../components/ChatPanel";
import ConfirmDialog from "../components/ConfirmDialog";
import Logo from "../components/Logo";
import Toast from "../components/Toast";
import { apiFetch, getUser, uploadThumbnail } from "../lib/api";
import { CATEGORIES } from "../lib/constants";
import { formatDuration } from "../lib/format";
import { createPeerManager } from "../lib/peers";
import { createSocket, emitWithAck } from "../lib/socket";
import { useToast } from "../lib/useToast";


// Laptops with Windows Hello have an extra infrared ("IR")
// camera that gives a black & white picture. Avoid it.
const isIrCamera = (label) => /\b(ir|infrared)\b/i.test(label || "");

const VIDEO_CONSTRAINTS = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
const AUDIO_CONSTRAINTS = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const THUMBNAIL_EVERY_MS = 60 * 1000;


function mediaErrorMessage(error) {
  switch (error?.name) {
    case "NotAllowedError":
      return "Camera or microphone permission was denied. Allow access in your browser and try again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No camera or microphone was found on this device.";
    case "NotReadableError":
      return "Your camera or microphone is being used by another app. Close it and try again.";
    default:
      return "Unable to start your camera.";
  }
}


function pickRecorderType() {
  if (typeof MediaRecorder === "undefined") return null;
  const types = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) || "";
}


function StreamStudio() {

  const { id } = useParams();
  const navigate = useNavigate();
  const me = getUser();

  const videoRef = useRef(null);
  const meterRef = useRef(null);
  const socketRef = useRef(null);
  const localStreamRef = useRef(null);   // what viewers receive
  const cameraTrackRef = useRef(null);
  const micTrackRef = useRef(null);
  const screenTrackRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const liveRef = useRef(false);
  const peakRef = useRef(0);
  const peersRef = useRef(null);
  const joinRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);

  if (peersRef.current === null) {
    peersRef.current = createPeerManager();
  }

  const [stream, setStream] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");

  const [mediaReady, setMediaReady] = useState(false);
  const [startingMedia, setStartingMedia] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [sharingScreen, setSharingScreen] = useState(false);
  const [devices, setDevices] = useState({ cameras: [], mics: [] });
  const [selectedCamera, setSelectedCamera] = useState("");
  const [selectedMic, setSelectedMic] = useState("");
  const [videoInfo, setVideoInfo] = useState("");

  const [socketConnected, setSocketConnected] = useState(false);
  const [live, setLive] = useState(false);
  const [goingLive, setGoingLive] = useState(false);
  const [liveStartedAt, setLiveStartedAt] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [viewerCount, setViewerCount] = useState(0);
  const [peerState, setPeerState] = useState({ total: 0, connected: 0 });
  const [uploadKbps, setUploadKbps] = useState(0);
  const [summary, setSummary] = useState(null);

  const [recording, setRecording] = useState(false);
  const [recordStartedAt, setRecordStartedAt] = useState(null);
  const [recordElapsed, setRecordElapsed] = useState(0);

  const [messages, setMessages] = useState([]);
  const [chatSettings, setChatSettings] = useState({ slowMode: 0, pinnedMessage: null });
  const [reactions, setReactions] = useState([]);

  const [showKey, setShowKey] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: "", category: "", description: "" });
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState(null); // "end" | "key"
  const [toast, showToast] = useToast();


  const viewerLink = `${window.location.origin}/live/${id}`;


  // ========================================
  // AUDIO LEVEL METER
  // ========================================

  const stopMeter = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    if (meterRef.current) meterRef.current.style.transform = "scaleX(0)";
  }, []);


  const startMeter = useCallback((track) => {

    stopMeter();

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;

    if (!track || !AudioContextClass) return;

    const ctx = new AudioContextClass();
    const source = ctx.createMediaStreamSource(new MediaStream([track]));
    const analyser = ctx.createAnalyser();

    analyser.fftSize = 512;
    source.connect(analyser);

    const data = new Uint8Array(analyser.fftSize);

    audioCtxRef.current = ctx;

    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (const value of data) peak = Math.max(peak, Math.abs(value - 128));
      const level = track.enabled ? Math.min(1, (peak / 128) * 1.6) : 0;
      if (meterRef.current) meterRef.current.style.transform = `scaleX(${level})`;
      rafRef.current = requestAnimationFrame(tick);
    };

    tick();

  }, [stopMeter]);


  // ========================================
  // MEDIA HELPERS
  // ========================================

  const refreshDevices = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices({
        cameras: list.filter((d) => d.kind === "videoinput"),
        mics: list.filter((d) => d.kind === "audioinput"),
      });
    } catch {
      // enumerateDevices unsupported
    }
  }, []);


  const describeVideo = (track) => {
    const settings = track?.getSettings?.() || {};
    if (!settings.width) return "";
    return `${settings.width}×${settings.height}${settings.frameRate ? ` · ${Math.round(settings.frameRate)} fps` : ""}`;
  };


  const showPreview = () => {
    if (videoRef.current && localStreamRef.current) {
      videoRef.current.srcObject = localStreamRef.current;
      videoRef.current.play().catch(() => {});
    }
  };


  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }, []);


  const stopMedia = useCallback(() => {

    stopRecording();
    stopMeter();

    [cameraTrackRef, micTrackRef, screenTrackRef].forEach((ref) => {
      if (ref.current) {
        ref.current.onended = null;
        ref.current.stop();
        ref.current = null;
      }
    });

    localStreamRef.current = null;
    peersRef.current.stream = null;

    if (videoRef.current) videoRef.current.srcObject = null;

    setMediaReady(false);
    setCameraEnabled(false);
    setMicEnabled(false);
    setSharingScreen(false);
    setVideoInfo("");

  }, [stopMeter, stopRecording]);


  const handleCameraLost = () => {
    setError("Your camera was disconnected. Choose another camera or reconnect it.");
    setCameraEnabled(false);
  };


  const startMedia = async () => {

    setStartingMedia(true);
    setError("");

    try {

      let media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", ...VIDEO_CONSTRAINTS },
        audio: AUDIO_CONSTRAINTS,
      });

      const firstVideo = media.getVideoTracks()[0];

      if (firstVideo && isIrCamera(firstVideo.label)) {
        const list = await navigator.mediaDevices.enumerateDevices();
        const normal = list.find((d) => d.kind === "videoinput" && !isIrCamera(d.label));
        if (normal) {
          const replacement = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: normal.deviceId }, ...VIDEO_CONSTRAINTS },
          });
          firstVideo.stop();
          media = new MediaStream([replacement.getVideoTracks()[0], ...media.getAudioTracks()]);
        }
      }

      const videoTrack = media.getVideoTracks()[0] || null;
      const audioTrack = media.getAudioTracks()[0] || null;

      if (videoTrack) {
        videoTrack.contentHint = "motion";
        videoTrack.onended = handleCameraLost;
      }

      cameraTrackRef.current = videoTrack;
      micTrackRef.current = audioTrack;
      localStreamRef.current = new MediaStream([videoTrack, audioTrack].filter(Boolean));
      peersRef.current.stream = localStreamRef.current;

      showPreview();
      startMeter(audioTrack);

      setSelectedCamera(videoTrack?.getSettings().deviceId || "");
      setSelectedMic(audioTrack?.getSettings().deviceId || "");
      setVideoInfo(describeVideo(videoTrack));
      setCameraEnabled(Boolean(videoTrack));
      setMicEnabled(Boolean(audioTrack));
      setMediaReady(true);

      refreshDevices();

    } catch (mediaError) {

      console.error(mediaError);
      setError(mediaErrorMessage(mediaError));

    } finally {

      setStartingMedia(false);

    }

  };


  const swapLocalTrack = (oldTrack, newTrack) => {
    const local = localStreamRef.current;
    if (!local) return;
    if (oldTrack) local.removeTrack(oldTrack);
    if (newTrack) local.addTrack(newTrack);
  };


  const switchCamera = async (deviceId) => {

    setSelectedCamera(deviceId);

    try {

      const media = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId }, ...VIDEO_CONSTRAINTS },
      });

      const newTrack = media.getVideoTracks()[0];
      const oldTrack = cameraTrackRef.current;

      newTrack.enabled = oldTrack ? oldTrack.enabled : true;
      newTrack.contentHint = "motion";
      newTrack.onended = handleCameraLost;

      cameraTrackRef.current = newTrack;

      if (!screenTrackRef.current) {
        swapLocalTrack(oldTrack, newTrack);
        await peersRef.current.replaceTrack("video", newTrack);
        setVideoInfo(describeVideo(newTrack));
      }

      if (oldTrack) {
        oldTrack.onended = null;
        oldTrack.stop();
      }

      setCameraEnabled(newTrack.enabled);
      setError("");
      showPreview();

    } catch (switchError) {
      console.error(switchError);
      setError(mediaErrorMessage(switchError));
    }

  };


  const switchMic = async (deviceId) => {

    setSelectedMic(deviceId);

    try {

      const media = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: deviceId }, ...AUDIO_CONSTRAINTS },
      });

      const newTrack = media.getAudioTracks()[0];
      const oldTrack = micTrackRef.current;

      newTrack.enabled = oldTrack ? oldTrack.enabled : true;
      micTrackRef.current = newTrack;

      swapLocalTrack(oldTrack, newTrack);
      await peersRef.current.replaceTrack("audio", newTrack);

      oldTrack?.stop();

      startMeter(newTrack);
      setMicEnabled(newTrack.enabled);
      setError("");

    } catch (switchError) {
      console.error(switchError);
      setError(mediaErrorMessage(switchError));
    }

  };


  const toggleCamera = () => {
    const track = cameraTrackRef.current;
    if (!track) return;
    track.enabled = !track.enabled;
    setCameraEnabled(track.enabled);
  };


  const toggleMic = () => {
    const track = micTrackRef.current;
    if (!track) return;
    track.enabled = !track.enabled;
    setMicEnabled(track.enabled);
  };


  const stopScreenShare = async () => {

    const screenTrack = screenTrackRef.current;
    const cameraTrack = cameraTrackRef.current;

    if (!screenTrack) return;

    screenTrack.onended = null;
    screenTrack.stop();
    screenTrackRef.current = null;

    swapLocalTrack(screenTrack, cameraTrack);
    await peersRef.current.replaceTrack("video", cameraTrack);

    setSharingScreen(false);
    setVideoInfo(describeVideo(cameraTrack));
    showPreview();

  };


  const startScreenShare = async () => {

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError("Screen sharing is not supported in this browser.");
      return;
    }

    try {

      const display = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: false,
      });

      const screenTrack = display.getVideoTracks()[0];

      screenTrack.contentHint = "detail";
      screenTrack.onended = () => { stopScreenShare(); };

      const previous = localStreamRef.current?.getVideoTracks()[0] || null;

      screenTrackRef.current = screenTrack;

      swapLocalTrack(previous, screenTrack);
      await peersRef.current.replaceTrack("video", screenTrack);

      setSharingScreen(true);
      setVideoInfo(describeVideo(screenTrack));
      setError("");
      showPreview();

    } catch (shareError) {
      if (shareError.name !== "NotAllowedError") {
        console.error(shareError);
        setError("Could not start screen sharing.");
      }
    }

  };


  // ========================================
  // LOCAL RECORDING
  // ========================================

  const startRecording = () => {

    const mimeType = pickRecorderType();

    if (mimeType === null || !localStreamRef.current) {
      setError("Recording is not supported in this browser.");
      return;
    }

    try {

      // Record a snapshot of the current tracks so later
      // camera/screen swaps don't break the recorder.
      const recordStream = new MediaStream(localStreamRef.current.getTracks());
      const recorder = new MediaRecorder(recordStream, mimeType ? { mimeType } : undefined);

      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data?.size) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const type = recorder.mimeType || "video/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        recorderRef.current = null;
        setRecording(false);
        setRecordStartedAt(null);
        if (blob.size === 0) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const safeTitle = (stream?.title || "stream").replace(/[^a-z0-9]+/gi, "-").slice(0, 40);
        a.href = url;
        a.download = `streamx-${safeTitle}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.${type.includes("mp4") ? "mp4" : "webm"}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        showToast("Recording saved to your downloads", "success");
      };

      recorder.start(1000);
      recorderRef.current = recorder;

      setRecording(true);
      setRecordStartedAt(Date.now());
      setRecordElapsed(0);

    } catch (recordError) {
      console.error(recordError);
      setError("Could not start recording.");
    }

  };


  // ========================================
  // THUMBNAILS
  // ========================================

  const captureThumbnail = useCallback(() => {

    const video = videoRef.current;

    if (!video || !video.videoWidth || !liveRef.current) return;

    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;

    const ctx = canvas.getContext("2d");
    const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const w = video.videoWidth * scale;
    const h = video.videoHeight * scale;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);

    canvas.toBlob((blob) => {
      if (blob) uploadThumbnail(id, blob).catch(() => {});
    }, "image/jpeg", 0.78);

  }, [id]);


  // ========================================
  // LOAD STREAM
  // ========================================

  useEffect(() => {

    const controller = new AbortController();

    apiFetch(`/api/streams/${id}`, { auth: true, signal: controller.signal })
      .then((data) => {
        setStream(data.stream);
        setChatSettings({ slowMode: data.stream.slowMode, pinnedMessage: data.stream.pinnedMessage });
        setLoading(false);
      })
      .catch((fetchError) => {
        if (fetchError.name === "AbortError") return;
        if (fetchError.status === 401) {
          navigate("/login", { replace: true, state: { from: `/studio/${id}` } });
          return;
        }
        setLoadError(fetchError.message);
        setLoading(false);
      });

    return () => controller.abort();

  }, [id, navigate]);


  // ========================================
  // SIGNALING CONNECTION
  // ========================================

  useEffect(() => {

    const peers = peersRef.current;
    const socket = createSocket();

    socketRef.current = socket;
    peers.socket = socket;
    peers.onChange = setPeerState;


    const joinAsBroadcaster = async () => {

      const ack = await emitWithAck(socket, "broadcaster:join", { streamId: Number(id) });

      if (!ack.ok) return ack;

      peers.closeAll();
      ack.viewers.forEach((viewerId) => peers.connect(viewerId));

      setViewerCount(ack.viewerCount);
      setMessages(ack.history || []);
      setChatSettings({ slowMode: ack.slowMode, pinnedMessage: ack.pinnedMessage });

      return ack;

    };

    joinRef.current = joinAsBroadcaster;


    socket.on("connect", async () => {

      setSocketConnected(true);

      // Reconnected mid-broadcast: re-claim the room and rebuild connections.
      if (liveRef.current) {
        const ack = await joinAsBroadcaster();
        if (!ack.ok) setError(ack.message);
      }

    });

    socket.on("disconnect", () => setSocketConnected(false));

    socket.on("viewer-joined", ({ viewerId }) => {
      if (liveRef.current) peers.connect(viewerId);
    });

    socket.on("viewer-left", ({ viewerId }) => peers.close(viewerId));

    socket.on("answer", (data) => peers.handleAnswer(data));

    socket.on("ice-candidate", (data) => peers.handleCandidate(data));

    socket.on("viewer-count", ({ count }) => {
      setViewerCount(count);
      peakRef.current = Math.max(peakRef.current, count);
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
      setChatSettings({ slowMode, pinnedMessage });
    });

    socket.on("reaction", ({ emoji, id: reactionId }) => {
      const left = 8 + Math.random() * 84;
      setReactions((previous) => [...previous.slice(-30), { emoji, id: reactionId, left }]);
      setTimeout(() => {
        setReactions((previous) => previous.filter((r) => r.id !== reactionId));
      }, 2600);
    });

    socket.on("broadcaster-replaced", () => {
      liveRef.current = false;
      peers.closeAll();
      setLive(false);
      setError("This stream was opened in another tab or window, which has taken over the broadcast.");
    });


    return () => {

      if (liveRef.current) {
        socket.emit("broadcaster:end");
        apiFetch(`/api/streams/${id}/status`, {
          method: "PATCH",
          auth: true,
          body: { status: "Ended" },
          keepalive: true,
        }).catch(() => {});
        liveRef.current = false;
      }

      peers.closeAll();
      peers.socket = null;
      socket.disconnect();
      socketRef.current = null;
      joinRef.current = null;

    };

  }, [id]);


  // Release camera/mic when leaving the page.
  useEffect(() => stopMedia, [stopMedia]);


  // ========================================
  // TIMERS
  // ========================================

  useEffect(() => {
    if (!live || !liveStartedAt) return;
    const tick = () => setElapsed(Math.floor((Date.now() - liveStartedAt) / 1000));
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [live, liveStartedAt]);


  useEffect(() => {
    if (!recording || !recordStartedAt) return;
    const interval = setInterval(() => setRecordElapsed(Math.floor((Date.now() - recordStartedAt) / 1000)), 1000);
    return () => clearInterval(interval);
  }, [recording, recordStartedAt]);


  useEffect(() => {

    if (!live) return;

    const peers = peersRef.current;

    const interval = setInterval(async () => {
      setUploadKbps(await peers.measureUploadKbps());
    }, 2000);

    return () => clearInterval(interval);

  }, [live]);


  // Thumbnail shortly after going live, then every minute.
  useEffect(() => {

    if (!live) return;

    const first = setTimeout(captureThumbnail, 4000);
    const interval = setInterval(captureThumbnail, THUMBNAIL_EVERY_MS);

    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };

  }, [live, captureThumbnail]);


  useEffect(() => {

    if (!live && !recording) return;

    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", warn);

    return () => window.removeEventListener("beforeunload", warn);

  }, [live, recording]);


  // ========================================
  // GO LIVE / END
  // ========================================

  const goLive = async () => {

    if (!localStreamRef.current) {
      setError("Start your camera before going live.");
      return;
    }

    const socket = socketRef.current;

    if (!socket?.connected) {
      setError("Not connected to the StreamX server. Check that the backend is running.");
      return;
    }

    setGoingLive(true);
    setError("");
    setSummary(null);

    try {

      await apiFetch(`/api/streams/${id}/status`, { method: "PATCH", auth: true, body: { status: "Live" } });

      liveRef.current = true;
      peakRef.current = 0;

      const ack = await joinRef.current();

      if (!ack.ok) {
        liveRef.current = false;
        apiFetch(`/api/streams/${id}/status`, { method: "PATCH", auth: true, body: { status: "Ended" } }).catch(() => {});
        setError(ack.message || "Could not start the broadcast.");
        return;
      }

      peakRef.current = ack.viewerCount;

      setLiveStartedAt(Date.now());
      setElapsed(0);
      setLive(true);
      setStream((s) => (s ? { ...s, status: "Live" } : s));
      showToast("You're live!", "success");

    } catch (liveError) {

      liveRef.current = false;

      if (liveError.status === 401) {
        navigate("/login", { replace: true, state: { from: `/studio/${id}` } });
        return;
      }

      setError(liveError.message);

    } finally {

      setGoingLive(false);

    }

  };


  const endStream = async () => {

    setDialog(null);

    liveRef.current = false;

    socketRef.current?.emit("broadcaster:end");
    peersRef.current.closeAll();

    if (screenTrackRef.current) await stopScreenShare();

    setSummary({
      duration: elapsed,
      peak: peakRef.current,
      messages: messages.filter((m) => m.type !== "notice").length,
    });
    setLive(false);
    setViewerCount(0);
    setUploadKbps(0);
    setStream((s) => (s ? { ...s, status: "Ended" } : s));

    apiFetch(`/api/streams/${id}/status`, { method: "PATCH", auth: true, body: { status: "Ended" } })
      .catch((statusError) => console.error(statusError));

  };


  const sendChat = (text) => {
    if (!socketRef.current) return Promise.resolve({ ok: false, message: "Not connected." });
    return emitWithAck(socketRef.current, "chat-message", { text });
  };

  const moderate = (event, payload) => {
    if (!socketRef.current) return Promise.resolve({ ok: false, message: "Not connected." });
    return emitWithAck(socketRef.current, event, payload);
  };


  // ========================================
  // STREAM SETTINGS
  // ========================================

  const copyText = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label} copied`, "success");
    } catch {
      showToast("Could not copy to clipboard", "error");
    }
  };


  const regenerateKey = async () => {
    setDialog(null);
    try {
      const data = await apiFetch(`/api/streams/${id}/regenerate-key`, { method: "POST", auth: true });
      setStream((s) => ({ ...s, streamKey: data.streamKey }));
      showToast("New stream key generated", "success");
    } catch (keyError) {
      setError(keyError.message);
    }
  };


  const startEditing = () => {
    setDraft({ title: stream.title, category: stream.category, description: stream.description || "" });
    setEditing(true);
  };


  const saveDetails = async (e) => {

    e.preventDefault();

    if (!draft.title.trim()) {
      setError("Title cannot be empty.");
      return;
    }

    setSaving(true);

    try {
      const data = await apiFetch(`/api/streams/${id}`, { method: "PATCH", auth: true, body: draft });
      setStream(data.stream);
      setEditing(false);
      showToast("Stream details updated", "success");
      setError("");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }

  };


  // ========================================
  // RENDER
  // ========================================

  if (loading) {
    return (
      <div className="fullscreen-center">
        <span className="spinner" aria-hidden="true" />
        <p className="muted">Loading studio...</p>
      </div>
    );
  }


  if (loadError && !stream) {
    return (
      <div className="fullscreen-center">
        <h2>Something went wrong</h2>
        <p className="muted">{loadError}</p>
        <Link to="/dashboard" className="btn btn-primary">Back to dashboard</Link>
      </div>
    );
  }


  const healthy = live && peerState.total === peerState.connected;
  const sourceLocked = recording;


  return (

    <div className="studio">

      <header className="studio-top">

        <div className="studio-top-left">
          <Link to="/dashboard" className="icon-btn" aria-label="Back to dashboard"><ArrowLeft size={19} /></Link>
          <Logo compact />
          <div className="studio-title">
            <small>Studio</small>
            <strong title={stream?.title}>{stream?.title}</strong>
          </div>
        </div>

        <div className="studio-top-right">
          {recording && (
            <span className="pill pill-rec"><span className="rec-dot" /> REC {formatDuration(recordElapsed)}</span>
          )}
          <span className={`pill ${socketConnected ? "pill-ok" : "pill-warn"}`}>
            {socketConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
            <span className="hide-sm">{socketConnected ? "Connected" : "Connecting"}</span>
          </span>
          <span className="pill"><Users size={13} /> {viewerCount}</span>
          <span className={`pill ${live ? "pill-live" : ""}`}>
            {live ? <><span className="dot-live" /> LIVE {formatDuration(elapsed)}</> : "OFFLINE"}
          </span>
        </div>

      </header>


      <main className="studio-grid">

        <section className="studio-stage">

          <div className="preview">

            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={sharingScreen ? "" : "mirrored"}
            />

            {(!mediaReady || !cameraEnabled) && !sharingScreen && (
              <div className="preview-placeholder">
                <span className="overlay-icon">{mediaReady ? <VideoOff size={28} /> : <Video size={28} />}</span>
                {!mediaReady ? (
                  <>
                    <h2>Set up your camera</h2>
                    <p>Your browser will ask for camera and microphone access.</p>
                    <button type="button" className="btn btn-primary" onClick={startMedia} disabled={startingMedia}>
                      {startingMedia ? "Starting..." : "Enable camera & mic"}
                    </button>
                  </>
                ) : (
                  <>
                    <h2>Camera paused</h2>
                    <p>{live ? "Viewers see a black screen until you turn it back on." : "Turn your camera back on when ready."}</p>
                    <button type="button" className="btn btn-secondary" onClick={toggleCamera}>Turn camera on</button>
                  </>
                )}
              </div>
            )}

            <div className="preview-badges">
              {live && <span className="badge badge-live">LIVE · {formatDuration(elapsed)}</span>}
              {sharingScreen && <span className="badge badge-glass"><MonitorUp size={13} /> Sharing screen</span>}
              {!micEnabled && mediaReady && <span className="badge badge-glass"><MicOff size={13} /> Muted</span>}
            </div>

            <div className="reaction-layer" aria-hidden="true">
              {reactions.map((r) => (
                <span key={r.id} className="floating-reaction" style={{ left: `${r.left}%` }}>{r.emoji}</span>
              ))}
            </div>

          </div>


          <div className="control-bar">

            <div className="control-group">

              <button
                type="button"
                className={`ctrl ${mediaReady && !cameraEnabled ? "off" : ""}`}
                onClick={mediaReady ? toggleCamera : startMedia}
                disabled={startingMedia}
                title={cameraEnabled ? "Turn camera off" : "Turn camera on"}
              >
                {cameraEnabled ? <Video size={19} /> : <VideoOff size={19} />}
                <span>Camera</span>
              </button>

              <button
                type="button"
                className={`ctrl ${mediaReady && !micEnabled ? "off" : ""}`}
                onClick={toggleMic}
                disabled={!mediaReady}
                title={micEnabled ? "Mute microphone" : "Unmute microphone"}
              >
                {micEnabled ? <Mic size={19} /> : <MicOff size={19} />}
                <span>Mic</span>
                <span className="meter" aria-hidden="true"><span ref={meterRef} /></span>
              </button>

              <button
                type="button"
                className={`ctrl ${sharingScreen ? "on" : ""}`}
                onClick={sharingScreen ? stopScreenShare : startScreenShare}
                disabled={!mediaReady || sourceLocked}
                title={sourceLocked ? "Stop recording to change source" : sharingScreen ? "Stop sharing" : "Share your screen"}
              >
                {sharingScreen ? <MonitorX size={19} /> : <MonitorUp size={19} />}
                <span>{sharingScreen ? "Stop share" : "Screen"}</span>
              </button>

              <button
                type="button"
                className={`ctrl ${recording ? "rec" : ""}`}
                onClick={recording ? stopRecording : startRecording}
                disabled={!mediaReady}
                title={recording ? "Stop and download recording" : "Record locally"}
              >
                {recording ? <CircleStop size={19} /> : <span className="rec-dot big" />}
                <span>{recording ? "Stop rec" : "Record"}</span>
              </button>

              {mediaReady && !live && (
                <button type="button" className="ctrl" onClick={stopMedia} title="Turn off camera and microphone">
                  <Power size={19} />
                  <span>Off</span>
                </button>
              )}

            </div>

            {!live ? (
              <button
                type="button"
                className="btn btn-live btn-lg"
                onClick={goLive}
                disabled={goingLive || !mediaReady}
              >
                <Radio size={18} />
                {goingLive ? "Starting..." : summary ? "Go live again" : "Go live"}
              </button>
            ) : (
              <button type="button" className="btn btn-danger btn-lg" onClick={() => setDialog("end")}>
                <CircleStop size={18} /> End stream
              </button>
            )}

          </div>


          {mediaReady && (
            <div className="device-row">
              <label className="field">
                <span>Camera</span>
                <select
                  className="input select"
                  value={selectedCamera}
                  onChange={(e) => switchCamera(e.target.value)}
                  disabled={sourceLocked}
                  title={sourceLocked ? "Stop recording to change camera" : undefined}
                >
                  {devices.cameras.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Microphone</span>
                <select
                  className="input select"
                  value={selectedMic}
                  onChange={(e) => switchMic(e.target.value)}
                  disabled={sourceLocked}
                  title={sourceLocked ? "Stop recording to change microphone" : undefined}
                >
                  {devices.mics.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>
                  ))}
                </select>
              </label>
            </div>
          )}


          {error && (
            <div className="alert alert-error" role="alert">
              <span>{error}</span>
              <button type="button" className="alert-close" onClick={() => setError("")} aria-label="Dismiss">×</button>
            </div>
          )}


          {summary && !live && (
            <div className="summary">
              <h3>Stream ended — great job! 🎉</h3>
              <div className="summary-stats">
                <div><strong>{formatDuration(summary.duration)}</strong><span>Duration</span></div>
                <div><strong>{summary.peak}</strong><span>Peak viewers</span></div>
                <div><strong>{summary.messages}</strong><span>Chat messages</span></div>
              </div>
              <div className="summary-actions">
                <Link to="/dashboard" className="btn btn-secondary btn-sm">Back to dashboard</Link>
                <Link to={`/channel/${me?.username || ""}`} className="btn btn-ghost btn-sm">View channel</Link>
              </div>
            </div>
          )}

        </section>


        <aside className="studio-side">

          <div className="panel">
            <div className="panel-head">
              <h3>Stream info</h3>
              {!editing && (
                <button type="button" className="btn btn-ghost btn-xs" onClick={startEditing}>
                  <Pencil size={13} /> Edit
                </button>
              )}
            </div>

            {editing ? (
              <form className="form compact" onSubmit={saveDetails}>
                <input className="input" value={draft.title} maxLength={150}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-label="Title" />
                <select className="input select" value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value })} aria-label="Category">
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
                <textarea className="input textarea" rows="3" value={draft.description} maxLength={2000}
                  placeholder="Description" onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  aria-label="Description" />
                <div className="form-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
                </div>
              </form>
            ) : (
              <>
                <p className="panel-title">{stream?.title}</p>
                <div className="chips-row">
                  <span className="chip">{stream?.category}</span>
                  <span className="chip">
                    {stream?.visibility === "Private" ? <><Link2 size={12} /> Unlisted</> : <><Globe size={12} /> Public</>}
                  </span>
                </div>
                {stream?.description && <p className="muted small pre">{stream.description}</p>}
              </>
            )}
          </div>


          <div className="panel">
            <div className="panel-head"><h3>Health</h3></div>
            <div className="health">
              <span className={`health-dot ${live ? (healthy ? "good" : "warn") : mediaReady ? "ready" : ""}`} />
              <div>
                <strong>
                  {live ? (healthy ? "Excellent" : "Connecting viewers...") : mediaReady ? "Ready to go live" : "Waiting for camera"}
                </strong>
                <small className="muted">
                  {live ? `${peerState.connected}/${peerState.total} viewer connections` : "Start your camera to begin"}
                </small>
              </div>
            </div>
            <div className="metrics">
              <div><Gauge size={14} /><span>Upload</span><b>{live ? `${uploadKbps} kbps` : "—"}</b></div>
              <div><Video size={14} /><span>Output</span><b>{videoInfo || "—"}</b></div>
              <div><Eye size={14} /><span>Viewers</span><b>{viewerCount}</b></div>
            </div>
          </div>


          <div className="panel">
            <div className="panel-head"><h3>Share</h3></div>
            <div className="copy-field">
              <code title={viewerLink}>{viewerLink}</code>
              <button type="button" className="icon-btn" onClick={() => copyText(viewerLink, "Link")} aria-label="Copy viewer link">
                <Copy size={15} />
              </button>
              <a className="icon-btn" href={viewerLink} target="_blank" rel="noreferrer" aria-label="Open viewer page">
                <ExternalLink size={15} />
              </a>
            </div>
          </div>


          <div className="panel">
            <div className="panel-head">
              <h3><KeyRound size={15} /> Stream key</h3>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setShowKey(!showKey)}>
                {showKey ? <><EyeOff size={13} /> Hide</> : <><Eye size={13} /> Show</>}
              </button>
            </div>
            <div className="copy-field">
              <code>{showKey ? stream?.streamKey : "•".repeat(28)}</code>
              <button type="button" className="icon-btn" onClick={() => copyText(stream?.streamKey || "", "Stream key")} aria-label="Copy stream key">
                <Copy size={15} />
              </button>
            </div>
            <button type="button" className="btn btn-ghost btn-xs mt" onClick={() => setDialog("key")}>
              <RefreshCw size={13} /> Regenerate key
            </button>
          </div>

        </aside>


        <ChatPanel
          className="studio-chat"
          messages={messages}
          onSend={sendChat}
          onModerate={moderate}
          disabled={!live || !socketConnected}
          canModerate={live}
          chatName={me?.username}
          slowMode={chatSettings.slowMode}
          pinnedMessage={chatSettings.pinnedMessage}
          subtitle={live ? `${viewerCount} watching` : "Opens when you go live"}
        />

      </main>


      <ConfirmDialog
        open={dialog === "end"}
        danger
        title="End your stream?"
        message="Viewers will be disconnected and the stream will be marked as ended."
        confirmLabel="End stream"
        onConfirm={endStream}
        onCancel={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog === "key"}
        title="Regenerate stream key?"
        message="The old key will stop working immediately."
        confirmLabel="Regenerate"
        onConfirm={regenerateKey}
        onCancel={() => setDialog(null)}
      />

      <Toast toast={toast} />

    </div>

  );

}

export default StreamStudio;
