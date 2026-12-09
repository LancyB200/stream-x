import { StyleSheet } from "react-native";
import { colors } from "../lib/theme";

export const formStyles = StyleSheet.create({
  content: { padding: 22 },
  title: { color: colors.text, fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  text: { color: colors.text2, fontSize: 15, marginTop: 6, marginBottom: 22, lineHeight: 21 },
  label: { color: colors.text, fontWeight: "700", marginBottom: 8 },
  input: {
    height: 50, borderRadius: 12, paddingHorizontal: 14, color: colors.text, fontSize: 16,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong,
  },
});
