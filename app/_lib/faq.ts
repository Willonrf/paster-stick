/** Perguntas frequentes da página /ajuda (texto puro: vai também para o JSON-LD). */
export function faqItems(
  leadTime: string,
  /** "em até 3 vezes" ou "à vista", da regra do /adm/pagamentos. */
  installments: string,
): { question: string; answer: string }[] {
  return [
    {
      question: "Quanto tempo leva para o adesivo chegar?",
      answer: `${leadTime} depois da confirmação do pagamento, mais o prazo dos Correios (PAC ou SEDEX), que aparece no carrinho assim que você informa o CEP.`,
    },
    {
      question: "Quais formas de pagamento vocês aceitam?",
      answer: `Pix, aprovado na hora, e cartão de crédito ${installments} ou débito. O pagamento é processado pelo Mercado Pago: os dados do cartão não passam pelo nosso site.`,
    },
    {
      question: "O tamanho do adesivo é de qual lado?",
      answer:
        "O tamanho (5, 8 ou 12 cm) é sempre o lado maior. Um retangular de 8 cm mede 6 × 8 cm, e um redondo de 8 cm tem 8 cm de diâmetro. A medida exata aparece em cada opção do produto.",
    },
    {
      question:
        "Qual a diferença entre vinil fosco, vinil brilho e holográfico?",
      answer:
        "O fosco não reflete a luz e deixa as cores sóbrias; o brilho tem cores vivas, como uma foto; o holográfico muda de cor conforme a luz bate. Os três são de vinil e resistem a respingos de água.",
    },
    {
      question: "Posso desistir da compra?",
      answer:
        "Sim. Até o pedido entrar em impressão o cancelamento é livre, na página do pedido. Depois da entrega você tem 7 dias para desistir, como garante o Código de Defesa do Consumidor.",
    },
    {
      question: "Quem cria as artes?",
      answer:
        "Artistas independentes, gente de verdade. Cada arte passa por curadoria, e parte de cada venda vai para quem desenhou.",
    },
    {
      question: "Sou artista. Como vendo meus adesivos aqui?",
      answer:
        "Crie sua conta e fale com a equipe pelo e-mail do rodapé. Depois do cadastro de artista, você envia as artes para a curadoria e acompanha as vendas e os repasses pela sua área.",
    },
  ];
}
