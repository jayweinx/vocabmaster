const LINE_BREAK = /[\r\n\u2028\u2029]/u;

export const normalizePlayerName = (value) =>
  String(value ?? '').replace(/\s+/gu, ' ').trim();

export const playerNameKey = (value) => normalizePlayerName(value).toLowerCase();

export const playerNameError = (value) => {
  if (LINE_BREAK.test(String(value ?? ''))) return 'Player names cannot contain line breaks.';
  const name = normalizePlayerName(value);
  const length = Array.from(name).length;
  if (length < 2) return 'Choose a player name with at least 2 characters.';
  if (length > 20) return 'Player names can have at most 20 characters.';
  return '';
};

export const legacyPlayerNamePrefill = (value) => {
  if (LINE_BREAK.test(String(value ?? ''))) return '';
  const name = normalizePlayerName(value);
  return name && name.toLowerCase() !== 'student' ? name : '';
};

export const isAnonymousPlayerSession = (session) => Boolean(
  session?.user?.is_anonymous === true ||
  session?.user?.app_metadata?.provider === 'anonymous',
);

export const playerSessionRoute = ({ session, isTeacher, profile, identityAvailable }) => {
  if (isTeacher && session?.user) return 'teacher';
  if (!identityAvailable) return 'unavailable';
  if (isAnonymousPlayerSession(session) && profile) return 'player';
  return 'onboarding';
};

