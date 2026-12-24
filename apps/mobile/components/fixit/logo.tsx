import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';
import { Text } from '@/components/ui/text';

/** The FixIt mark: a house outline with a wrench, plus the wordmark. */
export function FixItLogo({ dark = false }: { dark?: boolean }) {
  const [foreground] = useCSSVariable(['--color-foreground']);
  // The walls are white on a dark background and navy on a light one; the roof and wrench are always orange.
  const walls = dark ? String(foreground ?? '#FFFFFF') : '#10294A';
  return (
    <View className="flex-row items-center gap-2">
      <Svg width={34} height={30} viewBox="0 0 100 90" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Path d="M3 43.9 50 3.5 96.8 43.9" stroke="#FF8120" strokeWidth={7} />
        <Path d="M16.3 36V86.2H84.4V36" stroke={walls} strokeWidth={8.2} />
        <Path d="M65.2 49A8.2 8.2 0 1 1 57 40.8" stroke="#FF8120" strokeWidth={7.4} />
        <Path d="M51.3 54.9 34.2 72.8" stroke="#FF8120" strokeWidth={7.4} />
      </Svg>
      <View className="gap-0">
        <View className="flex-row items-baseline">
          <Text className="text-[21px] font-bold leading-6 text-foreground">Fix</Text>
          <Text className="text-[21px] font-bold leading-6 text-accent">It</Text>
        </View>
        <Text className="text-[8px] font-bold tracking-[0.2em] text-primary">LOCAL SERVICES</Text>
      </View>
    </View>
  );
}
