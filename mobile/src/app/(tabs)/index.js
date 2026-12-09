import { useCallback, useState } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import StreamCard from "../../components/StreamCard";
import { Button, EmptyState, ErrorBanner, Loading, SectionTitle } from "../../components/ui";
import { useSession } from "../../lib/session";
import { colors } from "../../lib/theme";

const REFRESH_MS = 20000;

export default function Home() {

  const router = useRouter();
  const { serverUrl, api, loggedIn } = useSession();

  const [streams, setStreams] = useState([]);
  const [followedLive, setFollowedLive] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [live, following] = await Promise.all([
        api("/api/streams/live?sort=viewers", { auth: false }),
        loggedIn ? api("/api/me/following").catch(() => ({ channels: [] })) : Promise.resolve({ channels: [] }),
      ]);
      const liveNames = new Set(following.channels.filter((c) => c.live).map((c) => c.username));
      setStreams(live.streams);
      setFollowedLive(live.streams.filter((s) => liveNames.has(s.creator)));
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
      const timer = setInterval(load, REFRESH_MS);
      return () => clearInterval(timer);
    }, [load])
  );

  const openStream = (s) => router.push({ pathname: "/watch/[id]", params: { id: String(s.id), title: s.creator } });
  const openChannel = (name) => router.push({ pathname: "/channel/[username]", params: { username: name } });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.accent} colors={[colors.accent]} />
      }
    >
      <ErrorBanner message={error} onRetry={load} />

      {!loggedIn && (
        <View style={styles.promo}>
          <Text style={styles.promoTitle}>Never miss a stream</Text>
          <Text style={styles.promoText}>Log in to follow channels and get an alert the moment they go live.</Text>
          <View style={styles.promoActions}>
            <Button title="Log in" onPress={() => router.push("/login")} style={{ flex: 1 }} />
            <Button title="Sign up" variant="secondary" onPress={() => router.push("/register")} style={{ flex: 1 }} />
          </View>
        </View>
      )}

      {followedLive.length > 0 && (
        <View style={{ marginBottom: 18 }}>
          <SectionTitle live>Following · live</SectionTitle>
          <FlatList
            horizontal
            data={followedLive}
            keyExtractor={(s) => String(s.id)}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => (
              <StreamCard compact stream={item} serverUrl={serverUrl} onPress={() => openStream(item)} />
            )}
          />
        </View>
      )}

      <SectionTitle live>Live now</SectionTitle>

      {loading ? (
        <Loading />
      ) : streams.length === 0 ? (
        <EmptyState
          icon="radio"
          title="Nobody is live right now"
          text="Pull down to refresh. Follow channels to get an alert when they go live."
        />
      ) : (
        streams.map((s) => (
          <StreamCard
            key={s.id}
            stream={s}
            serverUrl={serverUrl}
            onPress={() => openStream(s)}
            onCreatorPress={() => openChannel(s.creator)}
          />
        ))
      )}
    </ScrollView>
  );

}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 40 },
  promo: {
    padding: 18,
    borderRadius: 16,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: "rgba(139,92,246,0.35)",
    marginBottom: 22,
  },
  promoTitle: { color: colors.text, fontSize: 18, fontWeight: "800" },
  promoText: { color: colors.text2, marginTop: 4, marginBottom: 14, lineHeight: 20 },
  promoActions: { flexDirection: "row", gap: 10 },
});
