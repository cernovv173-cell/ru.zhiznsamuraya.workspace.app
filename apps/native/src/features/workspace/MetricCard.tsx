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
  red: "bg-[#f7e7dc] text-[#a13a30]",
  green: "bg-[#e7eee3] text-[#416b5b]",
  sand: "bg-[#efe5d3] text-[#92703e]",
} as const;

export const MetricCard = ({ label, value, detail, tone = "red" }: MetricCardProps) => (
  <View className="min-h-[126px] flex-1 rounded-2xl border border-[#e7dcc9] bg-[#fffaf1] p-4 shadow-sm">
    <Text className="text-[10px] font-bold tracking-[1.5px] text-[#8a806e]">{label}</Text>
    <AnimatedNumber
      className={`mt-3 text-3xl font-bold tracking-tight ${tones[tone].split(" ").at(-1)}`}
      value={value}
    />
    <Text className="mt-1 text-xs leading-4 text-[#756d62]">{detail}</Text>
  </View>
);
