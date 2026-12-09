import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import Avatar from "./Avatar";
import { categoryStyle, colors } from "../lib/theme";
import { formatCount, formatDate, formatUptime } from "../lib/format";

// Live stream / past broadcast card. `compact` = small horizontal card.
export default function StreamCard({ stream, serverUrl, onPress, onCreatorPress, compact = false, showCreator = true }) {

  const isLive = stream.status === "Live";
  const cat = categoryStyle(stream.category);
  const thumb = stream.thumbnailUrl ? `${serverUrl}${stream.thumbnailUrl}` : null;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [compact ? styles.compact : styles.card, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`${stream.title} by ${stream.creator}`}
    >
      <View style={[styles.thumb, { backgroundColor: cat.color }]}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        ) : (
          <Ionicons name={cat.icon} size={compact ? 30 : 44} color="rgba(255,255,255,0.85)" />
        )}

        <View style={[styles.badge, { backgroundColor: isLive ? colors.live : "rgba(0,0,0,0.7)" }]}>
          <Text style={styles.badgeText}>{isLive ? "LIVE" : stream.status === "Scheduled" ? "UPCOMING" : "ENDED"}</Text>
        </View>

        {isLive && (
          <View style={[styles.meta, { left: 8 }]}>
            <Ionicons name="eye" size={12} color="#fff" />
            <Text style={styles.metaText}>{formatCount(stream.viewers)}</Text>
          </View>
        )}

        {isLive && stream.startedAt && !compact && (
          <View style={[styles.meta, { right: 8 }]}>
            <Text style={styles.metaText}>{formatUptime(stream.startedAt)}</Text>
          </View>
        )}
      </View>

      <View style={styles.body}>
        {showCreator && !compact && (
          <Pressable onPress={onCreatorPress} hitSlop={6}>
            <Avatar name={stream.creator} size="sm" live={isLive} />
          </Pressable>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title} numberOfLines={1}>{stream.title}</Text>
          {showCreator && <Text style={styles.creator} numberOfLines={1}>{stream.creator}</Text>}
          <Text style={styles.sub} numberOfLines={1}>
            {stream.category}
            {!isLive && stream.startedAt ? ` · ${formatDate(stream.startedAt)}` : ""}
          </Text>
        </View>
      </View>
    </Pressable>
  );

}

const styles = StyleSheet.create({
  card: { marginBottom: 22 },
  compact: { width: 220, marginRight: 12 },
  thumb: {
    aspectRatio: 16 / 9,
    borderRadius: 12,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 8,
    left: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800", letterSpacing: 0.4 },
  meta: {
    position: "absolute",
    bottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.72)",
  },
  metaText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  body: { flexDirection: "row", gap: 10, marginTop: 10, alignItems: "flex-start" },
  title: { color: colors.text, fontSize: 15, fontWeight: "700" },
  creator: { color: colors.text2, fontSize: 13, marginTop: 2 },
  sub: { color: colors.text3, fontSize: 12, marginTop: 1 },
});
