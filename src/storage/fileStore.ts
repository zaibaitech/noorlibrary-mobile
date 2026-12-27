import { Directory, File, Paths } from "expo-file-system";

/**
 * Book text on disk. AsyncStorage is not an option for whole books: on Android it holds 6 MB in total and
 * fails to read any single value above about 2 MB.
 */
const folder = () => new Directory(Paths.document, "books");

export async function readBookFile(name: string): Promise<string | null> {
  const file = new File(folder(), name);
  return file.exists ? file.text() : null;
}

/** Writes the file and returns its size in bytes. */
export async function writeBookFile(name: string, text: string): Promise<number> {
  const dir = folder();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, name);
  if (!file.exists) file.create();
  file.write(text);
  return file.size;
}

export async function deleteBookFile(name: string): Promise<void> {
  const file = new File(folder(), name);
  if (file.exists) file.delete();
}
