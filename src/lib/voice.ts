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
export interface VoiceHandlers {
  /** Called with the best guess so far (and again with the final text). */
  onText: (text: string, final: boolean) => void;
  onEnd: () => void;
  onError: (message: string) => void;
  /** The permission was refused for good: the person must switch it on in the phone's app settings. */
  onBlocked?: () => void;
}

/** Starts listening. Returns a function that stops and cleans up. */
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
  const subs = [
    m.addListener('result', ((e: { results: { transcript: string }[]; isFinal: boolean }) =>
      h.onText(e.results[0]?.transcript ?? '', e.isFinal)) as never),
    m.addListener('error', ((e: { message?: string; error?: string }) =>
      h.onError(e.message || e.error || 'Could not listen')) as never),
    m.addListener('end', (() => h.onEnd()) as never),
  ];
  m.start({ lang, interimResults: true, continuous: false, contextualStrings: words.slice(0, 80) });
  return () => {
    try {
      m.stop();
    } catch {
      /* already stopped */
    }
    subs.forEach((s) => s.remove());
  };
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
