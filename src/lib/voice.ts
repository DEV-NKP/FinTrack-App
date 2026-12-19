/**
 * Voice input for the quick-entry screen. The speech library is loaded only when needed and every call is wrapped, so a phone
 * (or build) without speech recognition simply shows "use the keyboard microphone" instead of crashing.
 * The phone's own recogniser does the listening; Bangla needs the Google speech service with Bangla installed.
 */
type SpeechModule = {
  requestPermissionsAsync(): Promise<{ granted: boolean; canAskAgain?: boolean }>;
  start(o: {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    contextualStrings?: string[];
    androidIntentOptions?: Record<string, unknown>;
  }): void;
  stop(): void;
  abort(): void;
  addListener(event: string, cb: (e: never) => void): { remove(): void };
  isRecognitionAvailable?: () => boolean;
};

let cached: SpeechModule | null | undefined;
function speech(): SpeechModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = (require('expo-speech-recognition') as { ExpoSpeechRecognitionModule: SpeechModule })
      .ExpoSpeechRecognitionModule;
  } catch {
    cached = null;
  }
  return cached;
}

export const voiceAvailable = (): boolean => {
  try {
    const m = speech();
    return !!m && (m.isRecognitionAvailable ? m.isRecognitionAvailable() : true);
  } catch {
    return false;
  }
};

export type VoiceLang = 'en-US' | 'bn-BD';

/** Bangla is the default; the last language the person picked is remembered. */
const LANG_KEY = 'fintrack.voice.lang';
export async function getVoiceLang(): Promise<VoiceLang> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const AsyncStorage = require('@react-native-async-storage/async-storage').default as {
      getItem(k: string): Promise<string | null>;
    };
    const v = await AsyncStorage.getItem(LANG_KEY);
    return v === 'en-US' ? 'en-US' : 'bn-BD';
  } catch {
    return 'bn-BD';
  }
}
export function setVoiceLang(l: VoiceLang): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const AsyncStorage = require('@react-native-async-storage/async-storage').default as {
      setItem(k: string, v: string): Promise<void>;
    };
    void AsyncStorage.setItem(LANG_KEY, l).catch(() => undefined);
  } catch {
    /* only a convenience */
  }
}

export interface VoiceHandlers {
  /** Called with everything said so far in this session (and again, final, when listening ends). */
  onText: (text: string, final: boolean) => void;
  /** Listening is over (the person pressed Stop, paused for long enough, or something went wrong). Called once. */
  onEnd: () => void;
  onError: (message: string) => void;
  /** The permission was refused for good: the person must switch it on in the phone's app settings. */
  onBlocked?: () => void;
}

/** After the person has said something, listening ends when nothing new is heard for this long. */
const PAUSE_AFTER_SPEECH_MS = 7_000;
/** If nothing at all is heard for this long, listening stops with a hint. */
const NOTHING_HEARD_MS = 15_000;
/** Hard limit for one session. */
const MAX_SESSION_MS = 3 * 60_000;
/** Errors that only mean "silence / try again": the session simply continues. */
const QUIET_ERRORS = new Set(['no-speech', 'speech-timeout', 'aborted', 'interrupted']);

/**
 * Starts listening. Android's recogniser stops by itself after a short pause (often 1-2 seconds), which cut people off in
 * the middle of a sentence. So the session is kept alive: whenever the recogniser ends, it is started again and the words
 * already heard are kept. Listening ends when the person taps Stop, or has said something and then stays silent for a few
 * seconds. Returns a function that stops and cleans up.
 */
export async function startVoice(lang: VoiceLang, words: string[], h: VoiceHandlers): Promise<() => void> {
  const m = speech();
  if (!m) {
    h.onError('Voice is not available in this build. Use the microphone key on your keyboard instead.');
    return () => undefined;
  }
  const perm = await m.requestPermissionsAsync();
  if (!perm.granted) {
    // The phone shows its own "Allow FinTrack to record audio?" pop-up. If it was refused twice it will not ask again.
    if (perm.canAskAgain === false) {
      h.onError('Microphone is turned off for FinTrack. Turn it on in the app settings to use voice.');
      h.onBlocked?.();
    } else h.onError('Allow the microphone when the phone asks, to use voice entry.');
    return () => undefined;
  }

  const parts: string[] = []; // finished sentences, kept apart so each becomes its own entry
  let interim = ''; // the sentence being spoken
  let ended = false;
  let heardAny = false;
  let restarts = 0;
  const startedAt = Date.now();
  let lastChange = startedAt;

  const said = () => [...parts, interim].filter(Boolean).join(', ');
  const finish = (error?: string) => {
    if (ended) return;
    ended = true;
    clearInterval(timer);
    subs.forEach((x) => x.remove());
    try {
      m.abort();
    } catch {
      /* already stopped */
    }
    if (error) h.onError(error);
    h.onText(said(), true);
    h.onEnd();
  };
  const begin = () => {
    if (ended) return;
    try {
      m.start({
        lang,
        interimResults: true,
        continuous: true,
        contextualStrings: words.slice(0, 80),
        // Ask the recogniser itself to wait longer for the end of a sentence (some phones ignore these; the restart does the rest).
        androidIntentOptions: {
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 5000,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 4000,
          EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS: 10000,
        },
      });
    } catch (e) {
      finish(e instanceof Error ? e.message : 'Could not listen');
    }
  };

  const subs = [
    m.addListener('result', ((e: { results: { transcript: string }[]; isFinal: boolean }) => {
      const text = (e.results[0]?.transcript ?? '').trim();
      if (!text || ended) return;
      heardAny = true;
      lastChange = Date.now();
      if (e.isFinal) {
        // Some phones send the whole session again, others only the last sentence.
        const before = parts.join(' ');
        if (before && text.startsWith(before)) {
          const tail = text.slice(before.length).trim();
          if (tail) parts.push(tail);
        } else if (parts[parts.length - 1] !== text) parts.push(text);
        interim = '';
      } else {
        const before = parts.join(' ');
        interim = before && text.startsWith(before) ? text.slice(before.length).trim() : text;
      }
      h.onText(said(), false);
    }) as never),
    m.addListener('error', ((e: { message?: string; error?: string }) => {
      if (ended) return;
      if (e.error && QUIET_ERRORS.has(e.error)) return; // the 'end' that follows restarts listening
      finish(e.message || e.error || 'Could not listen');
    }) as never),
    m.addListener('end', (() => {
      if (ended) return;
      // The recogniser gave up (usually after a pause). Keep what was heard and listen again.
      if (interim) {
        parts.push(interim);
        interim = '';
      }
      if (++restarts > 60) return finish();
      setTimeout(begin, 150);
    }) as never),
  ];
  const timer = setInterval(() => {
    const now = Date.now();
    if (heardAny && now - lastChange > PAUSE_AFTER_SPEECH_MS) finish();
    else if (!heardAny && now - startedAt > NOTHING_HEARD_MS)
      finish('I did not hear anything. Tap Speak and try again.');
    else if (now - startedAt > MAX_SESSION_MS) finish();
  }, 500);

  begin();
  return () => finish();
}

/**
 * Text for the box while listening. The recogniser may report the same sentence many times (growing guesses, then several
 * "final" results), so the box is always REPLACED with: what was typed before + the latest transcript. Never appended.
 * Immediate repeats inside the transcript ("cash 200 travel, cash 200 travel") collapse into one.
 */
export function voiceText(before: string, transcript: string): string {
  const parts = transcript.split(/\s*[,\n;]\s*/).filter(Boolean);
  const unique = parts.filter((p, i) => i === 0 || p.toLowerCase() !== parts[i - 1]!.toLowerCase());
  const said = unique.join(', ');
  const base = before.trim().replace(/[,\s]+$/, '');
  return base && said ? `${base}, ${said}` : said || before;
}
