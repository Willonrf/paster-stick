import { NextResponse, type NextRequest } from "next/server";
import { areaFromPath, decideAccess, getCurrentUser } from "@/modules/identity";
import {
  contentSecurityPolicy,
  usesNonce,
} from "@/shared/http/security-headers";
import { deniedDestination } from "./access";

/**
 * Primeira barreira de acesso por área e papel. As páginas (guardArea) e os
 * casos de uso (authorize) repetem a checagem: defesa em profundidade.
 * Nas páginas sensíveis, gera também o nonce da CSP.
 */
export async function protectAreas(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const csp = usesNonce(pathname)
    ? contentSecurityPolicy({
        dev: process.env.NODE_ENV !== "production",
        nonce: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString(
          "base64",
        ),
      })
    : null;
  const withCsp = (response: NextResponse) => {
    if (csp) response.headers.set("Content-Security-Policy", csp);
    return response;
  };
  // O Next.js lê o nonce do cabeçalho da requisição e o põe nos scripts dele
  const forwarded = () => {
    if (!csp) return undefined;
    const headers = new Headers(request.headers);
    headers.set("Content-Security-Policy", csp);
    return { headers };
  };
  const next = () => withCsp(NextResponse.next({ request: forwarded() }));

  const area = areaFromPath(pathname);
  if (!area) return next();

  const decision = decideAccess(area, await getCurrentUser(request.headers));
  if (decision.allowed) return next();

  const destination = new URL(
    deniedDestination(decision.reason, pathname + search),
    request.url,
  );
  if (decision.reason === "forbidden") {
    // /acesso-negado é estática (sem nonce): fica com a CSP comum
    return NextResponse.rewrite(destination, { status: 403 });
  }
  return NextResponse.redirect(destination);
}
