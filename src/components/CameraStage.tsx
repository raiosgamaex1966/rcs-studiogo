"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  FileText,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  SwitchCamera,
  X,
} from "lucide-react";
import type {
  PrompterSettings,
  RecordedClip,
  VoiceStatus,
} from "@/types/prompter";
import {
  acquireCameraStream,
  camErrorMessage,
  createSafeRecorder,
  fmtTime,
  releaseScreenWakeLock,
  requestScreenWakeLock,
} from "@/lib/prompterUtils";
import {
  TeleprompterViewport,
  type TeleprompterHandle,
} from "@/components/TeleprompterViewport";
import { SettingsPanel } from "@/components/SettingsPanel";

interface CameraStageProps {
  scriptText: string;
  settings: PrompterSettings;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onExitToEditor: () => void;
  onSwitchToTextOnly: () => void;
  onRecordingFinished: (clip: RecordedClip, isDualMode: boolean) => void;
}

export function CameraStage({
  scriptText,
  settings,
  onUpdateSettings,
  onExitToEditor,
  onSwitchToTextOnly,
  onRecordingFinished,
}: CameraStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const prompterRef = useRef<TeleprompterHandle | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const acquireGenRef = useRef(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const clonedTracksRef = useRef<MediaStreamTrack[]>([]);
  const outStreamRef = useRef<MediaStream | null>(null);
  const drawRafRef = useRef<number>(0);
  const drawActiveRef = useRef(false);

  const [camOpening, setCamOpening] = useState(true);
  const [camOpeningSub, setCamOpeningSub] = useState(
    "Se o celular pedir permissão, toque em Permitir para câmera e microfone."
  );
  const [camReady, setCamReady] = useState(false);
  const [camNoMic, setCamNoMic] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [running, setRunning] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState("0:00");
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("idle");

  const cleanupRecordingResources = useCallback(() => {
    drawActiveRef.current = false;
    cancelAnimationFrame(drawRafRef.current);
    clonedTracksRef.current.forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    clonedTracksRef.current = [];
    if (outStreamRef.current) {
      outStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      outStreamRef.current = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    acquireGenRef.current += 1;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    cleanupRecordingResources();

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamReady(false);
    setRecording(false);
    setRunning(false);
  }, [cleanupRecordingResources]);

  const startCamera = useCallback(
    async (facing: PrompterSettings["facing"]) => {
      const gen = ++acquireGenRef.current;
      setCamReady(false);
      setCamNoMic(false);
      setCamError(null);
      setCamOpening(true);
      setCamOpeningSub(
        "Se o celular pedir permissão, toque em Permitir para câmera e microfone."
      );

      const waitTimer = setTimeout(() => {
        if (acquireGenRef.current === gen) {
          setCamOpeningSub(
            "Ainda esperando a permissão. Se apareceu um pedido do celular, toque em Permitir."
          );
        }
      }, 6000);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      try {
        const result = await acquireCameraStream(facing);
        if (acquireGenRef.current !== gen) {
          result.stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = result.stream;
        setCamNoMic(result.noMic);

        if (videoRef.current) {
          videoRef.current.srcObject = result.stream;
          try {
            await videoRef.current.play();
          } catch {
            // autoplay fallback
          }
        }
        setCamReady(true);
        if (result.noMic) {
          setNotice(
            "A câmera abriu sem microfone: o vídeo sairia sem som. Libere o microfone nas configurações."
          );
        }
      } catch (err) {
        if (acquireGenRef.current === gen) {
          setCamError(camErrorMessage(err));
        }
      } finally {
        clearTimeout(waitTimer);
        if (acquireGenRef.current === gen) {
          setCamOpening(false);
        }
      }
    },
    []
  );

  // Start camera & wake lock on mount
  useEffect(() => {
    startCamera(settings.facing);
    requestScreenWakeLock().then((s) => {
      wakeLockRef.current = s;
    });

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && !wakeLockRef.current) {
        requestScreenWakeLock().then((s) => {
          wakeLockRef.current = s;
        });
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      stopCamera();
      releaseScreenWakeLock(wakeLockRef.current);
      wakeLockRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Elapsed timer while recording
  useEffect(() => {
    if (!recording) return;
    setElapsed("0:00");
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsed(fmtTime((Date.now() - started) / 1000));
    }, 250);
    return () => clearInterval(timer);
  }, [recording]);

  // Countdown timer
  useEffect(() => {
    if (countdownLeft === null) return;
    if (countdownLeft <= 0) {
      setCountdownLeft(null);
      beginRecording();
      return;
    }
    const t = setTimeout(() => {
      setCountdownLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdownLeft]);

  const beginRecording = () => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;

    const isDual = settings.format === "ambos";
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const shouldMirrorCanvas =
      settings.facing === "user" && settings.mirrorRecording;

    const nativeMatchesFormat =
      !isDual &&
      !shouldMirrorCanvas &&
      ((settings.format === "horizontal" && vw >= vh) ||
        (settings.format === "vertical" && vh > vw));

    const targetW = nativeMatchesFormat
      ? vw
      : settings.format === "vertical"
        ? 720
        : settings.format === "horizontal"
          ? 1280
          : 1080;
    const targetH = nativeMatchesFormat
      ? vh
      : settings.format === "vertical"
        ? 1280
        : settings.format === "horizontal"
          ? 720
          : 1080;
    const tag: "vertical" | "horizontal" =
      settings.format === "horizontal" ? "horizontal" : "vertical";
    const label =
      settings.format === "vertical"
        ? "Vertical 9:16"
        : settings.format === "horizontal"
          ? "Horizontal 16:9"
          : "Gravação Principal (1:1)";

    let recordStream: MediaStream;
    let ctx2d: CanvasRenderingContext2D | null = null;

    if (nativeMatchesFormat) {
      // Caminho direto da câmera (zero delay e zero tremido)
      recordStream = stream;
    } else {
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      ctx2d = canvas.getContext("2d", {
        alpha: false,
        desynchronized: true,
      });
      if (!ctx2d) {
        setNotice("Erro ao iniciar o canvas de gravação neste navegador.");
        return;
      }

      const outStream = canvas.captureStream(30);
      outStreamRef.current = outStream;

      const cloned: MediaStreamTrack[] = [];
      stream.getAudioTracks().forEach((track) => {
        const c = track.clone();
        cloned.push(c);
        outStream.addTrack(c);
      });
      clonedTracksRef.current = cloned;
      recordStream = outStream;
    }

    let safeRec: { recorder: MediaRecorder; ext: string; mime: string };
    try {
      safeRec = createSafeRecorder(recordStream, 5_000_000);
    } catch (err) {
      cleanupRecordingResources();
      setNotice(
        err instanceof Error
          ? `Falha ao iniciar gravação: ${err.message}`
          : "Seu navegador não suporta gravação de vídeo nesta configuração."
      );
      return;
    }

    const { recorder, ext, mime } = safeRec;
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      cleanupRecordingResources();
      const blob = new Blob(chunks, { type: mime });
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
      const clip: RecordedClip = {
        id: `${tag}-${Date.now()}`,
        label,
        tag,
        blob,
        url: URL.createObjectURL(blob),
        ext,
        filename: `leitura-invisivel-${isDual ? "master" : tag}-${stamp}.${ext}`,
        width: targetW,
        height: targetH,
      };
      setRecording(false);
      setRunning(false);
      stopCamera();
      onRecordingFinished(clip, isDual);
    };

    if (!nativeMatchesFormat && ctx2d) {
      const activeCtx = ctx2d;
      drawActiveRef.current = true;
      const paintFrame = () => {
        const curVw = video.videoWidth;
        const curVh = video.videoHeight;
        if (curVw && curVh) {
          const scale = Math.max(targetW / curVw, targetH / curVh);
          const dw = curVw * scale;
          const dh = curVh * scale;
          activeCtx.save();
          if (shouldMirrorCanvas) {
            activeCtx.translate(targetW, 0);
            activeCtx.scale(-1, 1);
          }
          activeCtx.drawImage(
            video,
            (targetW - dw) / 2,
            (targetH - dh) / 2,
            dw,
            dh
          );
          activeCtx.restore();
        }
      };

      const vWithRvfc = video as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      };

      if (typeof vWithRvfc.requestVideoFrameCallback === "function") {
        const onFrame = () => {
          if (!drawActiveRef.current) return;
          paintFrame();
          vWithRvfc.requestVideoFrameCallback!(onFrame);
        };
        paintFrame();
        vWithRvfc.requestVideoFrameCallback(onFrame);
      } else {
        const loop = () => {
          if (!drawActiveRef.current) return;
          paintFrame();
          drawRafRef.current = requestAnimationFrame(loop);
        };
        loop();
      }
    }

    recorder.start(500);
    recorderRef.current = recorder;
    setRecording(true);
    setRunning(true);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleRecordPress = () => {
    if (recording) {
      stopRecording();
      return;
    }
    if (countdownLeft !== null) {
      setCountdownLeft(null);
      return;
    }
    if (!camReady) return;
    if (settings.countdown <= 0) {
      beginRecording();
    } else {
      setCountdownLeft(settings.countdown);
    }
  };

  const handleFlipCamera = () => {
    if (recording) return;
    const next = settings.facing === "user" ? "environment" : "user";
    onUpdateSettings({ facing: next });
    startCamera(next);
  };

  const formatLabel =
    settings.format === "vertical"
      ? "9:16"
      : settings.format === "horizontal"
        ? "16:9"
        : "9:16 + 16:9";

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-black text-white">
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-label="Pré-visualização da câmera"
        className="absolute inset-0 w-full h-full object-cover"
        style={{
          transform: settings.facing === "user" ? "scaleX(-1)" : undefined,
        }}
      />

      {/* Guias de enquadramento */}
      {camReady && settings.format === "horizontal" && (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <div className="aspect-video w-full max-h-full border border-white/50 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
        </div>
      )}
      {camReady && settings.format === "vertical" && (
        <div
          className="hidden sm:flex absolute inset-0 z-10 items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <div className="aspect-[9/16] h-full border border-white/40 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
        </div>
      )}

      {/* Teleprompter */}
      {camReady && (
        <TeleprompterViewport
          ref={prompterRef}
          text={scriptText}
          settings={settings}
          running={running}
          onTapToggle={() => setRunning((r) => !r)}
          onEnded={() => setRunning(false)}
          onVoiceError={(msg) => {
            setNotice(msg);
            onUpdateSettings({ voice: false });
          }}
          onVoiceStatusChange={setVoiceStatus}
        />
      )}

      {/* Top Bar */}
      <div className="absolute left-0 right-0 top-0 z-30 flex items-start justify-between px-4 pt-[max(env(safe-area-inset-top,0px),8px)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCountdownLeft(null);
              stopCamera();
              onExitToEditor();
            }}
            aria-label="Voltar ao roteiro"
            className="inline-flex items-center gap-1.5 rounded-full bg-black/60 backdrop-blur px-3.5 py-2 text-xs font-bold text-white hover:bg-black/80 min-h-[36px]"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </button>
          <span className="rounded-full bg-black/55 backdrop-blur px-3 py-1.5 text-xs font-bold">
            {formatLabel}
          </span>
          {settings.voice && running && (
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-bold flex items-center gap-1.5 backdrop-blur ${
                voiceStatus === "listening"
                  ? "bg-emerald-600/80 text-white"
                  : "bg-black/55 text-[#f5b301]"
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              {voiceStatus === "listening" ? "Ouvindo…" : "Voz ativa"}
            </span>
          )}
        </div>

        {recording && (
          <span className="rounded-full bg-black/60 backdrop-blur px-3 py-1 text-sm font-extrabold tabular-nums flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#e8262d] li-blink" />
            {elapsed}
          </span>
        )}

        <button
          type="button"
          disabled={recording}
          onClick={handleFlipCamera}
          aria-label="Trocar câmera (frontal/traseira)"
          className="w-11 h-11 rounded-full bg-black/55 backdrop-blur flex items-center justify-center disabled:opacity-40"
        >
          <SwitchCamera className="w-5 h-5" />
        </button>
      </div>

      {/* Contagem regressiva */}
      {countdownLeft !== null && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
          <span
            key={countdownLeft}
            className="text-[8rem] font-black leading-none text-white li-count [text-shadow:0_4px_24px_rgba(0,0,0,0.8)]"
          >
            {countdownLeft}
          </span>
        </div>
      )}

      {/* Abrindo câmera */}
      {camOpening && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 p-6">
          <div className="max-w-sm text-center">
            <div className="w-11 h-11 mx-auto mb-4 rounded-full border-2 border-[#e8262d] border-t-transparent animate-spin" />
            <p className="text-lg font-extrabold">Abrindo a câmera…</p>
            <p className="mt-2 text-sm text-white/75">{camOpeningSub}</p>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onExitToEditor();
              }}
              className="mt-5 rounded-full border border-white/40 px-5 py-2.5 text-sm font-bold"
            >
              Voltar
            </button>
          </div>
        </div>
      )}

      {/* Erro câmera */}
      {camError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 p-6">
          <div className="max-w-sm text-center">
            <p className="text-base leading-relaxed">{camError}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => startCamera(settings.facing)}
                className="rounded-full bg-[#e8262d] px-5 py-2.5 text-sm font-bold"
              >
                Tentar de novo
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onSwitchToTextOnly();
                }}
                className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-bold"
              >
                Treinar só com texto
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onExitToEditor();
                }}
                className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-bold"
              >
                Voltar ao roteiro
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Aviso flutuante */}
      {notice && (
        <div className="absolute left-4 right-4 bottom-44 z-30 max-w-md mx-auto bg-black/85 backdrop-blur rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-extrabold text-[#f5b301] px-2 py-1 shrink-0"
          >
            OK
          </button>
        </div>
      )}

      {/* Controles inferiores */}
      <div className="absolute left-0 right-0 bottom-0 z-30 px-4 pb-[max(env(safe-area-inset-bottom,0px),12px)] bg-gradient-to-t from-black/85 via-black/50 to-transparent pt-8">
        <div className="max-w-xl mx-auto">
          <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
            <button
              type="button"
              onClick={() => {
                const next = !settings.voice;
                onUpdateSettings({ voice: next });
                if (next) setRunning(true);
              }}
              aria-pressed={settings.voice}
              className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold backdrop-blur min-h-[40px] ${
                settings.voice ? "bg-[#e8262d]" : "bg-black/55"
              }`}
            >
              <Mic className="w-4 h-4" />
              Voz
            </button>

            <div className="flex items-center rounded-full bg-black/55 backdrop-blur">
              <button
                type="button"
                aria-label="Diminuir velocidade"
                onClick={() =>
                  onUpdateSettings({ speed: Math.max(1, settings.speed - 1) })
                }
                className="w-10 h-10 font-extrabold text-lg"
              >
                −
              </button>
              <span className="min-w-[56px] text-center text-sm font-bold tabular-nums">
                Vel {settings.speed}
              </span>
              <button
                type="button"
                aria-label="Aumentar velocidade"
                onClick={() =>
                  onUpdateSettings({ speed: Math.min(20, settings.speed + 1) })
                }
                className="w-10 h-10 font-extrabold text-lg"
              >
                +
              </button>
            </div>

            <div className="flex items-center rounded-full bg-black/55 backdrop-blur">
              <button
                type="button"
                aria-label="Diminuir letra"
                onClick={() =>
                  onUpdateSettings({
                    fontSize: Math.max(20, settings.fontSize - 2),
                  })
                }
                className="w-10 h-10 font-bold text-sm"
              >
                A−
              </button>
              <button
                type="button"
                aria-label="Aumentar letra"
                onClick={() =>
                  onUpdateSettings({
                    fontSize: Math.min(64, settings.fontSize + 2),
                  })
                }
                className="w-10 h-10 font-bold text-base"
              >
                A+
              </button>
            </div>
          </div>

          <div className="flex items-end justify-between">
            <button
              type="button"
              disabled={recording}
              onClick={() => {
                stopCamera();
                onExitToEditor();
              }}
              className="w-16 flex flex-col items-center gap-1 py-1 text-xs font-semibold disabled:opacity-40"
            >
              <FileText className="w-6 h-6" />
              Texto
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="w-16 flex flex-col items-center gap-1 py-1 text-xs font-semibold"
            >
              <SlidersHorizontal className="w-6 h-6" />
              Ajustes
            </button>

            <button
              type="button"
              disabled={!camReady && !recording}
              onClick={handleRecordPress}
              aria-label={
                recording
                  ? "Parar gravação"
                  : countdownLeft !== null
                    ? "Cancelar contagem"
                    : "Começar a gravar"
              }
              className="w-[72px] h-[72px] rounded-full border-4 border-white flex items-center justify-center shrink-0 disabled:opacity-40"
            >
              <span
                className={
                  recording
                    ? "w-7 h-7 rounded-md bg-[#e8262d]"
                    : "w-14 h-14 rounded-full bg-[#e8262d]"
                }
              />
            </button>

            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="w-16 flex flex-col items-center gap-1 py-1 text-xs font-semibold"
            >
              {running ? (
                <>
                  <Pause className="w-6 h-6 text-[#e8262d]" />
                  Pausar
                </>
              ) : (
                <>
                  <Play className="w-6 h-6" />
                  Rolar
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => prompterRef.current?.restart()}
              className="w-16 flex flex-col items-center gap-1 py-1 text-xs font-semibold"
            >
              <RotateCcw className="w-6 h-6" />
              Início
            </button>
          </div>

          <p className="mt-2 text-center text-[11px] text-white/70">
            {recording
              ? "Gravando — o texto não sai no vídeo."
              : countdownLeft !== null
                ? "Toque no botão vermelho para cancelar."
                : camNoMic && camReady
                  ? "Sem microfone: a gravação sairia sem som."
                  : "Toque no texto para pausar/continuar. Arraste para mover."}
          </p>
        </div>
      </div>

      {/* Sheet de Ajustes */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false);
          }}
        >
          <div className="w-full max-h-[82dvh] overflow-y-auto bg-[#17171b] text-[#f5f5f7] rounded-t-3xl px-5 pb-[calc(24px+env(safe-area-inset-bottom,0px))]">
            <div className="sticky top-0 bg-[#17171b] flex items-center justify-between py-4 z-10">
              <h2 className="text-lg font-extrabold">Ajustes</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Fechar ajustes"
                className="w-10 h-10 rounded-full bg-[#1f1f25] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <SettingsPanel
              settings={settings}
              onChange={onUpdateSettings}
              disabledFormat={recording}
            />
          </div>
        </div>
      )}
    </div>
  );
}
