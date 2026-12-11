"use client";

import React, { useState } from "react";
import { PlayCircle, Smartphone, Mic, Video } from "lucide-react";
import type { TutorialItem } from "@/types/prompter";

const DEFAULT_TUTORIALS: TutorialItem[] = [
  {
    id: "tut-1",
    title: "1. Primeiros passos: colando seu roteiro e abrindo a câmera",
    description:
      "Como posicionar o celular, ajustar a transparência do fundo e olhar direto para a lente sem parecer que está lendo.",
    duration: "3 min",
    videoUrl: "",
  },
  {
    id: "tut-2",
    title: "2. Gravando no seu ritmo com o modo Voz",
    description:
      "Ative o reconhecimento de voz para o texto subir exatamente na velocidade da sua fala, com pausas naturais.",
    duration: "2 min",
    videoUrl: "",
  },
  {
    id: "tut-3",
    title: "3. Modo Os Dois (9:16 + 16:9) e salvando no iPhone/Android",
    description:
      "Como gerar vídeos para Reels/TikTok e YouTube a partir de uma única gravação e salvar na galeria.",
    duration: "4 min",
    videoUrl: "",
  },
];

export function TutorialsTab({
  tutorials = DEFAULT_TUTORIALS,
}: {
  tutorials?: TutorialItem[];
}) {
  const [activeId, setActiveId] = useState<string>(tutorials[0]?.id || "");
  const active = tutorials.find((t) => t.id === activeId) || tutorials[0];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#2a2a30] bg-[#17171b] overflow-hidden">
        {active?.videoUrl ? (
          <video
            src={active.videoUrl}
            controls
            playsInline
            className="w-full aspect-video bg-black"
          />
        ) : (
          <div className="aspect-video bg-[#0b0b0d] flex flex-col items-center justify-center p-6 text-center">
            <PlayCircle className="w-12 h-12 text-[#e8262d] mb-3" />
            <p className="font-bold text-base">{active?.title}</p>
            <p className="text-xs text-[#a1a1aa] mt-1 max-w-md">
              Área pronta para os seus vídeos explicativos. Cadastre as URLs dos
              vídeos na tabela <code className="text-white">tutorials</code> do
              Supabase ou direto no componente.
            </p>
          </div>
        )}
        {active && (
          <div className="p-4 border-t border-[#2a2a30]">
            <h3 className="font-extrabold text-base">{active.title}</h3>
            <p className="text-sm text-[#a1a1aa] mt-1">{active.description}</p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-bold text-[#a1a1aa] uppercase tracking-wider">
          Aulas disponíveis
        </h2>
        <div className="divide-y divide-[#2a2a30] rounded-2xl border border-[#2a2a30] bg-[#17171b] overflow-hidden">
          {tutorials.map((item, idx) => {
            const isCurrent = item.id === active?.id;
            const Icon = idx === 0 ? Video : idx === 1 ? Mic : Smartphone;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                className={`w-full flex items-start gap-3 p-4 text-left transition ${
                  isCurrent ? "bg-[#e8262d]/10" : "hover:bg-[#1f1f25]"
                }`}
              >
                <Icon
                  className={`w-5 h-5 mt-0.5 shrink-0 ${
                    isCurrent ? "text-[#e8262d]" : "text-[#a1a1aa]"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm text-[#f5f5f7]">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#a1a1aa] mt-0.5 line-clamp-2">
                    {item.description}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#a1a1aa] shrink-0">
                  {item.duration}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
