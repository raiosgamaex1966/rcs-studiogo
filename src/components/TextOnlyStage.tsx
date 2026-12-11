"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  FileText,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { PrompterSettings, VoiceStatus } from "@/types/prompter";
import {
  releaseScreenWakeLock,
  requestScreenWakeLock,
} from "@/lib/prompterUtils";
import {
  TeleprompterViewport,
  type TeleprompterHandle,
} from "@/components/TeleprompterViewport";
import { SettingsPanel } from "@/components/SettingsPanel";

interface TextOnlyStageProps {
  scriptText: string;
  settings: PrompterSettings;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onExit: () => void;
}

export function TextOnlyStage({
  scriptText,
  settings,
  onUpdateSettings,
  onExit,
}: TextOnlyStageProps) {
  const prompterRef = useRef<TeleprompterHandle | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("idle");

  useEffect(() => {
    requestScreenWakeLock().then((s) => {
      wakeLockRef.current = s;
    });
    return () => {
      releaseScreenWakeLock(wakeLockRef.current);
      wakeLockRef.current = null;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-black text-white">
      <div className="absolute inset-0 bottom-36">
        <TeleprompterViewport
          ref={prompterRef}
          text={scriptText}
          settings={settings}
          running={running}
          fill
          onTapToggle={() => setRunning((r) => !r)}
          onEnded={() => setRunning(false)}
          onVoiceError={(msg) => {
            setNotice(msg);
            onUpdateSettings({ voice: false });
          }}
          onVoiceStatusChange={setVoiceStatus}
        />
      </div>

      <div className="absolute top-3 left-4 z-30">
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            onExit();
          }}
          aria-label="Voltar ao roteiro"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#1f1f25]/90 backdrop-blur px-3.5 py-2 text-xs font-bold text-white min-h-[36px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </button>
      </div>

      {settings.voice && running && (
        <div className="absolute top-3 right-4 z-30">
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold flex items-center gap-1.5 ${
              voiceStatus === "listening"
                ? "bg-emerald-600/85 text-white"
                : "bg-[#1f1f25] text-[#f5b301]"
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            {voiceStatus === "listening" ? "Ouvindo…" : "Voz ativa"}
          </span>
        </div>
      )}

      {notice && (
        <div className="absolute left-4 right-4 bottom-40 z-30 max-w-md mx-auto bg-[#1f1f25] rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-2">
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

      <div className="absolute left-0 right-0 bottom-0 z-30 px-4 pb-[max(env(safe-area-inset-bottom,0px),12px)] bg-black/80">
        <div className="max-w-xl mx-auto pt-2">
          <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
            <button
              type="button"
              onClick={() => {
                const next = !settings.voice;
                onUpdateSettings({ voice: next });
                if (next) setRunning(true);
              }}
              aria-pressed={settings.voice}
              className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold min-h-[40px] ${
                settings.voice ? "bg-[#e8262d]" : "bg-[#1f1f25]"
              }`}
            >
              <Mic className="w-4 h-4" />
              Voz
            </button>

            <div className="flex items-center rounded-full bg-[#1f1f25]">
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

            <div className="flex items-center rounded-full bg-[#1f1f25]">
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
              onClick={() => {
                setRunning(false);
                onExit();
              }}
              className="w-16 flex flex-col items-center gap-1 py-1 text-xs font-semibold"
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
              aria-label={running ? "Pausar o texto" : "Rolar o texto"}
              onClick={() => setRunning((r) => !r)}
              className="w-[72px] h-[72px] rounded-full bg-[#e8262d] text-white flex items-center justify-center shrink-0"
            >
              {running ? (
                <Pause className="w-8 h-8 fill-current" />
              ) : (
                <Play className="w-8 h-8 fill-current ml-0.5" />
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

            <span className="w-16" />
          </div>
        </div>
      </div>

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
            <SettingsPanel settings={settings} onChange={onUpdateSettings} />
          </div>
        </div>
      )}
    </div>
  );
}
