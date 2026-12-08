import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { Stack, router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../auth';
import { Button, Empty, Loading } from '../components/ui';
import { C, useTheme } from '../theme';
import { screenForLink } from '../push';
import { FONTS, HEADING } from '../components/Text';
import { LanguageProvider, tr, useLanguage } from '../i18n';

/** Tapping a notification opens the chat, placement or tab it is about. */
function NotificationOpener() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const link = response.notification.request.content.data?.link;
    const screen = screenForLink(link);
    Notifications.clearLastNotificationResponse();
    if (screen) router.push(screen);
    // A message from PairMundo can link to a web page.
    else if (/^https:\/\//.test(String(link || ''))) Linking.openURL(link).catch(() => {});
  }, [response]);
  return null;
}

/** Opening the app with no connection: the saved sign-in is kept, and "Try again" picks up where it left off. */
function Offline() {
  const { resume, signOut } = useAuth();
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const retry = async () => { setBusy(true); try { await resume(); } finally { setBusy(false); } };
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: t.bg }}>
      <Empty icon="cloud-offline-outline" title={tr("Can't connect")} text={tr("You're still signed in. Check your internet connection and try again.")}>
        <Button title={tr('Try again')} onPress={retry} loading={busy} />
        <Button title={tr('Sign out')} kind="ghost" small onPress={signOut} />
      </Empty>
    </View>
  );
}

function RootStack() {
  const { me, ready, offline } = useAuth();
  const { lang } = useLanguage();
  const t = useTheme();
  if (!ready) return <Loading />;
  // Still signed in on this phone, but the server couldn't be reached: say so, rather than showing the sign-in screen.
  if (offline && !me) return <Offline />;
  const signedIn = !!me;
  return (
    <>
    {signedIn && Platform.OS !== 'web' ? <NotificationOpener /> : null}
    {/* Keyed by language so every screen redraws in the new one. */}
    <Stack key={lang} screenOptions={{ headerTintColor: C.primary, headerStyle: { backgroundColor: t.bg }, headerShadowVisible: false, headerTitleStyle: { color: t.ink, fontFamily: HEADING, fontSize: 20 }, contentStyle: { backgroundColor: t.bg }, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ title: tr('Create account') }} />
        <Stack.Screen name="forgot" options={{ title: tr('Forgot password') }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="setup" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="user/[id]" options={{ title: '' }} />
        <Stack.Screen name="chat/[id]" options={{ title: tr('Chat') }} />
        <Stack.Screen name="placement/[id]" options={{ title: tr('Placement') }} />
        <Stack.Screen name="agreement/[id]" options={{ title: tr('Au pair agreement') }} />
        <Stack.Screen name="documents/[id]" options={{ title: tr('Visa documents') }} />
        <Stack.Screen name="new-placement/[id]" options={{ title: tr('Propose placement'), presentation: 'modal' }} />
        <Stack.Screen name="verify-email" options={{ title: tr('Confirm email') }} />
        <Stack.Screen name="family-pass" options={{ title: 'Family Pass', presentation: 'modal' }} />
        <Stack.Screen name="call" options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="account" options={{ title: tr('Account and safety') }} />
        <Stack.Screen name="meetup/[id]" options={{ title: tr('Meetup') }} />
        <Stack.Screen name="new-meetup" options={{ title: tr('Host a meetup'), presentation: 'modal' }} />
        <Stack.Screen name="community/index" options={{ title: tr('Your community') }} />
        <Stack.Screen name="community/qr/[id]" options={{ title: tr('Check-in QR code') }} />
      </Stack.Protected>
      <Stack.Screen name="programs/index" options={{ title: tr('Country programs') }} />
      <Stack.Screen name="programs/[code]" options={{ title: tr('Program') }} />
    </Stack>
    </>
  );
}

export default function RootLayout() {
  // Wait for the app's font so text doesn't jump; if it can't load, carry on with the system font.
  const [fontsLoaded, fontError] = useFonts(FONTS);
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <RootStack />
        </AuthProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
