// Words and rules for tenant reports that need no database, so Node can test them.
// Same wording as the website, so a tenant sees the same thing on both.

export const REPORT_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime'];
export const REPORT_FILE_MAX_BYTES = 25 * 1024 * 1024;
export const REPORT_FILES_MAX = 5;

export function reportFileProblem(file: { type: string | null; size: number | null; name: string }): string | null {
  if (!file.type || !REPORT_FILE_TYPES.includes(file.type)) return `${file.name}: choose a photo or a video.`;
  if (file.size === 0) return `${file.name} is empty.`;
  if ((file.size ?? 0) > REPORT_FILE_MAX_BYTES) return `${file.name} is larger than 25 MB.`;
  return null;
}

export interface ReportProgress {
  status: 'waiting' | 'approved' | 'declined' | 'withdrawn';
  /** The repair's status once approved. */
  repair_status: string | null;
}

/** What the report's state is called, for the tenant. */
export function reportState(report: ReportProgress): string {
  if (report.status === 'waiting') return 'Waiting for approval';
  if (report.status === 'declined') return 'Declined';
  if (report.status === 'withdrawn') return 'Withdrawn';
  switch (report.repair_status) {
    case 'assigned':
      return 'Pro chosen';
    case 'scheduled':
      return 'Visit booked';
    case 'in_progress':
      return 'Work in progress';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case null:
      return 'Closed';
    default:
      return 'Approved, finding a pro';
  }
}

export const REPORT_STEPS = ['Reported', 'Approved', 'Booked', 'Fixed'];

/** How many of the steps are done, or null for a report that ended without a fix. */
export function reportStep(report: ReportProgress): number | null {
  if (report.status === 'waiting') return 1;
  if (report.status !== 'approved' || report.repair_status === null || report.repair_status === 'cancelled') return null;
  if (report.repair_status === 'completed') return 4;
  return report.repair_status === 'scheduled' || report.repair_status === 'in_progress' ? 3 : 2;
}
