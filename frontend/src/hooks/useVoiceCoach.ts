import { useCallback, useEffect, useRef, useState } from 'react';
import { VoiceCoachEngine, type SpeakCueOptions } from '../lib/coaching/voiceCoachEngine';

export interface UseVoiceCoachResult {
  isSupported: boolean;
  isMuted: boolean;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  speakCue: (message: string, options?: SpeakCueOptions) => boolean;
  syncActiveIssues: (activeKeys: Iterable<string>, nowMs?: number) => void;
  stopSpeaking: () => void;
}

const SPEAK_GRACE_PERIOD_MS = 300;
const UTTERANCE_WATCHDOG_MS = 10000;

function detectSpeechSupport(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function useVoiceCoach(initialMuted = false): UseVoiceCoachResult {
  const [isSupported] = useState<boolean>(() => detectSpeechSupport());
  const [isMuted, setIsMutedState] = useState<boolean>(initialMuted);
  const isMutedRef = useRef<boolean>(initialMuted);
  const engineRef = useRef<VoiceCoachEngine | null>(null);
  const generationRef = useRef<number>(0);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const isEngineSpeakingRef = useRef<boolean>(false);
  const lastSpeakStartMsRef = useRef<number>(0);
  const watchdogTimerRef = useRef<number | null>(null);

  const getEngine = useCallback((): VoiceCoachEngine => {
    if (engineRef.current === null) {
      engineRef.current = new VoiceCoachEngine();
    }
    return engineRef.current;
  }, []);

  const clearWatchdog = useCallback((): void => {
    if (watchdogTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const clearSpeakingState = useCallback((): void => {
    clearWatchdog();
    activeUtteranceRef.current = null;
    isEngineSpeakingRef.current = false;
    getEngine().markSpeakingEnd();
  }, [clearWatchdog, getEngine]);

  const stopSpeaking = useCallback((): void => {
    generationRef.current += 1;
    clearSpeakingState();
    if (isSupported && typeof window !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser synthesis cancel errors during teardown or blocked playback.
      }
    }
  }, [clearSpeakingState, isSupported]);

  const setMuted = useCallback(
    (muted: boolean): void => {
      isMutedRef.current = muted;
      setIsMutedState(muted);
      if (muted) {
        stopSpeaking();
      }
    },
    [stopSpeaking]
  );

  const toggleMute = useCallback((): void => {
    setMuted(!isMutedRef.current);
  }, [setMuted]);

  const syncActiveIssues = useCallback(
    (activeKeys: Iterable<string>, nowMs?: number): void => {
      getEngine().syncActiveIssues(activeKeys, nowMs);
    },
    [getEngine]
  );

  const speakCue = useCallback(
    (message: string, options: SpeakCueOptions = {}): boolean => {
      if (!isSupported || typeof window === 'undefined') {
        return false;
      }

      const synth = window.speechSynthesis;
      const wallNowMs = Date.now();
      if (
        isEngineSpeakingRef.current &&
        wallNowMs - lastSpeakStartMsRef.current >= SPEAK_GRACE_PERIOD_MS &&
        !synth.speaking &&
        !synth.pending
      ) {
        clearSpeakingState();
      }

      const decision = getEngine().evaluate(message, {
        ...options,
        isMuted: isMutedRef.current,
      });

      if (!decision.shouldSpeak) {
        return false;
      }

      const utteranceGeneration = ++generationRef.current;
      clearWatchdog();

      try {
        if (decision.cancelCurrent) {
          synth.cancel();
        }

        const utterance = new window.SpeechSynthesisUtterance(decision.message);
        utterance.lang = 'en-US';
        utterance.rate = options.rate ?? 1.0;
        utterance.pitch = options.pitch ?? 1.0;

        activeUtteranceRef.current = utterance;
        isEngineSpeakingRef.current = true;
        lastSpeakStartMsRef.current = Date.now();

        const handleDone = (): void => {
          if (generationRef.current === utteranceGeneration) {
            clearSpeakingState();
          }
        };

        utterance.onend = handleDone;
        utterance.onerror = handleDone;
        watchdogTimerRef.current = window.setTimeout(handleDone, UTTERANCE_WATCHDOG_MS);

        synth.speak(utterance);
        return true;
      } catch {
        if (generationRef.current === utteranceGeneration) {
          clearSpeakingState();
        }
        return false;
      }
    },
    [clearSpeakingState, clearWatchdog, getEngine, isSupported]
  );

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [stopSpeaking]);

  return {
    isSupported,
    isMuted,
    toggleMute,
    setMuted,
    speakCue,
    syncActiveIssues,
    stopSpeaking,
  };
}
