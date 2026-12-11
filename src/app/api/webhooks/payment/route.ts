import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: NextRequest) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  const headerSecret =
    request.headers.get("x-webhook-secret") ||
    request.nextUrl.searchParams.get("token");

  if (secret && headerSecret !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { error: "Supabase service credentials not configured" },
      { status: 500 }
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Normalização simples compatível com Kiwify / Hotmart / Stripe / webhooks customizados
  const rawEmail =
    (payload.email as string) ||
    ((payload.Customer as Record<string, unknown>)?.email as string) ||
    ((payload.data as Record<string, unknown>)?.email as string) ||
    "";

  const email = rawEmail.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "Missing customer email" }, { status: 400 });
  }

  const eventType = String(
    payload.event || payload.order_status || payload.status || "paid"
  ).toLowerCase();

  const isActive =
    eventType.includes("paid") ||
    eventType.includes("approved") ||
    eventType.includes("active") ||
    eventType.includes("completed");

  const status = isActive ? "active" : "canceled";
  const provider = String(payload.provider || "webhook");
  const externalId = String(payload.order_id || payload.id || "");

  const admin = createClient(supabaseUrl, serviceKey);

  const { error } = await admin.from("subscriptions").upsert(
    {
      email,
      status,
      provider,
      external_id: externalId || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "email" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, email, status });
}
