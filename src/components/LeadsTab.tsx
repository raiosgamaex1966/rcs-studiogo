"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabaseClient";

interface LeadRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  isAdmin: boolean;
  status: string;
  provider: string;
  expiresAt: string | null;
  createdAt: string;
}

function formatPhoneDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const local = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  return raw || "Não informado";
}

function statusBadge(lead: LeadRow) {
  if (lead.status === "active") {
    return {
      text: "PRO Ativo",
      cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    };
  }
  if (lead.status === "trialing") {
    const expired = lead.expiresAt && new Date(lead.expiresAt) <= new Date();
    if (expired) {
      return {
        text: "Teste 1h Expirado",
        cls: "bg-amber-500/15 text-amber-300 border-amber-500/30",
      };
    }
    const mins = lead.expiresAt
      ? Math.max(1, Math.round((new Date(lead.expiresAt).getTime() - Date.now()) / 60000))
      : 60;
    return {
      text: `Teste 1h (${mins} min)`,
      cls: "bg-orange-500/15 text-orange-300 border-orange-500/30",
    };
  }
  if (lead.status === "canceled") {
    return {
      text: "Bloqueado",
      cls: "bg-red-500/15 text-red-400 border-red-500/30",
    };
  }
  return {
    text: "Sem plano",
    cls: "bg-zinc-700/30 text-zinc-400 border-white/10",
  };
}

export function LeadsTab() {
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [updatingEmail, setUpdatingEmail] = useState<string | null>(null);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const session = await supabase?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (!token) {
        setError("Faça login como administrador para visualizar os leads.");
        setLoading(false);
        return;
      }

      const res = await fetch("/api/admin/leads", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { leads?: LeadRow[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Erro ao carregar leads.");
      setLeads(data.leads || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao buscar leads.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const handleToggleStatus = async (
    email: string,
    newStatus: "active" | "canceled"
  ) => {
    setUpdatingEmail(email);
    try {
      const supabase = getSupabaseClient();
      const session = await supabase?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (!token) return;

      const res = await fetch("/api/admin/leads", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email, status: newStatus }),
      });
      if (res.ok) {
        await fetchLeads();
      }
    } finally {
      setUpdatingEmail(null);
    }
  };

  const filtered = leads.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.fullName.toLowerCase().includes(q) ||
      l.email.toLowerCase().includes(q) ||
      l.phone.includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-white/10 bg-zinc-900/60 backdrop-blur p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black flex items-center gap-2">
            <Users className="w-5 h-5 text-orange-400" />
            Leads e Clientes ({leads.length})
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Contatos captados no teste grátis de 1 hora e assinantes ativos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nome, e-mail ou tel..."
            className="rounded-xl border border-white/10 bg-[#09090d] px-3 py-2 text-xs outline-none focus:border-orange-500"
          />
          <button
            type="button"
            onClick={fetchLeads}
            aria-label="Atualizar lista"
            className="w-9 h-9 rounded-xl border border-white/10 bg-[#09090d] flex items-center justify-center hover:border-orange-500"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          {error}
        </div>
      )}

      {!loading && !error && filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 text-center text-sm text-zinc-400">
          Nenhum cadastro encontrado ainda.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((lead) => {
            const badge = statusBadge(lead);
            const digits = lead.phone.replace(/\D/g, "");
            const waNumber = digits.startsWith("55")
              ? digits
              : digits.length >= 10
                ? `55${digits}`
                : "";
            const waHref = waNumber
              ? `https://wa.me/${waNumber}?text=${encodeURIComponent(
                  `Olá ${lead.fullName}, vi seu cadastro no RCS StudioGo! Como foi seu teste?`
                )}`
              : null;

            return (
              <div
                key={lead.id}
                className="rounded-2xl border border-white/10 bg-zinc-900/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-sm text-white">
                      {lead.fullName}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}
                    >
                      {badge.text}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300 truncate">{lead.email}</p>
                  <p className="text-xs text-zinc-400">
                    WhatsApp: <strong className="text-zinc-200">{formatPhoneDisplay(lead.phone)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black px-3.5 py-2 text-xs font-black transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  )}

                  {!lead.isAdmin &&
                    (lead.status === "active" ? (
                      <button
                        type="button"
                        disabled={updatingEmail === lead.email}
                        onClick={() => handleToggleStatus(lead.email, "canceled")}
                        className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300 disabled:opacity-50"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Bloquear
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingEmail === lead.email}
                        onClick={() => handleToggleStatus(lead.email, "active")}
                        className="inline-flex items-center gap-1 rounded-full border border-orange-500/40 bg-orange-500/15 px-3.5 py-2 text-xs font-bold text-orange-300 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Liberar PRO
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
