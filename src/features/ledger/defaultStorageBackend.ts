import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StorageBackend } from './storage';

/**
 * Cross-platform storage adapter using @react-native-async-storage/async-storage
 * (SQLite-backed on Expo Android/iOS, localStorage-backed on Expo Web).
 */
export function createDefaultStorageBackend(): StorageBackend {
  return {
    getItem: (key: string) => AsyncStorage.getItem(key),
    setItem: (key: string, value: string) => AsyncStorage.setItem(key, value),
  };
}
