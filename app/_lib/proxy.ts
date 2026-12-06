import { NextResponse, type NextRequest } from "next/server";
import { areaFromPath, decideAccess, getCurrentUser } from "@/modules/identity";
import { deniedDestination } from "./access";

/**
 * Primeira barreira de acesso por área e papel. As páginas (guardArea) e os
 * casos de uso (authorize) repetem a checagem: defesa em profundidade.
 */
export async function protectAreas(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const area = areaFromPath(pathname);
  if (!area) return NextResponse.next();

  const decision = decideAccess(area, await getCurrentUser(request.headers));
  if (decision.allowed) return NextResponse.next();

  const destination = new URL(
    deniedDestination(decision.reason, pathname + search),
    request.url,
  );
  if (decision.reason === "forbidden") {
    return NextResponse.rewrite(destination, { status: 403 });
  }
  return NextResponse.redirect(destination);
}
