import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { mobileApi } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerExpoPushNotifications(): Promise<string | null> {
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const tokenData = await Notifications.getExpoPushTokenAsync();
    const token = tokenData.data;

    await mobileApi('/api/auth/push-token', {
      method: 'POST',
      body: JSON.stringify({
        token,
        plataforma: Platform.OS === 'ios' ? 'ios' : 'android',
      }),
    });

    return token;
  } catch {
    return null;
  }
}
