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
  red: "bg-[#f7e5ef] text-[#b64f7d]",
  green: "bg-[#e5ebe5] text-[#4d6857]",
  sand: "bg-[#f3e4ee] text-[#a47891]",
} as const;

export const MetricCard = ({ label, value, detail, tone = "red" }: MetricCardProps) => (
  <View className="min-h-[126px] flex-1 rounded-2xl border border-[#e7d8e5] bg-[#fff9fc] p-4 shadow-sm">
    <Text className="text-[10px] font-bold tracking-[1.5px] text-[#89788a]">{label}</Text>
    <AnimatedNumber
      className={`mt-3 text-3xl font-bold tracking-tight ${tones[tone].split(" ").at(-1)}`}
      value={value}
    />
    <Text className="mt-1 text-xs leading-4 text-[#756c7c]">{detail}</Text>
  </View>
);
