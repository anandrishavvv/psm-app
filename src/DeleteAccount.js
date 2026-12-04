import React, { useState } from 'react';
import { Modal, Text, TouchableOpacity, View, Alert } from 'react-native';
import { api } from './api';
import { C, s, Btn, Field } from './ui';

// Required by the App Store and Google Play: people can delete their account inside the app.
export default function DeleteAccount({ role, onDone }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const warn = role === 'owner'
    ? 'This permanently deletes your whole business: clients, conversations, bookings, vault, events and every team login.'
    : role === 'personal'
      ? 'This permanently deletes your profile, history and saved events.'
      : 'This permanently deletes your login. Your clients stay with the business.';
  const go = async () => {
    try { await api('/me/delete', 'POST', { password: pw }); setOpen(false); setPw(''); onDone(); }
    catch (e) { Alert.alert(e.message); }
  };
  return (
    <>
      <TouchableOpacity style={{ padding: 14, alignItems: 'center' }} onPress={() => setOpen(true)}>
        <Text style={{ color: C.red }}>Delete my account</Text>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 28 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 20 }}>
            <Text style={s.h2}>Delete account?</Text>
            <Text style={s.sub}>{warn} This cannot be undone.</Text>
            <Field secureTextEntry placeholder="Enter your password to confirm" value={pw} onChangeText={setPw} />
            <Btn t="Delete forever" onPress={go} style={{ backgroundColor: C.red }} />
            <Btn ghost t="Keep my account" onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}
