import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { BRAND_PALETTE } from '@rostersport/shared';
import { mobileApi } from '../lib/api';

interface TeamSummary {
  equipo: { folio: string; nombre: string };
  categorias: Array<{ id: string; nombre: string; rama: string; torneo: { nombre: string } | null }>;
  bancoJugadores: Array<{ jugador: { id: string; folio: string; nombreCompleto: string; sinCurpValidada: boolean } }>;
}

export function TeamMobileScreen({ onLogout }: { onLogout: () => void }) {
  const [data, setData] = useState<TeamSummary | null>(null);
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [telefono, setTelefono] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('2004-06-15');
  const [curp, setCurp] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await mobileApi<TeamSummary>('/api/teams/my');
    setData(res);
  };

  useEffect(() => {
    void load();
  }, []);

  const capturePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setMsg('Se requiere permiso de cámara para tomar la foto del jugador.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
      setMsg('Foto capturada y lista para subir.');
    }
  };

  const quickRegister = async () => {
    try {
      await mobileApi('/api/teams/players', {
        method: 'POST',
        body: JSON.stringify({
          nombreCompleto,
          telefono,
          fechaNacimiento,
          sexo: 'M',
          tipoSangre: 'O+',
          curp,
          sinCurp: false,
        }),
      });
      setNombreCompleto('');
      setCurp('');
      setTelefono('');
      setPhotoUri(null);
      setMsg('Jugador registrado correctamente en el banco del club.');
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.badge}>EQUIPO / CLUB · {data?.equipo.folio ?? ''}</Text>
        <Text style={styles.title}>{data?.equipo.nombre ?? 'Mi Club'}</Text>
        <TouchableOpacity style={styles.outlineBtn} onPress={onLogout}>
          <Text style={styles.lightText}>Cerrar sesión</Text>
        </TouchableOpacity>
      </View>

      {msg && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{msg}</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Alta / Vínculo Rápido con Cámara</Text>
        <TextInput style={styles.input} placeholder="Nombre completo" value={nombreCompleto} onChangeText={setNombreCompleto} />
        <TextInput style={styles.input} placeholder="Teléfono" value={telefono} onChangeText={setTelefono} />
        <TextInput style={styles.input} placeholder="Fecha Nac (YYYY-MM-DD)" value={fechaNacimiento} onChangeText={setFechaNacimiento} />
        <TextInput style={styles.input} placeholder="CURP (18 caracteres)" autoCapitalize="characters" value={curp} onChangeText={setCurp} />
        <View style={styles.row}>
          <TouchableOpacity style={styles.secondaryBtn} onPress={capturePhoto}>
            <Text style={styles.bodyText}>{photoUri ? 'Foto lista ✓' : 'Tomar Foto / Doc'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.mintBtn} onPress={quickRegister}>
            <Text style={styles.mintBtnText}>Guardar Jugador</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Banco del Club ({data?.bancoJugadores.length ?? 0})</Text>
        {(data?.bancoJugadores ?? []).map((b) => (
          <View key={b.jugador.id} style={styles.listRow}>
            <Text style={styles.folio}>{b.jugador.folio}</Text>
            <Text style={styles.bodyText}>{b.jugador.nombreCompleto}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BRAND_PALETTE.bgPrimary },
  content: { padding: 16, gap: 12 },
  header: { backgroundColor: BRAND_PALETTE.darkPrimary, borderRadius: 16, padding: 16, gap: 6 },
  badge: { color: BRAND_PALETTE.accent, fontWeight: '800', fontSize: 11 },
  title: { color: '#FAF8EE', fontSize: 24, fontWeight: '800' },
  outlineBtn: { alignSelf: 'flex-start', borderColor: '#FAF8EE55', borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, marginTop: 4 },
  lightText: { color: '#FAF8EE', fontWeight: '700', fontSize: 12 },
  banner: { backgroundColor: '#15D49D33', borderColor: BRAND_PALETTE.accent, borderWidth: 1, padding: 12, borderRadius: 10 },
  bannerText: { color: BRAND_PALETTE.darkPrimary, fontWeight: '700', fontSize: 12 },
  card: { backgroundColor: BRAND_PALETTE.surfaceElevated, borderColor: BRAND_PALETTE.borderSoft, borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  cardTitle: { color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 16 },
  input: { backgroundColor: '#fff', borderColor: BRAND_PALETTE.borderSoft, borderWidth: 1, borderRadius: 8, padding: 10, color: BRAND_PALETTE.darkPrimary },
  row: { flexDirection: 'row', gap: 8 },
  mintBtn: { backgroundColor: BRAND_PALETTE.accent, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  mintBtnText: { color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 12 },
  secondaryBtn: { borderColor: BRAND_PALETTE.darkPrimary, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  bodyText: { color: BRAND_PALETTE.darkPrimary, fontSize: 13 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  folio: { backgroundColor: BRAND_PALETTE.accent, color: BRAND_PALETTE.darkPrimary, fontWeight: '800', fontSize: 11, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
});
