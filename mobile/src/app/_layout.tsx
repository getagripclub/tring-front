import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

// The WebView screen already handles the safe area on both platforms.
export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Slot />
    </>
  );
}
