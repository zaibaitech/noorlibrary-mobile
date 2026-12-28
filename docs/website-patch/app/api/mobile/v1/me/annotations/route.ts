import { syncRoute } from "../sync";

export const dynamic = "force-dynamic";
export const { GET, PUT } = syncRoute({
  table: "mobile_annotations",
  put: "mobile_put_annotations",
  toItem: (r) => ({
    bookId: r.book_id, edition: r.edition, kind: r.kind, unitId: r.unit_id, chapterId: r.chapter_id, label: r.label,
    color: r.color, note: r.note, createdAt: r.created_at, updatedAt: r.updated_at, deletedAt: r.deleted_at,
  }),
});
