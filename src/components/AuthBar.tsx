"use client";

import React, { useCallback, useState } from "react";
import { Lock, LogIn, LogOut, Sparkles } from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabaseClient";
import { HumanCheck, type HumanCheckValue } from "@/components/HumanCheck";

interface AuthModalProps {
  onSuccess: () => void;
  onClose: () => void;
}

export function AuthModal({ onSuccess, onClose }: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [human, setHuman] = useState<HumanCheckValue>({
    verified: false,
    honeypot: "",
    challengeA: 0,
    challengeB: 0,
    answer: "",
    turnstileToken: "",
  });

  const handleHumanChange = useCallback((val: HumanCheckValue) => {
    setHuman(val);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (human.honeypot.trim().length > 0) return;
    if (!human.verified) {
      setError("Complete a verificação 'Não sou robô' antes de entrar.");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (mode === "login") {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) throw err;
        onSuccess();
      } else {
        const { error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (err) throw err;
        setMessage(
          "Conta criada! Verifique seu e-mail para confirmar (se exigido) e faça login."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível autenticar."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#2a2a30] bg-[#17171b] p-6">
        <div className="flex items-center gap-2 mb-4">
          <Lock className="w-5 h-5 text-[#e8262d]" />
          <h2 className="text-lg font-extrabold">
            {mode === "login" ? "Entrar na sua conta" : "Criar conta"}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-[#a1a1aa] mb-1">
              E-mail
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
              className="w-full rounded-xl border border-[#2a2a30] bg-[#0b0b0d] px-3.5 py-2.5 text-sm outline-none focus:border-[#e8262d]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#a1a1aa] mb-1">
              Senha
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#2a2a30] bg-[#0b0b0d] px-3.5 py-2.5 text-sm outline-none focus:border-[#e8262d]"
            />
          </div>

          <HumanCheck onChange={handleHumanChange} />

          {error && (
            <p className="text-xs font-semibold text-[#f5b301]">{error}</p>
          )}
          {message && (
            <p className="text-xs font-semibold text-emerald-400">{message}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#e8262d] py-3 text-sm font-extrabold text-white disabled:opacity-50"
          >
            {loading
              ? "Aguarde..."
              : mode === "login"
                ? "Entrar"
                : "Criar conta"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setMode(mode === "login" ? "signup" : "login");
            setError(null);
            setMessage(null);
          }}
          className="mt-4 w-full text-center text-xs text-[#a1a1aa] hover:text-white"
        >
          {mode === "login"
            ? "Ainda não tem conta? Cadastre-se"
            : "Já tem conta? Fazer login"}
        </button>
      </div>
    </div>
  );
}

export function AccountHeader({
  userEmail,
  hasActiveSub,
  onOpenAuth,
  onSignOut,
}: {
  userEmail: string | null;
  hasActiveSub: boolean;
  onOpenAuth: () => void;
  onSignOut: () => void;
}) {
  const configured = isSupabaseConfigured();

  return (
    <div className="flex items-center justify-between gap-3 py-3 px-4 border-b border-white/10 bg-[#09090d]/85 backdrop-blur-md sticky top-0 z-20">
      <div className="flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#f97316] to-[#ef4444] flex items-center justify-center font-black text-xs text-white shadow-md shadow-orange-500/20">
          RCS
        </span>
        <div>
          <span className="font-black text-sm tracking-tight block leading-none">
            RCS StudioGo
          </span>
          <span className="text-[10px] text-zinc-400">
            Estúdio de Gravação
          </span>
        </div>
      </div>

      {!configured ? (
        <span className="text-[11px] font-semibold text-[#f5b301] flex items-center gap-1">
          <Sparkles className="w-3.5 h-3.5" />
          Modo Local
        </span>
      ) : userEmail ? (
        <div className="flex items-center gap-2">
          <span
            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
              hasActiveSub
                ? "bg-emerald-500/15 text-emerald-400"
                : "bg-[#f5b301]/15 text-[#f5b301]"
            }`}
          >
            {hasActiveSub ? "PRO Ativo" : "Sem assinatura"}
          </span>
          <button
            type="button"
            onClick={onSignOut}
            title={`Sair (${userEmail})`}
            className="inline-flex items-center gap-1 rounded-full border border-[#2a2a30] bg-[#1f1f25] px-3 py-1.5 text-xs font-bold"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenAuth}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#e8262d] px-3.5 py-1.5 text-xs font-bold text-white"
        >
          <LogIn className="w-3.5 h-3.5" />
          Entrar
        </button>
      )}
    </div>
  );
}
