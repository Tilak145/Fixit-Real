import { Redirect, Stack } from 'expo-router';
import { config } from '@/lib/config';

/**
 * These screens are the starter kit's sample pages, with made-up data. They are
 * not part of FixIt, so a store build sends anyone who reaches one back to the
 * home tab. They stay available while developing and in the browser preview.
 */
export default function SampleScreensLayout() {
  if (!__DEV__ && !config.preview) return <Redirect href="/tabs" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
