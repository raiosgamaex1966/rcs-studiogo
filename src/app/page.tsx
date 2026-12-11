"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Camera,
  ChevronDown,
  ClipboardPaste,
  Clock,
  Eraser,
  ExternalLink,
  Lock,
  Save,
  SlidersHorizontal,
  Trash2,
  Type,
  Users,
  Video,
} from "lucide-react";
import Link from "next/link";
import {
  DEFAULT_SETTINGS,
  type PrompterSettings,
  type RecordedClip,
  type ScriptItem,
} from "@/types/prompter";
import { countWords, estimateSeconds, fmtTime } from "@/lib/prompterUtils";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabaseClient";
import { FormatPicker, SettingsPanel } from "@/components/SettingsPanel";
import { CameraStage } from "@/components/CameraStage";
import { TextOnlyStage } from "@/components/TextOnlyStage";
import { ReviewScreen } from "@/components/ReviewScreen";
import { AccountHeader, AuthModal } from "@/components/AuthBar";
import { TutorialsTab } from "@/components/TutorialsTab";
import { SalesPage } from "@/components/SalesPage";
import { LeadsTab } from "@/components/LeadsTab";

const SETTINGS_KEY = "leitura-invisivel:settings";
const DRAFT_KEY = "leitura-invisivel:draft";
const SCRIPTS_KEY = "leitura-invisivel:scripts";

const EMPTY_SCRIPT_TEXT =
  "A câmera abriu — você ainda não colou o roteiro.\n\nEnquadre o rosto e teste a luz. Depois toque em Texto, cole o que você vai ler e abra a câmera de novo para gravar.";
const EMPTY_TEXT_ONLY =
  "Você ainda não colou o roteiro.\n\nToque em Texto, cole o que você vai ler e volte aqui para treinar a leitura.";

type ScreenMode = "editor" | "camera" | "text" | "review";
type ActiveTab = "studio" | "tutorials" | "leads";

export default function HomePage() {
  const [screen, setScreen] = useState<ScreenMode>("editor");
  const [tab, setTab] = useState<ActiveTab>("studio");

  const [settings, setSettings] = useState<PrompterSettings>(DEFAULT_SETTINGS);
  const [title, setTitle] = useState("");
  const [scriptBody, setScriptBody] = useState("");
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [savedScripts, setSavedScripts] = useState<ScriptItem[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [editorNotice, setEditorNotice] = useState<string | null>(null);

  const [reviewData, setReviewData] = useState<{
    clip: RecordedClip;
    isDual: boolean;
  } | null>(null);

  // Auth & Subscription state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [hasActiveSub, setHasActiveSub] = useState(false);
  const [trialMinutesLeft, setTrialMinutesLeft] = useState<number | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const supabaseConfigured = isSupabaseConfigured();

  // Load local settings & draft on mount
  useEffect(() => {
    try {
      const rawSettings = localStorage.getItem(SETTINGS_KEY);
      if (rawSettings) {
        setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(rawSettings) });
      }
      const draft = localStorage.getItem(DRAFT_KEY);
      if (draft) setScriptBody(draft);

      const rawScripts = localStorage.getItem(SCRIPTS_KEY);
      if (rawScripts) {
        const parsed = JSON.parse(rawScripts);
        if (Array.isArray(parsed)) setSavedScripts(parsed);
      }
    } catch {
      // ignore localStorage errors
    }
  }, []);

  const refreshCloudSession = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) {
      setUserEmail(null);
      setUserId(null);
      setHasActiveSub(false);
      return;
    }

    setUserEmail(user.email || null);
    setUserId(user.id);

    const adminEmailEnv = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || "").trim().toLowerCase();
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();
    setIsAdmin(
      Boolean(profile?.is_admin) ||
        (Boolean(adminEmailEnv) && user.email?.toLowerCase() === adminEmailEnv)
    );

    const { data: sub } = await supabase
      .from("subscriptions")
      .select("status, expires_at")
      .or(`user_id.eq.${user.id},email.eq.${user.email}`)
      .in("status", ["active", "trialing"])
      .maybeSingle();

    const active =
      Boolean(sub) &&
      (!sub?.expires_at || new Date(sub.expires_at) > new Date());
    setHasActiveSub(active);

    if (active && sub?.status === "trialing" && sub.expires_at) {
      const mins = Math.max(
        1,
        Math.round((new Date(sub.expires_at).getTime() - Date.now()) / 60000)
      );
      setTrialMinutesLeft(mins);
    } else {
      setTrialMinutesLeft(null);
    }

    if (active) {
      const { data: cloudScripts } = await supabase
        .from("scripts")
        .select("id, title, body, updated_at")
        .order("updated_at", { ascending: false });

      if (cloudScripts && cloudScripts.length > 0) {
        setSavedScripts(cloudScripts);
      }
    }
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    refreshCloudSession();
    const supabase = getSupabaseClient();
    const sub = supabase?.auth.onAuthStateChange(() => {
      refreshCloudSession();
    });
    return () => {
      sub?.data.subscription.unsubscribe();
    };
  }, [supabaseConfigured, refreshCloudSession]);

  const updateSettings = (patch: Partial<PrompterSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleScriptChange = (val: string) => {
    setScriptBody(val);
    setEditorError(null);
    try {
      localStorage.setItem(DRAFT_KEY, val);
    } catch {
      // ignore
    }
  };

  const handlePaste = async () => {
    if (!navigator.clipboard?.readText) {
      setEditorError(
        "O navegador não liberou colar automaticamente. Toque na caixa e cole manualmente."
      );
      return;
    }
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        handleScriptChange(clip);
        setCurrentId(null);
        setEditorNotice("Texto colado!");
      } else {
        setEditorError("A área de transferência está vazia.");
      }
    } catch {
      setEditorError(
        "Permissão de colar negada. Toque na caixa de texto e cole manualmente."
      );
    }
  };

  const handleSaveScript = async () => {
    const body = scriptBody.trim();
    if (!body) {
      setEditorError("Cole ou escreva o roteiro primeiro.");
      return;
    }

    const finalTitle = (
      title.trim() ||
      body.split(/\n/)[0] ||
      "Roteiro sem título"
    ).slice(0, 120);
    const now = new Date().toISOString();

    if (supabaseConfigured && userId && hasActiveSub) {
      const supabase = getSupabaseClient();
      if (supabase) {
        if (currentId) {
          await supabase
            .from("scripts")
            .update({ title: finalTitle, body, updated_at: now })
            .eq("id", currentId);
        } else {
          const { data } = await supabase
            .from("scripts")
            .insert({ user_id: userId, title: finalTitle, body, updated_at: now })
            .select("id")
            .single();
          if (data?.id) setCurrentId(data.id);
        }
        await refreshCloudSession();
        setTitle(finalTitle);
        setEditorError(null);
        setEditorNotice("Roteiro salvo na sua conta (nuvem).");
        return;
      }
    }

    const id = currentId || String(Date.now());
    const nextList = currentId
      ? savedScripts.map((s) =>
          s.id === currentId
            ? { ...s, title: finalTitle, body, updated_at: now }
            : s
        )
      : [{ id, title: finalTitle, body, updated_at: now }, ...savedScripts];

    setSavedScripts(nextList);
    setCurrentId(id);
    setTitle(finalTitle);
    try {
      localStorage.setItem(SCRIPTS_KEY, JSON.stringify(nextList));
    } catch {
      // ignore
    }
    setEditorError(null);
    setEditorNotice("Roteiro salvo neste aparelho.");
  };

  const handleDeleteScript = async (id: string) => {
    if (supabaseConfigured && userId && hasActiveSub) {
      const supabase = getSupabaseClient();
      if (supabase) {
        await supabase.from("scripts").delete().eq("id", id);
      }
    }
    const nextList = savedScripts.filter((s) => s.id !== id);
    setSavedScripts(nextList);
    if (currentId === id) setCurrentId(null);
    setConfirmDeleteId(null);
    try {
      localStorage.setItem(SCRIPTS_KEY, JSON.stringify(nextList));
    } catch {
      // ignore
    }
  };

  const handleClear = () => {
    setTitle("");
    setScriptBody("");
    setCurrentId(null);
    setEditorError(null);
    setEditorNotice(null);
    try {
      localStorage.setItem(DRAFT_KEY, "");
    } catch {
      // ignore
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseClient();
    await supabase?.auth.signOut();
    setUserEmail(null);
    setUserId(null);
    setHasActiveSub(false);
  };

  const isLocked = supabaseConfigured && (!userId || !hasActiveSub);

  const words = countWords(scriptBody);
  const estTime = fmtTime(estimateSeconds(scriptBody, settings.speed));

  if (screen === "camera") {
    return (
      <CameraStage
        scriptText={scriptBody.trim() || EMPTY_SCRIPT_TEXT}
        settings={settings}
        onUpdateSettings={updateSettings}
        onExitToEditor={() => setScreen("editor")}
        onSwitchToTextOnly={() => setScreen("text")}
        onRecordingFinished={(clip, isDual) => {
          if (reviewData?.clip.url) URL.revokeObjectURL(reviewData.clip.url);
          setReviewData({ clip, isDual });
          setScreen("review");
        }}
      />
    );
  }

  if (screen === "text") {
    return (
      <TextOnlyStage
        scriptText={scriptBody.trim() || EMPTY_TEXT_ONLY}
        settings={settings}
        onUpdateSettings={updateSettings}
        onExit={() => setScreen("editor")}
      />
    );
  }

  if (screen === "review" && reviewData) {
    return (
      <ReviewScreen
        masterClip={reviewData.clip}
        isDualMode={reviewData.isDual}
        onRecordAgain={() => setScreen("camera")}
        onBackToEditor={() => setScreen("editor")}
      />
    );
  }

  if (supabaseConfigured && !userId) {
    return (
      <>
        <SalesPage
          onOpenLogin={() => setAuthModalOpen(true)}
          onTrialStarted={() => refreshCloudSession()}
        />
        {authModalOpen && (
          <AuthModal
            onClose={() => setAuthModalOpen(false)}
            onSuccess={() => {
              setAuthModalOpen(false);
              refreshCloudSession();
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090d] text-[#f5f5f7]">
      <AccountHeader
        userEmail={userEmail}
        hasActiveSub={hasActiveSub}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={handleSignOut}
      />

      <main className="max-w-5xl mx-auto px-4 py-6 pb-[calc(48px+env(safe-area-inset-bottom,0px))]">
        {/* Navegação Gravador / Aulas / Página de Vendas */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex flex-1 min-w-[260px] gap-2 bg-zinc-900/80 p-1.5 rounded-2xl border border-white/10">
            <button
              type="button"
              onClick={() => setTab("studio")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition ${
                tab === "studio"
                  ? "bg-gradient-to-r from-[#f97316] to-[#ef4444] text-white shadow-lg shadow-orange-500/20"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Video className="w-4 h-4" />
              Estúdio
            </button>
            <button
              type="button"
              onClick={() => setTab("tutorials")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition ${
                tab === "tutorials"
                  ? "bg-gradient-to-r from-[#f97316] to-[#ef4444] text-white shadow-lg shadow-orange-500/20"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              Aulas (Como usar)
            </button>
            {(!supabaseConfigured || isAdmin) && (
              <button
                type="button"
                onClick={() => setTab("leads")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition ${
                  tab === "leads"
                    ? "bg-gradient-to-r from-[#f97316] to-[#ef4444] text-white shadow-lg shadow-orange-500/20"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Users className="w-4 h-4" />
                Leads
              </button>
            )}
          </div>

          <Link
            href="/vendas"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-900/80 hover:border-orange-500/50 px-3.5 py-2.5 text-xs font-bold text-zinc-300 hover:text-white transition"
          >
            <ExternalLink className="w-3.5 h-3.5 text-orange-400" />
            Página de Vendas
          </Link>
        </div>

        {trialMinutesLeft !== null && (
          <div className="mb-5 rounded-2xl border border-orange-500/35 bg-orange-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 text-orange-200 font-semibold">
              <Clock className="w-4 h-4 text-orange-400" />
              Teste grátis ativo — restam aproximadamente{" "}
              <strong>{trialMinutesLeft} min</strong>.
            </span>
            <a
              href="https://wa.me/5522992196411?text=Ol%C3%A1!%20Estou%20testando%20o%20RCS%20StudioGo%20e%20quero%20ativar%20o%20acesso%20PRO."
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-emerald-500 text-black px-3.5 py-1.5 font-black"
            >
              Ativar Acesso Definitivo
            </a>
          </div>
        )}

        {tab === "tutorials" ? (
          <TutorialsTab isAdmin={!supabaseConfigured || isAdmin} />
        ) : tab === "leads" ? (
          <LeadsTab />
        ) : (
          <>
            {isLocked && (
              <div className="mb-6 rounded-2xl border border-orange-500/40 bg-orange-500/10 p-5">
                <div className="flex items-start gap-3">
                  <Lock className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-extrabold text-base">
                      Assinatura necessária para gravar
                    </h2>
                    <p className="text-sm text-zinc-300 mt-1">
                      Sua conta ainda não possui uma assinatura ativa. Adquira
                      seu acesso pelo WhatsApp para liberar o estúdio.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid lg:grid-cols-[1.35fr_1fr] gap-6 items-start">
              {/* Coluna Esquerda: Editor do Roteiro */}
              <div className="rounded-3xl border border-white/10 bg-zinc-900/60 backdrop-blur p-5 sm:p-6 space-y-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black leading-tight">
                    Prepare seu roteiro e entre no ar.
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-zinc-400">
                    O texto rola na tela perto da lente e{" "}
                    <strong className="text-white">
                      não sai no vídeo gravado
                    </strong>
                    .
                  </p>
                </div>

                <label className="block">
                  <span className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Título do roteiro
                  </span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex.: Vídeo de apresentação do produto"
                    className="w-full rounded-xl border border-white/10 bg-[#09090d] px-4 py-3 text-sm outline-none focus:border-orange-500"
                  />
                </label>

                <label className="block">
                  <span className="flex items-baseline justify-between gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                    <span>Roteiro</span>
                    <span className="font-semibold text-orange-400 tabular-nums normal-case">
                      {words} {words === 1 ? "palavra" : "palavras"}
                      {words > 0
                        ? ` · ≈ ${estTime} na Vel ${settings.speed}`
                        : ""}
                    </span>
                  </span>
                  <textarea
                    rows={9}
                    value={scriptBody}
                    onChange={(e) => handleScriptChange(e.target.value)}
                    placeholder={
                      "Você sabia que pode estar perdendo clientes todos os dias simplesmente porque não grava vídeos?\n\nCole aqui o texto que você vai ler."
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#09090d] px-4 py-3 text-base leading-relaxed outline-none focus:border-orange-500 resize-y min-h-[200px]"
                  />
                </label>

                {editorError && (
                  <p className="text-sm font-semibold text-[#f5b301]">
                    {editorError}
                  </p>
                )}
                {editorNotice && (
                  <p className="text-sm text-emerald-400">{editorNotice}</p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handlePaste}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-bold"
                  >
                    <ClipboardPaste className="w-4 h-4" />
                    Colar
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveScript}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-bold"
                  >
                    <Save className="w-4 h-4" />
                    {currentId ? "Salvar alterações" : "Salvar roteiro"}
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-bold"
                  >
                    <Eraser className="w-4 h-4" />
                    Limpar
                  </button>
                </div>
              </div>

              {/* Coluna Direita: Controles, Gravação e Roteiros Salvos */}
              <div className="space-y-5">
                <div className="rounded-3xl border border-white/10 bg-zinc-900/60 backdrop-blur p-5 space-y-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                      Formato do vídeo
                    </p>
                    <FormatPicker
                      value={settings.format}
                      onChange={(format) => updateSettings({ format })}
                    />
                  </div>

                  <div className="grid grid-cols-[1fr_1.4fr] gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => setScreen("text")}
                      className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 py-3.5 px-3 text-sm font-extrabold disabled:opacity-40 transition"
                    >
                      <Type className="w-4 h-4" />
                      Só texto
                    </button>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => setScreen("camera")}
                      className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f97316] to-[#ef4444] hover:brightness-110 text-white py-3.5 px-4 text-sm font-black shadow-lg shadow-orange-500/25 disabled:opacity-40 transition"
                    >
                      <Camera className="w-4 h-4" />
                      Abrir câmera
                    </button>
                  </div>

                  <div>
                    <button
                      type="button"
                      aria-expanded={settingsOpen}
                      onClick={() => setSettingsOpen((o) => !o)}
                      className={`w-full flex items-center justify-between border border-white/10 bg-[#09090d] px-4 py-3 text-sm font-bold ${
                        settingsOpen ? "rounded-t-2xl" : "rounded-2xl"
                      }`}
                    >
                      <span className="flex items-center gap-2 flex-wrap">
                        <SlidersHorizontal className="w-4 h-4 text-orange-400" />
                        <span>Ajustes</span>
                        <span className="text-xs font-normal text-zinc-400">
                          Vel {settings.speed} · {settings.fontSize}px
                        </span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${
                          settingsOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {settingsOpen && (
                      <div className="border border-t-0 border-white/10 bg-[#09090d] rounded-b-2xl p-4">
                        <SettingsPanel
                          settings={settings}
                          onChange={updateSettings}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Roteiros salvos */}
                <section className="rounded-3xl border border-white/10 bg-zinc-900/60 backdrop-blur p-5">
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-zinc-300">
                    Roteiros salvos
                  </h2>
                  {savedScripts.length === 0 ? (
                    <p className="mt-2 text-xs text-zinc-400">
                      Nenhum roteiro salvo ainda. Cole um texto e toque em
                      “Salvar roteiro”.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-white/10">
                      {savedScripts.map((s) => (
                        <li
                          key={s.id}
                          className="flex items-center gap-2 py-2.5 first:pt-0 last:pb-0"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setTitle(s.title);
                              handleScriptChange(s.body);
                              setCurrentId(s.id);
                              setEditorNotice(`Roteiro “${s.title}” aberto.`);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            className="flex-1 min-w-0 text-left"
                          >
                            <span className="block font-bold text-sm truncate">
                              {s.title}
                            </span>
                            <span className="block text-xs text-zinc-400 mt-0.5">
                              {countWords(s.body)} palavras
                              {currentId === s.id ? " · aberto agora" : ""}
                            </span>
                          </button>

                          {confirmDeleteId === s.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteScript(s.id)}
                                className="rounded-full bg-[#ef4444] px-3 py-1 text-xs font-extrabold text-white"
                              >
                                Excluir
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-full border border-white/15 px-3 py-1 text-xs font-bold"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Excluir roteiro ${s.title}`}
                              onClick={() => setConfirmDeleteId(s.id)}
                              className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-400 hover:text-white"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </main>

      {authModalOpen && (
        <AuthModal
          onClose={() => setAuthModalOpen(false)}
          onSuccess={() => {
            setAuthModalOpen(false);
            refreshCloudSession();
          }}
        />
      )}
    </div>
  );
}
