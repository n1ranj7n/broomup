import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Archivo_600SemiBold, Archivo_800ExtraBold } from '@expo-google-fonts/archivo';
import { ReadexPro_400Regular, ReadexPro_500Medium, ReadexPro_600SemiBold } from '@expo-google-fonts/readex-pro';
import { theme } from '@broomup/shared';
import { initI18n } from '../src/i18n';
import { StoreProvider, useStore } from '../src/lib/store';

function Gate() {
  const { ready, session } = useStore();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (!ready) return;
    const onWelcome = segments[0] === 'welcome';
    if (!session && !onWelcome) router.replace('/welcome');
    if (session && onWelcome) router.replace('/');
  }, [ready, session, segments, router]);
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.salt } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="welcome" />
      <Stack.Screen name="camera" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      <Stack.Screen name="confirm" />
      <Stack.Screen name="queued" />
      <Stack.Screen name="report/[id]" />
    </Stack>
  );
}

export default function RootLayout() {
  const [i18nReady, setI18nReady] = useState(false);
  const [fontsLoaded] = useFonts({ Archivo_600SemiBold, Archivo_800ExtraBold, ReadexPro_400Regular, ReadexPro_500Medium, ReadexPro_600SemiBold });
  useEffect(() => { initI18n().finally(() => setI18nReady(true)); }, []);
  if (!fontsLoaded || !i18nReady) return <View style={{ flex: 1, backgroundColor: theme.colors.ink }} />;
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <Gate />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
