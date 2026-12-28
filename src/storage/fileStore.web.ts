import AsyncStorage from "@react-native-async-storage/async-storage";

/** Browser stand-in for fileStore.ts, used for local development with `npm run web`. */
const key = (name: string) => "noor.mobile.file." + name;

export const readBookFile = (name: string): Promise<string | null> => AsyncStorage.getItem(key(name));

export async function writeBookFile(name: string, text: string): Promise<number> {
  await AsyncStorage.setItem(key(name), text);
  return text.length;
}

export const deleteBookFile = (name: string): Promise<void> => AsyncStorage.removeItem(key(name));
