import { io } from "socket.io-client";
import { API_URL, getToken } from "./api";

// The token (if any) lets the server show your username in chat
// and confirm you own a stream before you broadcast it.

export function createSocket() {
  // An empty API_URL means "same server as the web page".
  return io(API_URL || undefined, {
    auth: (cb) => cb({ token: getToken() }),
    reconnectionDelayMax: 5000,
  });
}


// Promise wrapper around socket.emit with an acknowledgement.

export function emitWithAck(socket, event, payload, timeoutMs = 8000) {
  return new Promise((resolve) => {
    socket
      .timeout(timeoutMs)
      .emit(event, payload, (err, response) => {
        if (err) {
          resolve({ ok: false, message: "The server did not respond. Check your connection." });
        } else {
          resolve(response || { ok: false });
        }
      });
  });
}
