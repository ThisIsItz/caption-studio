// Errors the app can explain to the user; the client shows them in the interface language.
export type ErrorCode =
  | 'missingFingerprint'
  | 'noVideoReceived'
  | 'fileTooLarge'
  | 'invalidVideoId'
  | 'videoNotFound'
  | 'noVideoTrack'
  | 'unreadableDuration'
  | 'missingLines'
  | 'missingCaptionsOrStyle'
  | 'renderNotFound';

const BAD_REQUEST = 400;

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status = BAD_REQUEST,
  ) {
    super(message);
  }
}
