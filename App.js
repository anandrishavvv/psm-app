import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, SafeAreaView, StatusBar } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, setToken } from './src/api';
import { C, s, Btn, Field } from './src/ui';
import Personal from './src/Personal';
import Business from './src/Business';
import { startDemo, exitDemo, isDemo } from './src/demo';

export default function App() {
  const [me, setMe] = useState(null);
  const [booting, setBooting] = useState(true);
  const [authMode, setAuthMode] = useState('start');

  const refresh = useCallback(async () => {
    const p = await api('/me');
    setMe(p);
    return p;
  }, []);

  useEffect(() => {
    AsyncStorage.getItem('token').then(async (t) => {
      if (t) { setToken(t); try { await refresh(); } catch { setToken(null); await AsyncStorage.removeItem('token'); } }
      setBooting(false);
    });
  }, []);

  const signedIn = async (token) => {
    setToken(token);
    await AsyncStorage.setItem('token', token);
    await refresh();
  };
  const signOut = async () => {
    const wasDemo = isDemo();
    exitDemo();
    if (!wasDemo) { setToken(null); await AsyncStorage.removeItem('token'); }
    setMe(null); setAuthMode('start');
  };
  const enterDemo = async (kind) => { startDemo(kind); await refresh(); };
  const switchRole = () => { exitDemo(); setMe(null); setAuthMode('demo'); };

  return (
    <SafeAreaView style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />
      <View style={s.bar}>
        <Text style={s.brand}>PSM APP</Text>
        {me && <Text style={s.barLink}>{me.role === 'personal' ? (me.features.plan === 'plus' ? 'Plus' : 'Free') : me.org?.name}</Text>}
      </View>
      {me && isDemo() && (
        <View style={{ backgroundColor: C.gold, paddingVertical: 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ color: C.ink, fontWeight: '700', flex: 1 }}>Demo mode: sample data, nothing is saved</Text>
          <TouchableOpacity onPress={switchRole}><Text style={{ color: C.ink, fontWeight: '700' }}>Switch role</Text></TouchableOpacity>
        </View>
      )}
      {booting ? null : !me ? <Auth onDone={signedIn} onDemo={enterDemo} initial={authMode} /> : me.role === 'personal'
        ? <Personal me={me} refresh={refresh} onSignOut={signOut} />
        : <Business me={me} refresh={refresh} onSignOut={signOut} />}
    </SafeAreaView>
  );
}

// First screen: sign in, or create a personal account, or register a business.
function Auth({ onDone, onDemo, initial }) {
  const [mode, setMode] = useState(initial || 'start');
  const [f, setF] = useState({ name: '', business: '', username: '', password: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const go = async () => {
    setBusy(true);
    try {
      const path = mode === 'signin' ? '/login' : mode === 'personal' ? '/register/personal' : '/register/business';
      const r = await api(path, 'POST', f);
      await onDone(r.token);
    } catch (e) { Alert.alert(e.message); }
    setBusy(false);
  };

  if (mode === 'demo') {
    return (
      <ScrollView style={s.body} contentContainerStyle={{ padding: 20 }}>
        <Text style={s.h1}>Try the demo</Text>
        <Text style={s.sub}>Sample data, no server and no sign-up. Nothing is saved. Voice uses your phone's real microphone.</Text>
        <Text style={s.h2}>As a person</Text>
        <Btn t="Personal, Free" onPress={() => onDemo('free')} />
        <Btn ghost t="Personal, Plus (voice unlocked)" onPress={() => onDemo('plus')} />
        <Text style={s.h2}>As a business team member</Text>
        {[['owner', 'Owner: everything'], ['manager', 'Manager'], ['receptionist', 'Receptionist'], ['worker', 'Worker: own clients only'], ['marketing', 'Marketing: vault and events'], ['viewer', 'Viewer: read-only']].map(([k, t]) => (
          <Btn key={k} ghost t={t} onPress={() => onDemo(k)} />
        ))}
        <TouchableOpacity style={{ padding: 16, alignItems: 'center' }} onPress={() => setMode('start')}><Text style={{ color: C.mute }}>Back</Text></TouchableOpacity>
      </ScrollView>
    );
  }
  if (mode === 'start') {
    return (
      <ScrollView style={s.body} contentContainerStyle={{ flexGrow: 1, padding: 20, justifyContent: 'center' }}>
        <View style={{ backgroundColor: C.paper, borderRadius: 18, padding: 20, borderWidth: 1, borderColor: C.line, marginBottom: 16, shadowColor: C.ink, shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 }}>
          <View style={{ alignSelf: 'flex-start', backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginBottom: 10 }}>
            <Text style={{ color: C.ink, fontWeight: '700', fontSize: 12 }}>AI Agent · Sales CRM · 7 Languages</Text>
          </View>
          <Text style={s.h1}>Welcome to PSM APP</Text>
          <Text style={[s.sub, { marginBottom: 10 }]}>Personal Sales Management. Find expos, summits and answers in your language. Or run your business and team from one place.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {['24/7 AI Chat', 'Auto Lead Capture', 'Voice Ready'].map((tag) => (
              <View key={tag} style={{ backgroundColor: C.mist, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 }}>
                <Text style={{ color: C.ink, fontSize: 12, fontWeight: '600' }}>✓ {tag}</Text>
              </View>
            ))}
          </View>
        </View>
        <Btn t="Sign in" onPress={() => setMode('signin')} />
        <Btn ghost t="Create a free personal account" onPress={() => setMode('personal')} />
        <Btn ghost t="Register a business (14-day trial)" onPress={() => setMode('business')} />
        <Btn ghost t="Try the demo (no sign-up)" onPress={() => setMode('demo')} />
      </ScrollView>
    );
  }
  return (
    <ScrollView style={s.body} contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
      <Text style={s.h1}>{mode === 'signin' ? 'Sign in' : mode === 'personal' ? 'Personal account' : 'Register your business'}</Text>
      <Text style={s.sub}>{mode === 'personal' ? 'Free. Search public events and information. Upgrade any time for voice talk.' : mode === 'business' ? 'You become the owner. Add managers and workers afterwards.' : 'Use the username and password you created.'}</Text>
      {mode === 'business' && <Field autoCapitalize="words" placeholder="Business name" value={f.business} onChangeText={set('business')} />}
      {mode !== 'signin' && <Field autoCapitalize="words" placeholder="Your name" value={f.name} onChangeText={set('name')} />}
      <Field placeholder="Username" value={f.username} onChangeText={set('username')} />
      <Field placeholder="Password" secureTextEntry value={f.password} onChangeText={set('password')} />
      <Btn t={busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'} onPress={() => !busy && go()} />
      <TouchableOpacity style={{ padding: 16, alignItems: 'center' }} onPress={() => setMode('start')}><Text style={{ color: C.mute }}>Back</Text></TouchableOpacity>
    </ScrollView>
  );
}
