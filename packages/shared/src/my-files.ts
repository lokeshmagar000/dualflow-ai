/**
 * "My pictures": the sizes the dashboard page, the API and the storage agree on.
 */
const MB = 1024 * 1024;

/** The biggest photo / clip you can add. A minute of phone video is about 60-170 MB. */
export const MY_FILE_LIMITS = { image: 60 * MB, video: 200 * MB } as const;

/** A big file is sent in pieces of this size. Vercel refuses any request over 4.5 MB. */
export const PIECE_BYTES = 4 * MB;
