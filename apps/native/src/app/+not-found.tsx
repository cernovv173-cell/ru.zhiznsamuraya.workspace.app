import { Link } from "expo-router";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

const NotFound = () => (
  <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
    <Text role="heading" className="text-xl font-semibold">
      Page not found
    </Text>
    <Link href="/" replace asChild>
      <Button>
        <Text>Back to home</Text>
      </Button>
    </Link>
  </View>
);

export default NotFound;
