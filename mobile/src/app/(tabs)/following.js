import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import Avatar from "../../components/Avatar";
import { Button, EmptyState, ErrorBanner, Loading, SectionTitle } from "../../components/ui";
import { useSession } from "../../lib/session";
import { colors } from "../../lib/theme";
import { formatCount } from "../../lib/format";

function timeAgo(ms) {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

export default function Following() {

  const router = useRouter();
  const { api, loggedIn, alertsEnabled, alertConnected, recentAlerts } = useSession();

  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!loggedIn) return;
    try {
      const data = await api("/api/me/following");
      setChannels(data.channels);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, loggedIn]);

  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, 20000);
      return () => clearInterval(timer);
    }, [load])
  );

  if (!loggedIn) {
    return (
      <View style={[styles.screen, { padding: 16, justifyContent: "center" }]}>
        <EmptyState icon="heart" title="Follow your favourite creators" text="Log in to follow channels and get go-live alerts on this phone.">
          <Button title="Log in" onPress={() => router.push("/login")} style={{ alignSelf: "stretch" }} />
        </EmptyState>
      </View>
    );
  }

  const openChannel = (c) =>
    c.live && c.stream
      ? router.push({ pathname: "/watch/[id]", params: { id: String(c.stream.id), title: c.username } })
      : router.push({ pathname: "/channel/[username]", params: { username: c.username } });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.accent} colors={[colors.accent]} />}
    >
      <Pressable style={styles.alertCard} onPress={() => router.push("/profile")}>
        <Ionicons name={alertsEnabled ? "notifications" : "notifications-off"} size={22} color={alertsEnabled ? colors.accentText : colors.text3} />
        <View style={{ flex: 1 }}>
          <Text style={styles.alertTitle}>Go-live alerts {alertsEnabled ? "on" : "off"}</Text>
          <Text style={styles.alertText}>
            {!alertsEnabled ? "Turn them on in Profile." : alertConnected ? "Connected — you'll be notified instantly." : "Connecting to StreamX..."}
          </Text>
        </View>
        <View style={[styles.statusDot, { backgroundColor: alertsEnabled && alertConnected ? colors.success : colors.warn }]} />
      </Pressable>

      {recentAlerts.length > 0 && (
        <View style={{ marginBottom: 18 }}>
          <SectionTitle>Recent alerts</SectionTitle>
          {recentAlerts.map((a) => (
            <Pressable
              key={`${a.streamId}-${a.receivedAt}`}
              style={styles.row}
              onPress={() => router.push({ pathname: "/watch/[id]", params: { id: String(a.streamId), title: a.creator } })}
            >
              <Avatar name={a.creator} size="sm" live />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{a.creator} went live</Text>
                <Text style={styles.sub} numberOfLines={1}>{a.title} · {timeAgo(a.receivedAt)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.text3} />
            </Pressable>
          ))}
        </View>
      )}

      <SectionTitle>Channels you follow</SectionTitle>
      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <Loading />
      ) : channels.length === 0 ? (
        <EmptyState icon="heart-outline" title="You don't follow anyone yet" text="Open a channel and tap Follow to get alerts when they go live." />
      ) : (
        channels.map((c) => (
          <Pressable key={c.username} style={styles.row} onPress={() => openChannel(c)}>
            <Avatar name={c.username} size="md" live={c.live} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{c.username}</Text>
              <Text style={styles.sub} numberOfLines={1}>
                {c.live && c.stream ? `${c.stream.title} · ${c.stream.category}` : "Offline"}
              </Text>
            </View>
            {c.live && c.stream ? (
              <View style={styles.livePill}>
                <View style={styles.liveDot} />
                <Text style={styles.livePillText}>{formatCount(c.stream.viewers)}</Text>
              </View>
            ) : (
              <Ionicons name="chevron-forward" size={18} color={colors.text3} />
            )}
          </Pressable>
        ))
      )}
    </ScrollView>
  );

}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  alertCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
  },
  alertTitle: { color: colors.text, fontWeight: "700", fontSize: 15 },
  alertText: { color: colors.text2, fontSize: 13, marginTop: 2 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
  },
  name: { color: colors.text, fontWeight: "700", fontSize: 15 },
  sub: { color: colors.text2, fontSize: 13, marginTop: 2 },
  livePill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, backgroundColor: "rgba(239,68,68,0.15)" },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.live },
  livePillText: { color: "#f87171", fontWeight: "700", fontSize: 12 },
});
