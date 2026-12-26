import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { TextProps, ViewProps } from "react-native";

import { theme } from "@/lib/theme";

export const Table = ({ style, ...props }: ViewProps) => (
  <ScrollView horizontal contentContainerStyle={styles.scrollContent}>
    <View role="table" style={[styles.table, style]} {...props} />
  </ScrollView>
);

export const TableHeader = ({ style, ...props }: ViewProps) => (
  <View role="rowgroup" style={[styles.header, style]} {...props} />
);

export const TableBody = (props: ViewProps) => <View role="rowgroup" {...props} />;

export const TableFooter = ({ style, ...props }: ViewProps) => (
  <View role="rowgroup" style={[styles.header, style]} {...props} />
);

export const TableRow = ({ style, ...props }: ViewProps) => (
  <View role="row" style={[styles.row, style]} {...props} />
);

export const TableHead = ({ style, ...props }: TextProps) => (
  <Text role="columnheader" style={[styles.cell, styles.heading, style]} {...props} />
);

export const TableCell = ({ style, ...props }: TextProps) => (
  <Text role="cell" style={[styles.cell, styles.text, style]} {...props} />
);

export const TableCaption = ({ style, ...props }: TextProps) => (
  <Text style={[styles.caption, style]} {...props} />
);

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1 },
  table: {
    flexGrow: 1,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: theme.colors.background,
  },
  header: { backgroundColor: theme.colors.surface },
  row: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  cell: { width: 160, flexGrow: 1, flexShrink: 0, padding: 12, fontSize: theme.typography.body },
  heading: { color: theme.colors.muted, fontWeight: "600" },
  text: { color: theme.colors.text },
  caption: { padding: 12, color: theme.colors.muted, fontSize: 14 },
});
