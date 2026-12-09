import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import StreamCard from "../../components/StreamCard";
import { EmptyState, ErrorBanner, Loading } from "../../components/ui";
import { useSession } from "../../lib/session";
import { CATEGORIES, categoryStyle, colors } from "../../lib/theme";

export default function Browse() {

  const router = useRouter();
  const { serverUrl, api } = useSession();

  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("viewers");
  const [streams, setStreams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // Debounce typing.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 350);
    return () => clearTimeout(timer);
  }, [input]);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ sort });
    if (query) params.set("q", query);
    if (category !== "All") params.set("category", category);
    try {
      const data = await api(`/api/streams/live?${params}`, { auth: false });
      setStreams(data.streams);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, query, category, sort]);

  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, 15000);
      return () => clearInterval(timer);
    }, [load])
  );

  const header = (
    <View>
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.text3} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search titles or creators"
          placeholderTextColor={colors.text3}
          value={input}
          onChangeText={setInput}
          returnKeyType="search"
          autoCorrect={false}
        />
        {input ? (
          <Pressable onPress={() => setInput("")} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.text3} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 8 }}>
        {["All", ...CATEGORIES].map((name) => {
          const active = category === name;
          return (
            <Pressable
              key={name}
              onPress={() => setCategory(name)}
              style={[styles.chip, active && styles.chipActive]}
              accessibilityState={{ selected: active }}
            >
              {name !== "All" && (
                <Ionicons name={categoryStyle(name).icon} size={14} color={active ? colors.bg : colors.text2} />
              )}
              <Text style={[styles.chipText, active && { color: colors.bg }]}>{name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.sortRow}>
        <Text style={styles.count}>{loading ? "Loading..." : `${streams.length} live`}</Text>
        <View style={styles.segment}>
          {[["viewers", "Top"], ["recent", "New"]].map(([value, label]) => (
            <Pressable key={value} onPress={() => setSort(value)} style={[styles.segBtn, sort === value && styles.segActive]}>
              <Text style={[styles.segText, sort === value && { color: colors.text }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ErrorBanner message={error} onRetry={load} />
    </View>
  );

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      data={loading ? [] : streams}
      keyExtractor={(s) => String(s.id)}
      ListHeaderComponent={header}
      ListEmptyComponent={
        loading ? <Loading /> : (
          <EmptyState
            icon="search"
            title="No live streams found"
            text={query || category !== "All" ? "Try another search or category." : "Nobody is live right now."}
          />
        )
      }
      renderItem={({ item }) => (
        <StreamCard
          stream={item}
          serverUrl={serverUrl}
          onPress={() => router.push({ pathname: "/watch/[id]", params: { id: String(item.id), title: item.creator } })}
          onCreatorPress={() => router.push({ pathname: "/channel/[username]", params: { username: item.creator } })}
        />
      )}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.accent} colors={[colors.accent]} />
      }
    />
  );

}

const styles = StyleSheet.create({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    marginBottom: 12,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 15 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 17,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.text2, fontWeight: "600", fontSize: 13 },
  sortRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  count: { color: colors.text2, fontSize: 13 },
  segment: { flexDirection: "row", padding: 3, borderRadius: 9, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  segBtn: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 6 },
  segActive: { backgroundColor: colors.surface3 },
  segText: { color: colors.text2, fontWeight: "700", fontSize: 12 },
});
