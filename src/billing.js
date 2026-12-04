import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';
import { RC_KEYS } from './config';

let ready = false;

// Ties the store purchase to our user id, so RevenueCat can tell the server who paid.
export async function initBilling(userId) {
  const apiKey = Platform.OS === 'ios' ? RC_KEYS.ios : RC_KEYS.android;
  if (!apiKey) return false;
  Purchases.configure({ apiKey, appUserID: String(userId) });
  ready = true;
  return true;
}

export async function buyPlus() {
  if (!ready) throw new Error('Purchases are not set up yet.');
  const offerings = await Purchases.getOfferings();
  const pkg = offerings.current?.availablePackages?.[0];
  if (!pkg) throw new Error('No plan is available right now.');
  await Purchases.purchasePackage(pkg);
}

export const restorePurchases = () => {
  if (!ready) throw new Error('Purchases are not set up yet.');
  return Purchases.restorePurchases();
};
