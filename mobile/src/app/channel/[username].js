import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import Avatar from "../../components/Avatar";
import StreamCard from "../../components/StreamCard";
import { Button, EmptyState, ErrorBanner, Loading, SectionTitle } from "../../components/ui";
import { useSession } from "../../lib/session";
import { colors, hueFor } from "../../lib/theme";
import { formatCount, formatDate, formatUptime } from "../../lib/format";

export default function Channel() {

  const { username } = useLocalSearchParams();
  const router = useRouter();
  const { api, serverUrl, loggedIn } = useSession();

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api(`/api/channels/${encodeURIComponent(username)}`));
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }, [api, username]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggleFollow = async () => {
    if (!loggedIn) {
      router.push("/login");
      return;
    }
    setBusy(true);
    try {
      const following = data.channel.following;
      const result = await api(`/api/channels/${encodeURIComponent(username)}/follow`, { method: following ? "DELETE" : "POST" });
      setData((d) => ({ ...d, channel: { ...d.channel, following: result.following, followers: result.followers } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const channel = data?.channel;
  const live = channel?.liveStream;
  const past = (data?.streams || []).filter((s) => s.status !== "Live");
  const hue = hueFor(String(username));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.accent} colors={[colors.accent]} />}
    >
      <Stack.Screen options={{ title: String(username) }} />

      <View style={[styles.banner, { backgroundColor: `hsl(${hue}, 55%, 22%)` }]} />

      <View style={styles.head}>
        <Avatar name={String(username)} size="xl" live={Boolean(live)} />
        <Text style={styles.name}>{channel?.username || username}</Text>
        {channel && (
          <Text style={styles.meta}>
            {formatCount(channel.followers)} {channel.followers === 1 ? "follower" : "followers"} · {channel.totalBroadcasts}{" "}
            {channel.totalBroadcasts === 1 ? "broadcast" : "broadcasts"} · joined {formatDate(channel.createdAt)}
          </Text>
        )}
        {channel?.bio ? <Text style={styles.bio}>{channel.bio}</Text> : null}

        {channel && !channel.isOwner && (
          <Button
            title={channel.following ? "Following" : "Follow"}
            icon={channel.following ? "heart" : "heart-outline"}
            variant={channel.following ? "secondary" : "primary"}
            onPress={toggleFollow}
            loading={busy}
            style={{ marginTop: 16, alignSelf: "stretch" }}
          />
        )}
        {channel?.following && (
          <Text style={styles.followNote}>
            <Ionicons name="notifications" size={12} color={colors.text3} /> {`You'll get an alert when ${channel.username} goes live.`}
          </Text>
        )}
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <ErrorBanner message={error} onRetry={load} />

        {live && (
          <Pressable
            style={styles.live}
            onPress={() => router.push({ pathname: "/watch/[id]", params: { id: String(live.id), title: channel.username } })}
          >
            <View style={styles.liveBadge}><Text style={styles.liveBadgeText}>LIVE</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle} numberOfLines={1}>{live.title}</Text>
              <Text style={styles.liveSub}>{live.category} · {formatCount(live.viewers)} watching · {formatUptime(live.startedAt)}</Text>
            </View>
            <Ionicons name="play-circle" size={30} color={colors.live} />
          </Pressable>
        )}

        <SectionTitle>Recent broadcasts</SectionTitle>

        {!data && !error ? (
          <Loading />
        ) : past.length === 0 ? (
          <EmptyState icon="videocam-off-outline" title="No broadcasts yet" text={`${username} hasn't streamed yet.`} />
        ) : (
          past.map((s) => (
            <StreamCard
              key={s.id}
              stream={s}
              serverUrl={serverUrl}
              showCreator={false}
              onPress={() => router.push({ pathname: "/watch/[id]", params: { id: String(s.id), title: channel?.username } })}
            />
          ))
        )}
      </View>
    </ScrollView>
  );

}

const styles = StyleSheet.create({
  banner: { height: 110 },
  head: { alignItems: "center", paddingHorizontal: 20, marginTop: -50, marginBottom: 20 },
  name: { color: colors.text, fontSize: 24, fontWeight: "800", marginTop: 8 },
  meta: { color: colors.text2, fontSize: 13, marginTop: 4, textAlign: "center" },
  bio: { color: colors.text2, fontSize: 14, marginTop: 10, textAlign: "center", lineHeight: 20 },
  followNote: { color: colors.text3, fontSize: 12, marginTop: 8 },
  live: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, marginBottom: 20,
    backgroundColor: "rgba(239,68,68,0.1)", borderWidth: 1, borderColor: "rgba(239,68,68,0.35)",
  },
  liveBadge: { backgroundColor: colors.live, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  liveBadgeText: { color: "#fff", fontWeight: "800", fontSize: 11 },
  liveTitle: { color: colors.text, fontWeight: "700", fontSize: 15 },
  liveSub: { color: colors.text2, fontSize: 12, marginTop: 2 },
});
