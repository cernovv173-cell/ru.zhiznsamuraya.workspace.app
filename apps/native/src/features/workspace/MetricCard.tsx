import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber";

type MetricCardProps = {
  label: string;
  value: number;
  detail: string;
  tone?: "red" | "green" | "sand";
};

const tones = {
  red: "bg-[#f7e9e2] text-[#963d32]",
  green: "bg-[#e9eee5] text-[#4c7157]",
  sand: "bg-[#f2ebdc] text-[#8e693c]",
} as const;

export const MetricCard = ({ label, value, detail, tone = "red" }: MetricCardProps) => (
  <View className="min-h-[126px] flex-1 rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4 shadow-sm">
    <Text className="text-[10px] font-bold tracking-[1.5px] text-[#838178]">{label}</Text>
    <AnimatedNumber className={`mt-3 text-3xl font-bold tracking-tight ${tones[tone].split(" ").at(-1)}`} value={value} />
    <Text className="mt-1 text-xs leading-4 text-[#77776f]">{detail}</Text>
  </View>
);
