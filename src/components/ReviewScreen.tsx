"use client";

import React, { useEffect, useState } from "react";
import { Download, FileText, Share2, Sparkles, Video } from "lucide-react";
import type { RecordedClip } from "@/types/prompter";
import { isIOS } from "@/lib/prompterUtils";
import { generateDualClips } from "@/lib/videoCropper";

interface ReviewScreenProps {
  masterClip: RecordedClip;
  isDualMode: boolean;
  onRecordAgain: () => void;
  onBackToEditor: () => void;
}

export function ReviewScreen({
  masterClip,
  isDualMode,
  onRecordAgain,
  onBackToEditor,
}: ReviewScreenProps) {
  const [clips, setClips] = useState<RecordedClip[]>([masterClip]);
  const [processingLabel, setProcessingLabel] = useState<string | null>(null);
  const [cropError, setCropError] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [iosDevice, setIosDevice] = useState(false);

  useEffect(() => {
    setIosDevice(isIOS());
  }, []);

  useEffect(() => {
    setClips([masterClip]);
    setCropError(null);
  }, [masterClip]);

  const handleGenerateDual = async () => {
    setCropError(null);
    setProcessingLabel("Preparando recortes 9:16 e 16:9...");
    try {
      const dualClips = await generateDualClips(masterClip, (step) =>
        setProcessingLabel(step)
      );
      setClips(dualClips);
    } catch (err) {
      setCropError(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar os dois recortes automaticamente neste navegador. Você ainda pode baixar o vídeo principal."
      );
    } finally {
      setProcessingLabel(null);
    }
  };

  const handleShare = async (clip: RecordedClip) => {
    setShareError(null);
    const file = new File([clip.blob], clip.filename, {
      type: clip.blob.type || "video/mp4",
    });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: clip.filename });
      } catch {
        // cancelled by user
      }
    } else {
      setShareError(
        "Este navegador não suporta compartilhamento direto. Use o botão Baixar."
      );
    }
  };

  const hasWebm = clips.some((c) => c.ext === "webm");

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 pb-[calc(48px+env(safe-area-inset-bottom,0px))]">
      <h1 className="text-2xl font-black">Vídeo pronto</h1>
      <p className="mt-2 text-sm text-[#a1a1aa]">
        Confira e salve. O roteiro não aparece na gravação — só você e a sua voz.
      </p>

      {iosDevice && (
        <div className="mt-4 rounded-xl border border-[#f5b301]/40 bg-[#f5b301]/10 p-3 text-xs text-[#f5f5f7]">
          <strong>Dica para iPhone:</strong> toque em{" "}
          <strong>Compartilhar → Salvar Vídeo</strong> para enviar direto para
          a sua Galeria (Fotos).
        </div>
      )}

      {isDualMode && clips.length === 1 && (
        <div className="mt-4 rounded-2xl border border-[#e8262d]/50 bg-[#e8262d]/10 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-sm">
                Modo Os Dois (9:16 + 16:9) gravado com segurança
              </p>
              <p className="text-xs text-[#a1a1aa] mt-1">
                Para evitar travamentos durante a fala, gravamos 1 vídeo mestre.
                Clique ao lado para gerar as duas versões recortadas.
              </p>
            </div>
            <button
              type="button"
              disabled={Boolean(processingLabel)}
              onClick={handleGenerateDual}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-[#e8262d] px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {processingLabel ? processingLabel : "Gerar 9:16 e 16:9"}
            </button>
          </div>
          {cropError && (
            <p className="mt-2 text-xs font-semibold text-[#f5b301]">
              {cropError}
            </p>
          )}
        </div>
      )}

      <div
        className={`grid gap-5 mt-5 ${
          clips.length > 1 ? "sm:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {clips.map((clip) => {
          const isVertical = clip.tag === "vertical" && clip.width < clip.height;
          return (
            <section
              key={clip.id}
              className="overflow-hidden border border-[#2a2a30] bg-[#17171b] rounded-2xl"
            >
              <video
                src={clip.url}
                controls
                playsInline
                aria-label={`Vídeo gravado ${clip.label}`}
                className={`w-full bg-black object-contain block ${
                  isVertical ? "aspect-[9/16] max-h-[70dvh]" : "aspect-video"
                }`}
              />
              <div className="p-4">
                <p className="font-bold text-sm">
                  {clip.label}
                  <span className="ml-2 text-xs font-normal text-[#a1a1aa]">
                    {(clip.blob.size / 1_000_000)
                      .toFixed(1)
                      .replace(".", ",")}{" "}
                    MB · {clip.ext.toUpperCase()}
                  </span>
                </p>
                <div className="flex gap-2 mt-3">
                  <a
                    href={clip.url}
                    download={clip.filename}
                    className="flex-1 flex items-center justify-center gap-2 rounded-full bg-[#e8262d] text-white py-3 px-4 font-bold text-sm"
                  >
                    <Download className="w-4 h-4" />
                    Baixar
                  </a>
                  <button
                    type="button"
                    onClick={() => handleShare(clip)}
                    className="flex-1 flex items-center justify-center gap-2 rounded-full border border-[#2a2a30] bg-[#1f1f25] text-[#f5f5f7] py-3 px-4 font-bold text-sm"
                  >
                    <Share2 className="w-4 h-4" />
                    Compartilhar
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {hasWebm && (
        <p className="mt-4 text-xs text-[#a1a1aa]">
          Este navegador gravou em WebM (compatível com Android e PC). No
          iPhone, o Safari grava direto em MP4.
        </p>
      )}
      {shareError && (
        <p className="mt-2 text-sm font-semibold text-[#f5b301]">
          {shareError}
        </p>
      )}

      <div className="flex flex-wrap gap-3 mt-6">
        <button
          type="button"
          onClick={onRecordAgain}
          className="flex-1 min-w-[200px] flex items-center justify-center gap-2 rounded-full bg-[#e8262d] text-white py-3.5 px-4 font-extrabold text-base"
        >
          <Video className="w-5 h-5" />
          Gravar de novo
        </button>
        <button
          type="button"
          onClick={onBackToEditor}
          className="flex-1 min-w-[200px] flex items-center justify-center gap-2 rounded-full border border-[#2a2a30] bg-[#17171b] text-[#f5f5f7] py-3.5 px-4 font-bold text-base"
        >
          <FileText className="w-5 h-5" />
          Voltar ao roteiro
        </button>
      </div>
    </div>
  );
}
