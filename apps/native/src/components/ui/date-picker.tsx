import * as Popover from "@rn-primitives/popover";
import { CalendarDays } from "lucide-react-native";
import { useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Calendar } from "@/components/ui/calendar";
import type { DateMatcher } from "@/lib/calendar";
import { theme } from "@/lib/theme";

export type DatePickerProps = {
  readonly ariaLabel: string;
  readonly disabled?: boolean;
  readonly disabledDates?: DateMatcher | readonly DateMatcher[];
  readonly format?: Intl.DateTimeFormatOptions;
  readonly locale?: string;
  readonly onValueChange: (value: Date | undefined) => void;
  readonly placeholder?: string;
  readonly value?: Date;
  readonly style?: StyleProp<ViewStyle>;
};
export const DatePicker = ({
  ariaLabel,
  disabled = false,
  disabledDates,
  format = { day: "numeric", month: "long", year: "numeric" },
  locale,
  onValueChange,
  placeholder = "Choose a date",
  value,
  style,
}: DatePickerProps) => {
  const trigger = useRef<Popover.TriggerRef>(null);
  const insets = useSafeAreaInsets();
  return (
    <Popover.Root>
      <Popover.Trigger
        ref={trigger}
        accessibilityLabel={ariaLabel}
        disabled={disabled}
        style={StyleSheet.flatten([styles.trigger, disabled && styles.disabled, style])}
      >
        <Text style={styles.text}>
          {value ? new Intl.DateTimeFormat(locale, format).format(value) : placeholder}
        </Text>
        <CalendarDays size={18} color={theme.colors.muted} />
      </Popover.Trigger>
      <Popover.Portal>
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <DatePickerOverlay />
          <Popover.Content
            accessibilityLabel={ariaLabel}
            align="start"
            sideOffset={6}
            insets={{ ...insets, left: 12, right: 12 }}
            style={styles.content}
          >
            <Calendar
              defaultMonth={value}
              selected={value}
              locale={locale}
              disabled={disabledDates}
              mode="single"
              onSelect={(date) => {
                onValueChange(date);
                if (date) trigger.current?.close();
              }}
            />
          </Popover.Content>
        </View>
      </Popover.Portal>
    </Popover.Root>
  );
};
const DatePickerOverlay = () => {
  const { open, onOpenChange } = Popover.useRootContext();
  if (!open) return null;
  return (
    <Popover.Overlay
      style={styles.overlay}
      accessibilityLabel="Close calendar"
      accessibilityRole="button"
      onPress={() => onOpenChange(false)}
    />
  );
};

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: theme.colors.overlay },
  trigger: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    padding: 12,
    backgroundColor: theme.colors.background,
  },
  text: { color: theme.colors.text, fontSize: theme.typography.body },
  disabled: { opacity: 0.4 },
  content: {
    zIndex: 50,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
});
