import { useEffect, useState } from 'react';

export interface GermanSpeechState {
  supported: boolean;
  voicesLoaded: boolean;
  germanVoices: SpeechSynthesisVoice[];
  selectedVoiceURI: string;
  setSelectedVoiceURI: (uri: string) => void;
  hasNativeGermanVoice: boolean;
}

const PREFERRED_VOICE_KEYWORDS = [
  'google deutsch',
  'katja',
  'conrad',
  'hedda',
  'amala',
  'killian',
  'anna',
  'helena',
  'markus',
  'petra',
  'natural',
  'neural',
];

export function isGermanVoice(voice: SpeechSynthesisVoice): boolean {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  return lang.startsWith('de') || name.includes('deutsch') || name.includes('german');
}

export function scoreGermanVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase().replace('_', '-');
  const name = (voice.name || '').toLowerCase();
  let score = 0;

  if (lang === 'de-de') score += 50;
  else if (lang.startsWith('de')) score += 30;
  else if (name.includes('deutsch') || name.includes('german')) score += 15;

  PREFERRED_VOICE_KEYWORDS.forEach((kw, idx) => {
    if (name.includes(kw)) {
      score += 40 - idx;
    }
  });

  if (!voice.localService) score += 10; // cloud/neural voices sound significantly more natural
  return score;
}

export function getSortedGermanVoices(allVoices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return allVoices
    .filter(isGermanVoice)
    .sort((a, b) => scoreGermanVoice(b) - scoreGermanVoice(a));
}

const COMMON_GERMAN_PHONETICS: Record<string, string> = {
  der: 'dair',
  die: 'dee',
  das: 'dahs',
  ein: 'eyn',
  eine: 'ey-neh',
  einen: 'ey-nen',
  ich: 'ikh',
  du: 'doo',
  er: 'air',
  sie: 'zee',
  es: 'es',
  wir: 'veer',
  ihr: 'eer',
  und: 'oont',
  oder: 'oh-der',
  aber: 'ah-ber',
  nicht: 'nikht',
  ist: 'ist',
  sind: 'zint',
  haben: 'hah-ben',
  sein: 'zeyn',
  wie: 'vee',
  wo: 'voh',
  was: 'vahs',
  wer: 'vair',
  warum: 'vah-room',
  heute: 'hoy-teh',
  morgen: 'mor-gen',
  guten: 'goo-ten',
  hallo: 'hah-loh',
  danke: 'dahn-keh',
  bitte: 'bit-teh',
  buch: 'bookh',
  sprache: 'shprah-kheh',
  lernen: 'lair-nen',
  verstehen: 'fair-shtay-en',
  bahnhof: 'bahn-hohf',
  arbeit: 'ahr-beyt',
  wasser: 'vah-ser',
  schreiben: 'shry-ben',
  schnell: 'shnell',
  wichtig: 'vikh-tikh',
  möchte: 'muhkh-teh',
  alltag: 'ahl-tahg',
  sagen: 'zah-gen',
  oft: 'oft',
  benutzen: 'beh-noot-sen',
  wörter: 'vuer-ter',
  wort: 'vort',
  im: 'im',
  am: 'ahm',
  in: 'in',
  zu: 'tsoo',
  für: 'fuer',
  mit: 'mit',
  von: 'fon',
  vom: 'fom',
  auf: 'owf',
  aus: 'ows',
};

function respellGermanTokenForEnglishTTS(token: string): string {
  const clean = token.toLowerCase();
  if (COMMON_GERMAN_PHONETICS[clean]) {
    return COMMON_GERMAN_PHONETICS[clean];
  }

  let s = clean;
  // Multi-letter German clusters first
  s = s.replace(/tsch/g, 'ch');
  s = s.replace(/sch/g, 'sh');
  s = s.replace(/^st/g, 'sht');
  s = s.replace(/^sp/g, 'shp');
  s = s.replace(/qu/g, 'kv');
  s = s.replace(/chs/g, 'ks');
  s = s.replace(/ck/g, 'k');
  s = s.replace(/tz/g, 'ts');
  s = s.replace(/ß/g, 'ss');
  s = s.replace(/äu|eu/g, 'oy');
  s = s.replace(/ei|ai/g, 'eye');
  s = s.replace(/au/g, 'ow');
  s = s.replace(/ie/g, 'ee');
  s = s.replace(/ch/g, 'kh');
  s = s.replace(/ä/g, 'eh');
  s = s.replace(/ö/g, 'ur');
  s = s.replace(/ü/g, 'ue');
  s = s.replace(/z/g, 'ts');
  s = s.replace(/w/g, 'v');
  s = s.replace(/j/g, 'y');
  s = s.replace(/^v/g, 'f');
  s = s.replace(/^s([aeiouäöü])/g, 'z$1');
  // Pronounce final -e in German (e.g., Danke -> dahn-keh)
  s = s.replace(/([^e])e$/g, '$1eh');
  return s;
}

export function approximateGermanForFallbackTTS(text: string): string {
  return text
    .replace(/[„“"]/g, '')
    .split(/(\s+|[.,!?;:()\-]+)/)
    .map((part) => {
      if (!part || /^[\s.,!?;:()\-]+$/.test(part)) return part;
      return respellGermanTokenForEnglishTTS(part);
    })
    .join('');
}

export function useGermanSpeech(): GermanSpeechState {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [germanVoices, setGermanVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');

  useEffect(() => {
    if (!supported) return;

    const refreshVoices = () => {
      const all = window.speechSynthesis.getVoices();
      if (all.length > 0) {
        const sortedDe = getSortedGermanVoices(all);
        setGermanVoices(sortedDe);
        setVoicesLoaded(true);
        setSelectedVoiceURI((prev) => {
          if (prev && sortedDe.some((v) => v.voiceURI === prev)) return prev;
          return sortedDe[0]?.voiceURI || '';
        });
      }
    };

    refreshVoices();
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);

    // Fallback check in case voiceschanged never fires on some browsers
    const timer = window.setTimeout(() => {
      refreshVoices();
      setVoicesLoaded(true);
    }, 600);

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', refreshVoices);
      window.clearTimeout(timer);
    };
  }, [supported]);

  return {
    supported,
    voicesLoaded,
    germanVoices,
    selectedVoiceURI,
    setSelectedVoiceURI,
    hasNativeGermanVoice: germanVoices.length > 0,
  };
}

let pendingSpeakTimer: number | null = null;

export function speakGermanText(
  rawText: string,
  options?: {
    rate?: number;
    preferredVoiceURI?: string;
  }
): { usedNativeGermanVoice: boolean } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { usedNativeGermanVoice: false };
  }

  const cleaned = rawText.replace(/[„“"]/g, '').trim();
  if (!cleaned) return { usedNativeGermanVoice: false };

  const synth = window.speechSynthesis;
  const allVoices = synth.getVoices();
  const sortedDe = getSortedGermanVoices(allVoices);
  const chosenVoice =
    (options?.preferredVoiceURI &&
      sortedDe.find((v) => v.voiceURI === options.preferredVoiceURI)) ||
    sortedDe[0] ||
    null;

  const wasSpeaking = synth.speaking || synth.pending;
  if (pendingSpeakTimer !== null) {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  synth.cancel();

  const runSpeak = () => {
    const textToSpeak = chosenVoice ? cleaned : approximateGermanForFallbackTTS(cleaned);
    const utter = new SpeechSynthesisUtterance(textToSpeak);
    if (chosenVoice) {
      utter.voice = chosenVoice;
      utter.lang = chosenVoice.lang || 'de-DE';
    } else {
      utter.lang = 'de-DE';
    }
    utter.rate = options?.rate ?? 0.92;
    utter.pitch = 1.0;
    synth.speak(utter);
  };

  if (wasSpeaking) {
    pendingSpeakTimer = window.setTimeout(runSpeak, 45);
  } else {
    runSpeak();
  }

  return { usedNativeGermanVoice: Boolean(chosenVoice) };
}
