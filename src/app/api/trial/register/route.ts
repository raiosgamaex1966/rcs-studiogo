import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { validateBrazilianWhatsApp } from "@/lib/phoneValidation";

export async function POST(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { error: "Supabase não configurado no servidor." },
      { status: 500 }
    );
  }

  let body: {
    fullName?: string;
    email?: string;
    phone?: string;
    password?: string;
    honeypot?: string;
    challengeA?: number;
    challengeB?: number;
    answer?: string;
    turnstileToken?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  // 1. Bloqueio de bot via Honeypot
  if (body.honeypot && body.honeypot.trim().length > 0) {
    return NextResponse.json({ error: "Acesso bloqueado." }, { status: 403 });
  }

  // 2. Verificação "Não sou robô" (Turnstile se configurado, ou desafio numérico)
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
  if (turnstileSecret) {
    if (!body.turnstileToken) {
      return NextResponse.json(
        { error: "Complete a verificação 'Não sou robô'." },
        { status: 400 }
      );
    }
    const verifyRes = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          secret: turnstileSecret,
          response: body.turnstileToken,
        }),
      }
    );
    const verifyData = (await verifyRes.json()) as { success?: boolean };
    if (!verifyData.success) {
      return NextResponse.json(
        { error: "Falha na verificação 'Não sou robô'. Tente novamente." },
        { status: 400 }
      );
    }
  } else {
    const a = Number(body.challengeA);
    const b = Number(body.challengeB);
    const ans = Number(String(body.answer || "").trim());
    if (!Number.isFinite(a) || !Number.isFinite(b) || ans !== a + b) {
      return NextResponse.json(
        { error: "Responda corretamente à verificação 'Não sou robô'." },
        { status: 400 }
      );
    }
  }

  const fullName = (body.fullName || "").trim();
  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";

  if (fullName.length < 3) {
    return NextResponse.json(
      { error: "Informe seu nome completo." },
      { status: 400 }
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { error: "Informe um e-mail válido." },
      { status: 400 }
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Crie uma senha com pelo menos 6 caracteres." },
      { status: 400 }
    );
  }

  // 3. Validação rigorosa de WhatsApp brasileiro
  const phoneCheck = validateBrazilianWhatsApp(body.phone || "");
  if (!phoneCheck.valid) {
    return NextResponse.json(
      { error: phoneCheck.error || "WhatsApp inválido." },
      { status: 400 }
    );
  }

  const admin = createClient(supabaseUrl, serviceKey);

  // 4. Impede múltiplos testes grátis com o mesmo e-mail ou mesmo telefone
  const { data: existingSub } = await admin
    .from("subscriptions")
    .select("id, status")
    .or(`email.eq.${email},phone.eq.${phoneCheck.normalized}`)
    .maybeSingle();

  if (existingSub) {
    return NextResponse.json(
      {
        error:
          "Este e-mail ou WhatsApp já utilizou o teste gratuito. Faça login ou fale conosco no WhatsApp.",
      },
      { status: 409 }
    );
  }

  // 5. Cria usuário no Auth (com e-mail confirmado para acesso imediato ao teste de 1h)
  const { data: created, error: createErr } =
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        phone: phoneCheck.normalized,
      },
    });

  if (createErr || !created.user) {
    return NextResponse.json(
      {
        error:
          createErr?.message ||
          "Não foi possível criar sua conta de teste. Tente outro e-mail.",
      },
      { status: 400 }
    );
  }

  const userId = created.user.id;
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hora

  await admin.from("profiles").upsert({
    id: userId,
    email,
    full_name: fullName,
    phone: phoneCheck.normalized,
  });

  const { error: subErr } = await admin.from("subscriptions").insert({
    user_id: userId,
    email,
    phone: phoneCheck.normalized,
    status: "trialing",
    provider: "trial_1h",
    expires_at: expiresAt,
    updated_at: new Date().toISOString(),
  });

  if (subErr) {
    return NextResponse.json(
      { error: "Erro ao liberar teste de 1 hora." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    expiresAt,
    phone: phoneCheck.formatted,
  });
}
