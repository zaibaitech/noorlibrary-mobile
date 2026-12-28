import type { Edition } from "../api/types";

const HOST = "www.noorlibrary.app";
const SITE = "https://" + HOST;

/** Public page of a book on the website, for sharing. Opens the app when it is installed. */
export const bookUrl = (id: string) => `${SITE}/books/${encodeURIComponent(id)}`;
/** The same page, with the passage for the app to open at. */
export const passageUrl = (id: string, edition: Edition, unitId: string) => `${bookUrl(id)}?edition=${edition}&passage=${encodeURIComponent(unitId)}`;
export const PRIVACY_URL = `${SITE}/privacy`;

/**
 * The screen for a link to the website: /book/…, /books/… and /author/…. Anything that is not a website link is
 * returned as it came, for the router to handle.
 */
export function screenForLink(link: string): string {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return link;
  }
  if (!/^https?:$/.test(url.protocol) || (url.hostname !== HOST && "www." + url.hostname !== HOST)) return link;
  const [kind, id] = url.pathname.split("/").filter(Boolean);
  if (!id) return "/";
  if (kind === "author") return "/author/" + id;
  if (kind !== "book" && kind !== "books") return "/";
  const passage = url.searchParams.get("passage");
  if (!passage) return "/book/" + id;
  const edition = url.searchParams.get("edition");
  return `/reader/${id}?passage=${encodeURIComponent(passage)}${edition === "ar" || edition === "en" ? "&edition=" + edition : ""}`;
}
