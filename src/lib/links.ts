const SITE = "https://www.noorlibrary.app";

/** Public page of a book on the website, for sharing. */
export const bookUrl = (id: string) => `${SITE}/book/${encodeURIComponent(id)}`;
export const PRIVACY_URL = `${SITE}/privacy`;
