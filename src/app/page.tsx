"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Camera,
  ChevronDown,
  ClipboardPaste,
  Eraser,
  Lock,
  Save,
  SlidersHorizontal,
  Trash2,
  Type,
  Video,
} from "lucide-react";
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

const SETTINGS_KEY = "leitura-invisivel:settings";
const DRAFT_KEY = "leitura-invisivel:draft";
const SCRIPTS_KEY = "leitura-invisivel:scripts";

const EMPTY_SCRIPT_TEXT =
  "A câmera abriu — você ainda não colou o roteiro.\n\nEnquadre o rosto e teste a luz. Depois toque em Texto, cole o que você vai ler e abra a câmera de novo para gravar.";
const EMPTY_TEXT_ONLY =
  "Você ainda não colou o roteiro.\n\nToque em Texto, cole o que você vai ler e volte aqui para treinar a leitura.";

type ScreenMode = "editor" | "camera" | "text" | "review";
type ActiveTab = "studio" | "tutorials";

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

  return (
    <div className="min-h-screen bg-[#0b0b0d] text-[#f5f5f7]">
      <AccountHeader
        userEmail={userEmail}
        hasActiveSub={hasActiveSub}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={handleSignOut}
      />

      <main className="max-w-3xl mx-auto px-4 py-6 pb-[calc(48px+env(safe-area-inset-bottom,0px))]">
        {/* Navegação Gravador / Aulas */}
        <div className="flex gap-2 mb-6 bg-[#17171b] p-1 rounded-2xl border border-[#2a2a30]">
          <button
            type="button"
            onClick={() => setTab("studio")}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition ${
              tab === "studio"
                ? "bg-[#e8262d] text-white"
                : "text-[#a1a1aa] hover:text-white"
            }`}
          >
            <Video className="w-4 h-4" />
            Gravador
          </button>
          <button
            type="button"
            onClick={() => setTab("tutorials")}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition ${
              tab === "tutorials"
                ? "bg-[#e8262d] text-white"
                : "text-[#a1a1aa] hover:text-white"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Aulas (Como usar)
          </button>
        </div>

        {tab === "tutorials" ? (
          <TutorialsTab isAdmin={!supabaseConfigured || isAdmin} />
        ) : (
          <>
            {isLocked && (
              <div className="mb-6 rounded-2xl border border-[#e8262d] bg-[#e8262d]/10 p-5">
                <div className="flex items-start gap-3">
                  <Lock className="w-5 h-5 text-[#e8262d] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-extrabold text-base">
                      {userId
                        ? "Assinatura necessária para gravar"
                        : "Área de Membros — Faça login para continuar"}
                    </h2>
                    <p className="text-sm text-[#a1a1aa] mt-1">
                      {userId
                        ? "Sua conta ainda não possui uma assinatura ativa. Adquira seu acesso para liberar o teleprompter e sincronizar seus roteiros."
                        : "Entre com o e-mail usado na compra para liberar o gravador e acessar seus roteiros na nuvem."}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {!userId && (
                        <button
                          type="button"
                          onClick={() => setAuthModalOpen(true)}
                          className="rounded-full bg-[#e8262d] px-5 py-2 text-sm font-bold text-white"
                        >
                          Entrar na minha conta
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <h1 className="text-2xl sm:text-3xl font-black leading-tight">
              Cole o roteiro, abra a câmera e grave lendo.
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#a1a1aa]">
              O texto rola na sua tela, pertinho da lente — e{" "}
              <strong className="text-[#f5f5f7]">
                não sai no vídeo gravado
              </strong>
              .
            </p>

            {/* Editor */}
            <div className="mt-6 space-y-4">
              <label className="block">
                <span className="block text-sm font-bold mb-1.5">
                  Título do roteiro{" "}
                  <span className="font-normal text-[#a1a1aa]">(opcional)</span>
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Vídeo de apresentação do produto"
                  className="w-full rounded-xl border border-[#2a2a30] bg-[#17171b] px-4 py-3 text-base outline-none focus:border-[#e8262d]"
                />
              </label>

              <label className="block">
                <span className="flex items-baseline justify-between gap-2 text-sm font-bold mb-1.5">
                  <span>Roteiro</span>
                  <span className="text-xs font-normal text-[#a1a1aa] tabular-nums">
                    {words} {words === 1 ? "palavra" : "palavras"}
                    {words > 0
                      ? ` · leitura ≈ ${estTime} na Vel ${settings.speed}`
                      : ""}
                  </span>
                </span>
                <textarea
                  rows={8}
                  value={scriptBody}
                  onChange={(e) => handleScriptChange(e.target.value)}
                  placeholder={
                    "Você sabia que pode estar perdendo clientes todos os dias simplesmente porque não grava vídeos?\n\nCole aqui o texto que você vai ler."
                  }
                  className="w-full rounded-xl border border-[#2a2a30] bg-[#17171b] px-4 py-3 text-base leading-relaxed outline-none focus:border-[#e8262d] resize-y min-h-[180px]"
                />
              </label>

              {editorError && (
                <p className="text-sm font-semibold text-[#f5b301]">
                  {editorError}
                </p>
              )}
              {editorNotice && (
                <p className="text-sm text-[#a1a1aa]">{editorNotice}</p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePaste}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2a30] bg-[#17171b] px-4 py-2 text-sm font-bold"
                >
                  <ClipboardPaste className="w-4 h-4" />
                  Colar
                </button>
                <button
                  type="button"
                  onClick={handleSaveScript}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2a30] bg-[#17171b] px-4 py-2 text-sm font-bold"
                >
                  <Save className="w-4 h-4" />
                  {currentId ? "Salvar alterações" : "Salvar roteiro"}
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2a30] bg-[#17171b] px-4 py-2 text-sm font-bold"
                >
                  <Eraser className="w-4 h-4" />
                  Limpar
                </button>
              </div>
            </div>

            {/* Formato */}
            <div className="mt-6">
              <p className="text-sm font-bold mb-2">Formato do vídeo</p>
              <FormatPicker
                value={settings.format}
                onChange={(format) => updateSettings({ format })}
              />
            </div>

            {/* Botões principais */}
            <div className="grid grid-cols-[1fr_1.4fr] gap-3 mt-5">
              <button
                type="button"
                disabled={isLocked}
                onClick={() => setScreen("text")}
                className="flex items-center justify-center gap-2 rounded-2xl border border-[#2a2a30] bg-[#17171b] py-4 px-4 text-base font-extrabold disabled:opacity-40"
              >
                <Type className="w-5 h-5" />
                Só texto
              </button>
              <button
                type="button"
                disabled={isLocked}
                onClick={() => setScreen("camera")}
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#e8262d] text-white py-4 px-4 text-base font-black shadow-[0_8px_28px_rgba(232,38,45,0.35)] disabled:opacity-40"
              >
                <Camera className="w-5 h-5" />
                Abrir câmera
              </button>
            </div>

            {/* Ajustes */}
            <div className="mt-7">
              <button
                type="button"
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen((o) => !o)}
                className={`w-full flex items-center justify-between border border-[#2a2a30] bg-[#17171b] px-4 py-3.5 font-extrabold ${
                  settingsOpen ? "rounded-t-2xl" : "rounded-2xl"
                }`}
              >
                <span className="flex items-center gap-2 flex-wrap">
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>Ajustes</span>
                  <span className="text-sm font-normal text-[#a1a1aa]">
                    Vel {settings.speed} · letra {settings.fontSize}px
                    {settings.voice ? " · seguindo a voz" : ""}
                  </span>
                </span>
                <ChevronDown
                  className={`w-5 h-5 transition-transform ${
                    settingsOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {settingsOpen && (
                <div className="border border-t-0 border-[#2a2a30] bg-[#17171b] rounded-b-2xl p-4">
                  <SettingsPanel
                    settings={settings}
                    onChange={updateSettings}
                  />
                </div>
              )}
            </div>

            {/* Roteiros salvos */}
            <section className="mt-8">
              <h2 className="text-lg font-extrabold">Roteiros salvos</h2>
              {savedScripts.length === 0 ? (
                <p className="mt-2 text-sm text-[#a1a1aa]">
                  Nenhum roteiro salvo ainda. Escreva ou cole um texto acima e
                  toque em “Salvar roteiro”.
                </p>
              ) : (
                <ul className="mt-3 border border-[#2a2a30] bg-[#17171b] rounded-2xl divide-y divide-[#2a2a30] overflow-hidden">
                  {savedScripts.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center gap-2 px-4 py-3"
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
                        <span className="block text-xs text-[#a1a1aa] mt-0.5">
                          {countWords(s.body)} palavras
                          {currentId === s.id ? " · aberto agora" : ""}
                        </span>
                      </button>

                      {confirmDeleteId === s.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteScript(s.id)}
                            className="rounded-full bg-[#e8262d] px-3 py-1.5 text-xs font-extrabold text-white"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-full border border-[#2a2a30] px-3 py-1.5 text-xs font-bold"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Excluir roteiro ${s.title}`}
                          onClick={() => setConfirmDeleteId(s.id)}
                          className="w-10 h-10 rounded-full flex items-center justify-center text-[#a1a1aa] hover:text-white"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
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
