import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getTripAccessFor } from "@/lib/access";
import { str } from "@/lib/form";
import { buildTransportExportPdf } from "@/services/transport-export";

function slugify(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "transporte"
  );
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Não autenticado", { status: 401 });

  const formData = await req.formData();
  const tripId = str(formData, "tripId");
  const bookingId = str(formData, "bookingId");
  if (!tripId || !bookingId) return new NextResponse("Transporte não informado.", { status: 400 });

  const access = await getTripAccessFor(user.id, tripId);
  if (!access) return new NextResponse("Não encontrado", { status: 404 });
  const { trip } = access;

  let bytes: Uint8Array;
  try {
    bytes = await buildTransportExportPdf(trip, bookingId);
  } catch {
    return new NextResponse("Não encontrado", { status: 404 });
  }
  const filename = `transporte-${slugify(trip.title)}.pdf`;

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
