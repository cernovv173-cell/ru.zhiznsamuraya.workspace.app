import * as SelectPrimitive from "@rn-primitives/select";
import { Check, ChevronDown } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { theme } from "@/lib/theme";

export type SelectOption = {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
};
export type SelectProps = {
  readonly ariaLabel: string;
  readonly disabled?: boolean;
  readonly value?: string;
  readonly onValueChange: (value: string) => void;
  readonly options: readonly SelectOption[];
  readonly placeholder?: string;
  readonly style?: StyleProp<ViewStyle>;
};

export const Select = ({
  ariaLabel,
  disabled = false,
  value,
  onValueChange,
  options,
  placeholder = "Select an option",
  style,
}: SelectProps) => {
  const insets = useSafeAreaInsets();
  return (
    <SelectPrimitive.Root
      value={options.find((option) => option.value === value)}
      onValueChange={(option) => {
        if (option) onValueChange(option.value);
      }}
    >
      <SelectPrimitive.Trigger
        accessibilityLabel={ariaLabel}
        disabled={disabled}
        style={StyleSheet.flatten([styles.trigger, disabled && styles.disabled, style])}
      >
        <SelectPrimitive.Value placeholder={placeholder} style={styles.text} />
        <ChevronDown size={18} color={theme.colors.muted} />
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Overlay style={StyleSheet.absoluteFill}>
          <SelectPrimitive.Content
            align="start"
            sideOffset={6}
            insets={{ ...insets, left: 12, right: 12 }}
            style={styles.content}
          >
            <ScrollView keyboardShouldPersistTaps="handled">
              <SelectPrimitive.Group>
                <SelectPrimitive.Label style={styles.label}>{ariaLabel}</SelectPrimitive.Label>
                {options.map((option) => (
                  <SelectPrimitive.Item
                    key={option.value}
                    value={option.value}
                    label={option.label}
                    disabled={option.disabled}
                    style={StyleSheet.flatten([
                      styles.item,
                      option.value === value && styles.selected,
                      option.disabled && styles.disabled,
                    ])}
                  >
                    <SelectPrimitive.ItemText style={styles.text} />
                    <View style={styles.indicator}>
                      <SelectPrimitive.ItemIndicator>
                        <Check size={16} color={theme.colors.text} />
                      </SelectPrimitive.ItemIndicator>
                    </View>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Group>
            </ScrollView>
          </SelectPrimitive.Content>
        </SelectPrimitive.Overlay>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
};
const styles = StyleSheet.create({
  trigger: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing.small,
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  text: { color: theme.colors.text, fontSize: theme.typography.body },
  content: {
    zIndex: 50,
    minWidth: 240,
    maxWidth: 320,
    maxHeight: 300,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
    padding: 4,
  },
  item: {
    display: "flex",
    minHeight: 44,
    paddingLeft: 12,
    paddingRight: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderRadius: 6,
  },
  selected: { backgroundColor: theme.colors.surface },
  disabled: { opacity: 0.4 },
  label: { fontSize: 12, color: theme.colors.muted, padding: 8 },
  indicator: { width: 16 },
});
