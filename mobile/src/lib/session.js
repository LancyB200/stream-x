import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { io } from "socket.io-client";
import { request } from "./api";
import { ensureNotificationPermission, setupNotificationChannel, showLiveNotification } from "./notifications";

const KEYS = {
  server: "streamx.serverUrl",
  token: "streamx.token",
  user: "streamx.user",
  alerts: "streamx.liveAlerts",
};

const SessionContext = createContext(null);


function isTokenExpired(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(globalThis.atob(part));
    return payload.exp && payload.exp * 1000 < Date.now();
  } catch {
    return true;
  }
}


export function SessionProvider({ children }) {

  const [ready, setReady] = useState(false);
  const [serverUrl, setServerUrlState] = useState("");
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [alertsEnabled, setAlertsEnabledState] = useState(true);
  const [alertConnected, setAlertConnected] = useState(false);
  const [recentAlerts, setRecentAlerts] = useState([]);

  const socketRef = useRef(null);


  // Load saved settings once.
  useEffect(() => {
    (async () => {
      try {
        const [[, savedServer], [, savedToken], [, savedUser], [, savedAlerts]] =
          await AsyncStorage.multiGet([KEYS.server, KEYS.token, KEYS.user, KEYS.alerts]);
        if (savedServer) setServerUrlState(savedServer);
        if (savedToken && !isTokenExpired(savedToken)) {
          setToken(savedToken);
          setUser(savedUser ? JSON.parse(savedUser) : null);
        } else if (savedToken) {
          await AsyncStorage.multiRemove([KEYS.token, KEYS.user]);
        }
        if (savedAlerts === "off") setAlertsEnabledState(false);
        await setupNotificationChannel();
      } finally {
        setReady(true);
      }
    })();
  }, []);


  const setServerUrl = useCallback(async (url) => {
    await AsyncStorage.setItem(KEYS.server, url);
    setServerUrlState(url);
  }, []);


  const signIn = useCallback(async (newToken, newUser) => {
    await AsyncStorage.multiSet([[KEYS.token, newToken], [KEYS.user, JSON.stringify(newUser)]]);
    setToken(newToken);
    setUser(newUser);
    if (alertsEnabled) ensureNotificationPermission().catch(() => {});
  }, [alertsEnabled]);


  const signOut = useCallback(async () => {
    await AsyncStorage.multiRemove([KEYS.token, KEYS.user]);
    setToken(null);
    setUser(null);
    setRecentAlerts([]);
  }, []);


  const setAlertsEnabled = useCallback(async (enabled) => {
    if (enabled) {
      const granted = await ensureNotificationPermission();
      if (!granted) return false;
    }
    await AsyncStorage.setItem(KEYS.alerts, enabled ? "on" : "off");
    setAlertsEnabledState(enabled);
    return true;
  }, []);


  // API helper bound to the current server + login.
  const api = useCallback(
    (path, options = {}) =>
      request(serverUrl, path, { ...options, token: options.auth === false ? null : token }).catch(async (error) => {
        if (error.status === 401 && token && options.auth !== false) await signOut();
        throw error;
      }),
    [serverUrl, token, signOut]
  );


  // Live-alert connection: while signed in, the server pushes
  // "channel-live" when someone you follow starts streaming.
  useEffect(() => {

    if (!serverUrl || !token || !alertsEnabled) return;

    const socket = io(serverUrl, {
      auth: { token },
      transports: ["websocket"],
      reconnectionDelayMax: 10000,
    });

    socketRef.current = socket;

    socket.on("connect", () => setAlertConnected(true));
    socket.on("disconnect", () => setAlertConnected(false));

    socket.on("channel-live", (payload) => {
      setRecentAlerts((list) => [{ ...payload, receivedAt: Date.now() }, ...list].slice(0, 20));
      showLiveNotification(payload).catch(() => {});
    });

    // Reconnect promptly when the app comes back to the foreground.
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && !socket.connected) socket.connect();
    });

    return () => {
      sub.remove();
      socket.disconnect();
      socketRef.current = null;
      setAlertConnected(false);
    };

  }, [serverUrl, token, alertsEnabled]);


  const value = useMemo(() => ({
    ready,
    serverUrl,
    token,
    user,
    loggedIn: Boolean(token),
    alertsEnabled,
    alertConnected,
    recentAlerts,
    api,
    setServerUrl,
    signIn,
    signOut,
    setAlertsEnabled,
  }), [ready, serverUrl, token, user, alertsEnabled, alertConnected, recentAlerts, api, setServerUrl, signIn, signOut, setAlertsEnabled]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;

}


export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
