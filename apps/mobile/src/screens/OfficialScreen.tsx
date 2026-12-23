import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { BRAND_PALETTE } from '@rostersport/shared';
import { mobileApi } from '../lib/api';
import {
  enqueueOfflineMatchReport,
  flushOfflineSyncQueue,
  getPendingSyncCount,
  loadCachedMatches,
  saveCachedMatches,
} from '../lib/offlineDb';

interface OfficialMatchItem {
  id: string;
  folio: string;
  jornadaNumero: number;
  estado: string;
  marcadorLocal: number;
  marcadorVisitante: number;
  torneo: { id: string; folio: string; nombre: string; estadisticasConfigJson: Record<string, boolean> };
  equipoLocal: { id: string; equipo: { folio: string; nombre: string } };
  equipoVisitante: { id: string; equipo: { folio: string; nombre: string } };
}

export function OfficialScreen({ onLogout }: { onLogout: () => void }) {
  const [matches, setMatches] = useState<OfficialMatchItem[]>([]);
  const [pendingSync, setPendingSync] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [qrResult, setQrResult] = useState<string | null>(null);

  const [editingMatch, setEditingMatch] = useState<OfficialMatchItem | null>(null);
  const [scoreLocal, setScoreLocal] = useState('0');
  const [scoreVisit, setScoreVisit] = useState('0');

  const syncDown = async () => {
    try {
      const res = await mobileApi<{ partidos: OfficialMatchItem[] }>('/api/officials/sync-bundle');
      setMatches(res.partidos ?? []);
      await saveCachedMatches(res.partidos as unknown as Array<{ id: string } & Record<string, unknown>>);
      setStatusMsg(`Agenda descargada (${res.partidos.length} partidos en caché offline).`);
    } catch {
      const cached = await loadCachedMatches<OfficialMatchItem>();
      setMatches(cached);
      setStatusMsg(`Modo Offline activo: mostrando ${cached.length} partidos desde SQLite local.`);
    }
    setPendingSync(await getPendingSyncCount());
  };

  useEffect(() => {
    void syncDown();
  }, []);

  const handleFlushQueue = async () => {
    const res = await flushOfflineSyncQueue();
    setPendingSync(await getPendingSyncCount());
    setStatusMsg(`Sincronización: ${res.synced} enviados, ${res.failed} pendientes.`);
    if (res.synced > 0) await syncDown();
  };

  const handleSaveMatch = async () => {
    if (!editingMatch) return;
    const payload = {
      marcadorLocal: Number(scoreLocal || 0),
      marcadorVisitante: Number(scoreVisit || 0),
      estado: 'JUGADO',
    };
    await enqueueOfflineMatchReport(editingMatch.id, payload);
    setEditingMatch(null);
    const flush = await flushOfflineSyncQueue();
    setPendingSync(await getPendingSyncCount());
    setStatusMsg(
      flush.synced > 0
        ? `Acta ${editingMatch.folio} publicada oficialmente en el servidor.`
        : `Sin conexión: acta ${editingMatch.folio} guardada en cola offline SQLite.`
    );
  };

  const handleBarcodeScanned = async (raw: string) => {
    setScannerOpen(false);
    try {
      const res = await mobileApi<{
        elegibleParaJugar: boolean;
        alertasBloqueo: string[];
        jugador: { folio: string; nombreCompleto: string; sinCurpValidada: boolean };
      }>('/api/officials/verify-qr', {
        method: 'POST',
        body: JSON.stringify({ qrPayload: raw }),
      });
      setQrResult(
        `${res.jugador.folio} — ${res.jugador.nombreCompleto}\nElegible: ${
          res.elegibleParaJugar ? 'SÍ ✓' : 'NO ✗'
        }${res.alertasBloqueo.length ? `\nAlertas: ${res.alertasBloqueo.join(', ')}` : ''}`
      );
    } catch (err) {
      setQrResult(`Error verificando QR: ${(err as Error).message}`);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.badge}>OFICIAL / ÁRBITRO · OFFLINE + QR</Text>
        <Text style={styles.title}>Panel de Campo</Text>
        <View style={styles.row}>
          <TouchableOpacity style={styles.mintBtn} onPress={handleFlushQueue}>
            <Text style={styles.mintBtnText}>Sincronizar ({pendingSync})</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.darkOutlineBtn}
            onPress={async () => {
              if (!permission?.granted) await requestPermission();
              setScannerOpen((v) => !v);
            }}
          >
            <Text style={styles.lightText}>{scannerOpen ? 'Cerrar Cámara' : 'Escanear QR'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.darkOutlineBtn} onPress={onLogout}>
            <Text style={styles.lightText}>Salir</Text>
          </TouchableOpacity>
        </View>
      </View>

      {statusMsg && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{statusMsg}</Text>
        </View>
      )}

      {scannerOpen && permission?.granted && (
        <View style={styles.cameraWrap}>
          <CameraView
            style={styles.camera}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => void handleBarcodeScanned(data)}
          />
        </View>
      )}

      {qrResult && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Resultado Verificación QR</Text>
          <Text style={styles.bodyText}>{qrResult}</Text>
        </View>
      )}

      {editingMatch && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Capturar Acta — {editingMatch.folio}</Text>
          <Text style={styles.bodyText}>
            {editingMatch.equipoLocal.equipo.nombre} vs {editingMatch.equipoVisitante.equipo.nombre}
          </Text>
          <View style={styles.row}>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={scoreLocal}
              onChangeText={setScoreLocal}
              placeholder="Local"
            />
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={scoreVisit}
              onChangeText={setScoreVisit}
              placeholder="Visitante"
            />
          </View>
          <View style={styles.row}>
            <TouchableOpacity style={styles.mintBtn} onPress={handleSaveMatch}>
              <Text style={styles.mintBtnText}>Finalizar Acta (Offline/Online)</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => setEditingMatch(null)}>
              <Text style={styles.bodyText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {matches.map((m) => (
        <View key={m.id} style={styles.card}>
          <Text style={styles.folio}>{m.folio} · J{m.jornadaNumero} · {m.estado}</Text>
          <Text style={styles.cardTitle}>
            {m.equipoLocal.equipo.nombre} ({m.marcadorLocal}) vs ({m.marcadorVisitante}){' '}
            {m.equipoVisitante.equipo.nombre}
          </Text>
          <Text style={styles.muted}>{m.torneo.folio} {m.torneo.nombre}</Text>
          <TouchableOpacity
            style={[styles.mintBtn, { marginTop: 10 }]}
            onPress={() => {
              setEditingMatch(m);
              setScoreLocal(String(m.marcadorLocal));
              setScoreVisit(String(m.marcadorVisitante));
            }}
          >
            <Text style={styles.mintBtnText}>Capturar Resultado y Estadísticas</Text>
          </TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BRAND_PALETTE.bgPrimary },
  content: { padding: 16, gap: 12 },
  header: { backgroundColor: BRAND_PALETTE.darkPrimary, borderRadius: 16, padding: 16, gap: 8 },
  badge: { color: BRAND_PALETTE.accent, fontWeight: '800', fontSize: 11 },
  title: { color: '#FAF8EE', fontSize: 24, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  mintBtn: { backgroundColor: BRAND_PALETTE.accent, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  mintBtnText: { color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 12 },
  darkOutlineBtn: { borderColor: '#FAF8EE55', borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  secondaryBtn: { borderColor: BRAND_PALETTE.borderSoft, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  lightText: { color: '#FAF8EE', fontWeight: '700', fontSize: 12 },
  banner: { backgroundColor: '#15D49D33', borderColor: BRAND_PALETTE.accent, borderWidth: 1, padding: 12, borderRadius: 10 },
  bannerText: { color: BRAND_PALETTE.darkPrimary, fontWeight: '700', fontSize: 12 },
  cameraWrap: { height: 260, borderRadius: 14, overflow: 'hidden' },
  camera: { flex: 1 },
  card: { backgroundColor: BRAND_PALETTE.surfaceElevated, borderColor: BRAND_PALETTE.borderSoft, borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
  cardTitle: { color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 16 },
  folio: { color: BRAND_PALETTE.darkPrimary, backgroundColor: BRAND_PALETTE.accent, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, fontWeight: '800', fontSize: 11 },
  bodyText: { color: BRAND_PALETTE.darkPrimary, fontSize: 13 },
  muted: { color: '#17211E99', fontSize: 12 },
  input: { flex: 1, backgroundColor: '#fff', borderColor: BRAND_PALETTE.borderSoft, borderWidth: 1, borderRadius: 8, padding: 10, color: BRAND_PALETTE.darkPrimary },
});
