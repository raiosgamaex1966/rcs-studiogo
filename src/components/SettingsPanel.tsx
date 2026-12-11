"use client";

import React from "react";
import type { PrompterSettings, TextAlign, VideoFormat } from "@/types/prompter";

interface SettingsPanelProps {
  settings: PrompterSettings;
  onChange: (patch: Partial<PrompterSettings>) => void;
  disabledFormat?: boolean;
}

const FORMAT_OPTIONS: { v: VideoFormat; label: string; sub: string }[] = [
  { v: "vertical", label: "Vertical", sub: "9:16 · Reels/TikTok" },
  { v: "horizontal", label: "Horizontal", sub: "16:9 · YouTube" },
  { v: "ambos", label: "Os dois", sub: "gera 9:16 e 16:9" },
];

export function FormatPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: VideoFormat;
  onChange: (format: VideoFormat) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <div
        className="grid grid-cols-3 gap-2"
        role="group"
        aria-label="Formato do vídeo"
      >
        {FORMAT_OPTIONS.map((opt) => {
          const active = value === opt.v;
          return (
            <button
              key={opt.v}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(opt.v)}
              className={`rounded-xl border px-2 py-2.5 text-center transition ${
                active
                  ? "border-[#e8262d] bg-[#e8262d]/15 text-white"
                  : "border-[#2a2a30] bg-[#1f1f25] text-[#a1a1aa]"
              } disabled:opacity-40`}
            >
              <span className="block text-sm font-bold">{opt.label}</span>
              <span className="block text-[11px] leading-tight mt-0.5">
                {opt.sub}
              </span>
            </button>
          );
        })}
      </div>
      {value === "ambos" && (
        <p className="mt-2 text-xs text-[#a1a1aa]">
          Grava em stream único (leve e sem travar) e gera os recortes 9:16 e
          16:9 ao finalizar.
        </p>
      )}
    </div>
  );
}

export function SettingsPanel({
  settings,
  onChange,
  disabledFormat = false,
}: SettingsPanelProps) {
  const backdropPct = Math.round(settings.backdrop * 100);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold mb-2">Formato do vídeo</p>
        <FormatPicker
          value={settings.format}
          onChange={(format) => onChange({ format })}
          disabled={disabledFormat}
        />
      </div>

      <div className="divide-y divide-[#2a2a30] border-t border-[#2a2a30]">
        <label className="block py-2.5">
          <span className="flex justify-between text-sm mb-1">
            <span>Velocidade do texto</span>
            <span className="font-bold text-[#a1a1aa] tabular-nums">
              Vel {settings.speed}
            </span>
          </span>
          <input
            type="range"
            min={1}
            max={20}
            step={1}
            value={settings.speed}
            onChange={(e) => onChange({ speed: Number(e.target.value) })}
            className="w-full h-9 accent-[#e8262d]"
          />
        </label>

        <label className="block py-2.5">
          <span className="flex justify-between text-sm mb-1">
            <span>Tamanho da letra</span>
            <span className="font-bold text-[#a1a1aa] tabular-nums">
              {settings.fontSize}px
            </span>
          </span>
          <input
            type="range"
            min={20}
            max={64}
            step={1}
            value={settings.fontSize}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
            className="w-full h-9 accent-[#e8262d]"
          />
        </label>

        <label className="block py-2.5">
          <span className="flex justify-between text-sm mb-1">
            <span>Espaço entre linhas</span>
            <span className="font-bold text-[#a1a1aa] tabular-nums">
              {settings.lineHeight.toFixed(2).replace(".", ",")}
            </span>
          </span>
          <input
            type="range"
            min={1.1}
            max={1.8}
            step={0.05}
            value={settings.lineHeight}
            onChange={(e) => onChange({ lineHeight: Number(e.target.value) })}
            className="w-full h-9 accent-[#e8262d]"
          />
        </label>

        <label className="block py-2.5">
          <span className="flex justify-between text-sm mb-1">
            <span>Escurecer fundo do texto</span>
            <span className="font-bold text-[#a1a1aa] tabular-nums">
              {backdropPct}%
            </span>
          </span>
          <input
            type="range"
            min={0}
            max={85}
            step={5}
            value={backdropPct}
            onChange={(e) =>
              onChange({ backdrop: Number(e.target.value) / 100 })
            }
            className="w-full h-9 accent-[#e8262d]"
          />
        </label>

        <label className="block py-2.5">
          <span className="flex justify-between text-sm mb-1">
            <span>Altura da área do texto</span>
            <span className="font-bold text-[#a1a1aa] tabular-nums">
              {settings.areaHeight}%
            </span>
          </span>
          <input
            type="range"
            min={25}
            max={85}
            step={1}
            value={settings.areaHeight}
            onChange={(e) => onChange({ areaHeight: Number(e.target.value) })}
            className="w-full h-9 accent-[#e8262d]"
          />
        </label>
      </div>

      <div className="flex items-center justify-between gap-3 py-2 border-t border-[#2a2a30]">
        <span className="text-sm">Alinhamento do texto</span>
        <div className="flex rounded-lg border border-[#2a2a30] bg-[#1f1f25] p-0.5">
          {(["left", "center"] as TextAlign[]).map((align) => (
            <button
              key={align}
              type="button"
              onClick={() => onChange({ textAlign: align })}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition ${
                settings.textAlign === align
                  ? "bg-[#e8262d] text-white"
                  : "text-[#a1a1aa]"
              }`}
            >
              {align === "left" ? "Esquerda" : "Centro"}
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-[#2a2a30] border-t border-[#2a2a30]">
        <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer min-h-[44px]">
          <span>
            <span className="block text-sm">Seguir a minha voz</span>
            <span className="block text-xs text-[#a1a1aa]">
              O texto rola conforme você fala (pt-BR)
            </span>
          </span>
          <input
            type="checkbox"
            checked={settings.voice}
            onChange={(e) => onChange({ voice: e.target.checked })}
            className="w-6 h-6 accent-[#e8262d] shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer min-h-[44px]">
          <span>
            <span className="block text-sm">Espelhar o texto</span>
            <span className="block text-xs text-[#a1a1aa]">
              Para usar com vidro de teleprompter físico
            </span>
          </span>
          <input
            type="checkbox"
            checked={settings.mirrorText}
            onChange={(e) => onChange({ mirrorText: e.target.checked })}
            className="w-6 h-6 accent-[#e8262d] shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer min-h-[44px]">
          <span>
            <span className="block text-sm">Espelhar gravação frontal</span>
            <span className="block text-xs text-[#a1a1aa]">
              Salva o vídeo exatamente como você se vê na selfie
            </span>
          </span>
          <input
            type="checkbox"
            checked={settings.mirrorRecording}
            onChange={(e) => onChange({ mirrorRecording: e.target.checked })}
            className="w-6 h-6 accent-[#e8262d] shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer min-h-[44px]">
          <span>
            <span className="block text-sm">Marcador de leitura</span>
            <span className="block text-xs text-[#a1a1aa]">
              Setinha vermelha na linha atual
            </span>
          </span>
          <input
            type="checkbox"
            checked={settings.guide}
            onChange={(e) => onChange({ guide: e.target.checked })}
            className="w-6 h-6 accent-[#e8262d] shrink-0"
          />
        </label>
      </div>

      <label className="flex items-center justify-between gap-3 py-2 border-t border-[#2a2a30] text-sm">
        <span>Contagem antes de gravar</span>
        <select
          value={settings.countdown}
          onChange={(e) => onChange({ countdown: Number(e.target.value) })}
          className="rounded-lg border border-[#2a2a30] bg-[#1f1f25] text-[#f5f5f7] px-3 py-2 text-sm min-h-[40px]"
        >
          <option value={0}>Sem contagem</option>
          <option value={3}>3 segundos</option>
          <option value={5}>5 segundos</option>
        </select>
      </label>
    </div>
  );
}
