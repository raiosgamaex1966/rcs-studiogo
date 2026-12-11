import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

async function verifyAdmin(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return { error: "Supabase não configurado.", status: 500 as const };
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { error: "Não autenticado.", status: 401 as const };
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) {
    return { error: "Sessão inválida.", status: 401 as const };
  }

  const user = userData.user;
  const adminEmail = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || "")
    .trim()
    .toLowerCase();

  const { data: profile } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  const isAdmin =
    Boolean(profile?.is_admin) ||
    (Boolean(adminEmail) && user.email?.toLowerCase() === adminEmail);

  if (!isAdmin) {
    return { error: "Acesso restrito ao administrador.", status: 403 as const };
  }

  return { admin };
}

export async function GET(request: NextRequest) {
  const auth = await verifyAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data: profiles } = await auth.admin
    .from("profiles")
    .select("id, email, full_name, phone, is_admin, created_at")
    .order("created_at", { ascending: false });

  const { data: subs } = await auth.admin
    .from("subscriptions")
    .select("email, phone, status, provider, expires_at, updated_at");

  const subByEmail = new Map<string, (typeof subs extends (infer T)[] | null ? T : never)>();
  (subs || []).forEach((s) => subByEmail.set(s.email.toLowerCase(), s));

  const leads = (profiles || []).map((p) => {
    const s = subByEmail.get(p.email.toLowerCase());
    return {
      id: p.id,
      fullName: p.full_name || "Sem nome",
      email: p.email,
      phone: p.phone || s?.phone || "",
      isAdmin: p.is_admin,
      status: s?.status || "sem_plano",
      provider: s?.provider || "-",
      expiresAt: s?.expires_at || null,
      createdAt: p.created_at,
    };
  });

  return NextResponse.json({ leads });
}

export async function PATCH(request: NextRequest) {
  const auth = await verifyAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json()) as {
    email?: string;
    status?: "active" | "canceled";
  };
  const email = (body.email || "").trim().toLowerCase();
  if (!email || !body.status) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const { error } = await auth.admin.from("subscriptions").upsert(
    {
      email,
      status: body.status,
      provider: "admin",
      expires_at: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "email" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
