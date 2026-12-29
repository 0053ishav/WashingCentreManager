import { ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as RouterThemeProvider,
  type Href,
  useLocalSearchParams,
  useRouter,
  useSegments,
} from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { AppState, ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import 'react-native-reanimated';

import { AppThemeProvider, useAppTheme } from '@/theme';
import { SupabaseProvider, useSupabase } from '@/providers/supabase-provider';
import { WorkspaceProvider, useWorkspace } from '@/providers/workspace-provider';
import { PendingInvitationProvider, usePendingInvitation } from '@/providers/pending-invitation-provider';
import { AppAlert, type AppAlertConfig } from '@/components/AppAlert';
import PlayUpdates from '@/modules/play-updates/src';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

const clerkPublishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      refetchOnMount: true,
    },
  },
});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  if (!clerkPublishableKey || !supabaseUrl || !supabasePublishableKey) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>App configuration required</Text>
        <Text style={styles.message}>
          Add EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, EXPO_PUBLIC_SUPABASE_URL, and
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to apps/mobile/.env.
        </Text>
      </View>
    );
  }

  return (
    <ClerkProvider publishableKey={clerkPublishableKey} tokenCache={tokenCache}>
      <AppThemeProvider>
        <QueryClientProvider client={queryClient}>
          <SupabaseProvider>
            <PendingInvitationProvider>
              <WorkspaceProvider>
                <RootLayoutNav />
              </WorkspaceProvider>
            </PendingInvitationProvider>
          </SupabaseProvider>
        </QueryClientProvider>
      </AppThemeProvider>
    </ClerkProvider>
  );
}

function RootLayoutNav() {
  const { colorScheme, colors, isReady } = useAppTheme();
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false });
  const { isLoading: workspaceLoading, memberships, activeMembership, error: workspaceError, refresh: refreshMemberships } = useWorkspace();
  const supabase = useSupabase();
  const { token: pendingInviteToken, isReady: pendingInviteReady, setToken: setPendingInviteToken } = usePendingInvitation();
  const routeParams = useLocalSearchParams<{ token?: string }>();
  const segments = useSegments();
  const router = useRouter();
  const firstSegment = segments[0] as string | undefined;
  const [updateAlert, setUpdateAlert] = useState<AppAlertConfig | null>(null);
  const [reminderAlert, setReminderAlert] = useState<AppAlertConfig | null>(null);
  const reminderCheckInFlight = useRef(false);
  const updateCheckInFlight = useRef(false);

  useEffect(() => {
    const checkForPlayUpdate = async () => {
      if (__DEV__) return;
      if (updateCheckInFlight.current) return;
      updateCheckInFlight.current = true;

      try {
        const update = await PlayUpdates.checkForUpdate();
        if (!update.updateAvailable || !update.storeVersion || !update.flexibleAllowed) return;

        const storeVersion = String(update.storeVersion);
        const dismissedVersion = await SecureStore.getItemAsync('wcm.dismissedPlayUpdateVersion');
        if (dismissedVersion === storeVersion) return;

        setUpdateAlert({
          title: 'New version available',
          message: 'A newer version of Washing Centre Manager is available on Google Play. Update now to get the latest improvements.',
          variant: 'info',
          buttons: [
            {
              text: 'Later',
              style: 'cancel',
              onPress: () => {
                void SecureStore.setItemAsync('wcm.dismissedPlayUpdateVersion', storeVersion);
              },
            },
            {
              text: 'Update now',
              onPress: () => {
                void PlayUpdates.startFlexibleUpdate().then((started) => {
                  if (!started) {
                    setUpdateAlert({
                      title: 'Unable to start update',
                      message: 'Google Play could not start the update. Please try again later.',
                      variant: 'warning',
                    });
                  }
                }).catch((error) => {
                  console.warn('Could not start Google Play update:', error);
                  setUpdateAlert({
                    title: 'Unable to start update',
                    message: 'Google Play could not start the update. Please try again later.',
                    variant: 'warning',
                  });
                });
              },
            },
          ],
        });
      } catch (error) {
        // Update checks must never prevent the app from opening.
        console.warn('Google Play update check failed:', error);
      } finally {
        updateCheckInFlight.current = false;
      }
    };

    const checkForCustomerReminders = async () => {
      const workspaceId = activeMembership?.workspace_id;
      if (!workspaceId || reminderCheckInFlight.current) return;
      reminderCheckInFlight.current = true;
      try {
        const localNow = new Date();
        const today = [localNow.getFullYear(), String(localNow.getMonth() + 1).padStart(2, '0'), String(localNow.getDate()).padStart(2, '0')].join('-');
        const key = `wcm.reminderAlert.${workspaceId}.${today}`;
        if (await SecureStore.getItemAsync(key)) return;
        const { data: dueRows, error } = await supabase
          .from('customer_reminders')
          .select('customer_id')
          .eq('workspace_id', workspaceId)
          .eq('status', 'due');
        if (error) throw error;
        const customerIds = [...new Set((dueRows ?? []).map((row) => row.customer_id))];
        if (!customerIds.length) return;
        const [customersResult, preferencesResult] = await Promise.all([
          supabase.from('customers').select('id').eq('workspace_id', workspaceId).in('id', customerIds).is('archived_at', null),
          supabase.from('customer_reminder_preferences').select('customer_id, reminders_enabled, opted_out_at').eq('workspace_id', workspaceId).in('customer_id', customerIds),
        ]);
        if (customersResult.error) throw customersResult.error;
        if (preferencesResult.error) throw preferencesResult.error;
        const paused = new Set((preferencesResult.data ?? []).filter((item) => !item.reminders_enabled || item.opted_out_at).map((item) => item.customer_id));
        const activeCustomerIds = new Set((customersResult.data ?? []).map((item) => item.id));
        const count = customerIds.filter((id) => activeCustomerIds.has(id) && !paused.has(id)).length;
        if (count > 0) {
          await SecureStore.setItemAsync(key, 'shown');
          setReminderAlert({
            title: `${count} customer follow-up${count === 1 ? '' : 's'} due`,
            message: 'Your customer revisit reminders are ready. Follow up to encourage their next visit.',
            variant: 'info',
            buttons: [
              { text: 'Later', style: 'cancel' },
              { text: 'View reminders', onPress: () => router.push('/reminders') },
            ],
          });
        }
      } catch (error) {
        console.warn('Customer reminder check failed:', error);
      } finally {
        reminderCheckInFlight.current = false;
      }
    };

    void checkForPlayUpdate();
    void checkForCustomerReminders();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;

      void checkForPlayUpdate();
      void checkForCustomerReminders();

      // Revalidate access before refreshing workspace-scoped data.
      void (async () => {
        await refreshMemberships();
        await queryClient.invalidateQueries({
          predicate: (query) =>
            query.queryKey[0] !== 'workspace-memberships' && query.isActive(),
          refetchType: 'active',
        });
      })();
    });

    return () => subscription.remove();
  }, [activeMembership?.workspace_id, queryClient, refreshMemberships, router, supabase]);

  useEffect(() => {
    if (firstSegment === 'invite' && typeof routeParams.token === 'string' && routeParams.token) {
      void setPendingInviteToken(routeParams.token);
    }
  }, [firstSegment, routeParams.token, setPendingInviteToken]);

  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn) {
      if (firstSegment !== '(auth)' && firstSegment !== 'invite') router.replace('/(auth)' as Href);
      return;
    }

    if (!pendingInviteReady || workspaceLoading) return;

    if (pendingInviteToken) {
      if (firstSegment !== 'invite') {
        router.replace({ pathname: '/invite/[token]', params: { token: pendingInviteToken } } as Href);
      }
      return;
    }

    if (firstSegment === 'invite') return;

    if (workspaceError) {
      if (firstSegment !== 'workspace-error') router.replace('/workspace-error' as Href);
      return;
    }

    if (memberships.length === 0) {
      if (firstSegment !== 'onboarding') router.replace('/onboarding' as Href);
      return;
    }

    if (
      firstSegment === '(auth)' ||
      firstSegment === 'onboarding' ||
      firstSegment === 'workspace-error' ||
      firstSegment === undefined
    ) {
      router.replace('/(tabs)' as Href);
    }
  }, [
    firstSegment,
    isLoaded,
    pendingInviteReady,
    pendingInviteToken,
    routeParams.token,
    setPendingInviteToken,
    isSignedIn,
    memberships.length,
    router,
    workspaceError,
    workspaceLoading,
  ]);

  // Keep the auth route from mounting for a signed-in user while Expo Router
  // applies the redirect to the authenticated area.
  const isRedirectingSignedInUser =
    isSignedIn && (firstSegment === '(auth)' || firstSegment === undefined);

  if (
    !isReady ||
    !isLoaded ||
    !pendingInviteReady ||
    (isSignedIn && workspaceLoading) ||
    isRedirectingSignedInUser
  ) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const routerTheme = {
    ...(colorScheme === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      ...(colorScheme === 'dark' ? DarkTheme.colors : DefaultTheme.colors),
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };

  return (
    <RouterThemeProvider value={routerTheme}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <AppAlert alert={updateAlert} onDismiss={() => setUpdateAlert(null)} />
      <AppAlert alert={reminderAlert} onDismiss={() => setReminderAlert(null)} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="workspace-error" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="new-wash" options={{ title: "New wash" }} />
        <Stack.Screen name="wash/[id]" options={{ title: "Wash details" }} />
        <Stack.Screen name="services" options={{ title: "Manage services" }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
        <Stack.Screen name="workspace-details" options={{ title: 'Workspace' }} />
        <Stack.Screen name="team-members" options={{ title: 'Team Members' }} />
        <Stack.Screen name="invite/[token]" options={{ title: 'Workspace invitation' }} />
        <Stack.Screen name="about" options={{ title: 'About' }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      </Stack>
    </RouterThemeProvider>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
    color: '#111827',
  },
  message: {
    color: '#4b5563',
    textAlign: 'center',
    lineHeight: 22,
  },
});
