import { BrowserSpeechService } from "./browser";
import type { SpeechService } from "./types";
import { WisprSpeechService } from "./wispr";

export type { AudioInput, ListenResult, MicState, SpeakResult, SpeechService } from "./types";
export { detectMicState, findVoice } from "./browser";

/** One interface for every provider: listen(audio, language) and speak(text, language). */
export function createSpeechService(sttProvider: "wispr" | "browser"): SpeechService {
  return sttProvider === "wispr" ? new WisprSpeechService() : new BrowserSpeechService();
}
