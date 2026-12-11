"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PrompterSettings, VoiceStatus } from "@/types/prompter";
import { normalizeWord } from "@/lib/prompterUtils";

export interface TeleprompterHandle {
  restart: () => void;
}

interface TeleprompterViewportProps {
  text: string;
  settings: PrompterSettings;
  running: boolean;
  fill?: boolean;
  onTapToggle: () => void;
  onEnded: () => void;
  onVoiceError: (message: string) => void;
  onVoiceStatusChange?: (status: VoiceStatus) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const TeleprompterViewport = forwardRef<
  TeleprompterHandle,
  TeleprompterViewportProps
>(function TeleprompterViewport(
  {
    text,
    settings,
    running,
    fill = false,
    onTapToggle,
    onEnded,
    onVoiceError,
    onVoiceStatusChange,
  },
  ref
) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);

  const offsetRef = useRef(0);
  const targetRef = useRef<number | null>(null);
  const wordIdxRef = useRef(0);
  const draggingRef = useRef<{ y: number; moved: number; t: number } | null>(null);
  const rafRef = useRef<number>(0);

  const [currentWord, setCurrentWord] = useState(-1);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const runningRef = useRef(running);
  runningRef.current = running;
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const onVoiceErrorRef = useRef(onVoiceError);
  onVoiceErrorRef.current = onVoiceError;
  const onVoiceStatusRef = useRef(onVoiceStatusChange);
  onVoiceStatusRef.current = onVoiceStatusChange;

  const { paragraphs, normalizedWords } = useMemo(() => {
    const norm: string[] = [];
    let globalIdx = 0;
    const paras = text.split(/\n/).map((line) => {
      const words = line.split(/\s+/).filter(Boolean);
      return words.map((w) => {
        norm.push(normalizeWord(w));
        return { idx: globalIdx++, word: w };
      });
    });
    return { paragraphs: paras, normalizedWords: norm };
  }, [text]);

  const normalizedRef = useRef(normalizedWords);
  normalizedRef.current = normalizedWords;

  const getMaxOffset = useCallback(() => {
    const contentEl = contentRef.current;
    const viewportEl = viewportRef.current;
    if (!contentEl || !viewportEl) return 0;
    const textHeight = contentEl.offsetHeight;
    if (!textHeight || textHeight <= viewportEl.clientHeight * 0.92) return 0;
    const s = settingsRef.current;
    return Math.max(0, textHeight - s.fontSize * s.lineHeight * 1.2);
  }, []);

  const applyOffset = useCallback(() => {
    const contentEl = contentRef.current;
    const progressEl = progressRef.current;
    if (!contentEl) return;
    const mirror = settingsRef.current.mirrorText ? " scaleX(-1)" : "";
    contentEl.style.transform = `translateY(${-offsetRef.current}px)${mirror}`;
    if (progressEl) {
      const max = getMaxOffset();
      progressEl.style.width =
        max > 0 ? `${Math.min(100, (offsetRef.current / max) * 100)}%` : "0%";
    }
  }, [getMaxOffset]);

  const restart = useCallback(() => {
    offsetRef.current = 0;
    targetRef.current = null;
    wordIdxRef.current = 0;
    setCurrentWord(-1);
    applyOffset();
  }, [applyOffset]);

  useImperativeHandle(ref, () => ({ restart }), [restart]);

  useEffect(() => {
    restart();
  }, [text, restart]);

  useEffect(() => {
    offsetRef.current = Math.min(offsetRef.current, getMaxOffset());
    applyOffset();
  }, [
    settings.fontSize,
    settings.lineHeight,
    settings.areaHeight,
    settings.mirrorText,
    settings.textAlign,
    getMaxOffset,
    applyOffset,
  ]);

  // Animation loop
  useEffect(() => {
    cancelAnimationFrame(rafRef.current);
    if (!running) return;

    let last = performance.now();
    const tick = (now: number) => {
      if (!runningRef.current) return;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      const s = settingsRef.current;

      if (!draggingRef.current) {
        if (s.voice && targetRef.current !== null) {
          const diff = targetRef.current - offsetRef.current;
          offsetRef.current += diff * Math.min(1, dt * 4.5);
          if (Math.abs(diff) < 0.5) offsetRef.current = targetRef.current;
        } else if (!s.voice) {
          offsetRef.current += s.speed * s.fontSize * 0.09 * dt;
        }

        const max = getMaxOffset();
        if (max > 0 && offsetRef.current >= max) {
          offsetRef.current = max;
          applyOffset();
          onEndedRef.current();
          return;
        }
        applyOffset();
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [running, getMaxOffset, applyOffset]);

  // Speech recognition loop with backoff protection
  useEffect(() => {
    const shouldRun = running && settings.voice;
    if (!shouldRun) {
      onVoiceStatusRef.current?.("idle");
      return;
    }

    const Ctor = getSpeechRecCtor();
    if (!Ctor) {
      onVoiceStatusRef.current?.("unsupported");
      onVoiceErrorRef.current(
        "Este navegador não suporta reconhecimento de voz. O texto vai rolar na velocidade escolhida."
      );
      return;
    }

    let cancelled = false;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    let consecutiveErrors = 0;
    const rec = new Ctor();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;

    const seekVoice = (spokenRaw: string) => {
      const spoken = spokenRaw
        .split(/\s+/)
        .map(normalizeWord)
        .filter(Boolean);
      if (!spoken.length) return;

      const normalized = normalizedRef.current;
      const cur = wordIdxRef.current;

      const trySeq = (len: number, win: number) => {
        if (spoken.length < len) return -1;
        const seq = spoken.slice(-len);
        const end = Math.min(normalized.length - len, cur + win);
        for (let p = cur; p <= end; p++) {
          let ok = true;
          for (let k = 0; k < len; k++) {
            if (normalized[p + k] !== seq[k]) {
              ok = false;
              break;
            }
          }
          if (ok) return p + len - 1;
        }
        return -1;
      };

      let found = trySeq(3, 80);
      if (found < 0) found = trySeq(2, 45);
      if (found < 0) found = trySeq(1, 10);

      if (found > cur) {
        wordIdxRef.current = found;
        setCurrentWord(found);
        const span = contentRef.current?.querySelector<HTMLElement>(
          `[data-w="${found}"]`
        );
        if (span) {
          targetRef.current = Math.max(
            0,
            Math.min(getMaxOffset(), span.offsetTop - settingsRef.current.fontSize * 0.15)
          );
        }
      }
    };

    rec.onstart = () => {
      if (!cancelled) {
        consecutiveErrors = 0;
        onVoiceStatusRef.current?.("listening");
      }
    };

    rec.onresult = (e) => {
      consecutiveErrors = 0;
      let transcript = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const item = e.results[i]?.[0];
        if (item?.transcript) transcript += " " + item.transcript;
      }
      seekVoice(transcript);
    };

    rec.onerror = (e) => {
      if (cancelled) return;
      consecutiveErrors += 1;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        onVoiceStatusRef.current?.("error");
        onVoiceErrorRef.current(
          "Permissão de microfone negada para seguir a voz. Use a rolagem automática."
        );
        cancelled = true;
      } else if (e.error === "audio-capture" || consecutiveErrors >= 5) {
        onVoiceStatusRef.current?.("error");
        onVoiceErrorRef.current(
          "O reconhecimento de voz não conseguiu capturar áudio junto com a câmera neste aparelho. Alternando para rolagem automática."
        );
        cancelled = true;
      }
    };

    rec.onend = () => {
      if (cancelled || !runningRef.current || !settingsRef.current.voice) return;
      const delay = Math.min(2000, 350 + consecutiveErrors * 300);
      restartTimer = setTimeout(() => {
        if (cancelled || !runningRef.current || !settingsRef.current.voice) return;
        try {
          rec.start();
        } catch {
          // ignore already started
        }
      }, delay);
    };

    try {
      rec.start();
    } catch {
      onVoiceStatusRef.current?.("error");
    }

    return () => {
      cancelled = true;
      if (restartTimer) clearTimeout(restartTimer);
      rec.onend = null;
      rec.onresult = null;
      rec.onerror = null;
      try {
        rec.stop();
      } catch {
        // ignore
      }
      onVoiceStatusRef.current?.("idle");
    };
  }, [running, settings.voice, getMaxOffset]);

  const effectiveBackdrop = fill ? 0 : settings.backdrop;
  const effectiveHeight = fill ? "100%" : `${settings.areaHeight}%`;

  return (
    <div
      className="absolute left-0 right-0 top-0 z-20"
      style={{ height: effectiveHeight }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(to bottom, rgba(0,0,0,${effectiveBackdrop}) 78%, rgba(0,0,0,0))`,
        }}
      />
      <div className="absolute left-0 right-0 top-0 h-[3px] bg-white/15 z-[2]">
        <div ref={progressRef} className="h-full bg-[#e8262d] w-0" />
      </div>
      {settings.guide && (
        <div
          className="absolute left-1 top-3 z-[3] text-[#e8262d] pointer-events-none"
          aria-hidden="true"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="6 3 20 12 6 21 6 3" />
          </svg>
        </div>
      )}
      <div
        ref={viewportRef}
        role="button"
        tabIndex={0}
        aria-label="Área do texto. Toque para pausar ou continuar; arraste para mover."
        className="prompter-mask absolute inset-0 overflow-hidden px-5 sm:px-8 pt-3 cursor-pointer touch-none select-none"
        onPointerDown={(e) => {
          draggingRef.current = { y: e.clientY, moved: 0, t: Date.now() };
          try {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerMove={(e) => {
          const d = draggingRef.current;
          if (!d) return;
          const dy = e.clientY - d.y;
          if (Math.abs(dy) > 2) {
            d.moved += Math.abs(dy);
            offsetRef.current = Math.max(
              0,
              Math.min(getMaxOffset(), offsetRef.current - dy)
            );
            targetRef.current = offsetRef.current;
            d.y = e.clientY;
            applyOffset();
          }
        }}
        onPointerUp={() => {
          const d = draggingRef.current;
          draggingRef.current = null;
          if (d && d.moved < 6 && Date.now() - d.t < 350) {
            onTapToggle();
          }
        }}
        onPointerCancel={() => {
          draggingRef.current = null;
        }}
      >
        <div
          ref={contentRef}
          className="relative max-w-3xl mx-auto font-extrabold text-white will-change-transform"
          style={{
            fontSize: `${settings.fontSize}px`,
            lineHeight: settings.lineHeight,
            textAlign: settings.textAlign,
            textShadow: "0 2px 10px rgba(0,0,0,0.65)",
          }}
        >
          {paragraphs.map((words, pIdx) =>
            words.length === 0 ? (
              <p key={pIdx} className={pIdx > 0 ? "mt-[0.9em]" : ""}>
                &nbsp;
              </p>
            ) : (
              <p key={pIdx} className={pIdx > 0 ? "mt-[0.9em]" : ""}>
                {words.map((item) => (
                  <span
                    key={item.idx}
                    data-w={item.idx}
                    className={
                      item.idx === currentWord
                        ? "bg-[#f5b301] text-black rounded px-0.5 [text-shadow:none]"
                        : ""
                    }
                  >
                    {item.word}{" "}
                  </span>
                ))}
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
});
