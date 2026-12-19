import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, BackHandler } from 'react-native';
import { api } from './api';
import { LANGS } from './config';
import { initBilling } from './billing';
import { C, s, Btn, Chip, Field } from './ui';
import EventsTab from './EventsTab';
import Talk from './Talk';
import Paywall from './Paywall';
import DeleteAccount from './DeleteAccount';

const TABS = ['Events', 'Talk', 'Profile'];

export default function Personal({ me, refresh, onSignOut }) {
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
      <View style={s.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity key={t} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabOn]}>
            <Text style={{ color: tab === t ? C.ink : C.mute, fontWeight: '600' }}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {tab === 'Events' && <EventsTab me={me} lang={lang} onLocked={setPaywall} />}
      {tab === 'Talk' && <Talk me={me} lang={lang} setLang={pickLang} onLocked={setPaywall} />}
      {tab === 'Profile' && <Profile me={me} lang={lang} setLang={pickLang} refresh={refresh} onUpgrade={() => setPaywall('voice')} onSignOut={onSignOut} />}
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
