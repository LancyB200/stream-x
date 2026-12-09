import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, Share, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { WebView } from "react-native-webview";
import { Button } from "../../components/ui";
import { useSession } from "../../lib/session";
import { colors } from "../../lib/theme";

// The player + chat come from StreamX's mobile watch page (live video via WebRTC).
export default function Watch() {

  const { id, title } = useLocalSearchParams();
  const router = useRouter();
  const { serverUrl, token, user } = useSession();
  const webRef = useRef(null);

  const [failed, setFailed] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const pageUrl = `${serverUrl}/embed/live/${encodeURIComponent(String(id))}`;

  // Share the login with the page so chat and follow work there too.
  const injected = useMemo(() => {
    const lines = token
      ? [
          `localStorage.setItem('streamx_token', ${JSON.stringify(token)});`,
          `localStorage.setItem('streamx_user', ${JSON.stringify(JSON.stringify(user || {}))});`,
        ]
      : ["localStorage.removeItem('streamx_token');", "localStorage.removeItem('streamx_user');"];
    return `${lines.join("\n")}\ntrue;`;
  }, [token, user]);

  const openPath = (path) => {
    const channel = path.match(/^\/channel\/([^/?#]+)/);
    const live = path.match(/^\/live\/(\d+)/);
    if (channel) router.push({ pathname: "/channel/[username]", params: { username: decodeURIComponent(channel[1]) } });
    else if (live) router.replace({ pathname: "/watch/[id]", params: { id: live[1] } });
    else if (path.startsWith("/login")) router.push("/login");
    else if (path.startsWith("/register")) router.push("/register");
    else router.navigate("/browse");
  };

  const onMessage = (event) => {
    let msg;
    try { msg = JSON.parse(event.nativeEvent.data); } catch { return; }
    if (msg?.type === "navigate" && typeof msg.path === "string") openPath(msg.path);
    if (msg?.type === "share" && typeof msg.url === "string") {
      Share.share({ message: `${msg.title || "Watch on StreamX"}\n${msg.url}` }).catch(() => {});
    }
  };

  // Full page loads: keep embed pages inside, hand everything else to the app or browser.
  const onShouldStart = (req) => {
    const url = req.url;
    if (url.startsWith(`${serverUrl}/embed/`) || url.startsWith("about:") || url.startsWith("blob:") || url.startsWith("data:")) return true;
    if (url.startsWith(serverUrl)) {
      openPath(url.slice(serverUrl.length));
      return false;
    }
    Linking.openURL(url).catch(() => {});
    return false;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: title ? String(title) : "Live" }} />

      {failed ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>{"Couldn't load the stream"}</Text>
          <Text style={styles.errorText}>{failed}</Text>
          <Button title="Try again" icon="refresh" onPress={() => { setFailed(""); setReloadKey((k) => k + 1); }} />
        </View>
      ) : (
        <WebView
          key={`${reloadKey}-${token ? "in" : "out"}`}
          ref={webRef}
          source={{ uri: pageUrl }}
          style={{ flex: 1, backgroundColor: colors.bg }}
          injectedJavaScriptBeforeContentLoaded={injected}
          onMessage={onMessage}
          onShouldStartLoadWithRequest={onShouldStart}
          javaScriptEnabled
          domStorageEnabled
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          setSupportMultipleWindows={false}
          startInLoadingState
          renderLoading={() => (
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              <ActivityIndicator color={colors.accent} size="large" />
            </View>
          )}
          onError={(e) => setFailed(e.nativeEvent.description || "Check that StreamX is running on your PC.")}
          onHttpError={(e) => setFailed(`The server answered with error ${e.nativeEvent.statusCode}.`)}
        />
      )}
    </View>
  );

}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 10, backgroundColor: colors.bg },
  errorTitle: { color: colors.text, fontSize: 18, fontWeight: "700" },
  errorText: { color: colors.text2, textAlign: "center", marginBottom: 8 },
});
