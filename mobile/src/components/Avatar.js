import { StyleSheet, Text, View } from "react-native";
import { colors, hueFor } from "../lib/theme";

const SIZES = { sm: 32, md: 40, lg: 56, xl: 88 };

export default function Avatar({ name = "?", size = "md", live = false }) {
  const px = SIZES[size] || SIZES.md;
  const hue = hueFor(name);
  return (
    <View
      style={[
        styles.ring,
        { width: px + 6, height: px + 6, borderRadius: (px + 6) / 2 },
        live && { borderColor: colors.live },
      ]}
    >
      <View
        style={{
          width: px,
          height: px,
          borderRadius: px / 2,
          backgroundColor: `hsl(${hue}, 65%, 50%)`,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: px * 0.42 }}>
          {name.charAt(0).toUpperCase()}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
});
