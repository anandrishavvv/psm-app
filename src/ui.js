import React, { useEffect, useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';

export const LIGHT_C = { dark: false, ink: '#0B2228', mist: '#F4F7F7', paper: '#FFFFFF', gold: '#F59E0B', line: '#E2ECEB', mute: '#64748B', red: '#DC2626', mint: '#ECFDF5', text: '#0B2228', chipOnBg: '#0B2228', chipOnText: '#FFFFFF' };
export const DARK_C = { dark: true, ink: '#07171B', mist: '#07171B', paper: '#0F2D34', gold: '#F59E0B', line: '#1D444E', mute: '#94A3B8', red: '#F87171', mint: '#064E3B', text: '#F8FAFC', chipOnBg: '#F59E0B', chipOnText: '#07171B' };

const makeStyles = (P) => {
  const cardShadow = {
    shadowColor: '#000',
    shadowOpacity: P.dark ? 0.25 : 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  };
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: P.ink },
    body: { flex: 1, backgroundColor: P.mist },
    bar: { backgroundColor: '#07171B', paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#1D444E' },
    brand: { color: '#fff', fontSize: 19, fontWeight: '800', letterSpacing: 0.3 },
    barLink: { color: P.gold, fontWeight: '700', fontSize: 12, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' },
    h1: { fontSize: 25, fontWeight: '800', color: P.text, marginBottom: 6, letterSpacing: -0.4 },
    h2: { fontSize: 15, fontWeight: '700', color: P.text, marginTop: 14, marginBottom: 6 },
    sub: { color: P.mute, fontSize: 14, marginBottom: 12, lineHeight: 20 },
    input: { backgroundColor: P.paper, borderWidth: 1, borderColor: P.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, marginBottom: 10, color: P.text },
    btn: { backgroundColor: P.dark ? P.gold : P.ink, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, marginTop: 8, ...cardShadow },
    ghost: { backgroundColor: P.paper, borderWidth: 1, borderColor: P.line, shadowOpacity: 0.03, elevation: 1 },
    btnT: { color: P.dark ? '#07171B' : '#fff', fontWeight: '700', fontSize: 15 },
    chip: { borderWidth: 1, borderColor: P.line, backgroundColor: P.paper, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, marginVertical: 3 },
    chipOn: { backgroundColor: P.chipOnBg, borderColor: P.chipOnBg },
    chipT: { color: P.text, fontWeight: '600', fontSize: 13, includeFontPadding: false },
    row: { flexDirection: 'row', alignItems: 'center', padding: 14, marginHorizontal: 14, marginBottom: 10, backgroundColor: P.paper, borderRadius: 16, borderWidth: 1, borderColor: P.line, ...cardShadow },
    rowName: { fontSize: 15.5, fontWeight: '700', color: P.text },
    rowSub: { color: P.mute, marginTop: 3, fontSize: 13 },
    badge: { color: '#0B2228', backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden', fontWeight: '700', fontSize: 11 },
    tabs: { flexDirection: 'row', backgroundColor: P.paper, borderBottomWidth: 1, borderBottomColor: P.line },
    tab: { flex: 1, paddingVertical: 13, alignItems: 'center', borderBottomWidth: 3, borderColor: 'transparent' },
    tabOn: { borderColor: P.gold },
  });
};

const LIGHT_S = makeStyles(LIGHT_C);
const DARK_S = makeStyles(DARK_C);

export let C = LIGHT_C;
export let s = LIGHT_S;

const listeners = new Set();
let isDark = false;
AsyncStorage.getItem('psm_theme').then((v) => {
  if (v === 'dark') { isDark = true; C = DARK_C; s = DARK_S; listeners.forEach((fn) => fn(true)); }
}).catch(() => {});

export function toggleTheme() {
  isDark = !isDark;
  C = isDark ? DARK_C : LIGHT_C;
  s = isDark ? DARK_S : LIGHT_S;
  AsyncStorage.setItem('psm_theme', isDark ? 'dark' : 'light').catch(() => {});
  listeners.forEach((fn) => fn(isDark));
}

export function useTheme() {
  const [dark, setDark] = useState(isDark);
  useEffect(() => {
    listeners.add(setDark);
    return () => { listeners.delete(setDark); };
  }, []);
  return { dark, C: dark ? DARK_C : LIGHT_C, s: dark ? DARK_S : LIGHT_S, toggle: toggleTheme };
}

export const Btn = ({ t, onPress, ghost, style, icon, loading }) => (
  <TouchableOpacity activeOpacity={0.82} disabled={!!loading} onPress={onPress} style={[s.btn, ghost && s.ghost, style]}>
    {loading ? <ActivityIndicator size="small" color={ghost ? C.text : (C.dark ? '#07171B' : '#fff')} /> : (
      <>
        {icon && <Ionicons name={icon} size={18} color={ghost ? C.text : (C.dark ? '#07171B' : '#fff')} />}
        <Text style={[s.btnT, ghost && { color: C.text }]}>{t}</Text>
      </>
    )}
  </TouchableOpacity>
);

export const SearchField = ({ value, onChangeText, placeholder, style }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, borderRadius: 24, paddingHorizontal: 14, height: 46 }, style]}>
    <Ionicons name="search-outline" size={18} color={C.mute} style={{ marginRight: 8 }} />
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={C.mute}
      autoCapitalize="none"
      style={{ flex: 1, fontSize: 14.5, color: C.text, paddingVertical: 0 }}
    />
    {!!value && (
      <TouchableOpacity onPress={() => onChangeText('')}>
        <Ionicons name="close-circle" size={18} color={C.mute} />
      </TouchableOpacity>
    )}
  </View>
);

export const Chip = ({ t, on, onPress }) => (
  <TouchableOpacity onPress={onPress} style={[s.chip, on && s.chipOn]}>
    <Text style={[s.chipT, on && { color: C.chipOnText }]}>{t}</Text>
  </TouchableOpacity>
);
export const Field = (p) => <TextInput placeholderTextColor={C.mute} autoCapitalize="none" {...p} style={[s.input, p.style]} />;

const nextDays = () => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); d.setHours(0, 0, 0, 0); return d; });
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17];
export const fmt = (ms) => new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function WhenPicker({ onChange }) {
  const days = useMemo(nextDays, []);
  const [d, setD] = useState(1);
  const [h, setH] = useState(10);
  useEffect(() => { const t = new Date(days[d]); t.setHours(h); onChange(t.getTime()); }, [d, h]);
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }}>
        {days.map((x, i) => <Chip key={i} on={d === i} onPress={() => setD(i)} t={x.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }}>
        {HOURS.map((x) => <Chip key={x} on={h === x} onPress={() => setH(x)} t={`${x}:00`} />)}
      </ScrollView>
    </View>
  );
}

export const fmtDay = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
