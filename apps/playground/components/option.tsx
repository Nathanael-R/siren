import { Pressable, StyleSheet, Text } from "react-native";

export function Option({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.option, selected && styles.selected]}
    >
      <Text style={selected && styles.selectedText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    minHeight: 44,
    paddingHorizontal: 14,
    alignSelf: "flex-start",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#8B929E",
  },
  selected: { backgroundColor: "#15171A" },
  selectedText: { color: "#FFFFFF" },
});
