import * as SecureStore from 'expo-secure-store';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

const DEFAULT_API = Platform.OS === 'android' ? 'http://10.0.2.2:4001' : 'http://localhost:4001';
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API;
export const WEB_PORTAL_URL = process.env.EXPO_PUBLIC_WEB_URL ?? 'http://localhost:5173';

const ACCESS_KEY = 'rs_mobile_access_token';
const REFRESH_KEY = 'rs_mobile_refresh_token';

export async function saveTokens(access: string, refresh?: string) {
  await SecureStore.setItemAsync(ACCESS_KEY, access);
  if (refresh) await SecureStore.setItemAsync(REFRESH_KEY, refresh);
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

export async function clearTokens() {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export async function mobileApi<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    let msg = `Error HTTP ${res.status}`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) msg = json.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export function openInMapsApp(provider: 'google' | 'waze' | 'apple', lat: number, lng: number, label?: string) {
  const q = encodeURIComponent(label || `${lat},${lng}`);
  const url =
    provider === 'waze'
      ? `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`
      : provider === 'apple'
      ? `https://maps.apple.com/?ll=${lat},${lng}&q=${q}`
      : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  void Linking.openURL(url);
}
