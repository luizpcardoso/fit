import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { mealStorage } from './meal-sync-storage';
import { clearWorkoutStorage } from './workout-run-storage';

// When a session expires (refresh rejected), the account's unsent meals and workout stay on
// the device so they sync after the same person signs in again. Only the owner id is stored here.
// An explicit logout, or a different account signing in, removes that retained data.
const KEY = 'fit.auth.retained-owner';
let retained: string | null = null;

const store = {
  get: async () => Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) ?? null : SecureStore.getItemAsync(KEY),
  set: async (value: string | null) => {
    if (Platform.OS === 'web') { if (value) globalThis.localStorage?.setItem(KEY, value); else globalThis.localStorage?.removeItem(KEY); return; }
    if (value) await SecureStore.setItemAsync(KEY, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    else await SecureStore.deleteItemAsync(KEY);
  },
};

/** Synchronous check used by providers when their owner signs out. */
export function isLocalDataRetained(owner: string) { return retained === owner; }

/** Keeps the owner's local queue after an involuntary sign-out. Call before clearing the user. */
export async function retainLocalData(owner: string) {
  retained = owner;
  await store.set(owner).catch(() => {});
}

export async function clearOwnerLocalData(owner: string) {
  await Promise.all([mealStorage.clear(owner), clearWorkoutStorage(owner), clearWorkoutStorage(`${owner}.plans`)]);
}

/** Called after a successful sign-in: data retained for another account is removed from this device. */
export async function settleRetainedLocalData(signedInOwner: string) {
  const previous = retained ?? await store.get().catch(() => null);
  retained = null;
  await store.set(null).catch(() => {});
  if (previous && previous !== signedInOwner) await clearOwnerLocalData(previous).catch(() => {});
}

/** Explicit logout: the providers clear the current owner's data; nothing stays retained. */
export async function forgetRetainedLocalData() {
  retained = null;
  await store.set(null).catch(() => {});
}
