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
  red: "bg-[#f4e5df] text-[#a84235]",
  green: "bg-[#e5ebe5] text-[#4d6857]",
  sand: "bg-[#eee7d8] text-[#886132]",
} as const;

export const MetricCard = ({ label, value, detail, tone = "red" }: MetricCardProps) => (
  <View className="min-h-[126px] flex-1 rounded-2xl border border-[#ded7ca] bg-[#fffcf6] p-4 shadow-sm">
    <Text className="text-[10px] font-bold tracking-[1.5px] text-[#79766f]">{label}</Text>
    <AnimatedNumber
      className={`mt-3 text-3xl font-bold tracking-tight ${tones[tone].split(" ").at(-1)}`}
      value={value}
    />
    <Text className="mt-1 text-xs leading-4 text-[#686d70]">{detail}</Text>
  </View>
);
