import { describe, expect, it } from "vitest";
import { presignUrl } from "./sigv4";

describe("assinatura SigV4 por query string", () => {
  // Exemplo oficial: "Authenticating Requests: Using Query Parameters (AWS
  // Signature Version 4)", Amazon S3 API Reference
  it("reproduz o exemplo da documentação da AWS", () => {
    const url = presignUrl({
      method: "GET",
      host: "examplebucket.s3.amazonaws.com",
      path: "/test.txt",
      region: "us-east-1",
      accessKeyId: "AKIAIOSFODNN7EXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      expiresInSeconds: 86400,
      now: new Date("2013-05-24T00:00:00Z"),
    });
    expect(url).toBe(
      "https://examplebucket.s3.amazonaws.com/test.txt" +
        "?X-Amz-Algorithm=AWS4-HMAC-SHA256" +
        "&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request" +
        "&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host" +
        "&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
    );
  });

  it("assina os cabeçalhos pedidos e codifica o caminho", () => {
    const url = new URL(
      presignUrl({
        method: "PUT",
        host: "conta.r2.cloudflarestorage.com",
        path: "/bucket/artes/a b(1).png",
        region: "auto",
        accessKeyId: "id",
        secretAccessKey: "segredo",
        expiresInSeconds: 300,
        now: new Date("2026-12-08T12:00:00Z"),
        signedHeaders: { "Content-Type": "image/png", "Content-Length": "10" },
      }),
    );
    expect(url.pathname).toBe("/bucket/artes/a%20b%281%29.png");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe(
      "content-length;content-type;host",
    );
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });
});
