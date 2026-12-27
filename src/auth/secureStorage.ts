import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Supabase session storage backed by expo-secure-store (Keychain / Keystore).
 * SecureStore warns above ~2 KB per value, and a Supabase session can be larger, so values are split into chunks.
 * On web (no SecureStore) it falls back to AsyncStorage.
 */
const CHUNK_SIZE = 1800;
const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, "_");

async function getChunkCount(key: string): Promise<number> {
  const raw = await SecureStore.getItemAsync(safeKey(key) + ".chunks");
  const n = raw ? Number(raw) : 0;
  return Number.isFinite(n) ? n : 0;
}

async function clearChunks(key: string) {
  const count = await getChunkCount(key);
  for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(safeKey(key) + "." + i);
  await SecureStore.deleteItemAsync(safeKey(key) + ".chunks");
}

export const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === "web") return AsyncStorage.getItem(key);
    try {
      const count = await getChunkCount(key);
      if (!count) return SecureStore.getItemAsync(safeKey(key));
      let value = "";
      for (let i = 0; i < count; i++) {
        const part = await SecureStore.getItemAsync(safeKey(key) + "." + i);
        if (part == null) return null;
        value += part;
      }
      return value;
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === "web") return AsyncStorage.setItem(key, value);
    await clearChunks(key);
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(safeKey(key), value);
      return;
    }
    await SecureStore.deleteItemAsync(safeKey(key));
    const chunks = Math.ceil(value.length / CHUNK_SIZE);
    for (let i = 0; i < chunks; i++) {
      await SecureStore.setItemAsync(safeKey(key) + "." + i, value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
    }
    await SecureStore.setItemAsync(safeKey(key) + ".chunks", String(chunks));
  },
  async removeItem(key: string): Promise<void> {
    if (Platform.OS === "web") return AsyncStorage.removeItem(key);
    await clearChunks(key);
    await SecureStore.deleteItemAsync(safeKey(key));
  },
};
