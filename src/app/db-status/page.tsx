import { StorageMeter } from "@/components/StorageMeter";

export const metadata = { title: "DB Status · Trade Journal" };

export default function DbStatusPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">DB Status</h1>
        <p className="mt-1 text-sm text-muted">
          How much of each database is used, and which one new trades are currently written to.
        </p>
      </div>

      <StorageMeter />

      <div className="card p-4 text-sm leading-relaxed text-muted">
        <p className="mb-2 font-semibold text-foreground">How routing works</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Neon (Postgres) is the primary database.</li>
          <li>Once Neon passes the overflow line shown on its bar, new trades are written to MongoDB.</li>
          <li>Reading, filtering and exporting always combine both databases.</li>
          <li>Each trade remembers where it lives, so edits and deletes go to the right place.</li>
          <li>
            Chart screenshots are compressed in your browser. With Cloudflare R2 configured they upload straight to R2;
            otherwise they are stored in MongoDB. Deleting a trade deletes its charts too.
          </li>
          <li>
            Limits and the overflow point come from <code>NEON_LIMIT_MB</code>, <code>NEON_OVERFLOW_MB</code> and{" "}
            <code>MONGO_LIMIT_MB</code> in your environment variables.
          </li>
        </ul>
      </div>
    </div>
  );
}
