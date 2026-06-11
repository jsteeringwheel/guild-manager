import { JOB_COLOR } from "@/lib/game";

export function JobBadge({ job }: { job: string | null }) {
  if (!job) {
    return (
      <span className="badge" style={{ background: "#5a5470", color: "#fff" }}>
        ?
      </span>
    );
  }
  return (
    <span
      className="badge"
      style={{ background: JOB_COLOR[job] ?? "#5a5470", color: "#fff" }}
    >
      {job}
    </span>
  );
}
