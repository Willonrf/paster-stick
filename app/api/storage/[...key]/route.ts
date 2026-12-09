import { handleLocalStorageRequest } from "@/shared/storage";

// Armazenamento local (desenvolvimento e E2E) no lugar do R2; em produção, 404
async function handler(
  request: Request,
  { params }: RouteContext<"/api/storage/[...key]">,
) {
  const { key } = await params;
  return handleLocalStorageRequest(request, key.join("/"));
}

export { handler as GET, handler as PUT };
