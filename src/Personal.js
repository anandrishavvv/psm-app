import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, BackHandler } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from './api';
import { LANGS } from './config';
import { initBilling } from './billing';
import { C, s, Btn, Chip, Field, useTheme } from './ui';
import EventsTab from './EventsTab';
import Talk from './Talk';
import Paywall from './Paywall';
import DeleteAccount from './DeleteAccount';

const TABS = ['Events', 'Talk', 'Profile'];

const PTAB_ICON = { Events: 'compass', Talk: 'chatbubbles', Profile: 'person' };
export default function Personal({ me, refresh, onSignOut }) {
  useTheme();
  const [hist, setHist] = useState(['Events']);
  const tab = hist[hist.length - 1];
  const setTab = (next) => setHist((h) => (h[h.length - 1] === next ? h : [...h.slice(-8), next]));
  const [paywall, setPaywall] = useState(null);
  const [lang, setLang] = useState(LANGS.find((l) => l.ai === me.language) || LANGS[0]);
  useEffect(() => { initBilling(me.id).catch(() => {}); }, [me.id]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (paywall) { setPaywall(null); return true; }
      if (hist.length > 1) { setHist((h) => h.slice(0, -1)); return true; }
      return false;
    });
    return () => sub.remove();
  }, [hist.length, paywall]);
  const pickLang = (l) => { setLang(l); api('/me', 'PUT', { language: l.ai }).catch(() => {}); };

  return (
    <View style={s.body}>
      <View style={{ flex: 1 }}>
        {tab === 'Events' && <EventsTab me={me} lang={lang} onLocked={setPaywall} />}
        {tab === 'Talk' && <Talk me={me} lang={lang} setLang={pickLang} onLocked={setPaywall} />}
        {tab === 'Profile' && <Profile me={me} lang={lang} setLang={pickLang} refresh={refresh} onUpgrade={() => setPaywall('voice')} onSignOut={onSignOut} />}
      </View>
      <View style={{ flexDirection: 'row', backgroundColor: C.paper, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6, paddingBottom: 10 }}>
        {TABS.map((t) => {
          const on = tab === t;
          const ic = PTAB_ICON[t] || 'ellipse';
          return (
            <TouchableOpacity key={t} onPress={() => setTab(t)} style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}>
              <View style={{ paddingHorizontal: 18, paddingVertical: 4, borderRadius: 14, backgroundColor: on ? '#FEF3C7' : 'transparent', marginBottom: 2 }}>
                <Ionicons name={on ? ic : `${ic}-outline`} size={20} color={on ? (C.dark ? '#07171B' : C.ink) : C.mute} />
              </View>
              <Text style={{ color: on ? C.text : C.mute, fontWeight: on ? '800' : '600', fontSize: 11 }}>{t}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {paywall && <Paywall reason={paywall} onClose={() => setPaywall(null)} refresh={refresh} />}
    </View>
  );
}

function Profile({ me, lang, setLang, refresh, onUpgrade, onSignOut }) {
  const [name, setName] = useState(me.name);
  const [history, setHistory] = useState([]);
  const [favs, setFavs] = useState([]);
  const plus = me.features.plan === 'plus';
  useEffect(() => {
    api('/history').then(setHistory).catch(() => {});
    if (me.features.favorites) api('/favorites').then(setFavs).catch(() => {});
  }, []);
  const questions = history.filter((m) => m.role === 'user').reverse().slice(0, 15);
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={s.h2}>Your profile</Text>
      <Field autoCapitalize="words" value={name} onChangeText={setName} />
      <Btn ghost t="Save name" onPress={() => api('/me', 'PUT', { name }).then(refresh).then(() => Alert.alert('Saved')).catch((e) => Alert.alert(e.message))} />
      <Text style={s.h2}>Language</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{LANGS.map((l) => <Chip key={l.code} t={l.name} on={lang.code === l.code} onPress={() => setLang(l)} />)}</View>

      <Text style={s.h2}>Plan</Text>
      <View style={[s.row, { marginHorizontal: 0 }]}>
        <View style={{ flex: 1 }}>
          <Text style={s.rowName}>{plus ? 'Plus' : 'Free'}</Text>
          <Text style={s.rowSub}>{plus ? 'Voice talk, saved events and a full year of history.' : `${me.features.questionsPerDay} questions a day, text only.`}</Text>
        </View>
        {!plus && <Btn t="Get Plus" onPress={onUpgrade} style={{ marginTop: 0 }} />}
      </View>

      {plus && favs.length > 0 && (
        <>
          <Text style={s.h2}>Saved events</Text>
          {favs.map((e) => <Text key={e.id} style={{ color: C.ink, marginBottom: 6 }}>★ {e.title} · {e.status}</Text>)}
        </>
      )}
      <Text style={s.h2}>Recent questions</Text>
      {questions.length === 0 && <Text style={s.sub}>Nothing yet. History is kept for {me.features.historyDays} days.</Text>}
      {questions.map((m, i) => <Text key={i} style={{ color: C.ink, marginBottom: 6 }}>• {m.text}</Text>)}
      <Btn t="Sign out" onPress={onSignOut} style={{ marginTop: 24 }} />
      <DeleteAccount role="personal" onDone={onSignOut} />
    </ScrollView>
  );
}
