import { useState } from 'react';
import { Alert } from 'react-native';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

export { Speech };

// Speech to text. Only mount one screen using this at a time.
export function useVoice(langCode, onText) {
  const [listening, setListening] = useState(false);
  useSpeechRecognitionEvent('result', (e) => onText(e.results?.[0]?.transcript || ''));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', () => setListening(false));
  const toggle = async () => {
    if (listening) return ExpoSpeechRecognitionModule.stop();
    const p = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!p.granted) return Alert.alert('Microphone needed', 'Allow microphone access to talk.');
    Speech.stop();
    setListening(true);
    ExpoSpeechRecognitionModule.start({ lang: langCode, interimResults: true });
  };
  return { listening, toggle };
}
