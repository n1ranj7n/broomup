import * as Notifications from 'expo-notifications';

/**
 * Local notifications for status changes (works in Expo Go). Remote push via Expo push tokens is a hook only:
 * registerForPush() stores nothing server-side yet (see CHANGELOG). Android remote push is not available in Expo Go.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function ensurePermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

export async function notify(title: string, body: string, data: Record<string, unknown> = {}): Promise<void> {
  try {
    if (!(await ensurePermission())) return;
    await Notifications.scheduleNotificationAsync({ content: { title, body, data }, trigger: null });
  } catch {
    // notifications are best-effort
  }
}
