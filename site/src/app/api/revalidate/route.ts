import { revalidatePath, revalidateTag } from "next/cache";
import { authorizeRevalidateRequest } from "@/lib/revalidate-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = authorizeRevalidateRequest(request);
  if (!auth.ok) {
    return Response.json(
      { ok: false, error: auth.error },
      { status: auth.status, headers: { "cache-control": "no-store" } },
    );
  }

  revalidateTag("website-cms", "max");
  revalidatePath("/", "layout");

  return Response.json(
    { ok: true, revalidatedAt: new Date().toISOString() },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}
