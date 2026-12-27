import { NextResponse } from "next/server";
import { PROVIDERS } from "@/lib/providers";

export const dynamic = "force-dynamic";

export async function GET() {
  const statuses = PROVIDERS.map((p) => ({
    id: p.id,
    envVar: p.envVar,
    configured:
      p.id === "custom"
        ? Boolean(process.env.CUSTOM_AI_BASE_URL?.trim())
        : Boolean(process.env[p.envVar]?.trim()),
  }));

  return NextResponse.json({ providers: statuses });
}
