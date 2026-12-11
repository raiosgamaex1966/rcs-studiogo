"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  LogIn,
  MessageCircle,
  Mic,
  PlayCircle,
  Smartphone,
  Sparkles,
  Video,
} from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabaseClient";
import { getVideoEmbed } from "@/lib/videoEmbed";
import { maskBrazilianPhone } from "@/lib/phoneValidation";
import { HumanCheck, type HumanCheckValue } from "@/components/HumanCheck";

const WHATSAPP_URL =
  "https://wa.me/5522992196411?text=Ol%C3%A1!%20Vi%20o%20v%C3%ADdeo%20do%20RCS%20StudioGo%20e%20quero%20obter%20meu%20acesso.";

interface PresentationVideo {
  title: string;
  description: string;
  videoUrl: string;
}

export function SalesPage({
  onOpenLogin,
  onTrialStarted,
}: {
  onOpenLogin?: () => void;
  onTrialStarted?: () => void;
}) {
  const [video, setVideo] = useState<PresentationVideo | null>(null);

  // Formulário de Teste Grátis (1 hora)
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [human, setHuman] = useState<HumanCheckValue>({
    verified: false,
    honeypot: "",
    challengeA: 0,
    challengeB: 0,
    answer: "",
    turnstileToken: "",
  });
  const [trialLoading, setTrialLoading] = useState(false);
  const [trialError, setTrialError] = useState<string | null>(null);

  const handleHumanChange = useCallback((val: HumanCheckValue) => {
    setHuman(val);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    supabase
      .from("tutorials")
      .select("title, description, video_url")
      .order("order_index", { ascending: true })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setVideo({
            title: data.title,
            description: data.description,
            videoUrl: data.video_url || "",
          });
        }
      });
  }, []);

  const handleStartTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrialError(null);

    if (!human.verified) {
      setTrialError("Complete a verificação 'Não sou robô' para liberar seu teste.");
      return;
    }

    setTrialLoading(true);
    try {
      const res = await fetch("/api/trial/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          password,
          honeypot: human.honeypot,
          challengeA: human.challengeA,
          challengeB: human.challengeB,
          answer: human.answer,
          turnstileToken: human.turnstileToken,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Não foi possível iniciar o teste.");
      }

      const supabase = getSupabaseClient();
      if (supabase) {
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
      }
      onTrialStarted?.();
    } catch (err) {
      setTrialError(
        err instanceof Error ? err.message : "Erro ao criar conta de teste."
      );
    } finally {
      setTrialLoading(false);
    }
  };

  const embed = video?.videoUrl ? getVideoEmbed(video.videoUrl) : null;

  return (
    <div className="min-h-screen bg-[#09090d] text-[#f5f5f7] relative overflow-hidden">
      {/* Glow de estúdio */}
      <div
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[720px] h-[420px] rounded-full opacity-25 blur-[120px]"
        style={{
          background:
            "radial-gradient(circle, #f97316 0%, #ef4444 45%, transparent 75%)",
        }}
      />

      {/* Topbar */}
      <header className="relative z-10 border-b border-white/10 bg-[#09090d]/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#f97316] to-[#ef4444] flex items-center justify-center font-black text-xs text-white shadow-lg shadow-orange-500/25">
              RCS
            </span>
            <div>
              <span className="font-black text-base tracking-tight block leading-none">
                RCS StudioGo
              </span>
              <span className="text-[11px] text-zinc-400">
                Estúdio de Gravação Mobile & Web
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenLogin && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-bold transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                Já sou aluno
              </button>
            )}
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black px-4 py-2 text-xs font-black transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Obter Acesso
            </a>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 py-10 sm:py-14">
        {/* Hero */}
        <div className="text-center max-w-3xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-bold text-orange-300 mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            Grave vídeos profissionais sem decorar nada
          </span>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.12]">
            Olhe direto para a câmera e{" "}
            <span className="bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#ef4444] bg-clip-text text-transparent">
              grave com naturalidade
            </span>
            .
          </h1>

          <p className="mt-4 text-sm sm:text-lg text-zinc-300 leading-relaxed">
            O <strong>RCS StudioGo</strong> transforma seu celular ou computador
            em um estúdio completo com teleprompter invisível na tela, rolagem
            por voz e exportação para Reels, TikTok e YouTube.
          </p>
        </div>

        {/* Vídeo de Apresentação (ligado à 1ª aula) */}
        <section className="mt-9 max-w-4xl mx-auto">
          <div className="rounded-3xl border border-white/15 bg-zinc-900/70 backdrop-blur-xl p-2 sm:p-3 shadow-2xl shadow-black/60">
            <div className="rounded-2xl overflow-hidden bg-black aspect-video relative">
              {embed?.type === "iframe" ? (
                <iframe
                  src={embed.src}
                  title={video?.title || "Apresentação RCS StudioGo"}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : embed?.type === "video" ? (
                <video
                  src={embed.src}
                  controls
                  playsInline
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-zinc-900 to-black">
                  <PlayCircle className="w-14 h-14 text-orange-500 mb-3" />
                  <p className="font-bold text-base">
                    Assista como o RCS StudioGo funciona na prática
                  </p>
                  <p className="text-xs text-zinc-400 mt-1 max-w-md">
                    Este player exibe automaticamente a Aula 1 cadastrada no
                    Painel Admin de Aulas.
                  </p>
                </div>
              )}
            </div>

            {video?.title && (
              <div className="px-3 pt-3 pb-1">
                <p className="text-sm font-bold text-white">{video.title}</p>
                <p className="text-xs text-zinc-400">{video.description}</p>
              </div>
            )}
          </div>

          {/* CTA Principal */}
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 hover:brightness-105 text-black px-8 py-4 text-base font-black shadow-xl shadow-emerald-500/25 transition"
            >
              <MessageCircle className="w-5 h-5" />
              Obter Vídeo e Acesso no WhatsApp
            </a>

            <a
              href="#teste-gratis"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 px-6 py-4 text-sm font-extrabold transition"
            >
              <Clock className="w-4 h-4" />
              Testar Grátis por 1 Hora
            </a>
          </div>
        </section>

        {/* Seção de Teste Grátis por 1 Hora */}
        <section
          id="teste-gratis"
          className="mt-14 max-w-2xl mx-auto rounded-3xl border border-orange-500/30 bg-zinc-900/75 backdrop-blur-xl p-6 sm:p-8 shadow-2xl"
        >
          <div className="text-center mb-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 px-3 py-1 text-xs font-bold text-orange-300 mb-2">
              <Clock className="w-3.5 h-3.5" />
              Acesso imediato por 60 minutos
            </span>
            <h2 className="text-2xl font-black">
              Teste o RCS StudioGo grátis por 1 hora
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Preencha seus dados reais abaixo para liberar o estúdio agora
              mesmo no seu celular ou computador.
            </p>
          </div>

          <form onSubmit={handleStartTrial} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1">
                Nome completo
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full rounded-xl border border-white/10 bg-[#09090d] px-4 py-3 text-sm outline-none focus:border-orange-500"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  E-mail
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full rounded-xl border border-white/10 bg-[#09090d] px-4 py-3 text-sm outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-1">
                  WhatsApp (com DDD)
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(maskBrazilianPhone(e.target.value))}
                  placeholder="(22) 99999-9999"
                  className="w-full rounded-xl border border-white/10 bg-[#09090d] px-4 py-3 text-sm outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1">
                Crie uma senha para entrar
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-xl border border-white/10 bg-[#09090d] px-4 py-3 text-sm outline-none focus:border-orange-500"
              />
            </div>

            <HumanCheck onChange={handleHumanChange} />

            {trialError && (
              <p className="text-xs font-semibold text-[#f5b301]">
                {trialError}
              </p>
            )}

            <button
              type="submit"
              disabled={trialLoading}
              className="w-full rounded-full bg-gradient-to-r from-[#f97316] to-[#ef4444] hover:brightness-110 py-3.5 text-sm font-black text-white shadow-lg shadow-orange-500/25 disabled:opacity-50 transition"
            >
              {trialLoading
                ? "Liberando acesso..."
                : "Liberar Teste Grátis de 1 Hora"}
            </button>
          </form>
        </section>

        {/* Recursos */}
        <section className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Video,
              title: "Texto Invisível na Gravação",
              desc: "Você lê olhando perto da lente e o roteiro nunca aparece no vídeo final.",
            },
            {
              icon: Mic,
              title: "Rolagem por Voz",
              desc: "O texto acompanha o ritmo da sua fala automaticamente em português.",
            },
            {
              icon: Smartphone,
              title: "9:16, 16:9 ou Os Dois",
              desc: "Grave uma vez e gere formatos para Reels/TikTok e YouTube.",
            },
            {
              icon: CheckCircle2,
              title: "Aulas + Roteiros na Nuvem",
              desc: "Escreva no computador e já apareça pronto no celular com aulas passo a passo.",
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-white/10 bg-zinc-900/60 p-5 backdrop-blur"
              >
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500/20 to-red-500/20 border border-orange-500/30 flex items-center justify-center text-orange-400 mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-extrabold text-sm text-white">
                  {feat.title}
                </h2>
                <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
