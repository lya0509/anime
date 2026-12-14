import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Image,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ResizeMode, Video } from 'expo-av';
import { StatusBar } from 'expo-status-bar';
import { offlineManager, type OfflineEpisode } from './src/services/offlineManager';

const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://dts-contamination-sitemap-expenditures.trycloudflare.com/api/v1';

interface AnimeItem {
  id: string;
  title: string;
  poster: string;
  type: string;
}

export default function App() {
  const [tab, setTab] = useState<'home' | 'offline'>('home');
  const [lang, setLang] = useState<'en' | 'es'>('en');
  const [accent] = useState('#f47521');
  const [trending, setTrending] = useState<AnimeItem[]>([]);
  const [offlineList, setOfflineList] = useState<OfflineEpisode[]>([]);
  const [activeVideoUri, setActiveVideoUri] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/catalog/trending?lang=${lang}`)
      .then((r) => r.json())
      .then((d) => setTrending(d.trending ?? []))
      .catch(() => {});
  }, [lang]);

  useEffect(() => {
    if (tab === 'offline') {
      offlineManager.list().then(setOfflineList).catch(() => {});
    }
  }, [tab]);

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.brand}>ECHADO</Text>
        <View style={styles.langRow}>
          {(['en', 'es'] as const).map((code) => (
            <TouchableOpacity
              key={code}
              onPress={() => setLang(code)}
              style={[styles.langBtn, lang === code && { backgroundColor: accent }]}
            >
              <Text style={[styles.langText, lang === code && { color: '#0b0d12' }]}>
                {code.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {activeVideoUri && (
        <View style={styles.playerBox}>
          <Video
            source={{ uri: activeVideoUri }}
            style={styles.video}
            useNativeControls
            resizeMode={ResizeMode.CONTAIN}
            shouldPlay
          />
          <TouchableOpacity style={styles.closeBtn} onPress={() => setActiveVideoUri(null)}>
            <Text style={styles.closeText}>Cerrar reproductor</Text>
          </TouchableOpacity>
        </View>
      )}

      {tab === 'home' ? (
        <FlatList
          data={trending}
          numColumns={2}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.grid}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Image source={{ uri: item.poster }} style={styles.poster} />
              <Text numberOfLines={2} style={styles.cardTitle}>
                {item.title}
              </Text>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={offlineList}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.grid}
          ListEmptyComponent={
            <Text style={styles.empty}>No tienes episodios descargados aún.</Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.offlineRow}
              onPress={() => setActiveVideoUri(item.localUri)}
            >
              <Text style={styles.cardTitle}>
                {item.title} — Ep. {item.episodeNumber}
              </Text>
              <Text style={{ color: accent, fontWeight: '700' }}>Reproducir Offline</Text>
            </TouchableOpacity>
          )}
        />
      )}

      <View style={styles.tabBar}>
        <TouchableOpacity onPress={() => setTab('home')} style={styles.tabBtn}>
          <Text style={[styles.tabText, tab === 'home' && { color: accent }]}>Catálogo</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setTab('offline')} style={styles.tabBtn}>
          <Text style={[styles.tabText, tab === 'offline' && { color: accent }]}>
            Descargas Offline
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0d12' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  brand: { color: '#fff', fontSize: 20, fontWeight: '800', letterSpacing: 1 },
  langRow: { flexDirection: 'row', gap: 8 },
  langBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: '#141821' },
  langText: { color: '#9ca3af', fontWeight: '700' },
  playerBox: { padding: 12, backgroundColor: '#000' },
  video: { width: '100%', height: 220 },
  closeBtn: { marginTop: 8, alignSelf: 'flex-end' },
  closeText: { color: '#f47521', fontWeight: '700' },
  grid: { padding: 12, gap: 12 },
  card: { flex: 1, margin: 6, backgroundColor: '#141821', borderRadius: 12, overflow: 'hidden' },
  poster: { width: '100%', aspectRatio: 2 / 3 },
  cardTitle: { color: '#f3f4f6', fontSize: 13, fontWeight: '600', padding: 8 },
  offlineRow: {
    backgroundColor: '#141821',
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  empty: { color: '#9ca3af', textAlign: 'center', marginTop: 40 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#141821',
  },
  tabBtn: { flex: 1, padding: 16, alignItems: 'center' },
  tabText: { color: '#9ca3af', fontWeight: '700' },
});
