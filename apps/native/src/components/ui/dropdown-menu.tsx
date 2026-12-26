import * as Menu from "@rn-primitives/dropdown-menu";
import { Check, Circle } from "lucide-react-native";
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, Text } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { theme } from "@/lib/theme";

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuGroup = Menu.Group;
export const DropdownMenuRadioGroup = Menu.RadioGroup;

export const DropdownMenuContent = ({
  style,
  align = "start",
  sideOffset = 6,
  ...props
}: ComponentProps<typeof Menu.Content>) => {
  const insets = useSafeAreaInsets();
  return (
    <Menu.Portal>
      <Menu.Overlay style={StyleSheet.absoluteFill}>
        <Menu.Content
          align={align}
          sideOffset={sideOffset}
          insets={{ ...insets, left: 12, right: 12 }}
          style={StyleSheet.flatten([styles.content, style])}
          {...props}
        />
      </Menu.Overlay>
    </Menu.Portal>
  );
};

export const DropdownMenuItem = ({
  children,
  style,
  disabled,
  onSelect,
  onPress,
  ...props
}: Omit<ComponentProps<typeof Menu.Item>, "children" | "style"> & {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  onSelect?: () => void;
}) => (
  <Menu.Item
    {...props}
    disabled={disabled}
    style={StyleSheet.flatten([styles.item, disabled && styles.disabled, style])}
    onPress={(event) => {
      onPress?.(event);
      if (!event.isDefaultPrevented()) onSelect?.();
    }}
  >
    {typeof children === "string" ? <Text style={styles.text}>{children}</Text> : children}
  </Menu.Item>
);

export const DropdownMenuCheckboxItem = ({
  children,
  style,
  disabled,
  ...props
}: Omit<ComponentProps<typeof Menu.CheckboxItem>, "children" | "style"> & {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) => (
  <Menu.CheckboxItem
    {...props}
    disabled={disabled}
    style={StyleSheet.flatten([styles.choice, disabled && styles.disabled, style])}
  >
    <Menu.ItemIndicator style={styles.indicator}>
      <Check size={16} color={theme.colors.text} />
    </Menu.ItemIndicator>
    {typeof children === "string" ? <Text style={styles.text}>{children}</Text> : children}
  </Menu.CheckboxItem>
);

export const DropdownMenuRadioItem = ({
  children,
  style,
  disabled,
  ...props
}: Omit<ComponentProps<typeof Menu.RadioItem>, "children" | "style"> & {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) => (
  <Menu.RadioItem
    {...props}
    disabled={disabled}
    style={StyleSheet.flatten([styles.choice, disabled && styles.disabled, style])}
  >
    <Menu.ItemIndicator style={styles.indicator}>
      <Circle size={8} fill={theme.colors.text} color={theme.colors.text} />
    </Menu.ItemIndicator>
    {typeof children === "string" ? <Text style={styles.text}>{children}</Text> : children}
  </Menu.RadioItem>
);

export const DropdownMenuLabel = ({ style, ...props }: ComponentProps<typeof Menu.Label>) => (
  <Menu.Label style={StyleSheet.flatten([styles.label, style])} {...props} />
);
export const DropdownMenuSeparator = ({
  style,
  ...props
}: ComponentProps<typeof Menu.Separator>) => (
  <Menu.Separator style={StyleSheet.flatten([styles.separator, style])} {...props} />
);

const styles = StyleSheet.create({
  content: {
    zIndex: 50,
    minWidth: 200,
    maxWidth: 320,
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius,
    padding: 4,
  },
  item: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: theme.spacing.medium,
    borderRadius: 6,
  },
  choice: {
    minHeight: 44,
    justifyContent: "center",
    paddingLeft: 36,
    paddingRight: theme.spacing.medium,
    borderRadius: 6,
  },
  indicator: { position: "absolute", left: 12, width: 16, alignItems: "center" },
  disabled: { opacity: 0.4 },
  text: { fontSize: theme.typography.body, color: theme.colors.text },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: theme.colors.muted,
    padding: theme.spacing.small,
  },
  separator: { height: 1, backgroundColor: theme.colors.border, marginVertical: 4 },
});
