import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, Linking, Alert, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from './api';
import { useVoice } from './voice';
import { C, s, Chip, SearchField, Btn, fmtDay } from './ui';

const KINDS = ['expo', 'summit', 'convention', 'conference', 'meeting'];

// Search bar for expos, summits, conventions and meetings found in the knowledge vault.
// manage: owners and managers can pull events out of their vault and set them public or private.
export default function EventsTab({ me, lang, onLocked, manage }) {
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('');
  const [kind, setKind] = useState('');
  const [when, setWhen] = useState('recent');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [topics, setTopics] = useState(null);
  const personal = me.role === 'personal';
  const voice = useVoice(lang.code, setQ);

  const load = useCallback(() => {
    setBusy(true);
    api(`/events?q=${encodeURIComponent(q)}&scope=${scope}&kind=${kind}&when=${when}`).then(setRows).catch(() => {}).finally(() => setBusy(false));
  }, [q, scope, kind, when]);
  useEffect(() => { const t = setTimeout(load, 400); return () => clearTimeout(t); }, [q, scope, kind, when]);

  const mic = () => (me.features.voice ? voice.toggle() : onLocked('voice'));
  const star = async (e) => {
    if (!me.features.favorites) return onLocked('favorites');
    try { await api(`/events/${e.id}/fav`, e.fav ? 'DELETE' : 'POST'); load(); } catch (x) { Alert.alert(x.message); }
  };
  const openExtract = async () => {
    if (topics) return setTopics(null);
    const src = await api('/sources').catch(() => []);
    setTopics([...new Set(src.map((x) => x.topic))]);
  };
  const extract = async (topic) => {
    try {
      Alert.alert('Reading your vault…', 'This can take a few seconds.');
      const r = await api('/events/extract', 'POST', { topic });
      Alert.alert(r.added ? `${r.added} event${r.added > 1 ? 's' : ''} added` : 'No new events found');
      setTopics(null); load();
    } catch (x) { Alert.alert(x.message); }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', padding: 14, paddingBottom: 6, gap: 8, alignItems: 'center' }}>
        <SearchField style={{ flex: 1 }} placeholder="Search expos, summits, meetings…" value={q} onChangeText={setQ} />
        {personal && (
          <TouchableOpacity onPress={mic} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: voice.listening ? C.gold : C.paper, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={me.features.voice ? (voice.listening ? 'mic' : 'mic-outline') : 'lock-closed-outline'} size={20} color={C.ink} />
          </TouchableOpacity>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, minHeight: 46 }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 4, alignItems: 'center' }}>
        <Chip t="Recent" on={when === 'recent'} onPress={() => setWhen('recent')} />
        <Chip t="Upcoming only" on={when === 'upcoming'} onPress={() => setWhen('upcoming')} />
        <Chip t="National" on={scope === 'national'} onPress={() => setScope(scope === 'national' ? '' : 'national')} />
        <Chip t="International" on={scope === 'international'} onPress={() => setScope(scope === 'international' ? '' : 'international')} />
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, minHeight: 46 }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 4, alignItems: 'center' }}>
        {KINDS.map((k) => <Chip key={k} t={k[0].toUpperCase() + k.slice(1)} on={kind === k} onPress={() => setKind(kind === k ? '' : k)} />)}
      </ScrollView>

      {manage && (
        <View style={{ paddingHorizontal: 12 }}>
          <Btn ghost t="Find events in my vault" onPress={openExtract} style={{ marginTop: 0, paddingVertical: 9 }} />
          {topics && (
            <View style={{ marginTop: 8 }}>
              <Text style={s.sub}>Pick a vault topic to read for events:</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {topics.length === 0 && <Text style={s.sub}>Add something to the Vault first.</Text>}
                {topics.map((t) => <Chip key={t} t={t} onPress={() => extract(t)} />)}
              </View>
            </View>
          )}
        </View>
      )}

      <FlatList
        data={rows}
        keyExtractor={(e) => String(e.id)}
        onRefresh={load}
        refreshing={busy}
        contentContainerStyle={{ paddingTop: 10 }}
        ListEmptyComponent={<Text style={[s.sub, { padding: 20 }]}>{busy ? 'Searching…' : manage ? 'No events yet. Add a vault source with event dates, then tap “Find events in my vault”.' : 'No events match. Try another word, or clear the filters.'}</Text>}
        renderItem={({ item: e }) => (
          <View style={[s.row, { alignItems: 'flex-start' }]}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={s.rowName}>{e.title}</Text>
              <Text style={s.rowSub}>{[e.kind, e.scope, e.category].filter(Boolean).join(' · ')}</Text>
              <Text style={s.rowSub}>{[e.city, e.country].filter(Boolean).join(', ')}{e.starts_at ? `  ·  ${fmtDay(e.starts_at)}${e.ends_at ? ' to ' + fmtDay(e.ends_at) : ''}` : ''}</Text>
              {!!e.summary && <Text style={{ color: C.ink, marginTop: 4 }}>{e.summary}</Text>}
              {!!e.org_name && <Text style={{ color: C.mute, fontSize: 13, marginTop: 4 }}>From {e.org_name}{manage ? (e.public ? ' · public' : ' · private') : ''}</Text>}
              <View style={{ flexDirection: 'row', marginTop: 8, flexWrap: 'wrap' }}>
                {!!e.url && <Chip t="Open page" onPress={() => Linking.openURL(e.url)} />}
                {manage && <Chip t={e.public ? 'Make private' : 'Make public'} onPress={async () => { await api(`/events/${e.id}`, 'PUT', { public: !e.public }).catch((x) => Alert.alert(x.message)); load(); }} />}
                {manage && <Chip t="Remove" onPress={() => Alert.alert('Remove event?', e.title, [{ text: 'Keep' }, { text: 'Remove', style: 'destructive', onPress: async () => { await api(`/events/${e.id}`, 'DELETE'); load(); } }])} />}
              </View>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 8 }}>
              <Text style={[s.badge, e.status === 'Happening now' && { backgroundColor: '#CDEBC8' }, e.status === 'Ended' && { backgroundColor: '#E4E4E4' }]}>{e.status}</Text>
              {personal && <TouchableOpacity onPress={() => star(e)}><Text style={{ fontSize: 22 }}>{e.fav ? '★' : me.features.favorites ? '☆' : '🔒'}</Text></TouchableOpacity>}
            </View>
          </View>
        )}
      />
    </View>
  );
}
