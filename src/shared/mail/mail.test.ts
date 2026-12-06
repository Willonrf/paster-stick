import { afterEach, describe, expect, it, vi } from "vitest";
import {
  consoleMailer,
  createMemoryMailer,
  createResendMailer,
  mailerFromEnv,
} from ".";

const message = {
  to: "fa@exemplo.com",
  subject: "Oi",
  html: "<p>Oi</p>",
  text: "Oi",
};

afterEach(() => vi.restoreAllMocks());

describe("mailerFromEnv", () => {
  it("usa o console em desenvolvimento", () => {
    expect(mailerFromEnv({ NODE_ENV: "development" })).toBe(consoleMailer);
  });

  it("exige a chave do Resend em produção", () => {
    expect(() => mailerFromEnv({ NODE_ENV: "production" })).toThrow(
      "RESEND_API_KEY",
    );
  });

  it("MAIL_TRANSPORT=console força o console mesmo em produção", () => {
    expect(
      mailerFromEnv({ NODE_ENV: "production", MAIL_TRANSPORT: "console" }),
    ).toBe(consoleMailer);
  });

  it("usa o Resend quando há chave", () => {
    const mailer = mailerFromEnv({
      NODE_ENV: "production",
      RESEND_API_KEY: "re_x",
    });
    expect(mailer).not.toBe(consoleMailer);
  });
});

describe("createResendMailer", () => {
  it("envia pela API com remetente e autenticação", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 200 }));
    await createResendMailer({
      apiKey: "re_x",
      from: "PS <a@b.c>",
      fetch,
    }).send(message);
    expect(fetch).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer re_x" }),
        body: JSON.stringify({ from: "PS <a@b.c>", ...message }),
      }),
    );
  });

  it("falha quando a API recusa", async () => {
    const fetch = vi.fn(async () => new Response("inválido", { status: 422 }));
    await expect(
      createResendMailer({ apiKey: "re_x", from: "a@b.c", fetch }).send(
        message,
      ),
    ).rejects.toThrow("Resend respondeu 422: inválido");
  });
});

describe("adapters locais", () => {
  it("memória guarda e console imprime", async () => {
    const memory = createMemoryMailer();
    await memory.send(message);
    expect(memory.sent).toEqual([message]);

    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await consoleMailer.send(message);
    expect(info).toHaveBeenCalledWith(expect.stringContaining("Assunto: Oi"));
  });
});
