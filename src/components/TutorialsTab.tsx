"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Mic,
  Pencil,
  PlayCircle,
  Plus,
  Settings,
  Smartphone,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import type { TutorialItem } from "@/types/prompter";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabaseClient";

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

function getEmbedUrl(url: string): { type: "iframe" | "video"; src: string } | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  // YouTube (watch, youtu.be, shorts, embed)
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/
  );
  if (ytMatch?.[1]) {
    return {
      type: "iframe",
      src: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`,
    };
  }

  // Vimeo
  const vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch?.[1]) {
    return {
      type: "iframe",
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
    };
  }

  return { type: "video", src: trimmed };
}

interface TutorialsTabProps {
  isAdmin?: boolean;
}

export function TutorialsTab({ isAdmin = false }: TutorialsTabProps) {
  const [tutorials, setTutorials] = useState<TutorialItem[]>(DEFAULT_TUTORIALS);
  const [activeId, setActiveId] = useState<string>(DEFAULT_TUTORIALS[0].id);
  const [adminOpen, setAdminOpen] = useState(false);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("3 min");
  const [videoUrl, setVideoUrl] = useState("");
  const [orderIndex, setOrderIndex] = useState(1);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const supabaseConfigured = isSupabaseConfigured();

  const loadTutorials = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const { data, error } = await supabase
      .from("tutorials")
      .select("id, title, description, duration, video_url, order_index")
      .order("order_index", { ascending: true });

    if (!error && data && data.length > 0) {
      const mapped: TutorialItem[] = data.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        duration: row.duration,
        videoUrl: row.video_url,
      }));
      setTutorials(mapped);
      setActiveId((prev) =>
        mapped.some((m) => m.id === prev) ? prev : mapped[0].id
      );
    }
  }, []);

  useEffect(() => {
    if (supabaseConfigured) {
      loadTutorials();
    }
  }, [supabaseConfigured, loadTutorials]);

  const active = tutorials.find((t) => t.id === activeId) || tutorials[0];
  const media = active?.videoUrl ? getEmbedUrl(active.videoUrl) : null;

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setDuration("3 min");
    setVideoUrl("");
    setOrderIndex(tutorials.length + 1);
    setAdminError(null);
  };

  const handleEdit = (item: TutorialItem, idx: number) => {
    setEditingId(item.id);
    setTitle(item.title);
    setDescription(item.description);
    setDuration(item.duration);
    setVideoUrl(item.videoUrl || "");
    setOrderIndex(idx + 1);
    setAdminOpen(true);
    setAdminError(null);
    setAdminNotice(null);
  };

  const handleUploadMp4 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const supabase = getSupabaseClient();
    if (!supabase) {
      setAdminError(
        "Configure o Supabase no .env.local para enviar arquivos MP4, ou cole um link do YouTube/Vimeo."
      );
      return;
    }

    setUploading(true);
    setAdminError(null);
    try {
      const ext = file.name.split(".").pop() || "mp4";
      const filePath = `aula-${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("tutorials")
        .upload(filePath, file, { upsert: true });

      if (uploadErr) throw uploadErr;

      const { data: pub } = supabase.storage
        .from("tutorials")
        .getPublicUrl(filePath);

      setVideoUrl(pub.publicUrl);
      setAdminNotice("Vídeo MP4 enviado com sucesso!");
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? `Erro no upload: ${err.message}`
          : "Não foi possível enviar o vídeo."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSaveTutorial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setAdminError("Informe o título da aula.");
      return;
    }

    setSaving(true);
    setAdminError(null);
    setAdminNotice(null);

    const supabase = getSupabaseClient();
    if (!supabase) {
      // Modo local: atualiza em memória para demonstração
      if (editingId) {
        setTutorials((prev) =>
          prev.map((t) =>
            t.id === editingId
              ? {
                  ...t,
                  title: title.trim(),
                  description: description.trim(),
                  duration: duration.trim() || "3 min",
                  videoUrl: videoUrl.trim(),
                }
              : t
          )
        );
      } else {
        const newItem: TutorialItem = {
          id: `local-${Date.now()}`,
          title: title.trim(),
          description: description.trim(),
          duration: duration.trim() || "3 min",
          videoUrl: videoUrl.trim(),
        };
        setTutorials((prev) => [...prev, newItem]);
        setActiveId(newItem.id);
      }
      resetForm();
      setAdminNotice("Aula salva (Modo Local).");
      setSaving(false);
      return;
    }

    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        duration: duration.trim() || "3 min",
        video_url: videoUrl.trim(),
        order_index: Number(orderIndex) || 1,
      };

      if (editingId && !editingId.startsWith("tut-")) {
        const { error } = await supabase
          .from("tutorials")
          .update(payload)
          .eq("id", editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("tutorials").insert(payload);
        if (error) throw error;
      }

      await loadTutorials();
      resetForm();
      setAdminNotice("Aula salva no banco de dados!");
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : "Erro ao salvar aula."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTutorial = async (id: string) => {
    const supabase = getSupabaseClient();
    if (supabase && !id.startsWith("tut-") && !id.startsWith("local-")) {
      const { error } = await supabase.from("tutorials").delete().eq("id", id);
      if (error) {
        setAdminError(error.message);
        return;
      }
      await loadTutorials();
    } else {
      setTutorials((prev) => prev.filter((t) => t.id !== id));
    }
    setConfirmDeleteId(null);
    setAdminNotice("Aula removida.");
  };

  return (
    <div className="space-y-5">
      {/* Player principal */}
      <div className="rounded-2xl border border-[#2a2a30] bg-[#17171b] overflow-hidden">
        {media?.type === "iframe" ? (
          <iframe
            src={media.src}
            title={active?.title || "Aula"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full aspect-video bg-black border-0"
          />
        ) : media?.type === "video" ? (
          <video
            src={media.src}
            controls
            playsInline
            className="w-full aspect-video bg-black"
          />
        ) : (
          <div className="aspect-video bg-[#0b0b0d] flex flex-col items-center justify-center p-6 text-center">
            <PlayCircle className="w-12 h-12 text-[#e8262d] mb-3" />
            <p className="font-bold text-base">{active?.title}</p>
            <p className="text-xs text-[#a1a1aa] mt-1 max-w-md">
              Nenhum vídeo vinculado a esta aula ainda.
              {isAdmin &&
                " Clique em “Gerenciar Aulas” abaixo para colar um link do YouTube/Vimeo ou enviar um MP4."}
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

      {/* Botão Admin */}
      {isAdmin && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              if (!adminOpen) resetForm();
              setAdminOpen((o) => !o);
            }}
            className="inline-flex items-center gap-2 rounded-full border border-[#2a2a30] bg-[#17171b] px-4 py-2 text-xs font-bold hover:border-[#e8262d]"
          >
            <Settings className="w-4 h-4 text-[#e8262d]" />
            {adminOpen ? "Fechar Gerenciador" : "Gerenciar Aulas (Admin)"}
          </button>
        </div>
      )}

      {/* Formulário Admin */}
      {isAdmin && adminOpen && (
        <form
          onSubmit={handleSaveTutorial}
          className="rounded-2xl border border-[#e8262d]/50 bg-[#17171b] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-base flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#e8262d]" />
              {editingId ? "Editar aula" : "Adicionar nova aula"}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-[#a1a1aa] hover:text-white flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar edição
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-[1fr_110px_90px] gap-3">
            <div>
              <label className="block text-xs font-bold text-[#a1a1aa] mb-1">
                Título da aula
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: 4. Como iluminar seu rosto com luz natural"
                className="w-full rounded-xl border border-[#2a2a30] bg-[#0b0b0d] px-3 py-2 text-sm outline-none focus:border-[#e8262d]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#a1a1aa] mb-1">
                Duração
              </label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="3 min"
                className="w-full rounded-xl border border-[#2a2a30] bg-[#0b0b0d] px-3 py-2 text-sm outline-none focus:border-[#e8262d]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#a1a1aa] mb-1">
                Ordem
              </label>
              <input
                type="number"
                min={1}
                value={orderIndex}
                onChange={(e) => setOrderIndex(Number(e.target.value))}
                className="w-full rounded-xl border border-[#2a2a30] bg-[#0b0b0d] px-3 py-2 text-sm outline-none focus:border-[#e8262d]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#a1a1aa] mb-1">
              Descrição curta
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="O que o aluno vai aprender nesta aula..."
              className="w-full rounded-xl border border-[#2a2a30] bg-[#0b0b0d] px-3 py-2 text-sm outline-none focus:border-[#e8262d]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#a1a1aa] mb-1">
              Link do vídeo (YouTube, Vimeo ou MP4)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=... ou https://vimeo.com/..."
                className="flex-1 rounded-xl border border-[#2a2a30] bg-[#0b0b0d] px-3 py-2 text-sm outline-none focus:border-[#e8262d]"
              />
              <label className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#2a2a30] bg-[#1f1f25] px-4 py-2 text-xs font-bold cursor-pointer hover:border-[#e8262d]">
                <Upload className="w-4 h-4" />
                {uploading ? "Enviando MP4..." : "Subir MP4"}
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  disabled={uploading}
                  onChange={handleUploadMp4}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {adminError && (
            <p className="text-xs font-semibold text-[#f5b301]">{adminError}</p>
          )}
          {adminNotice && (
            <p className="text-xs font-semibold text-emerald-400">
              {adminNotice}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || uploading}
            className="rounded-full bg-[#e8262d] px-6 py-2.5 text-sm font-extrabold text-white disabled:opacity-50"
          >
            {saving ? "Salvando..." : editingId ? "Salvar alterações" : "Publicar aula"}
          </button>
        </form>
      )}

      {/* Lista de aulas */}
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-[#a1a1aa] uppercase tracking-wider">
          Aulas disponíveis
        </h2>
        <div className="divide-y divide-[#2a2a30] rounded-2xl border border-[#2a2a30] bg-[#17171b] overflow-hidden">
          {tutorials.map((item, idx) => {
            const isCurrent = item.id === active?.id;
            const Icon = idx === 0 ? Video : idx === 1 ? Mic : Smartphone;
            return (
              <div
                key={item.id}
                className={`flex items-center gap-2 pr-3 transition ${
                  isCurrent ? "bg-[#e8262d]/10" : "hover:bg-[#1f1f25]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveId(item.id)}
                  className="flex-1 flex items-start gap-3 p-4 text-left min-w-0"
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

                {isAdmin && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Editar ${item.title}`}
                      onClick={() => handleEdit(item, idx)}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#a1a1aa] hover:text-white"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === item.id ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteTutorial(item.id)}
                        className="rounded-full bg-[#e8262d] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Apagar
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Excluir ${item.title}`}
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[#a1a1aa] hover:text-[#e8262d]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
