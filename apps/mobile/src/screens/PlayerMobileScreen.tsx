import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { BRAND_PALETTE } from '@rostersport/shared';
import { mobileApi, openInMapsApp } from '../lib/api';

interface PlayerMeMobile {
  jugador: {
    folio: string;
    nombreCompleto: string;
    tipoSangre: string;
    cargosJugador: Array<{ id: string; folio: string; concepto: string; saldoPendiente: number; estado: string }>;
  } | null;
  credencialDigital?: {
    folioJugador: string;
    nombreCompleto: string;
    tipoSangre: string;
    sinCurpValidada: boolean;
    qrPayload: string;
  };
  solicitudesOrigenPendientes?: Array<{ id: string; estado: string; equipo: { nombre: string; folio: string } }>;
  partidos?: Array<{
    id: string;
    folio: string;
    fechaHora: string | null;
    equipoLocal: { equipo: { nombre: string } };
    equipoVisitante: { equipo: { nombre: string } };
    sede: { nombre: string; lat: number; lng: number } | null;
  }>;
}

export function PlayerMobileScreen({ onLogout }: { onLogout: () => void }) {
  const [data, setData] = useState<PlayerMeMobile | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await mobileApi<PlayerMeMobile>('/api/players/me');
    setData(res);
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.badge}>CREDENCIAL DIGITAL · JUGADOR</Text>
        <Text style={styles.title}>{data?.credencialDigital?.nombreCompleto ?? 'Mi Perfil'}</Text>
        {data?.credencialDigital && (
          <View style={styles.qrBox}>
            <QRCode
              value={data.credencialDigital.qrPayload}
              size={150}
              color={BRAND_PALETTE.darkPrimary}
              backgroundColor="#FAF8EE"
            />
            <Text style={styles.folio}>{data.credencialDigital.folioJugador}</Text>
            <Text style={styles.muted}>Sangre: {data.credencialDigital.tipoSangre}</Text>
          </View>
        )}
        <TouchableOpacity style={styles.outlineBtn} onPress={onLogout}>
          <Text style={styles.lightText}>Cerrar sesión</Text>
        </TouchableOpacity>
      </View>

      {msg && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{msg}</Text>
        </View>
      )}

      {(data?.solicitudesOrigenPendientes?.length ?? 0) > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Solicitudes de Vínculo / Nuevo Origen</Text>
          {data!.solicitudesOrigenPendientes!.map((s) => (
            <View key={s.id} style={styles.rowBetween}>
              <Text style={styles.bodyText}>{s.equipo.nombre} ({s.equipo.folio})</Text>
              <TouchableOpacity
                style={styles.mintBtn}
                onPress={async () => {
                  const url =
                    s.estado === 'PENDIENTE_JUGADOR'
                      ? `/api/players/requests/${s.id}/respond`
                      : `/api/players/origin-transfer/${s.id}/accept`;
                  await mobileApi(url, { method: 'POST', body: JSON.stringify({ aceptar: true }) });
                  setMsg('Confirmación enviada.');
                  await load();
                }}
              >
                <Text style={styles.mintBtnText}>Aceptar</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Mis Partidos y Sedes</Text>
        {(data?.partidos ?? []).map((p) => (
          <View key={p.id} style={styles.matchItem}>
            <Text style={styles.bodyBold}>
              {p.folio} · {p.equipoLocal.equipo.nombre} vs {p.equipoVisitante.equipo.nombre}
            </Text>
            {p.sede && (
              <View style={styles.mapRow}>
                <TouchableOpacity onPress={() => openInMapsApp('google', p.sede!.lat, p.sede!.lng, p.sede!.nombre)}>
                  <Text style={styles.mapLink}>Google Maps</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openInMapsApp('waze', p.sede!.lat, p.sede!.lng, p.sede!.nombre)}>
                  <Text style={styles.mapLink}>Waze</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openInMapsApp('apple', p.sede!.lat, p.sede!.lng, p.sede!.nombre)}>
                  <Text style={styles.mapLink}>Apple Maps</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Mis Cobros y Abonos Privados</Text>
        {(data?.jugador?.cargosJugador ?? []).map((c) => (
          <View key={c.id} style={styles.rowBetween}>
            <Text style={styles.bodyText}>
              {c.folio} · {c.concepto}
            </Text>
            <Text style={styles.bodyBold}>
              ${c.saldoPendiente.toFixed(2)} ({c.estado})
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BRAND_PALETTE.bgPrimary },
  content: { padding: 16, gap: 12 },
  header: { backgroundColor: BRAND_PALETTE.darkPrimary, borderRadius: 16, padding: 18, alignItems: 'center', gap: 8 },
  badge: { color: BRAND_PALETTE.accent, fontWeight: '800', fontSize: 11 },
  title: { color: '#FAF8EE', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  qrBox: { backgroundColor: '#FAF8EE', padding: 14, borderRadius: 14, alignItems: 'center', gap: 6, marginVertical: 6 },
  folio: { backgroundColor: BRAND_PALETTE.accent, color: BRAND_PALETTE.darkPrimary, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6, fontSize: 12 },
  outlineBtn: { borderColor: '#FAF8EE55', borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  lightText: { color: '#FAF8EE', fontWeight: '700', fontSize: 12 },
  banner: { backgroundColor: '#15D49D33', borderColor: BRAND_PALETTE.accent, borderWidth: 1, padding: 12, borderRadius: 10 },
  bannerText: { color: BRAND_PALETTE.darkPrimary, fontWeight: '700', fontSize: 12 },
  card: { backgroundColor: BRAND_PALETTE.surfaceElevated, borderColor: BRAND_PALETTE.borderSoft, borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  cardTitle: { color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 16 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  bodyText: { color: BRAND_PALETTE.darkPrimary, fontSize: 13 },
  bodyBold: { color: BRAND_PALETTE.darkPrimary, fontSize: 13, fontWeight: '700' },
  muted: { color: '#17211E99', fontSize: 12 },
  mintBtn: { backgroundColor: BRAND_PALETTE.accent, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  mintBtnText: { color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 12 },
  matchItem: { borderBottomColor: BRAND_PALETTE.borderSoft, borderBottomWidth: 1, paddingBottom: 8, gap: 4 },
  mapRow: { flexDirection: 'row', gap: 12 },
  mapLink: { color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 12, textDecorationLine: 'underline' },
});
