import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { APP_BRAND_NAME, BRAND_PALETTE, type UserRole } from '@rostersport/shared';
import { clearTokens, getToken, mobileApi, saveTokens } from './src/lib/api';
import { registerExpoPushNotifications } from './src/lib/push';
import { OfficialScreen } from './src/screens/OfficialScreen';
import { TeamMobileScreen } from './src/screens/TeamMobileScreen';
import { PlayerMobileScreen } from './src/screens/PlayerMobileScreen';
import { WebRedirectNoticeScreen } from './src/screens/WebRedirectNoticeScreen';

interface SessionUser {
  id: string;
  email: string;
  nombre: string;
  rol: UserRole;
}

export default function App() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [publicTorneos, setPublicTorneos] = useState<
    Array<{ id: string; folio: string; nombre: string; temporada: string; deporte: { nombre: string } }>
  >([]);

  useEffect(() => {
    mobileApi<{ torneos: typeof publicTorneos }>('/api/public/tournaments')
      .then((d) => setPublicTorneos(d.torneos ?? []))
      .catch(() => undefined);

    getToken().then((t) => {
      if (!t) return;
      mobileApi<{ user: SessionUser }>('/api/auth/me')
        .then((d) => {
          setUser(d.user);
          void registerExpoPushNotifications();
        })
        .catch(() => void clearTokens());
    });
  }, []);

  const handleLogin = async () => {
    setError(null);
    try {
      const res = await mobileApi<{
        user: SessionUser;
        accessToken: string;
        refreshToken: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await saveTokens(res.accessToken, res.refreshToken);
      setUser(res.user);
      void registerExpoPushNotifications();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleLogout = async () => {
    await clearTokens();
    setUser(null);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      {user ? (
        user.rol === 'arbitro' ? (
          <OfficialScreen onLogout={handleLogout} />
        ) : user.rol === 'equipo' ? (
          <TeamMobileScreen onLogout={handleLogout} />
        ) : user.rol === 'jugador' ? (
          <PlayerMobileScreen onLogout={handleLogout} />
        ) : (
          <WebRedirectNoticeScreen rol={user.rol} onLogout={handleLogout} />
        )
      ) : (
        <ScrollView contentContainerStyle={styles.loginContent}>
          <View style={styles.hero}>
            <Text style={styles.heroBadge}>ANDROID & iOS · DEV BUILD</Text>
            <Text style={styles.heroTitle}>{APP_BRAND_NAME}</Text>
            <Text style={styles.heroSub}>
              Oficiales (offline + QR), Jugadores (credencial QR y cobros) y Equipos (cámara y roster).
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Iniciar Sesión</Text>
            <TextInput
              style={styles.input}
              placeholder="Correo electrónico"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={styles.input}
              placeholder="Contraseña"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            {error && <Text style={styles.errorText}>{error}</Text>}
            <TouchableOpacity style={styles.mintBtn} onPress={handleLogin}>
              <Text style={styles.mintBtnText}>Entrar</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Consulta Pública de Torneos</Text>
            {publicTorneos.map((t) => (
              <View key={t.id} style={styles.torneoRow}>
                <Text style={styles.folio}>{t.folio}</Text>
                <Text style={styles.bodyText}>
                  {t.nombre} ({t.temporada}) · {t.deporte.nombre}
                </Text>
              </View>
            ))}
            {publicTorneos.length === 0 && (
              <Text style={styles.muted}>Conecta con la API local para listar torneos públicos.</Text>
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BRAND_PALETTE.bgPrimary },
  loginContent: { padding: 18, gap: 16 },
  hero: { backgroundColor: BRAND_PALETTE.darkPrimary, borderRadius: 18, padding: 20, gap: 6 },
  heroBadge: { color: BRAND_PALETTE.accent, fontWeight: '800', fontSize: 11 },
  heroTitle: { color: '#FAF8EE', fontSize: 30, fontWeight: '900' },
  heroSub: { color: '#FAF8EECC', fontSize: 13 },
  card: { backgroundColor: BRAND_PALETTE.surfaceElevated, borderColor: BRAND_PALETTE.borderSoft, borderWidth: 1, borderRadius: 14, padding: 16, gap: 10 },
  cardTitle: { color: BRAND_PALETTE.darkPrimary, fontSize: 17, fontWeight: '800' },
  input: { backgroundColor: '#fff', borderColor: BRAND_PALETTE.borderSoft, borderWidth: 1, borderRadius: 10, padding: 12, color: BRAND_PALETTE.darkPrimary },
  mintBtn: { backgroundColor: BRAND_PALETTE.accent, paddingVertical: 13, borderRadius: 10, alignItems: 'center' },
  mintBtnText: { color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 14 },
  errorText: { color: '#B91C1C', fontSize: 12, fontWeight: '700' },
  torneoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  folio: { backgroundColor: BRAND_PALETTE.accent, color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 11, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  bodyText: { color: BRAND_PALETTE.darkPrimary, fontSize: 13, flex: 1 },
  muted: { color: '#17211E88', fontSize: 12 },
});
