import { syncRoute } from "../sync";

export const dynamic = "force-dynamic";
export const { GET, PUT } = syncRoute({
  table: "mobile_reading_progress",
  put: "mobile_put_progress",
  toItem: (r) => ({
    bookId: r.book_id, edition: r.edition, unitId: r.unit_id, chapterId: r.chapter_id,
    percent: r.percent, fraction: r.fraction, sample: r.sample, updatedAt: r.updated_at,
  }),
});
