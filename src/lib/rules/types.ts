import type { Finding, RunDocument } from '../normalize/types';

/** A rule reads a normalised run and returns zero, one, or many findings. */
export type Rule = (run: RunDocument) => Finding | Finding[] | null;
