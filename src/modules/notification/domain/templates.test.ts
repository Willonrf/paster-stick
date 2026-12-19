import { describe, expect, it } from "vitest";
import {
  confirmEmailChangeEmail,
  emailChangedEmail,
  magicLinkEmail,
  maskEmail,
  passwordChangedEmail,
  payoutDetailsChangedEmail,
  ticketAnsweredEmail,
  ticketOpenedEmail,
  twoFactorDisabledEmail,
  resetPasswordEmail,
  verifyEmailEmail,
  orderShippedEmail,
  orderStatusEmail,
  paymentRejectedEmail,
  welcomeEmail,
  artworkStatusEmail,
  artworkSubmittedEmail,
} from "./templates";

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

describe("e-mails de verificação e de nova senha", () => {
  it.each([
    [verifyEmailEmail, "Confirmar e-mail", "24 horas"],
    [confirmEmailChangeEmail, "Confirmar o novo e-mail", "24 horas"],
    [resetPasswordEmail, "Criar uma senha nova", "30 minutos"],
  ])("%o leva o link escapado e o prazo", (template, label, validity) => {
    const url = "https://pasterstick.com.br/redefinir-senha?token=a&b=1";
    const email = template({ url });
    expect(email.text).toContain(url);
    expect(email.text).toContain(validity);
    expect(email.html).toContain(
      'href="https://pasterstick.com.br/redefinir-senha?token=a&amp;b=1"',
    );
    expect(email.html).toContain(label);
  });
});

describe("orderStatusEmail", () => {
  const input = {
    name: "Ana Clara",
    number: 1001,
    status: "PAGO",
    reason: null,
    orderUrl: "https://loja.exemplo/conta/pedidos/abc",
  };

  it("avisa o status com link para o pedido", () => {
    const email = orderStatusEmail(input)!;
    expect(email.subject).toBe("Pedido #1001: pagamento confirmado");
    expect(email.text).toContain("Oi, Ana!");
    expect(email.text).toContain(input.orderUrl);
    expect(email.html).toContain(`href="${input.orderUrl}"`);
    expect(email.html.endsWith("</div></div>")).toBe(true);
  });

  it("mostra o motivo quando há", () => {
    const email = orderStatusEmail({
      ...input,
      status: "EXPIRADO",
      reason: "Pagamento não confirmado no prazo.",
    })!;
    expect(email.subject).toBe("Pedido #1001: pedido expirado");
    expect(email.text).toContain("Motivo: Pagamento não confirmado no prazo.");
  });

  it("tem texto para cada status depois da criação", () => {
    for (const status of [
      "AGUARDANDO_PAGAMENTO",
      "FATURADO",
      "EM_PRODUCAO",
      "PRONTO_PARA_ENVIO",
      "ENTREGUE",
      "CANCELADO",
      "REEMBOLSADO",
    ]) {
      expect(orderStatusEmail({ ...input, status })).not.toBeNull();
    }
    expect(orderStatusEmail({ ...input, status: "CRIADO" })).toBeNull();
    // ENVIADO sai do pedido.enviado, com o rastreio
    expect(orderStatusEmail({ ...input, status: "ENVIADO" })).toBeNull();
  });
});

describe("orderShippedEmail", () => {
  it("leva o código e o link de rastreio", () => {
    const email = orderShippedEmail({
      name: "Ana Souza",
      number: 1001,
      service: "PAC",
      trackingCode: "AB123456789BR",
      trackingUrl: "https://rastreio.test/AB123456789BR",
      orderUrl: "https://loja.test/pedido",
    });
    expect(email.subject).toBe("Pedido #1001: pedido enviado");
    expect(email.text).toContain("Código de rastreio: AB123456789BR");
    expect(email.html).toContain('href="https://rastreio.test/AB123456789BR"');
  });
});

describe("paymentRejectedEmail", () => {
  it("explica a recusa e convida a tentar de novo", () => {
    const email = paymentRejectedEmail({
      name: "",
      number: 1002,
      message: "Cartão sem limite suficiente.",
      orderUrl: "https://loja.exemplo/p",
    });
    expect(email.subject).toBe("Pedido #1002: pagamento não aprovado");
    expect(email.text).toContain("Oi, olá!");
    expect(email.text).toContain("Cartão sem limite suficiente.");
    expect(email.html).toContain("Tentar de novo");
  });
});

describe("e-mails da curadoria", () => {
  const base = {
    name: "Lia Souza",
    title: "Cacto zen",
    artworkUrl: "https://paster.test/creatorzone/artes/1",
  };

  it("o artista recebe cada status, com o comentário da curadoria", () => {
    const sent = artworkStatusEmail({
      ...base,
      from: "RASCUNHO",
      to: "ENVIADA",
      comment: null,
    })!;
    expect(sent.subject).toBe("Sua arte “Cacto zen”: recebemos sua arte");
    expect(sent.text).toContain("Oi, Lia!");
    expect(sent.html).toContain(base.artworkUrl);

    const asked = artworkStatusEmail({
      ...base,
      from: "EM_REVISAO",
      to: "AJUSTES_SOLICITADOS",
      comment: "Aumente a sangria <b>",
    })!;
    expect(asked.text).toContain("Comentário da curadoria: Aumente a sangria");
    expect(asked.html).toContain("&lt;b&gt;");

    expect(
      artworkStatusEmail({
        ...base,
        from: "AJUSTES_SOLICITADOS",
        to: "EM_REVISAO",
        comment: null,
      })!.subject,
    ).toContain("recebemos a nova versão");
    expect(
      artworkStatusEmail({
        ...base,
        from: null,
        to: "RASCUNHO",
        comment: null,
      }),
    ).toBeNull();
  });

  it("a equipe é avisada do envio e do reenvio", () => {
    const first = artworkSubmittedEmail({
      artistName: "Lia",
      title: "Cacto zen",
      submission: 1,
      reviewUrl: "https://paster.test/adm/curadoria",
    });
    expect(first.subject).toBe("Nova arte na curadoria: “Cacto zen”");
    expect(first.html).toContain("/adm/curadoria");
    expect(
      artworkSubmittedEmail({
        artistName: "Lia",
        title: "Cacto zen",
        submission: 2,
        reviewUrl: "x",
      }).text,
    ).toContain("Lia mandou a versão 2");
  });
});

describe("avisos de mudança na conta (AS3)", () => {
  const siteUrl = "https://pasterstick.com.br";

  it("mascara o e-mail novo", () => {
    expect(maskEmail("joana@exemplo.com")).toBe("j***@exemplo.com");
    expect(maskEmail("sem-arroba")).toBe("***");
  });

  it.each([
    [
      passwordChangedEmail({ name: "Ana Clara", siteUrl }),
      "A senha da sua conta na Paster Stick foi trocada",
      `${siteUrl}/esqueci-a-senha`,
    ],
    [
      emailChangedEmail({ name: "Ana", newEmail: "nova@exemplo.com", siteUrl }),
      "O e-mail da sua conta na Paster Stick foi trocado",
      "n***@exemplo.com",
    ],
    [
      twoFactorDisabledEmail({ name: "Ana", siteUrl }),
      "A verificação em duas etapas foi desligada na sua conta",
      `${siteUrl}/conta/seguranca`,
    ],
    [
      payoutDetailsChangedEmail({
        name: "Ana",
        pixKey: "***.456.789-**",
        siteUrl,
      }),
      "Os seus dados de repasse na Paster Stick foram alterados",
      "***.456.789-**",
    ],
  ])(
    "%#: assunto, o que mudou e o que fazer se não foi você",
    (email, subject, detail) => {
      expect(email.subject).toBe(subject);
      expect(email.text).toContain("Olá, Ana.");
      expect(email.text).toContain(detail);
      expect(email.text).toContain("Se não foi você:");
      expect(email.html).not.toContain("nova@exemplo.com");
    },
  );
});

describe("e-mails do atendimento (L1)", () => {
  it("protocolo recebido: com conta, o link do chamado; sem conta, o aviso", () => {
    const withAccount = ticketOpenedEmail({
      protocol: "#A1001",
      subject: "Troca ou defeito",
      ticketUrl: "https://loja.exemplo/conta/atendimento/A1001",
    });
    expect(withAccount.subject).toBe("Chamado #A1001 recebido | Paster Stick");
    expect(withAccount.text).toContain("Assunto: Troca ou defeito.");
    expect(withAccount.text).toContain("/conta/atendimento/A1001");
    const visitor = ticketOpenedEmail({
      protocol: "#A1002",
      subject: "Dúvida",
      ticketUrl: null,
    });
    expect(visitor.text).toContain("Se você não abriu este chamado");
  });

  it("resposta: parágrafos da equipe escapados e como continuar", () => {
    const email = ticketAnsweredEmail({
      name: "Lia Adesivos",
      protocol: "#A1001",
      message: "Vamos reimprimir.\n\n<b>Obrigado</b>!",
      ticketUrl: "https://loja.exemplo/conta/atendimento/A1001",
    });
    expect(email.subject).toBe("Resposta ao chamado #A1001 | Paster Stick");
    expect(email.text).toContain("Olá, Lia.");
    expect(email.html).toContain("&lt;b&gt;Obrigado&lt;/b&gt;");
    expect(email.text).toContain("responda em https://loja.exemplo");
  });
});
