import React, { useEffect, useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View, ScrollView, StyleSheet } from 'react-native';

export const C = { ink: '#12343B', mist: '#EAF2F1', paper: '#FFFFFF', gold: '#E8A317', line: '#CFE0DE', mute: '#5F7B7F', red: '#B3261E' };

export const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.ink },
  body: { flex: 1, backgroundColor: C.mist },
  bar: { backgroundColor: C.ink, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: '#fff', fontSize: 20, fontWeight: '700' },
  barLink: { color: C.gold, fontWeight: '600' },
  h1: { fontSize: 24, fontWeight: '700', color: C.ink, marginBottom: 6 },
  h2: { fontSize: 16, fontWeight: '700', color: C.ink, marginTop: 10, marginBottom: 6 },
  sub: { color: C.mute, fontSize: 15, marginBottom: 12, lineHeight: 21 },
  input: { backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, fontSize: 16, marginBottom: 10, color: C.ink },
  btn: { backgroundColor: C.ink, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.ink },
  btnT: { color: '#fff', fontWeight: '700', fontSize: 16 },
  chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.paper, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7, marginRight: 8, marginBottom: 6 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipT: { color: C.ink, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', padding: 14, marginHorizontal: 12, marginBottom: 8, backgroundColor: C.paper, borderRadius: 10, borderWidth: 1, borderColor: C.line },
  rowName: { fontSize: 17, fontWeight: '700', color: C.ink },
  rowSub: { color: C.mute, marginTop: 2 },
  badge: { color: C.ink, backgroundColor: '#FBE9BF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden', fontWeight: '600' },
  tabs: { flexDirection: 'row', backgroundColor: C.paper },
  tab: { flex: 1, padding: 14, alignItems: 'center', borderBottomWidth: 3, borderColor: 'transparent' },
  tabOn: { borderColor: C.gold },
});

export const Btn = ({ t, onPress, ghost, style }) => (
  <TouchableOpacity onPress={onPress} style={[s.btn, ghost && s.ghost, style]}>
    <Text style={[s.btnT, ghost && { color: C.ink }]}>{t}</Text>
  </TouchableOpacity>
);
export const Chip = ({ t, on, onPress }) => (
  <TouchableOpacity onPress={onPress} style={[s.chip, on && s.chipOn]}>
    <Text style={[s.chipT, on && { color: '#fff' }]}>{t}</Text>
  </TouchableOpacity>
);
export const Field = (p) => <TextInput placeholderTextColor={C.mute} autoCapitalize="none" {...p} style={[s.input, p.style]} />;

const nextDays = () => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); d.setHours(0, 0, 0, 0); return d; });
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17];
export const fmt = (ms) => new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Pick a day and an hour by tapping. Calls onChange with a timestamp.
export function WhenPicker({ onChange }) {
  const days = useMemo(nextDays, []);
  const [d, setD] = useState(1);
  const [h, setH] = useState(10);
  useEffect(() => { const t = new Date(days[d]); t.setHours(h); onChange(t.getTime()); }, [d, h]);
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {days.map((x, i) => <Chip key={i} on={d === i} onPress={() => setD(i)} t={x.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {HOURS.map((x) => <Chip key={x} on={h === x} onPress={() => setH(x)} t={`${x}:00`} />)}
      </ScrollView>
    </View>
  );
}

export const fmtDay = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
