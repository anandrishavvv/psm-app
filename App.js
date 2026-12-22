import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, SafeAreaView, StatusBar, Image, BackHandler, ActivityIndicator, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { api, setToken } from './src/api';
import { SHOW_DEMO, API_URL } from './src/config';
import { C, s, Btn, Field, useTheme } from './src/ui';
import Personal from './src/Personal';
import Business from './src/Business';
import { startDemo, exitDemo, isDemo } from './src/demo';

class ErrorBoundary extends React.Component {
  state = { err: false };
  static getDerivedStateFromError() { return { err: true }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <SafeAreaView style={[s.root, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <Ionicons name="warning-outline" size={44} color={C.gold} />
        <Text style={[s.h1, { color: '#fff', marginTop: 12, textAlign: 'center' }]}>Something went wrong</Text>
        <Text style={[s.sub, { color: '#9DB6BA', textAlign: 'center' }]}>Please tap below to reload PSM.</Text>
        <Btn t="Reload App" onPress={() => this.setState({ err: false })} style={{ backgroundColor: C.gold }} />
      </SafeAreaView>
    );
  }
}

export default function App() {
  return <ErrorBoundary><AppInner /></ErrorBoundary>;
}

function AppInner() {
  const { dark, toggle } = useTheme();
  const [me, setMe] = useState(null);
  const [booting, setBooting] = useState(true);
  const [authMode, setAuthMode] = useState('start');

  const refresh = useCallback(async () => {
    const p = await api('/me');
    setMe(p);
    AsyncStorage.setItem('cached_me', JSON.stringify(p)).catch(() => {});
    return p;
  }, []);

  useEffect(() => {
    // Wake up server in background without blocking UI
    fetch(API_URL + '/').catch(() => {});
    AsyncStorage.multiGet(['token', 'cached_me']).then(async (pairs) => {
      const t = pairs[0][1];
      const cached = pairs[1][1];
      if (t) {
        setToken(t);
        if (cached) {
          try { setMe(JSON.parse(cached)); setBooting(false); } catch {}
        }
        try {
          await refresh();
        } catch (e) {
          if (e.status === 401) {
            setToken(null);
            setMe(null);
            await AsyncStorage.multiRemove(['token', 'cached_me']);
          }
        }
      }
      setBooting(false);
    });
  }, []);

  const signedIn = async (token) => {
    setToken(token);
    await AsyncStorage.setItem('token', token);
    await AsyncStorage.setItem('quick_token', token);
    await refresh();
  };
  const signOut = async () => {
    const wasDemo = isDemo();
    exitDemo();
    if (!wasDemo) { setToken(null); await AsyncStorage.multiRemove(['token', 'cached_me']); }
    setMe(null); setAuthMode('start');
  };
  const enterDemo = async (kind) => { startDemo(kind); await refresh(); };
  const switchRole = () => { exitDemo(); setMe(null); setAuthMode('demo'); };
  const goSignIn = () => { exitDemo(); setMe(null); setAuthMode('signin'); };

  return (
    <SafeAreaView style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />
      <View style={s.bar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={require('./assets/icon.png')} style={{ width: 34, height: 34, borderRadius: 8 }} />
          <View>
            <Text style={s.brand}>PSM</Text>
            <Text style={{ color: '#9DB6BA', fontSize: 9, fontWeight: '700', letterSpacing: 0.8 }}>PERSONAL SALES MANAGEMENT</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {me && <Text style={s.barLink}>{me.role === 'personal' ? (me.features.plan === 'plus' ? 'Plus' : 'Free') : me.org?.name}</Text>}
          <TouchableOpacity onPress={toggle} style={{ padding: 6, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)' }}>
            <Ionicons name={dark ? 'sunny-outline' : 'moon-outline'} size={18} color={C.gold} />
          </TouchableOpacity>
        </View>
      </View>
      {me && isDemo() && (
        <View style={{ backgroundColor: C.gold, paddingVertical: 8, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ color: C.ink, fontWeight: '700', flex: 1, fontSize: 12 }}>Demo mode (not saved)</Text>
          <TouchableOpacity onPress={switchRole}><Text style={{ color: C.ink, fontWeight: '700', fontSize: 12 }}>Switch role</Text></TouchableOpacity>
          <TouchableOpacity onPress={goSignIn} style={{ backgroundColor: C.ink, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Sign in</Text></TouchableOpacity>
        </View>
      )}
      {booting ? (
        <View style={[s.body, { justifyContent: 'center', alignItems: 'center' }]}>
          <ActivityIndicator size="large" color={C.ink} />
        </View>
      ) : !me ? <Auth onDone={signedIn} onDemo={enterDemo} initial={authMode} /> : me.role === 'personal'
        ? <Personal me={me} refresh={refresh} onSignOut={signOut} />
        : <Business me={me} refresh={refresh} onSignOut={signOut} />}
    </SafeAreaView>
  );
}

// First screen: sign in, or create a personal account, or register a business.
function Auth({ onDone, onDemo, initial }) {
  const [mode, setMode] = useState(initial || 'start');
  const [f, setF] = useState({ name: '', business: '', username: '', email: '', password: '', code: '' });
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF({ ...f, [k]: v });

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode === 'forgot' && otpSent) { setOtpSent(false); return true; }
      if (mode !== 'start') { setOtpSent(false); setMode('start'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [mode, otpSent]);
  const go = async () => {
    setBusy(true);
    try {
      if (mode === 'forgot') {
        if (!otpSent) {
          await api('/auth/forgot-password', 'POST', { username: f.username || f.email });
          setOtpSent(true);
          Alert.alert('Code sent', 'Check your email (or server logs) for the 6-digit reset code.');
        } else {
          await api('/auth/reset-password', 'POST', { username: f.username || f.email, code: f.code, password: f.password });
          setOtpSent(false);
          setMode('signin');
          Alert.alert('Password updated', 'You can now sign in with your new password.');
        }
        setBusy(false);
        return;
      }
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
        <Btn t="Sign in with real account" onPress={() => setMode('signin')} style={{ marginTop: 14 }} />
        <TouchableOpacity style={{ padding: 16, alignItems: 'center' }} onPress={() => setMode('start')}><Text style={{ color: C.mute }}>Back</Text></TouchableOpacity>
      </ScrollView>
    );
  }
  const quickLogin = async () => {
    const qt = await AsyncStorage.getItem('quick_token');
    if (!qt) { setMode('signin'); return Alert.alert('1-Tap Login', 'Please sign in once with your password to enable 1-Tap Biometric Login on this device.'); }
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = hasHw && await LocalAuthentication.isEnrolledAsync();
      if (enrolled) {
        const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Sign in to PSM', fallbackLabel: 'Use Password' });
        if (!res.success) return;
      }
      await onDone(qt);
    } catch {
      setMode('signin');
      Alert.alert('Session expired', 'Please sign in with your password.');
    }
  };

  if (mode === 'start') {
    return (
      <ScrollView style={s.body} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 22, paddingVertical: 24, justifyContent: 'space-between', backgroundColor: C.mist }}>
        <View style={{ marginTop: 10 }}>
          <Text style={[s.h1, { textAlign: 'center', fontSize: 24, marginBottom: 10 }]}>Welcome to PSM</Text>
          <Text style={[s.sub, { textAlign: 'center', fontSize: 14, lineHeight: 21, marginBottom: 22 }]}>
            Personal Sales Management. Find expos, summits and answers in your language. Or run your business and team from one place.
          </Text>

          <TouchableOpacity activeOpacity={0.82} onPress={quickLogin} style={{ backgroundColor: C.mint, borderWidth: 1.5, borderColor: '#6EE7B7', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 4 }}>
            <Ionicons name="finger-print" size={20} color="#065F46" />
            <Text style={{ color: '#065F46', fontWeight: '700', fontSize: 14, textAlign: 'center' }}>1-Tap Biometric Login (Face ID / Touch ID)</Text>
          </TouchableOpacity>

          <Btn icon="lock-closed-outline" t="Sign in with Password" onPress={() => setMode('signin')} />
          <Btn ghost icon="person-add-outline" t="Create a free personal account" onPress={() => setMode('personal')} />
          <Btn ghost icon="business-outline" t="Register a business (14-day trial)" onPress={() => setMode('business')} />
          {SHOW_DEMO && <Btn ghost icon="sparkles-outline" t="Try the demo (no sign-up)" onPress={() => setMode('demo')} />}
        </View>

        <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 14, marginTop: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#16A34A' }} />
            <Text style={{ color: C.text, fontSize: 12, fontWeight: '700' }}>Store Publishing & Legal Compliance:</Text>
          </View>
          <Text style={{ color: C.mute, fontSize: 11, lineHeight: 16 }}>
            Compliant with Google Play Developer Policies, Apple App Store Review Guidelines, and Nepal Privacy Act 2075.
          </Text>
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 8 }}>
            <TouchableOpacity onPress={() => Linking.openURL(`${API_URL}/privacy`)}><Text style={{ color: C.text, fontSize: 11, fontWeight: '700', textDecorationLine: 'underline' }}>Privacy Policy</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => Linking.openURL(`${API_URL}/terms`)}><Text style={{ color: C.text, fontSize: 11, fontWeight: '700', textDecorationLine: 'underline' }}>Terms of Service</Text></TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    );
  }
  return (
    <ScrollView style={s.body} contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
      <Text style={s.h1}>{mode === 'signin' ? 'Sign in' : mode === 'forgot' ? 'Reset password' : mode === 'personal' ? 'Personal account' : 'Register your business'}</Text>
      <Text style={s.sub}>{mode === 'forgot' ? 'Enter your username or email to receive a 6-digit reset code.' : mode === 'personal' ? 'Free. Search public events and information. Upgrade any time for voice talk.' : mode === 'business' ? 'You become the owner. Add managers and workers afterwards.' : 'Use the username and password you created.'}</Text>
      {mode === 'business' && <Field autoCapitalize="words" placeholder="Business name" value={f.business} onChangeText={set('business')} />}
      {mode !== 'signin' && mode !== 'forgot' && <Field autoCapitalize="words" placeholder="Your name" value={f.name} onChangeText={set('name')} />}
      <Field placeholder={mode === 'forgot' ? 'Username or email' : 'Username'} value={f.username} onChangeText={set('username')} />
      {mode !== 'signin' && mode !== 'forgot' && <Field placeholder="Email (optional, for password reset)" keyboardType="email-address" value={f.email} onChangeText={set('email')} />}
      {mode === 'forgot' && otpSent && <Field placeholder="6-digit reset code" keyboardType="number-pad" value={f.code} onChangeText={set('code')} />}
      {(mode !== 'forgot' || otpSent) && <Field placeholder={mode === 'forgot' ? 'New password (min 6 chars)' : 'Password'} secureTextEntry value={f.password} onChangeText={set('password')} />}
      <Btn loading={busy} t={mode === 'signin' ? 'Sign in' : mode === 'forgot' ? (otpSent ? 'Reset password' : 'Send reset code') : 'Create account'} onPress={() => !busy && go()} />
      {mode === 'signin' && (
        <TouchableOpacity style={{ padding: 12, alignItems: 'center' }} onPress={() => { setOtpSent(false); setMode('forgot'); }}>
          <Text style={{ color: C.ink, fontWeight: '600' }}>Forgot password?</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity style={{ padding: 14, alignItems: 'center' }} onPress={() => { setOtpSent(false); setMode('start'); }}><Text style={{ color: C.mute }}>Back</Text></TouchableOpacity>
    </ScrollView>
  );
}
