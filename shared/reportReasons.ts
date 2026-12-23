/** Motivos de denúncia, usados pela tela e pelo servidor. */
export const REPORT_REASONS = ["name", "behavior", "cheating", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const isReportReason = (value: unknown): value is ReportReason => REPORT_REASONS.includes(value as ReportReason);
