export type SupportedEvent = 'push' | 'pull_request' | 'pull_request_target';

export interface EventFilters {
  branches?: string[];
  'branches-ignore'?: string[];
  tags?: string[];
  'tags-ignore'?: string[];
  paths?: string[];
  'paths-ignore'?: string[];
  types?: string[];
}

export interface Workflow {
  name: string | null;
  events: Record<string, EventFilters>;
}

export interface Context {
  event: SupportedEvent;
  /** The pushed branch for `push`; the base branch for pull requests. */
  branch?: string;
  /** Set for a tag push. */
  tag?: string;
  /** Pull request activity type. Defaults to `synchronize`. */
  type?: string;
  files?: string[];
  /** Head commit message, used to detect `[skip ci]`. */
  message?: string;
}

export interface Match {
  included: boolean;
  /** The pattern that decided the result, or null if none matched. */
  pattern: string | null;
}

export interface Result {
  status: 'run' | 'skip' | 'invalid';
  reason: string;
  files?: Array<Match & { file: string }>;
  hints?: string[];
}

export class PatternError extends Error {}
export const SUPPORTED_EVENTS: SupportedEvent[];
export function compilePattern(pattern: string): RegExp;
export function matchPatterns(patterns: string[], value: string): Match;
export function parseWorkflow(text: string): Workflow;
export function evaluate(workflow: Pick<Workflow, 'events'>, context: Context): Result;
export function findSkipToken(message?: string): string | null;
