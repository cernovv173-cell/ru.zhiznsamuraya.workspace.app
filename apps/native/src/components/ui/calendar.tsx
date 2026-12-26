import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";

import { calendarDays, matchesDate, sameDay } from "@/lib/calendar";
import type { DateMatcher } from "@/lib/calendar";
import { theme } from "@/lib/theme";

export type CalendarProps = {
  readonly mode?: "single";
  readonly selected?: Date;
  readonly onSelect?: (date: Date | undefined) => void;
  readonly month?: Date;
  readonly defaultMonth?: Date;
  readonly onMonthChange?: (month: Date) => void;
  readonly disabled?: DateMatcher | readonly DateMatcher[];
  readonly locale?: string;
  readonly style?: StyleProp<ViewStyle>;
};

export const Calendar = ({
  selected,
  onSelect,
  month: controlledMonth,
  defaultMonth,
  onMonthChange,
  disabled,
  locale = "en-GB",
  style,
}: CalendarProps) => {
  const [localMonth, setLocalMonth] = useState(() => defaultMonth ?? selected ?? new Date());
  const month = controlledMonth ?? localMonth;
  const changeMonth = (offset: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    if (!controlledMonth) setLocalMonth(next);
    onMonthChange?.(next);
  };
  const label = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(month);
  return (
    <View style={[styles.calendar, style]}>
      <View style={styles.navigation}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => changeMonth(-1)}
          style={styles.navigationButton}
        >
          <ChevronLeft size={20} color={theme.colors.text} />
        </Pressable>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.heading}>
          {label}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={() => changeMonth(1)}
          style={styles.navigationButton}
        >
          <ChevronRight size={20} color={theme.colors.text} />
        </Pressable>
      </View>
      <View style={styles.week}>
        {Array.from({ length: 7 }, (_, index) => (
          <Text key={index} style={styles.weekday}>
            {new Intl.DateTimeFormat(locale, { weekday: "short" }).format(
              new Date(2026, 0, 4 + index),
            )}
          </Text>
        ))}
      </View>
      {Array.from({ length: 6 }, (_, row) => (
        <View key={row} style={styles.week}>
          {calendarDays(month)
            .slice(row * 7, row * 7 + 7)
            .map((date) => {
              const isSelected = sameDay(date, selected);
              const isDisabled = matchesDate(date, disabled);
              return (
                <Pressable
                  key={date.getTime()}
                  accessibilityRole="button"
                  accessibilityLabel={new Intl.DateTimeFormat(locale, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }).format(date)}
                  accessibilityState={{ selected: isSelected, disabled: isDisabled }}
                  disabled={isDisabled}
                  onPress={() => onSelect?.(isSelected ? undefined : date)}
                  style={({ pressed }) => [
                    styles.day,
                    isSelected && styles.selected,
                    pressed && styles.pressed,
                    isDisabled && styles.disabled,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      date.getMonth() !== month.getMonth() && styles.outside,
                      sameDay(date, new Date()) && styles.today,
                      isSelected && styles.selectedText,
                    ]}
                  >
                    {date.getDate()}
                  </Text>
                </Pressable>
              );
            })}
        </View>
      ))}
    </View>
  );
};
const styles = StyleSheet.create({
  calendar: { width: 280, padding: 8, gap: 4 },
  navigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  navigationButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  heading: { color: theme.colors.text, fontSize: 14, fontWeight: "600" },
  week: { flexDirection: "row" },
  weekday: {
    width: "14.285714%",
    textAlign: "center",
    fontSize: 12,
    color: theme.colors.muted,
    paddingVertical: 4,
  },
  day: {
    width: "14.285714%",
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
  },
  dayText: { color: theme.colors.text, fontSize: 14 },
  selected: { backgroundColor: theme.colors.primary },
  selectedText: { color: theme.colors.onPrimary },
  pressed: { opacity: 0.65 },
  disabled: { opacity: 0.35 },
  outside: { color: theme.colors.muted },
  today: { fontWeight: "700", textDecorationLine: "underline" },
});
