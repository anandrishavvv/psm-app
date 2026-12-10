// Address of your deployed server (see README).
export const API_URL = 'https://psm-app-g2eu.onrender.com';
// Where business owners go to change plan (your website or WhatsApp link).
export const UPGRADE_URL = 'https://psm-app-g2eu.onrender.com/dashboard';
// RevenueCat public SDK keys for Personal Plus (revenuecat.com).
export const RC_KEYS = { ios: '', android: '' };
// Set to true only for offline sample-data demos. Keep false for production releases.
export const SHOW_DEMO = false;

export const LANGS = [
  { name: 'English', code: 'en-US', ai: 'English' },
  { name: 'नेपाली', code: 'ne-NP', ai: 'Nepali' },
  { name: 'हिन्दी', code: 'hi-IN', ai: 'Hindi' },
  { name: 'Español', code: 'es-ES', ai: 'Spanish' },
  { name: 'Français', code: 'fr-FR', ai: 'French' },
  { name: 'العربية', code: 'ar-SA', ai: 'Arabic' },
  { name: '中文', code: 'zh-CN', ai: 'Chinese' },
  { name: 'ދިވެހި', code: 'dv-MV', ai: 'Dhivehi' },
];

export const STATUSES = ['New', 'Talking', 'Needs human', 'Booked', 'Closed'];

const digits = (s = '') => s.replace(/[^\d]/g, '');
const handle = (s = '') => s.replace(/^@/, '').trim();

export const CHANNELS = [
  { key: 'whatsapp', label: 'WhatsApp', num: true, url: (v) => `https://wa.me/${digits(v)}` },
  { key: 'messenger', label: 'Messenger', url: (v) => `https://m.me/${handle(v)}` },
  { key: 'instagram', label: 'Instagram', url: (v) => `https://instagram.com/${handle(v)}` },
  { key: 'telegram', label: 'Telegram', url: (v) => `https://t.me/${handle(v)}` },
  { key: 'viber', label: 'Viber', num: true, url: (v) => `viber://chat?number=%2B${digits(v)}` },
  { key: 'phone', label: 'Call', num: true, url: (v) => `tel:${v.replace(/[^\d+]/g, '')}` },
];
