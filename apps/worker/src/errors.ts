/** An error that retrying can never fix (kill switch on, budget used up...). */
export class StopError extends Error {}

/**
 * VIDEO CHECK (2026-12-27): this ONE language's finished video has a fault, so it is held back from the Ready page.
 * Unlike a StopError it says nothing about the other language, whose video may be fine (see held.ts).
 */
export class HeldError extends StopError {}
