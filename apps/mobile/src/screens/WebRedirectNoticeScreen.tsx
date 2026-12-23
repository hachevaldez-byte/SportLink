import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { APP_BRAND_NAME, BRAND_PALETTE, type UserRole } from '@rostersport/shared';
import { WEB_PORTAL_URL } from '../lib/api';

/**
 * Enforces exact separation between Web and Mobile App:
 * super_admin and organizador tournament/platform administration happens in Web.
 */
export function WebRedirectNoticeScreen({
  rol,
  onLogout,
}: {
  rol: UserRole;
  onLogout: () => void;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.badge}>{rol.toUpperCase()} · ADMINISTRACIÓN EN WEB</Text>
        <Text style={styles.title}>Usa el Portal Web de {APP_BRAND_NAME}</Text>
        <Text style={styles.desc}>
          La gestión administrativa completa (creación de torneos, rol semanal, revisión documental,
          cobros a equipos, suscripciones y disputas de bloqueo) se realiza exclusivamente desde la
          plataforma web para mayor precisión y comodidad.
        </Text>
        <TouchableOpacity
          style={styles.mintBtn}
          onPress={() => void Linking.openURL(WEB_PORTAL_URL)}
        >
          <Text style={styles.mintBtnText}>Abrir Portal Web</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.outlineBtn} onPress={onLogout}>
          <Text style={styles.outlineText}>Cerrar Sesión</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BRAND_PALETTE.bgPrimary, justifyContent: 'center', padding: 20 },
  card: { backgroundColor: BRAND_PALETTE.darkPrimary, borderRadius: 18, padding: 22, gap: 12 },
  badge: { color: BRAND_PALETTE.accent, fontWeight: '800', fontSize: 11 },
  title: { color: '#FAF8EE', fontSize: 24, fontWeight: '800' },
  desc: { color: '#FAF8EECC', fontSize: 14, lineHeight: 20 },
  mintBtn: { backgroundColor: BRAND_PALETTE.accent, paddingVertical: 12, borderRadius: 10, alignItems: 'center', marginTop: 6 },
  mintBtnText: { color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 13 },
  outlineBtn: { borderColor: '#FAF8EE55', borderWidth: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  outlineText: { color: '#FAF8EE', fontWeight: '700', fontSize: 13 },
});
