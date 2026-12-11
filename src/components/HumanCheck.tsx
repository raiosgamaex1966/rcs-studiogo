"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ShieldCheck } from "lucide-react";

export interface HumanCheckValue {
  verified: boolean;
  honeypot: string;
  challengeA: number;
  challengeB: number;
  answer: string;
  turnstileToken: string;
}

interface HumanCheckProps {
  onChange: (value: HumanCheckValue) => void;
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          theme?: "dark" | "light";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
        }
      ) => string;
      remove?: (id: string) => void;
    };
  }
}

export function HumanCheck({ onChange }: HumanCheckProps) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";
  const turnstileRef = useRef<HTMLDivElement | null>(null);

  const [challengeA, setChallengeA] = useState(3);
  const [challengeB, setChallengeB] = useState(4);
  const [answer, setAnswer] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [checkedBox, setCheckedBox] = useState(false);

  useEffect(() => {
    setChallengeA(Math.floor(Math.random() * 7) + 2);
    setChallengeB(Math.floor(Math.random() * 7) + 2);
  }, []);

  // Carrega Cloudflare Turnstile se NEXT_PUBLIC_TURNSTILE_SITE_KEY estiver configurada
  useEffect(() => {
    if (!siteKey || !turnstileRef.current) return;

    let widgetId: string | null = null;
    const renderWidget = () => {
      if (window.turnstile && turnstileRef.current) {
        widgetId = window.turnstile.render(turnstileRef.current, {
          sitekey: siteKey,
          theme: "dark",
          callback: (token) => setTurnstileToken(token),
          "expired-callback": () => setTurnstileToken(""),
        });
      }
    };

    if (!document.getElementById("cf-turnstile-script")) {
      const script = document.createElement("script");
      script.id = "cf-turnstile-script";
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = renderWidget;
      document.head.appendChild(script);
    } else {
      renderWidget();
    }

    return () => {
      if (widgetId && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // ignore
        }
      }
    };
  }, [siteKey]);

  const isMathValid =
    checkedBox && Number(answer.trim()) === challengeA + challengeB;
  const verified = siteKey ? Boolean(turnstileToken) : isMathValid;

  useEffect(() => {
    onChange({
      verified,
      honeypot,
      challengeA,
      challengeB,
      answer,
      turnstileToken,
    });
  }, [verified, honeypot, challengeA, challengeB, answer, turnstileToken, onChange]);

  return (
    <div className="rounded-xl border border-white/10 bg-[#09090d] p-3">
      {/* Honeypot invisível para capturar bots */}
      <input
        type="text"
        name="company_website"
        tabIndex={-1}
        autoComplete="off"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
        aria-hidden="true"
        className="hidden"
      />

      {siteKey ? (
        <div ref={turnstileRef} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCheckedBox((c) => !c)}
            className="flex items-center gap-2.5 text-left"
          >
            <span
              className={`w-6 h-6 rounded-md border flex items-center justify-center transition ${
                checkedBox
                  ? "border-emerald-500 bg-emerald-500 text-black"
                  : "border-white/30 bg-zinc-900"
              }`}
            >
              {checkedBox && <Check className="w-4 h-4 stroke-[3]" />}
            </span>
            <span className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-orange-400" />
              Não sou robô
            </span>
          </button>

          {checkedBox && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">
                Quanto é <strong className="text-white">{challengeA} + {challengeB}</strong>?
              </span>
              <input
                type="number"
                inputMode="numeric"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="?"
                className="w-16 rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1 text-center text-sm font-bold text-white outline-none focus:border-orange-500"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
