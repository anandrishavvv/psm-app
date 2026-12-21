import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, Linking, Alert, Modal, ScrollView, KeyboardAvoidingView, Platform, SafeAreaView } from 'react-native';
import { api } from './api';
import { LANGS } from './config';
import { useVoice, Speech } from './voice';
import { C, s, Btn, Chip, Field, WhenPicker } from './ui';

// Personal accounts: ask the public assistant. Voice talk is a Plus feature.
export default function Talk({ me, lang, setLang, onLocked }) {
  const [topics, setTopics] = useState([]);
  const [topic, setTopic] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(null);
  const [speak, setSpeak] = useState(true);
  const [booking, setBooking] = useState(false);
  const [orgs, setOrgs] = useState([]);
  const [org, setOrg] = useState(null);
  const [when, setWhen] = useState(0);
  const [note, setNote] = useState('');
  const list = useRef();
  const sending = useRef(false);
  const plus = me.features.voice;
  const voice = useVoice(lang.code, setText);

  useEffect(() => { api('/public/topics').then(setTopics).catch(() => {}); }, []);

  const send = async () => {
    const q = text.trim();
    if (!q || busy || sending.current) return;
    sending.current = true;
    setText('');
    setBusy(true);
    setMsgs((m) => [...m, { me: true, t: q }]);
    try {
      const out = await api('/ask', 'POST', { message: q, language: lang.ai, topic });
      setMsgs((m) => [...m, { me: false, t: out.reply, sources: out.sources }]);
      setLeft(out.left);
      if (plus && speak) Speech.speak(out.reply, { language: lang.code });
    } catch (e) {
      if (e.code === 'limit') { setMsgs((m) => m.slice(0, -1)); onLocked('limit'); }
      else setMsgs((m) => [...m, { me: false, t: 'No connection right now. Please try again.' }]);
    }
    sending.current = false;
    setBusy(false);
    setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60);
  };

  const openBooking = async () => {
    setOrgs(await api('/public/orgs').catch(() => []));
    setBooking(true);
  };
  const requestBooking = async () => {
    if (!org) return Alert.alert('Pick a business');
    try {
      await api('/bookings/request', 'POST', { org_id: org, at: when, note });
      setBooking(false); setNote('');
      Alert.alert('Request sent', 'The business will confirm your time.');
    } catch (e) { Alert.alert(e.message); }
  };

  return (
    <KeyboardAvoidingView style={s.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, minHeight: 48 }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center' }}>
        {LANGS.map((l) => <Chip key={l.code} t={l.name} on={lang.code === l.code} onPress={() => setLang(l)} />)}
      </ScrollView>
      {topics.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, minHeight: 46 }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 4, alignItems: 'center' }}>
          <Chip t="Everything" on={!topic} onPress={() => setTopic(null)} />
          {topics.map((t) => <Chip key={t.topic} t={t.topic} on={topic === t.topic} onPress={() => setTopic(t.topic)} />)}
        </ScrollView>
      )}
      <FlatList
        ref={list}
        data={msgs}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={{ padding: 14 }}
        ListEmptyComponent={<Text style={s.sub}>Hi {me.name}! {topics.length ? 'Pick a topic above, then ' : ''}type your question{plus ? ' or tap the mic' : ''}.</Text>}
        renderItem={({ item }) => (
          <View style={{ alignSelf: item.me ? 'flex-end' : 'flex-start', maxWidth: '85%', marginBottom: 8 }}>
            <TouchableOpacity activeOpacity={0.8} onPress={() => !item.me && (plus ? Speech.speak(item.t, { language: lang.code }) : onLocked('voice'))}
              style={{ padding: 12, borderRadius: 14, backgroundColor: item.me ? C.ink : C.paper, borderWidth: item.me ? 0 : 1, borderColor: C.line }}>
              <Text style={{ color: item.me ? '#fff' : C.ink, fontSize: 16 }}>{item.t}</Text>
            </TouchableOpacity>
            {item.sources?.length > 0 && (
              <TouchableOpacity onPress={() => Linking.openURL(item.sources[0])}>
                <Text style={{ color: C.mute, fontSize: 13, marginTop: 4 }}>Read more: {item.sources[0].replace(/^https?:\/\//, '').slice(0, 40)}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      />
      <View style={{ flexDirection: 'row', paddingHorizontal: 12, alignItems: 'center' }}>
        <Chip t="Book a time" onPress={openBooking} />
        {left !== null && !plus && <Text style={{ color: C.mute, marginLeft: 4, marginBottom: 6 }}>{left} free question{left === 1 ? '' : 's'} left today</Text>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, backgroundColor: C.paper, borderTopWidth: 1, borderColor: C.line }}>
        <Round onPress={() => (plus ? (setSpeak(!speak), Speech.stop()) : onLocked('voice'))}>{!plus ? '🔒' : speak ? '🔊' : '🔇'}</Round>
        <TextInput style={[s.input, { flex: 1, marginBottom: 0 }]} placeholder={voice.listening ? 'Listening…' : 'Ask anything'} placeholderTextColor={C.mute} value={text} onChangeText={setText} onSubmitEditing={send} />
        <Round onPress={() => (plus ? voice.toggle() : onLocked('voice'))} style={voice.listening && { backgroundColor: C.gold }}>{plus ? '🎤' : '🔒'}</Round>
        <Round onPress={send} style={{ backgroundColor: C.ink }}><Text style={{ color: '#fff' }}>{busy ? '…' : '➤'}</Text></Round>
      </View>

      <Modal visible={booking} animationType="slide" onRequestClose={() => setBooking(false)}>
        <SafeAreaView style={s.root}>
          <ScrollView style={s.body} contentContainerStyle={{ padding: 16 }}>
            <Text style={s.h1}>Book a time</Text>
            <Text style={s.sub}>Pick a business, a day and an hour. They will confirm.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {orgs.length === 0 && <Text style={s.sub}>No businesses have public information yet.</Text>}
              {orgs.map((o) => <Chip key={o.id} t={o.name} on={org === o.id} onPress={() => setOrg(o.id)} />)}
            </View>
            <WhenPicker onChange={setWhen} />
            <Field style={{ marginTop: 12 }} placeholder="What is it about? (optional)" value={note} onChangeText={setNote} />
            <Btn t="Send request" onPress={requestBooking} />
            <Btn ghost t="Cancel" onPress={() => setBooking(false)} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const Round = ({ children, onPress, style }) => (
  <TouchableOpacity onPress={onPress} style={[{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.mist, alignItems: 'center', justifyContent: 'center' }, style]}>
    {typeof children === 'string' ? <Text style={{ fontSize: 18 }}>{children}</Text> : children}
  </TouchableOpacity>
);
