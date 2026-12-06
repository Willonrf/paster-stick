import { describe, expect, it } from "vitest";
import { magicLinkEmail, welcomeEmail } from "./templates";

describe("welcomeEmail", () => {
  it("cumprimenta pelo primeiro nome", () => {
    const email = welcomeEmail({ name: "  Ana Clara Souza " });
    expect(email.subject).toBe("Boas-vindas à Paster Stick");
    expect(email.text).toMatch(/^Boas-vindas, Ana!/);
    expect(email.html).toContain("Boas-vindas, Ana!");
  });

  it("escapa HTML vindo do usuário", () => {
    const email = welcomeEmail({ name: "<script>x</script>" });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;x&lt;/script&gt;");
  });

  it("tem saudação mesmo sem nome", () => {
    expect(welcomeEmail({ name: " " }).text).toMatch(/^Boas-vindas, olá!/);
  });
});

describe("magicLinkEmail", () => {
  it("leva o link no botão e no texto", () => {
    const url =
      "https://pasterstick.com.br/api/auth/magic-link/verify?token=a&b=1";
    const email = magicLinkEmail({ url });
    expect(email.text).toContain(url);
    expect(email.html).toContain(
      'href="https://pasterstick.com.br/api/auth/magic-link/verify?token=a&amp;b=1"',
    );
    expect(email.html).toContain("Entrar na Paster Stick");
  });
});
