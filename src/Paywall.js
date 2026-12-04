import React, { useState } from 'react';
import { Modal, SafeAreaView, ScrollView, Text, Alert } from 'react-native';
import { s, C, Btn } from './ui';
import { buyPlus, restorePurchases } from './billing';
import { isDemo, demoUpgrade } from './demo';

const WHY = {
  voice: 'Voice talk is part of Plus: speak your question and hear the answer.',
  limit: 'You have used today’s free questions.',
  favorites: 'Saving events is part of Plus.',
};

export default function Paywall({ reason, onClose, refresh }) {
  const [busy, setBusy] = useState(false);
  // The server updates the plan when the store confirms payment, so check a few times.
  const waitForPlus = async () => {
    for (let i = 0; i < 6; i++) {
      const me = await refresh();
      if (me?.features?.voice) return true;
      await new Promise((r) => setTimeout(r, 2000));
    }
    return false;
  };
  const act = async (fn) => {
    setBusy(true);
    try {
      await fn();
      (await waitForPlus()) ? onClose() : Alert.alert('Almost there', 'Your purchase is processing. Plus will switch on shortly.');
    } catch (e) { if (!/cancel/i.test(e.message)) Alert.alert(e.message); }
    setBusy(false);
  };
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.root}>
        <ScrollView style={s.body} contentContainerStyle={{ padding: 20 }}>
          <Text style={s.h1}>PSM Plus</Text>
          <Text style={s.sub}>{WHY[reason] || 'Unlock everything.'}</Text>
          {isDemo() && <Text style={s.sub}>Demo: no payment is taken. Tap Get Plus to see Plus unlocked.</Text>}
          {['Voice talk in 7 languages: speak and listen', 'Voice search for events', 'Hundreds of questions a day', 'Save events you care about', 'A full year of history'].map((t) => (
            <Text key={t} style={{ color: C.ink, fontSize: 16, marginBottom: 8 }}>• {t}</Text>
          ))}
          <Btn t={busy ? 'Please wait…' : 'Get Plus'} onPress={() => !busy && act(isDemo() ? async () => demoUpgrade() : buyPlus)} style={{ marginTop: 16 }} />
          <Btn ghost t="Restore purchases" onPress={() => !busy && act(isDemo() ? async () => demoUpgrade() : restorePurchases)} />
          <Btn ghost t="Not now" onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
