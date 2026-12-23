const API_BASE = import.meta.env.VITE_API_URL ?? '';

export function getStoredToken(): string | null {
  return localStorage.getItem('rs_access_token');
}

export function setStoredTokens(access: string, refresh?: string) {
  localStorage.setItem('rs_access_token', access);
  if (refresh) localStorage.setItem('rs_refresh_token', refresh);
}

export function clearStoredTokens() {
  localStorage.removeItem('rs_access_token');
  localStorage.removeItem('rs_refresh_token');
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (!res.ok) {
    let msg = `Error HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) msg = data.error;
    } catch {
      // ignore non-json error
    }
    throw new Error(msg);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.blob()) as unknown as T;
}

export async function downloadProtectedFile(path: string, filename: string) {
  const blob = await apiRequest<Blob>(path, { method: 'GET' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function buildExternalMapLinks(lat: number, lng: number, label?: string) {
  const q = encodeURIComponent(label || `${lat},${lng}`);
  return {
    googleMaps: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    waze: `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`,
    appleMaps: `https://maps.apple.com/?ll=${lat},${lng}&q=${q}`,
  };
}
