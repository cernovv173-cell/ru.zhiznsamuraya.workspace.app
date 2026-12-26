import * as DialogPrimitive from "@rn-primitives/dialog";
import type { ComponentProps } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";

import { theme } from "@/lib/theme";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export const DialogContent = ({
  style,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) => {
  const { height, width } = useWindowDimensions();
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay style={styles.overlay}>
        <DialogPrimitive.Content
          style={StyleSheet.flatten([
            styles.content,
            { width: Math.min(480, width - 48), maxHeight: height - 48 },
            style,
          ])}
          {...props}
        >
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </DialogPrimitive.Content>
      </DialogPrimitive.Overlay>
    </DialogPrimitive.Portal>
  );
};

export const DialogHeader = ({ style, ...props }: ComponentProps<typeof View>) => (
  <View style={StyleSheet.flatten([styles.header, style])} {...props} />
);
export const DialogFooter = ({ style, ...props }: ComponentProps<typeof View>) => (
  <View style={StyleSheet.flatten([styles.footer, style])} {...props} />
);
export const DialogTitle = ({ style, ...props }: ComponentProps<typeof DialogPrimitive.Title>) => (
  <DialogPrimitive.Title style={StyleSheet.flatten([styles.title, style])} {...props} />
);
export const DialogDescription = ({
  style,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) => (
  <DialogPrimitive.Description style={StyleSheet.flatten([styles.description, style])} {...props} />
);

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 50,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.overlay,
    padding: theme.spacing.large,
  },
  content: {
    overflow: "hidden",
    backgroundColor: theme.colors.background,
    borderRadius: theme.radius,
    borderColor: theme.colors.border,
    borderWidth: 1,
  },
  scroll: { flexGrow: 0 },
  body: { padding: theme.spacing.large, gap: theme.spacing.medium },
  header: { gap: theme.spacing.small },
  footer: {
    marginTop: theme.spacing.medium,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: theme.spacing.small,
  },
  title: { fontSize: 20, fontWeight: "600", color: theme.colors.text },
  description: { fontSize: theme.typography.body, color: theme.colors.muted },
});
