// Words and rules for tenant reports that need no database, so Node can test them.

export const REPORT_FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "video/mp4", "video/quicktime"];
export const REPORT_FILE_MAX_BYTES = 25 * 1024 * 1024;

export function reportFileProblem(file: { type: string; size: number; name: string }): string | null {
  if (!REPORT_FILE_TYPES.includes(file.type)) return `${file.name}: choose a photo or a video.`;
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > REPORT_FILE_MAX_BYTES) return `${file.name} is larger than 25 MB.`;
  return null;
}

export interface ReportProgress {
  status: "waiting" | "approved" | "declined" | "withdrawn";
  /** The repair's status once approved. */
  repair_status: string | null;
}

/** What the report's state is called, for the tenant and the landlord. */
export function reportState(report: ReportProgress): string {
  if (report.status === "waiting") return "Waiting for approval";
  if (report.status === "declined") return "Declined";
  if (report.status === "withdrawn") return "Withdrawn";
  switch (report.repair_status) {
    case "assigned":
      return "Pro chosen";
    case "scheduled":
      return "Visit booked";
    case "in_progress":
      return "Work in progress";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
    case null:
      return "Closed";
    default:
      return "Approved, finding a pro";
  }
}
