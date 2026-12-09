import { ICE_SERVERS } from "./constants";

// Manages one RTCPeerConnection per viewer on the broadcaster side.
// Plain object (not React state) so socket handlers can use it freely.

export function createPeerManager() {

  const peers = new Map(); // viewerId -> { pc, pending: RTCIceCandidateInit[] }

  const manager = {
    socket: null,
    stream: null,
    onChange: () => {},
    lastBytes: 0,
    lastStatsAt: 0,
  };


  const notify = () => {
    const connected = [...peers.values()]
      .filter((p) => p.pc.connectionState === "connected").length;
    manager.onChange({ total: peers.size, connected });
  };


  manager.has = (viewerId) => peers.has(viewerId);


  manager.connect = async (viewerId) => {

    const { socket, stream } = manager;

    if (!socket || !stream || peers.has(viewerId)) return;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const entry = { pc, pending: [] };

    peers.set(viewerId, entry);

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        manager.socket?.emit("ice-candidate", { target: viewerId, candidate: event.candidate });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "closed") return;
      notify();
    };

    notify();

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      manager.socket?.emit("offer", { target: viewerId, offer: pc.localDescription });
    } catch (error) {
      console.error("Offer failed:", error);
      manager.close(viewerId);
    }

  };


  manager.handleAnswer = async ({ sender, answer }) => {

    const entry = peers.get(sender);

    if (!entry || entry.pc.signalingState !== "have-local-offer") return;

    try {
      await entry.pc.setRemoteDescription(new RTCSessionDescription(answer));
      for (const candidate of entry.pending.splice(0)) {
        await entry.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      }
    } catch (error) {
      console.error("Answer failed:", error);
    }

  };


  manager.handleCandidate = async ({ sender, candidate }) => {

    const entry = peers.get(sender);

    if (!entry || !candidate) return;

    if (!entry.pc.remoteDescription) {
      entry.pending.push(candidate);
      return;
    }

    await entry.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});

  };


  manager.close = (viewerId) => {
    const entry = peers.get(viewerId);
    if (!entry) return;
    entry.pc.onconnectionstatechange = null;
    entry.pc.close();
    peers.delete(viewerId);
    notify();
  };


  manager.closeAll = () => {
    for (const viewerId of [...peers.keys()]) {
      manager.close(viewerId);
    }
    manager.lastBytes = 0;
    manager.lastStatsAt = 0;
  };


  // Swap the outgoing camera/mic/screen track without renegotiating.
  manager.replaceTrack = async (kind, track) => {
    const jobs = [];
    for (const { pc } of peers.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === kind);
      if (sender) jobs.push(sender.replaceTrack(track).catch((e) => console.error(e)));
    }
    await Promise.all(jobs);
  };


  // Total outgoing bitrate across all viewers, in kbps.
  manager.measureUploadKbps = async () => {

    let bytes = 0;

    for (const { pc } of peers.values()) {
      try {
        const report = await pc.getStats();
        report.forEach((stat) => {
          if (stat.type === "outbound-rtp") bytes += stat.bytesSent || 0;
        });
      } catch {
        // connection closed while measuring
      }
    }

    const now = performance.now();
    let kbps = 0;

    if (manager.lastStatsAt && bytes >= manager.lastBytes) {
      kbps = ((bytes - manager.lastBytes) * 8) / (now - manager.lastStatsAt);
    }

    manager.lastBytes = bytes;
    manager.lastStatsAt = now;

    return Math.round(kbps);

  };


  return manager;

}
