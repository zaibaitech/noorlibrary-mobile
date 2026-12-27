import { bookAccessState, isSampleOnly, percentRead } from "../src/lib/access";

describe("book access state", () => {
  it("free books can be read in full", () => {
    const s = bookAccessState({ paid: false, readable: true });
    expect(s).toMatchObject({ primary: "read", showSample: false, showReaderNotice: false, fullAccess: true });
  });

  it("paid books that are not owned offer the sample and the reader-app notice", () => {
    const s = bookAccessState({ paid: true, readable: true }, { signedIn: false });
    expect(s).toMatchObject({ primary: "sample", showSample: true, showReaderNotice: true, fullAccess: false, owned: false });
  });

  it("paid books owned on the account can be read", () => {
    expect(bookAccessState({ paid: true, readable: true, owned: true }).primary).toBe("read");
    expect(bookAccessState({ paid: true, readable: true }, { ownedIds: ["knowing-the-self"], bookId: "knowing-the-self" })).toMatchObject({
      primary: "read",
      owned: true,
      showReaderNotice: false,
    });
  });

  it("trusts the server's full content only for a signed-in reader", () => {
    expect(bookAccessState({ paid: true, readable: true }, { contentAccess: "full", signedIn: true }).fullAccess).toBe(true);
    expect(bookAccessState({ paid: true, readable: true }, { contentAccess: "full", signedIn: false }).fullAccess).toBe(false);
    expect(bookAccessState({ paid: true, readable: true }, { contentAccess: "sample", signedIn: true }).primary).toBe("sample");
  });

  it("marks books that are not readable as unavailable", () => {
    expect(bookAccessState({ paid: false, readable: false }).primary).toBe("unavailable");
  });

  it("computes percent read", () => {
    expect(isSampleOnly("sample")).toBe(true);
    expect(percentRead(0, 10)).toBe(10);
    expect(percentRead(9, 10)).toBe(100);
    expect(percentRead(0, 0)).toBe(0);
  });
});
