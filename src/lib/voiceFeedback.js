/**
 * voiceFeedback.js — Vroomie TTS Engine v5 — Native-Quality Multilingual
 *
 * RULES:
 *  1. NO TTS fires during recording.
 *  2. speakText() is the SINGLE entry point — called only from handleAudioUpload.
 *  3. Uses user's selected language from settingsStore (not navigator.language).
 *  4. Selects best voice for locale: Google/Apple/Premium voices preferred.
 *  5. clearContinuousAlert() cancels any in-flight speech when recording starts.
 *  6. Zero pricing, zero repetition.
 *
 * LANGUAGE → LOCALE MAPPING:
 *  en-US → Google US English / en-US
 *  en-IN → Google Hindi / en-IN
 *  hi-IN → Google हिन्दी / hi-IN
 *  ta-IN → ta-IN
 *  te-IN → te-IN
 *  kn-IN → kn-IN
 *  ar-SA → ar-SA
 *  es-ES → es-ES
 *  fr-FR → fr-FR
 */

import { Logger } from './logger';
import { traceStatement } from './traceDetection';

// ─── Voice profile per locale ─────────────────────────────────────────────────
const VOICE_PROFILES = {
  'en-US': { pitch: 1.0, rate: 1.0,  lang: 'en-US', keywords: ['google', 'natural', 'premium', 'enhanced'] },
  'en-IN': { pitch: 1.0, rate: 0.95, lang: 'en-IN', keywords: ['google', 'natural', 'premium', 'enhanced'] },
  'hi-IN': { pitch: 1.1, rate: 0.9,  lang: 'hi-IN', keywords: ['google', 'natural', 'हिन्दी', 'premium'] },
  'ta-IN': { pitch: 1.0, rate: 0.88, lang: 'ta-IN', keywords: ['google', 'natural', 'premium'] },
  'te-IN': { pitch: 1.0, rate: 0.88, lang: 'te-IN', keywords: ['google', 'natural', 'premium'] },
  'kn-IN': { pitch: 1.0, rate: 0.88, lang: 'kn-IN', keywords: ['google', 'natural', 'premium'] },
  'ar-SA': { pitch: 0.95, rate: 0.9, lang: 'ar-SA', keywords: ['google', 'natural', 'premium'] },
  'es-ES': { pitch: 1.0, rate: 1.0,  lang: 'es-ES', keywords: ['google', 'natural', 'premium'] },
  'fr-FR': { pitch: 1.0, rate: 1.05, lang: 'fr-FR', keywords: ['google', 'natural', 'premium'] },
  'ml-IN': { pitch: 1.0, rate: 0.9,  lang: 'ml-IN', keywords: ['google', 'natural', 'premium'] },
};

// Text translations for common phrases (fallback: English)
const TRANSLATIONS = {
  'hi-IN': {
    scanComplete:   'स्कैन पूरी हुई।',
    issueDetected:  'समस्या मिली:',
    noAnomaly:      'इस रिकॉर्डिंग में कोई समर्थित असामान्य ध्वनि नहीं मिली। यह वाहन के स्वस्थ होने की पुष्टि नहीं है।',
    tracePrefix:    'इस समस्या का हल्का संकेत हो सकता है:',
    traceCheck:     'कृपया अपने स्थानीय मैकेनिक से जल्दी जाँच करवाएँ।',
    visitWorkshop:  'कृपया कार वर्कशॉप जाएं।',
    unableToDetect: 'पता लगाने में असमर्थ। कृपया पुनः प्रयास करें।',
  },
  'ta-IN': {
    scanComplete:   'ஸ்கேன் முடிந்தது.',
    issueDetected:  'பிரச்சனை கண்டுபிடிக்கப்பட்டது:',
    noAnomaly:      'இந்தப் பதிவில் அறியப்பட்ட கோளாறு ஒலி கண்டறியப்படவில்லை. இது வாகனம் நன்றாக இருப்பதற்கான உறுதி அல்ல.',
    tracePrefix:    'இந்தக் கோளாறின் சிறிய அறிகுறி இருக்கலாம்:',
    traceCheck:     'உங்கள் உள்ளூர் மெக்கானிக்கிடம் விரைவாகச் சரிபார்க்கவும்.',
    visitWorkshop:  'தயவுசெய்து ஒரு வொர்க்ஷாப்பிற்கு வாருங்கள்.',
    unableToDetect: 'கண்டறிய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.',
  },
};

const DEFAULT_PHRASES = {
  scanComplete:  'Scan complete.',
  issueDetected: 'Issue detected:',
  noAnomaly:     'No supported anomaly was detected in this recording. This does not confirm that your vehicle is fault-free.',
  visitWorkshop: 'Please visit a workshop and share your Vroomie report.',
  unableToDetect: 'Unable to detect. Please try again.',
};

// ─── Voice Cache ──────────────────────────────────────────────────────────────
let _cachedVoice   = null;
let _cachedProfile = null;
let _cachedLang    = null;

function selectVoice(targetLang) {
  // Return cache if language hasn't changed
  if (targetLang === _cachedLang && _cachedVoice) return { voice: _cachedVoice, profile: _cachedProfile };

  const voices  = window.speechSynthesis?.getVoices() || [];
  if (voices.length === 0) return { voice: null, profile: VOICE_PROFILES['en-US'] };

  const profile = VOICE_PROFILES[targetLang] || VOICE_PROFILES['en-US'];
  const lang    = profile.lang;
  const baseLang = lang.split('-')[0];
  const kw      = profile.keywords || ['natural'];

  // Priority: exact lang match + keyword > exact lang > base lang + keyword > base lang > en-US
  let v = voices.find(v => v.lang === lang    && kw.some(k => v.name.toLowerCase().includes(k)));
  if (!v) v = voices.find(v => v.lang === lang);
  if (!v) v = voices.find(v => v.lang.startsWith(baseLang) && kw.some(k => v.name.toLowerCase().includes(k)));
  if (!v) v = voices.find(v => v.lang.startsWith(baseLang));
  if (!v) v = voices.find(v => v.lang === 'en-US' && kw.some(k => v.name.toLowerCase().includes(k)));
  if (!v) v = voices.find(v => v.lang === 'en-US');
  if (!v) v = voices[0];

  _cachedVoice   = v;
  _cachedProfile = profile;
  _cachedLang    = targetLang;

  Logger.info(`[TTS] Selected voice: "${v?.name}" (${v?.lang}) for locale ${targetLang}`);
  return { voice: v, profile };
}

// Pre-load voices on module init
function preloadVoices() {
  if (!window.speechSynthesis) return;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    window.speechSynthesis.onvoiceschanged = () => {
      // invalidate cache on voice list update
      _cachedVoice = null;
      _cachedLang  = null;
    };
  }
}

/**
 * Speak a message in the user's selected language.
 * Called ONLY from handleAudioUpload (post-recording).
 *
 * @param {string} text - The message to speak
 * @param {string} [lang] - BCP-47 language code. Defaults to navigator.language
 */
export function speakText(text, lang) {
  if (!window.speechSynthesis) return;

  // Resolve language: explicit > settingsStore > navigator
  let targetLang = lang;
  if (!targetLang) {
    try {
      // Dynamically read from settingsStore without circular dependency
      const stored = localStorage.getItem('vroomie_settings_v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        targetLang = parsed.language || navigator.language || 'en-US';
      }
    } catch { /* ignore */ }
  }
  targetLang = targetLang || navigator.language || 'en-US';

  window.speechSynthesis.cancel(); // cancel any in-flight utterance

  const { voice, profile } = selectVoice(targetLang);

  const u = new SpeechSynthesisUtterance(text);
  if (voice)   { u.voice = voice; u.lang = voice.lang; }
  else         { u.lang = targetLang; }
  u.pitch = profile?.pitch ?? 1.0;
  u.rate  = profile?.rate  ?? 1.0;

  Logger.info(`[TTS] Speaking in ${u.lang}: "${text.substring(0, 60)}..."`);
  window.speechSynthesis.speak(u);
}

/**
 * Build a natural-sounding summary and speak it.
 * Called from AudioRecorder after recording stops.
 */
export function buildScanMessage(anomalies, lang) {
  const t = TRANSLATIONS[lang] || DEFAULT_PHRASES;
  if (!anomalies || anomalies.length === 0) {
    return [t.scanComplete, t.noAnomaly].join(' ');
  }
  const strong = anomalies.filter(a => !a.isPossibleOnly);
  const traces = anomalies.filter(a => a.isPossibleOnly);
  const parts = [t.scanComplete];
  if (strong.length) {
    const names = [...new Set(strong.map(a => a.type))].join(', ');
    parts.push(t.issueDetected, names + '.', t.visitWorkshop);
  }
  if (traces.length) {
    const names = [...new Set(traces.map(a => a.type))].join(', ');
    parts.push(t.tracePrefix ? `${t.tracePrefix} ${names}. ${t.traceCheck}` : traceStatement(names));
  }
  return parts.join(' ');
}

export function speakScanResult(anomalies, lang) {
  if (!window.speechSynthesis) return;
  // Unsupported translations use a matching English voice, not an English
  // sentence read with an unrelated locale's pronunciation.
  const speechLang = TRANSLATIONS[lang] || lang?.startsWith('en') ? lang : 'en-US';
  speakText(buildScanMessage(anomalies, lang), speechLang);
}

/**
 * Speak the rejection / unable to detect message.
 */
export function speakUnableToDetect(lang) {
  if (!window.speechSynthesis) return;
  const t = TRANSLATIONS[lang] || DEFAULT_PHRASES;
  speakText(t.unableToDetect, lang);
}

/**
 * DISABLED STUB — real-time TTS during recording is prohibited.
 * Kept for import compatibility only.
 */
export function triggerContinuousAlert(_rawLabel, _voiceEnabled) {
  // Intentionally empty — all voice output is post-recording.
}

/**
 * Cancel any in-flight speech (called when recording starts).
 */
export function clearContinuousAlert() {
  if (window.speechSynthesis) window.speechSynthesis.cancel();
}

preloadVoices();
