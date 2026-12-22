import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, Linking, Alert, Modal, ScrollView, Switch, Platform, SafeAreaView, Share, BackHandler } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { api } from './api';
import { CHANNELS, STATUSES, LANGS, UPGRADE_URL, API_URL } from './config';
import { C, s, Btn, Chip, Field, SearchField, WhenPicker, fmt, useTheme } from './ui';
import EventsTab from './EventsTab';
import DeleteAccount from './DeleteAccount';
import { isDemo } from './demo';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function registerPush() {
  if (isDemo() || !Device.isDevice) return;
  const p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return;
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('default', { name: 'default', importance: Notifications.AndroidImportance.MAX });
  const t = await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId });
  await api('/push-token', 'POST', { token: t.data });
}

// What each role sees. Owner: everything. Manager: no business info or plan. Worker: only their own clients.
const TABS = {
  owner: ['Clients', 'Bookings', 'Vault', 'Events', 'More'],
  manager: ['Clients', 'Bookings', 'Vault', 'Events', 'More'],
  receptionist: ['Clients', 'Bookings', 'Events', 'More'],
  worker: ['Clients', 'Bookings', 'Events', 'More'],
  marketing: ['Vault', 'Events', 'More'],
  viewer: ['Clients', 'Bookings', 'Events', 'More'], // read-only
};
export const ROLE_LABEL = { owner: 'Owner', manager: 'Manager', receptionist: 'Receptionist', worker: 'Worker', marketing: 'Marketing', viewer: 'Viewer (read-only)' };
const ROLE_HELP = {
  manager: 'Everything except billing, business info and managers.',
  receptionist: 'All clients and bookings; assigns clients to the team.',
  worker: 'Only the clients assigned to them.',
  marketing: 'Vault and events only. No client data.',
  viewer: 'Can look at clients and bookings, cannot change anything.',
};
const CAN_MANAGE_VAULT = ['owner', 'manager', 'marketing'];
const CAN_ASSIGN = ['owner', 'manager', 'receptionist'];

const TAB_ICON = { Clients: 'people', Bookings: 'calendar', Vault: 'library', Events: 'compass', More: 'settings' };

export default function Business({ me, refresh, onSignOut }) {
  useTheme();
  const homeTab = TABS[me.role][0];
  const [hist, setHist] = useState([homeTab]);
  const tab = hist[hist.length - 1];
  const setTab = (next) => setHist((h) => (h[h.length - 1] === next ? h : [...h.slice(-8), next]));
  const manage = CAN_MANAGE_VAULT.includes(me.role);
  useEffect(() => {
    registerPush().catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(() => { setTab(homeTab); });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (hist.length > 1) { setHist((h) => h.slice(0, -1)); return true; }
      return false;
    });
    return () => sub.remove();
  }, [hist.length]);
  return (
    <View style={s.body}>
      <View style={{ flex: 1 }}>
        {tab === 'Clients' && <ClientsTab me={me} />}
        {tab === 'Bookings' && <BookingsTab ro={me.role === 'viewer'} />}
        {tab === 'Vault' && <VaultTab />}
        {tab === 'Events' && <EventsTab me={me} lang={LANGS[0]} onLocked={() => {}} manage={manage} />}
        {tab === 'More' && <MoreTab me={me} refresh={refresh} onSignOut={onSignOut} />}
      </View>
      <View style={{ flexDirection: 'row', backgroundColor: C.paper, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6, paddingBottom: 10 }}>
        {TABS[me.role].map((t) => {
          const on = tab === t;
          const ic = TAB_ICON[t] || 'ellipse';
          return (
            <TouchableOpacity key={t} onPress={() => setTab(t)} style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}>
              <View style={{ paddingHorizontal: 14, paddingVertical: 4, borderRadius: 14, backgroundColor: on ? '#FEF3C7' : 'transparent', marginBottom: 2 }}>
                <Ionicons name={on ? ic : `${ic}-outline`} size={20} color={on ? (C.dark ? '#07171B' : C.ink) : C.mute} />
              </View>
              <Text style={{ color: on ? C.text : C.mute, fontWeight: on ? '800' : '600', fontSize: 11 }}>{t}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/* ---------------- Clients ---------------- */
const AVATAR_BG = ['#0F766E', '#1D4ED8', '#B45309', '#7C3AED', '#BE123C'];
function ClientsTab({ me }) {
  const [clients, setClients] = useState([]);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const load = useCallback(() => {
    setRefreshing(true);
    return api('/clients').then((rows) => { setClients(rows); setOffline(false); }).catch(() => setOffline(true)).finally(() => setRefreshing(false));
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, []);
  const [found, setFound] = useState(null);
  useEffect(() => {
    if (!q.trim()) { setFound(null); return; }
    const t = setTimeout(() => api(`/search?q=${encodeURIComponent(q.trim())}`).then(setFound).catch(() => setFound(null)), 350);
    return () => clearTimeout(t);
  }, [q]);
  const shown = found ?? clients;
  const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';
  const badgeStyle = (st) => st === 'Needs human' ? { backgroundColor: '#FEE2E2', color: '#991B1B' } : st === 'Booked' ? { backgroundColor: '#DCFCE7', color: '#166534' } : { backgroundColor: '#FEF3C7', color: C.ink };
  const add = () => {
    setEdit({ isNew: true, name: '', phone: '', whatsapp: '', email: '', tags: '', notes: '', status: 'New', source: 'manual' });
  };
  const stats = [
    { label: 'Total Leads', val: clients.length, ic: 'people-outline', bg: C.paper },
    { label: 'Talking', val: clients.filter((c) => c.status === 'Talking').length, ic: 'chatbubble-ellipses-outline', bg: C.dark ? C.paper : '#FFFBEB' },
    { label: 'Needs Human', val: clients.filter((c) => c.status === 'Needs human').length, ic: 'alert-circle-outline', bg: C.dark ? C.paper : '#FEF2F2' },
    { label: 'Booked', val: clients.filter((c) => c.status === 'Booked').length, ic: 'checkmark-circle-outline', bg: C.dark ? C.paper : '#ECFDF5' },
  ];
  return (
    <View style={{ flex: 1 }}>
      {offline && (
        <TouchableOpacity onPress={load} style={{ backgroundColor: '#FEE2E2', paddingVertical: 6, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: '#991B1B', fontSize: 12, fontWeight: '700' }}>Connection issue — tap to retry</Text>
          <Ionicons name="refresh" size={14} color="#991B1B" />
        </TouchableOpacity>
      )}
      <View style={{ flexDirection: 'row', paddingHorizontal: 14, paddingTop: 12, gap: 8 }}>
        {stats.map((st) => (
          <View key={st.label} style={{ flex: 1, backgroundColor: st.bg, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center', borderWidth: 1, borderColor: C.line }}>
            <Ionicons name={st.ic} size={15} color={C.mute} style={{ marginBottom: 2 }} />
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>{st.val}</Text>
            <Text style={{ fontSize: 10, fontWeight: '600', color: C.mute }} numberOfLines={1}>{st.label}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', padding: 14, gap: 8, alignItems: 'center' }}>
        <SearchField style={{ flex: 1 }} placeholder={me.features.chatSearch ? 'Search names, phone, or messages' : 'Search name, phone, tag'} value={q} onChangeText={setQ} />
        {me.role !== 'viewer' && <Btn icon="add" t="Add" onPress={add} style={{ marginTop: 0, height: 46, paddingVertical: 0, paddingHorizontal: 14, borderRadius: 23 }} />}
      </View>
      <FlatList
        data={shown}
        keyExtractor={(c) => String(c.id)}
        onRefresh={load}
        refreshing={refreshing}
        ListEmptyComponent={<Text style={[s.sub, { padding: 24, textAlign: 'center' }]}>{me.role === 'worker' ? 'No clients are assigned to you yet.' : 'No clients yet. People who enquire from your Talk Link, WhatsApp, Messenger or Instagram appear here.'}</Text>}
        renderItem={({ item: c }) => {
          const bs = badgeStyle(c.status);
          return (
            <TouchableOpacity activeOpacity={0.8} style={s.row} onPress={() => setEdit(clients.find((x) => x.id === c.id) || c)}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: AVATAR_BG[(c.id || 0) % AVATAR_BG.length], alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>{initials(c.name)}</Text>
              </View>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={s.rowName} numberOfLines={1}>{c.score === 'Hot' ? '🔥 ' : ''}{c.name}</Text>
                <Text style={s.rowSub} numberOfLines={1}>{c.source} · {c.snippet || c.last_message || c.phone || 'No messages yet'}</Text>
              </View>
              <Text style={[s.badge, { backgroundColor: bs.backgroundColor, color: bs.color, marginRight: 6 }]}>{c.status}</Text>
              <Ionicons name="chevron-forward" size={16} color={C.mute} />
            </TouchableOpacity>
          );
        }}
      />
      {edit && <ClientModal c={edit} role={me.role} onClose={() => { setEdit(null); load(); }} />}
    </View>
  );
}

function ClientModal({ c, role, onClose }) {
  const ro = role === 'viewer';
  const canAssign = CAN_ASSIGN.includes(role);
  const canDelete = role === 'owner' || role === 'manager';
  const [d, setD] = useState(c);
  const [msgs, setMsgs] = useState([]);
  const [team, setTeam] = useState([]);
  const [reply, setReply] = useState('');
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState(0);
  const set = (k, v) => setD((x) => {
    const next = { ...x, [k]: v };
    if (k === 'phone' && (!x.whatsapp || x.whatsapp === x.phone)) next.whatsapp = v;
    return next;
  });
  const loadMsgs = () => { if (!d.isNew) api(`/clients/${c.id}/messages`).then(setMsgs).catch(() => {}); };
  useEffect(() => { loadMsgs(); if (canAssign) api('/team').then(setTeam).catch(() => {}); }, []);

  const open = (ch) => {
    const val = d[ch.key] || (ch.key === 'whatsapp' ? d.phone : '');
    if (!val) return Alert.alert(`Add a ${ch.label} ${ch.num ? 'number' : 'username'} first`);
    Linking.openURL(ch.url(val)).catch(() => Alert.alert(`${ch.label} isn't installed`));
  };
  const save = async () => {
    if (d.isNew) {
      if (!String(d.name || '').trim()) return Alert.alert('Please enter client name');
      await api('/clients', 'POST', { ...d, whatsapp: d.whatsapp || d.phone || '' }).catch((e) => Alert.alert(e.message));
    } else {
      await api(`/clients/${c.id}`, 'PUT', d).catch((e) => Alert.alert(e.message));
    }
    onClose();
  };
  const send = async () => {
    try { await api(`/clients/${c.id}/send`, 'POST', { text: reply }); setReply(''); loadMsgs(); } catch (e) { Alert.alert(e.message); }
  };
  const remind = async (days) => {
    const t = new Date(); t.setDate(t.getDate() + days); t.setHours(10, 0, 0, 0);
    await api('/bookings', 'POST', { client_id: c.id, kind: 'followup', title: 'Follow up', at: t.getTime() });
    Alert.alert('Reminder set', fmt(t.getTime()));
  };
  const book = async () => {
    await api('/bookings', 'POST', { client_id: c.id, kind: 'booking', title: title || 'Booking', at: when });
    setTitle(''); set('status', 'Booked');
    Alert.alert('Booking added', fmt(when));
  };
  const del = () => Alert.alert('Delete client?', d.name, [{ text: 'Keep' }, { text: 'Delete', style: 'destructive', onPress: async () => { await api(`/clients/${c.id}`, 'DELETE'); onClose(); } }]);

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.root}>
        <ScrollView style={s.body} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          {ro && <Text style={s.sub}>View only. Your role can look but not change.</Text>}
          {d.isNew ? (
            <>
              <Text style={s.h1}>New Client</Text>
              <Text style={s.sub}>Enter client name and contact number.</Text>
              <Field autoCapitalize="words" placeholder="Full Name *" value={d.name} onChangeText={(v) => set('name', v)} />
              <Field keyboardType="phone-pad" placeholder="Phone / WhatsApp Number" value={d.phone} onChangeText={(v) => set('phone', v)} />
              <Field keyboardType="email-address" placeholder="Email (optional)" value={d.email} onChangeText={(v) => set('email', v)} />
              <Field placeholder="Tags, e.g. trekking, visa (optional)" value={d.tags} onChangeText={(v) => set('tags', v)} />
              <Field multiline placeholder="Notes (optional)" value={d.notes} onChangeText={(v) => set('notes', v)} style={{ height: 80, textAlignVertical: 'top' }} />
              <Btn t="Save Client" onPress={save} />
              <Btn ghost t="Cancel" onPress={onClose} />
            </>
          ) : (
            <>
          <Field autoCapitalize="words" editable={!ro} style={{ fontSize: 22, fontWeight: '700' }} value={d.name} onChangeText={(v) => set('name', v)} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {STATUSES.map((st) => <Chip key={st} t={st} on={d.status === st} onPress={() => !ro && set('status', st)} />)}
          </View>

          {canAssign && (
            <>
              <Text style={s.h2}>Assigned to</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                <Chip t="Nobody" on={!d.assigned_to} onPress={() => set('assigned_to', null)} />
                {team.filter((u) => u.role !== 'owner' || true).map((u) => <Chip key={u.id} t={u.name || u.username} on={d.assigned_to === u.id} onPress={() => set('assigned_to', u.id)} />)}
              </View>
            </>
          )}

          <Text style={s.h2}>Conversation</Text>
          {msgs.length === 0 && <Text style={s.sub}>No messages yet.</Text>}
          {msgs.map((m, i) => (
            <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-start' : 'flex-end', maxWidth: '88%', marginBottom: 6, padding: 10, borderRadius: 12, backgroundColor: m.role === 'user' ? C.paper : m.role === 'staff' ? C.gold : C.ink }}>
              <Text style={{ color: m.role === 'bot' ? '#fff' : C.ink }}>{m.text}</Text>
            </View>
          ))}
          {!ro && (
            <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Field style={{ flex: 1, marginBottom: 0 }} placeholder="Reply live (Web, WhatsApp, FB, IG)..." value={reply} onChangeText={setReply} />
            <Btn t="Send" onPress={send} style={{ marginTop: 0 }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
            <Switch value={!d.bot_paused} onValueChange={(v) => set('bot_paused', v ? 0 : 1)} />
            <Text style={{ marginLeft: 8, color: C.ink, flex: 1 }}>Assistant replies automatically</Text>
          </View>

          <Text style={s.h2}>Schedule</Text>
          <WhenPicker onChange={setWhen} />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <Field style={{ flex: 1, marginBottom: 0 }} placeholder="Booking title" value={title} onChangeText={setTitle} />
            <Btn t="Book" onPress={book} style={{ marginTop: 0 }} />
          </View>
          <Text style={[s.sub, { marginTop: 10, marginBottom: 4 }]}>Remind me to follow up</Text>
          <View style={{ flexDirection: 'row' }}>
            <Chip t="Tomorrow" onPress={() => remind(1)} />
            <Chip t="In 3 days" onPress={() => remind(3)} />
            <Chip t="In a week" onPress={() => remind(7)} />
          </View>
            </>
          )}

          <Text style={s.h2}>Reach them on</Text>
          {CHANNELS.map((ch) => (
            <View key={ch.key} style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <Field style={{ flex: 1, marginBottom: 0 }} placeholder={`${ch.label} ${ch.num ? 'number' : 'username'}`} value={d[ch.key] || (ch.key === 'whatsapp' ? d.phone || '' : '')} onChangeText={(v) => set(ch.key, v)} />
              <Btn t="Open" onPress={() => open(ch)} style={{ marginTop: 0 }} />
            </View>
          ))}

          <Text style={s.h2}>Contact, tags and notes</Text>
          <Field keyboardType="email-address" placeholder="Email" editable={!ro} value={d.email || ''} onChangeText={(v) => set('email', v)} />
          <Field placeholder="Tags, e.g. trekking, visa, vip" value={d.tags || ''} onChangeText={(v) => set('tags', v)} />
          <Field multiline style={{ height: 100, textAlignVertical: 'top' }} placeholder="Notes" value={d.notes || ''} onChangeText={(v) => set('notes', v)} />

          {!ro && <Btn t="Save client" onPress={save} />}
          <Btn ghost t={ro ? 'Close' : 'Close without saving'} onPress={onClose} />
          {canDelete && <TouchableOpacity style={{ padding: 14, alignItems: 'center' }} onPress={del}><Text style={{ color: C.red }}>Delete client</Text></TouchableOpacity>}
          </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

/* ---------------- Bookings ---------------- */
function BookingsTab({ ro }) {
  const [rows, setRows] = useState([]);
  const load = useCallback(() => api('/bookings').then(setRows).catch(() => {}), []);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, []);
  const rank = { Pending: 0, Confirmed: 1, Done: 2, Cancelled: 3 };
  const sorted = [...rows].sort((a, b) => rank[a.status] - rank[b.status] || a.at - b.at);
  const setStatus = async (id, status) => { await api(`/bookings/${id}`, 'PUT', { status }).catch((e) => Alert.alert(e.message)); load(); };
  return (
    <FlatList
      data={sorted}
      keyExtractor={(b) => String(b.id)}
      onRefresh={load}
      refreshing={false}
      contentContainerStyle={{ paddingTop: 12 }}
      ListEmptyComponent={<Text style={[s.sub, { padding: 20 }]}>No bookings or follow-ups yet.</Text>}
      renderItem={({ item: b }) => (
        <View style={[s.row, { alignItems: 'flex-start' }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowName}>{b.kind === 'followup' ? 'Follow up: ' : ''}{b.client_name || b.title}</Text>
            <Text style={s.rowSub}>{fmt(b.at)}{b.note ? ` · ${b.note}` : ''}</Text>
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              {!ro && b.status === 'Pending' && <><Chip t="Confirm" onPress={() => setStatus(b.id, 'Confirmed')} /><Chip t="Decline" onPress={() => setStatus(b.id, 'Cancelled')} /></>}
              {!ro && b.status === 'Confirmed' && <><Chip t="Done" onPress={() => setStatus(b.id, 'Done')} /><Chip t="Cancel" onPress={() => setStatus(b.id, 'Cancelled')} /></>}
            </View>
          </View>
          <Text style={s.badge}>{b.status}</Text>
        </View>
      )}
    />
  );
}

/* ---------------- Knowledge vault (owner and manager) ---------------- */
function VaultTab() {
  const [rows, setRows] = useState([]);
  const [mode, setMode] = useState('link');
  const [f, setF] = useState({ topic: '', title: '', url: '', text: '', crawl: true, public: false });
  const load = useCallback(() => api('/sources').then(setRows).catch(() => {}), []);
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t); }, []);
  const add = async () => {
    try {
      if (mode === 'link') await api('/sources', 'POST', { topic: f.topic, title: f.title, url: f.url.trim(), crawl: f.crawl, public: f.public });
      else await api('/sources/text', 'POST', { topic: f.topic, title: f.title, text: f.text, public: f.public });
      setF({ ...f, title: '', url: '', text: '' });
      load();
    } catch (e) { Alert.alert(e.message); }
  };
  const topics = [...new Set(rows.map((r) => r.topic))];
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={s.h2}>Add knowledge</Text>
      <Text style={s.sub}>Paste a website or PDF link, or type notes. People pick a topic in Talk and get answers from it. Examples: “Treks” for itineraries, “DPR” for project reports.</Text>
      <View style={{ flexDirection: 'row' }}>
        <Chip t="Website or PDF link" on={mode === 'link'} onPress={() => setMode('link')} />
        <Chip t="Paste text" on={mode === 'text'} onPress={() => setMode('text')} />
      </View>
      <Field placeholder="Topic people will pick (e.g. Itineraries)" value={f.topic} onChangeText={(v) => setF({ ...f, topic: v })} />
      {topics.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false}>{topics.map((t) => <Chip key={t} t={t} onPress={() => setF({ ...f, topic: t })} />)}</ScrollView>}
      <Field autoCapitalize="sentences" placeholder="Name (optional)" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} />
      {mode === 'link' ? (
        <>
          <Field keyboardType="url" placeholder="https://yourwebsite.com/itineraries" value={f.url} onChangeText={(v) => setF({ ...f, url: v })} />
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <Switch value={f.crawl} onValueChange={(v) => setF({ ...f, crawl: v })} />
            <Text style={{ marginLeft: 8, color: C.ink, flex: 1 }}>Also read linked pages on the same site (up to 15)</Text>
          </View>
        </>
      ) : (
        <Field multiline autoCapitalize="sentences" style={{ height: 140, textAlignVertical: 'top' }} placeholder="Paste itineraries, project details, event dates, FAQs…" value={f.text} onChangeText={(v) => setF({ ...f, text: v })} />
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
        <Switch value={f.public} onValueChange={(v) => setF({ ...f, public: v })} />
        <Text style={{ marginLeft: 8, color: C.ink, flex: 1 }}>Public: everyone using the app can search this and its events</Text>
      </View>
      <Btn t="Add to vault" onPress={add} />

      <Text style={s.h2}>In the vault</Text>
      {rows.length === 0 && <Text style={s.sub}>Nothing yet.</Text>}
      {rows.map((r) => (
        <View key={r.id} style={[s.row, { marginHorizontal: 0, alignItems: 'flex-start' }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowName}>{r.title}</Text>
            <Text style={s.rowSub}>{r.topic}{r.pages ? ` · ${r.pages} page${r.pages > 1 ? 's' : ''}` : ''} · {r.public ? 'public' : 'private'}</Text>
            <Text style={{ color: r.status === 'ok' ? C.mute : r.status.startsWith('Failed') ? C.red : C.ink, marginTop: 2 }}>{r.status === 'ok' ? 'Ready' : r.status}</Text>
            <View style={{ flexDirection: 'row', marginTop: 8, flexWrap: 'wrap' }}>
              {r.url && <Chip t="Refresh" onPress={async () => { await api(`/sources/${r.id}/refresh`, 'POST').catch((e) => Alert.alert(e.message)); load(); }} />}
              <Chip t={r.public ? 'Make private' : 'Make public'} onPress={async () => { await api(`/sources/${r.id}`, 'PUT', { public: !r.public }).catch((e) => Alert.alert(e.message)); load(); }} />
              <Chip t="Remove" onPress={() => Alert.alert('Remove from vault?', r.title, [{ text: 'Keep' }, { text: 'Remove', style: 'destructive', onPress: async () => { await api(`/sources/${r.id}`, 'DELETE'); load(); } }])} />
            </View>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const PAY_PLANS = [
  { id: 'starter', name: 'Starter', desc: '1,000 AI chats/mo · 3 seats · Web chat & CRM', INR: 2000, NPR: 3200, USD: 25 },
  { id: 'business', name: 'Business', tag: 'RECOMMENDED', desc: '5,000 AI chats/mo · 15 seats · Voice, WhatsApp, FB, IG', INR: 4500, NPR: 7200, USD: 55 },
  { id: 'enterprise', name: 'Enterprise', desc: 'Unlimited chats & seats · Priority support', INR: 9000, NPR: 14400, USD: 110 },
];
const PAY_METHODS = [
  { id: 'upi_manual', label: 'UPI / QR' },
  { id: 'khalti', label: 'Khalti' },
  { id: 'esewa', label: 'eSewa' },
  { id: 'razorpay', label: 'Razorpay' },
  { id: 'stripe', label: 'Card (Stripe)' },
];

function PaymentModal({ org, onClose, onDone }) {
  const [plan, setPlan] = useState('business');
  const [cycle, setCycle] = useState('monthly');
  const [cur, setCur] = useState('NPR');
  const [prov, setProv] = useState('khalti');
  const [step, setStep] = useState('choose'); // 'choose' | 'success' | 'failed'
  const [busy, setBusy] = useState(false);
  const [upi, setUpi] = useState(null);
  const [utr, setUtr] = useState('');
  const [txRef, setTxRef] = useState('');

  const curPlan = PAY_PLANS.find((p) => p.id === plan);
  const amount = curPlan[cur] * (cycle === 'yearly' ? 10 : 1);
  const sym = cur === 'USD' ? '$' : cur === 'NPR' ? 'Rs ' : '₹';
  const provLabel = (PAY_METHODS.find((m) => m.id === prov) || {}).label || prov;

  const pay = async () => {
    setBusy(true);
    try {
      const r = await api('/billing/checkout', 'POST', { plan, cycle, currency: cur, provider: prov });
      setTxRef(r.ref || `PSM-${r.invoiceId}`);
      if (r.checkoutUrl) {
        await Linking.openURL(r.checkoutUrl);
      } else if (r.upiUri) {
        setUpi(r);
      } else if (r.esewaUrl) {
        await Linking.openURL(`${API_URL}/dashboard`);
      } else if (r.demoConfirmUrl) {
        Alert.alert('Demo Payment Preview', `Simulate ${provLabel} result for ${sym}${amount}:`, [
          {
            text: 'Simulate Success',
            onPress: async () => {
              await api('/billing/demo-confirm', 'POST', { invoiceId: r.invoiceId });
              setStep('success');
            },
          },
          { text: 'Simulate Failed', style: 'destructive', onPress: () => setStep('failed') },
          { text: 'Cancel', style: 'cancel' },
        ]);
      } else {
        setStep('success');
      }
    } catch (e) {
      setTxRef(`PSM-${Date.now().toString().slice(-6)}`);
      setStep('failed');
    }
    setBusy(false);
  };

  const submitUtr = async () => {
    if (!utr.trim()) return Alert.alert('Enter UTR / Transaction Reference');
    setBusy(true);
    try {
      await api('/billing/submit-utr', 'POST', { invoiceId: upi.invoiceId, utr: utr.trim() });
      setTxRef(utr.trim());
      setStep('success');
    } catch (e) { setStep('failed'); }
    setBusy(false);
  };

  if (step === 'success') {
    return (
      <Modal animationType="slide" onRequestClose={onDone}>
        <SafeAreaView style={s.root}>
          <View style={s.bar}>
            <TouchableOpacity onPress={onDone}><Ionicons name="chevron-back" size={24} color="#fff" /></TouchableOpacity>
            <Text style={s.brand}>Payment Status</Text>
            <View style={{ width: 24 }} />
          </View>
          <ScrollView style={s.body} contentContainerStyle={{ flexGrow: 1, padding: 24, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark-circle" size={88} color="#16A34A" />
            <Text style={[s.h1, { color: '#16A34A', marginTop: 12, textAlign: 'center' }]}>Payment Successful</Text>
            <Text style={[s.sub, { textAlign: 'center' }]}>Your payment is completed successfully</Text>
            <View style={[s.row, { marginHorizontal: 0, width: '100%', flexDirection: 'column', alignItems: 'center', paddingVertical: 18 }]}>
              <Text style={s.sub}>Amount Paid</Text>
              <Text style={{ fontSize: 28, fontWeight: '800', color: C.text, marginBottom: 8 }}>{sym}{amount}</Text>
              <Text style={{ fontWeight: '700', color: C.text }}>Booking / Plan: {curPlan.name} ({cycle})</Text>
              <Text style={s.rowSub}>Ref ID: {txRef}</Text>
              <Text style={s.rowSub}>Paid via {provLabel} · {new Date().toLocaleDateString()}</Text>
            </View>
            <Btn t="Done" onPress={onDone} style={{ width: '100%', marginTop: 16 }} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    );
  }

  if (step === 'failed') {
    return (
      <Modal animationType="slide" onRequestClose={() => setStep('choose')}>
        <SafeAreaView style={s.root}>
          <View style={s.bar}>
            <TouchableOpacity onPress={() => setStep('choose')}><Ionicons name="chevron-back" size={24} color="#fff" /></TouchableOpacity>
            <Text style={s.brand}>Payment Status</Text>
            <View style={{ width: 24 }} />
          </View>
          <ScrollView style={s.body} contentContainerStyle={{ flexGrow: 1, padding: 24, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close-circle" size={88} color="#DC2626" />
            <Text style={[s.h1, { color: '#DC2626', marginTop: 12, textAlign: 'center' }]}>Payment Failed</Text>
            <Text style={[s.sub, { textAlign: 'center' }]}>Transaction could not be completed</Text>
            <View style={{ width: '100%', backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5', borderRadius: 14, padding: 14, marginBottom: 14 }}>
              <Text style={{ color: '#991B1B', fontWeight: '700', fontSize: 13, marginBottom: 4 }}>Refund Notice</Text>
              <Text style={{ color: '#7F1D1D', fontSize: 13, lineHeight: 19 }}>
                If any amount was deducted, it will be refunded to your account within 3–5 business days.
              </Text>
            </View>
            <Text style={s.rowSub}>Amount: {sym}{amount} · Ref ID: {txRef || 'N/A'}</Text>
            <Btn ghost t="Try Again" onPress={() => setStep('choose')} style={{ width: '100%', marginTop: 18, borderColor: '#DC2626' }} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    );
  }

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.root}>
        <View style={s.bar}>
          <TouchableOpacity onPress={onClose}><Ionicons name="chevron-back" size={24} color="#fff" /></TouchableOpacity>
          <Text style={s.brand}>Payment</Text>
          <View style={{ width: 24 }} />
        </View>
        <ScrollView style={s.body} contentContainerStyle={{ padding: 16 }}>
          <View style={[s.row, { marginHorizontal: 0, flexDirection: 'column', alignItems: 'center', paddingVertical: 16 }]}>
            <Text style={{ fontWeight: '700', color: C.mute, fontSize: 12 }}>{org?.name || 'PSM Business'}</Text>
            <Text style={{ fontSize: 13, color: C.mute, marginTop: 4 }}>Total Amount</Text>
            <Text style={{ fontSize: 30, fontWeight: '800', color: C.text }}>{sym}{amount}</Text>
            <Text style={s.rowSub}>Plan: {curPlan.name} · {cycle === 'yearly' ? '1 Year (2 Months Free)' : '1 Month'}</Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            <Chip t="Monthly" on={cycle === 'monthly'} onPress={() => setCycle('monthly')} />
            <Chip t="Yearly (2 Mo Free)" on={cycle === 'yearly'} onPress={() => setCycle('yearly')} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
            {['NPR', 'INR', 'USD'].map((c) => <Chip key={c} t={c} on={cur === c} onPress={() => setCur(c)} />)}
          </View>

          {PAY_PLANS.map((p) => {
            const on = plan === p.id;
            const pr = p[cur] * (cycle === 'yearly' ? 10 : 1);
            return (
              <TouchableOpacity key={p.id} activeOpacity={0.85} onPress={() => { setPlan(p.id); setUpi(null); }}
                style={[s.row, { marginHorizontal: 0, borderWidth: on ? 2 : 1, borderColor: on ? C.gold : C.line }]}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={s.rowName}>{p.name}</Text>
                    {p.tag && <Text style={s.badge}>{p.tag}</Text>}
                  </View>
                  <Text style={s.rowSub}>{p.desc}</Text>
                </View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: C.text }}>{sym}{pr}</Text>
              </TouchableOpacity>
            );
          })}

          <Text style={s.h2}>Choose Payment Method</Text>
          {PAY_METHODS.map((m) => {
            const on = prov === m.id;
            return (
              <TouchableOpacity key={m.id} activeOpacity={0.85} onPress={() => { setProv(m.id); setUpi(null); }}
                style={[s.row, { marginHorizontal: 0, borderWidth: on ? 2 : 1, borderColor: on ? C.gold : C.line, paddingVertical: 12 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowName}>{m.label}</Text>
                </View>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? C.gold : C.mute} />
              </TouchableOpacity>
            );
          })}

          {upi ? (
            <View style={[s.row, { marginHorizontal: 0, flexDirection: 'column', alignItems: 'stretch' }]}>
              <Text style={s.rowName}>Pay {sym}{upi.amount} via UPI</Text>
              <Text style={s.rowSub}>UPI ID: {upi.upiId} · Ref: {upi.ref}</Text>
              <Btn ghost icon="open-outline" t="Open UPI App (GPay / PhonePe)" onPress={() => Linking.openURL(upi.upiUri).catch(() => Alert.alert('No UPI app found'))} />
              <Field style={{ marginTop: 10 }} placeholder="Enter UTR / Transaction ID after paying" value={utr} onChangeText={setUtr} />
              <Btn loading={busy} icon="checkmark-circle-outline" t="Submit Payment Reference" onPress={submitUtr} />
            </View>
          ) : (
            <Btn loading={busy} icon="lock-closed-outline" t={`Continue to Pay ${sym}${amount}`} onPress={pay} />
          )}
          <Btn ghost t="Cancel" onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
function MoreTab({ me, refresh, onSignOut }) {
  const owner = me.role === 'owner';
  const lead = me.role === 'owner' || me.role === 'manager';
  const [payOpen, setPayOpen] = useState(false);
  const [info, setInfo] = useState('');
  const [team, setTeam] = useState([]);
  const [u, setU] = useState({ username: '', password: '', name: '', role: 'worker' });
  
  const [name, setName] = useState(me.name);
  const [pw, setPw] = useState({ current: '', password: '' });
  const [cm, setCm] = useState({ on: false, dm: true });
  const saveCm = async (next) => { const prev = cm; setCm(next); try { await api('/settings/comments', 'PUT', next); } catch (e) { setCm(prev); Alert.alert(e.message); } };
  const upgradePlan = async (plan) => {
    try {
      const r = await api('/billing/checkout', 'POST', { plan, cycle: 'monthly', currency: 'INR', provider: 'auto' });
      if (r.checkoutUrl) return Linking.openURL(r.checkoutUrl);
      if (r.upiUri) return Alert.alert('UPI Payment', `Pay ${r.currency} ${r.amount} to ${r.upiId} (Ref: ${r.ref}).`, [{ text: 'Open UPI App', onPress: () => Linking.openURL(r.upiUri) }, { text: 'OK' }]);
      Alert.alert('Upgrade initiated', `Invoice #${r.invoiceId} created (${r.currency} ${r.amount}). Complete payment in your web dashboard.`);
    } catch (e) { Alert.alert(e.message); }
  };
  const loadTeam = () => lead && api('/team').then(setTeam).catch(() => {});
  useEffect(() => { if (owner) api('/settings').then((r) => { setInfo(r.info); if (r.comments) setCm(r.comments); }).catch(() => {}); loadTeam(); }, []);
  const f = me.features;
  const trialLeft = me.org?.plan === 'trial' ? Math.max(0, Math.ceil((me.org.trialEnds - Date.now()) / 864e5)) : null;

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={s.h2}>My profile</Text>
      <Text style={s.sub}>{me.org?.name} · {ROLE_LABEL[me.role]}</Text>
      <Field autoCapitalize="words" value={name} onChangeText={setName} />
      <Btn ghost t="Save name" onPress={() => api('/me', 'PUT', { name }).then(refresh).then(() => Alert.alert('Saved')).catch((e) => Alert.alert(e.message))} />
      <Field secureTextEntry placeholder="Current password" value={pw.current} onChangeText={(v) => setPw({ ...pw, current: v })} style={{ marginTop: 10 }} />
      <Field secureTextEntry placeholder="New password (6+ characters)" value={pw.password} onChangeText={(v) => setPw({ ...pw, password: v })} />
      <Btn ghost t="Change password" onPress={() => api('/me', 'PUT', pw).then(() => { setPw({ current: '', password: '' }); Alert.alert('Password changed'); }).catch((e) => Alert.alert(e.message))} />

      {owner && (
        <>
          <Text style={s.h2}>Plan</Text>
          <View style={[s.row, { marginHorizontal: 0, alignItems: 'flex-start' }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.rowName}>{f.plan[0].toUpperCase() + f.plan.slice(1)}{trialLeft !== null ? (trialLeft > 0 ? ` (trial, ${trialLeft} days left)` : ' (trial ended)') : ''}</Text>
              <Text style={s.rowSub}>{f.seats > 1e5 ? 'Unlimited' : f.seats} people · {f.sources > 1e5 ? 'unlimited' : f.sources} vault source{f.sources === 1 ? '' : 's'} · {f.chatsPerMonth > 1e8 ? 'unlimited' : f.chatsPerMonth} chats a month</Text>
              <Text style={s.rowSub}>{f.roles.length > 1 ? 'team roles, ' : ''}{f.channels ? 'WhatsApp, Messenger, Instagram, ' : ''}{f.comments ? 'comment replies, ' : ''}{f.leadCapture ? 'contact capture, ' : ''}{f.chatSearch ? 'chat search, ' : ''}{f.crawl ? 'whole-site reading' : 'single pages only'}</Text>
            </View>
          </View>
          <Btn ghost t="Upgrade / Change plan" onPress={() => setPayOpen(true)} />
          {payOpen && <PaymentModal org={me.org} onClose={() => setPayOpen(false)} onDone={() => { setPayOpen(false); refresh(); }} />}

          <Text style={s.h2}>Business info</Text>
          <Text style={s.sub}>Name, services, prices, hours, location, how to book. The assistant answers your clients from this and from your vault.</Text>
          <Field multiline autoCapitalize="sentences" style={{ height: 180, textAlignVertical: 'top' }} value={info} onChangeText={setInfo} />
          <Btn t="Save business info" onPress={() => api('/settings', 'PUT', { info }).then(() => Alert.alert('Saved')).catch((e) => Alert.alert(e.message))} />

          <Text style={s.h2}>Facebook and Instagram comments</Text>
          <Text style={s.sub}>When someone asks a question under your post, the assistant answers there and can message them privately to continue. It skips praise and spam. Needs the Business plan.</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <Switch value={cm.on} onValueChange={(v) => saveCm({ ...cm, on: v })} />
            <Text style={{ marginLeft: 8, color: C.ink, flex: 1 }}>Reply to comments on my posts</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Switch value={cm.dm} disabled={!cm.on} onValueChange={(v) => saveCm({ ...cm, dm: v })} />
            <Text style={{ marginLeft: 8, color: C.ink, flex: 1 }}>Also send a private message</Text>
          </View>
        </>
      )}

      {CAN_MANAGE_VAULT.includes(me.role) && me.org?.slug && (
        <>
          <Text style={s.h2}>Your talk link</Text>
          <Text style={s.sub}>Post it on Facebook, Instagram, WhatsApp, Google Maps, or print it as a QR code. People open it in any browser, no app. They ask by text{f.channels ? ' or voice' : ''}, and every enquiry lands in your Clients tab.</Text>
          <Field editable={false} selectTextOnFocus value={`${API_URL}/b/${me.org.slug}`} />
          <Btn t="Share link" onPress={() => Share.share({ message: `Ask us anything: ${API_URL}/b/${me.org.slug}` })} />
          <Btn ghost t="Open the page" onPress={() => Linking.openURL(`${API_URL}/b/${me.org.slug}`)} />
          <Btn ghost t="View QR code" onPress={() => Linking.openURL(`${API_URL}/qr?slug=${me.org.slug}`)} />
        </>
      )}

      {lead && (
        <>
          <Text style={s.h2}>Team</Text>
          {team.map((x) => (
            <View key={x.id} style={[s.row, { marginHorizontal: 0 }]}>
              <View style={{ flex: 1 }}><Text style={s.rowName}>{x.name || x.username}</Text><Text style={s.rowSub}>{x.username}</Text></View>
              <Text style={s.badge}>{ROLE_LABEL[x.role] || x.role}</Text>
              {x.role !== 'owner' && x.id !== me.id && (owner || x.role !== 'manager') && (
                <TouchableOpacity onPress={() => Alert.alert('Remove?', x.name || x.username, [{ text: 'Keep' }, { text: 'Remove', style: 'destructive', onPress: async () => { await api(`/team/${x.id}`, 'DELETE').catch((e) => Alert.alert(e.message)); loadTeam(); } }])}>
                  <Text style={{ color: C.red, marginLeft: 12 }}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
          <Field autoCapitalize="words" placeholder="Name" value={u.name} onChangeText={(v) => setU({ ...u, name: v })} />
          <Field placeholder="Username" value={u.username} onChangeText={(v) => setU({ ...u, username: v })} />
          <Field placeholder="Password (6+ characters)" secureTextEntry value={u.password} onChangeText={(v) => setU({ ...u, password: v })} />
          <Text style={[s.sub, { marginBottom: 4 }]}>Role</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {['manager', 'receptionist', 'worker', 'marketing', 'viewer'].filter((r) => owner || r !== 'manager').map((r) => (
              <Chip key={r} t={ROLE_LABEL[r]} on={u.role === r} onPress={() => setU({ ...u, role: r })} />
            ))}
          </View>
          <Text style={s.sub}>{ROLE_HELP[u.role]}{f.roles.includes(u.role) ? '' : ' Needs the Business plan.'}</Text>
          <Btn ghost t="Add to team" onPress={async () => {
            try { await api('/team', 'POST', u); setU({ username: '', password: '', name: '', role: 'worker' }); loadTeam(); }
            catch (e) { Alert.alert(e.message); }
          }} />
        </>
      )}
      <Btn t="Sign out" onPress={onSignOut} style={{ marginTop: 24 }} />
      <DeleteAccount role={me.role} onDone={onSignOut} />
    </ScrollView>
  );
}
