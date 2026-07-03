export type AtsStatus = 'pass' | 'warn' | 'fail';

export interface AtsCheck {
  id: string;
  label: string;
  status: AtsStatus;
  detail: string;
  /**
   * Optional graded score 0–100 for checks that are inherently a percentage
   * (e.g. share of quantified bullets). When present it feeds the dimension
   * score directly, so a 44%-quantified résumé scores 44 — not a bucketed 100.
   */
  score?: number;
}

export type AtsDimensionKey = 'parseability' | 'keywords' | 'content';

export interface AtsDimension {
  key: AtsDimensionKey;
  label: string;
  /** 0–100 dimension score. */
  score: number;
  /** Contribution weight toward the overall score. */
  weight: number;
  checks: AtsCheck[];
}

export interface AtsResult {
  /** 0–100 overall ATS score. */
  overall: number;
  dimensions: AtsDimension[];
  matchedKeywords: string[];
  missingKeywords: string[];
  hasJobDescription: boolean;
}

export interface AtsRequest {
  source: string;
  jobDescription?: string;
}
