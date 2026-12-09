import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors } from "../lib/theme";

export function Button({ title, onPress, variant = "primary", icon, disabled, loading, style }) {
  const v = VARIANTS[variant] || VARIANTS.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: v.bg, borderColor: v.border },
        (disabled || loading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={17} color={v.fg} />}
          <Text style={[styles.buttonText, { color: v.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const VARIANTS = {
  primary: { bg: colors.accent, border: colors.accent, fg: "#fff" },
  secondary: { bg: colors.surface2, border: colors.borderStrong, fg: colors.text },
  danger: { bg: "rgba(239,68,68,0.14)", border: "rgba(239,68,68,0.35)", fg: "#f87171" },
  live: { bg: colors.live, border: colors.live, fg: "#fff" },
};

export function EmptyState({ icon = "radio", title, text, children }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={26} color={colors.accentText} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {text ? <Text style={styles.emptyText}>{text}</Text> : null}
      {children}
    </View>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <View style={styles.error}>
      <Ionicons name="alert-circle" size={18} color="#fca5a5" />
      <Text style={styles.errorText}>{message}</Text>
      {onRetry && (
        <Pressable onPress={onRetry} hitSlop={8}>
          <Text style={styles.retry}>Retry</Text>
        </Pressable>
      )}
    </View>
  );
}

export function SectionTitle({ children, live }) {
  return (
    <View style={styles.sectionRow}>
      {live && <View style={styles.liveDot} />}
      <Text style={styles.section}>{children}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ paddingVertical: 60 }}>
      <ActivityIndicator color={colors.accent} size="large" />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonText: { fontSize: 15, fontWeight: "700" },
  empty: {
    alignItems: "center",
    padding: 28,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    gap: 8,
  },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
  emptyText: { color: colors.text2, fontSize: 14, textAlign: "center", marginBottom: 6 },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "rgba(239,68,68,0.1)",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)",
    marginBottom: 16,
  },
  errorText: { color: "#fca5a5", flex: 1, fontSize: 13 },
  retry: { color: colors.accentText, fontWeight: "700" },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14, marginTop: 6 },
  liveDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.live },
  section: { color: colors.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
});
