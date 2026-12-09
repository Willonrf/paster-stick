/**
 * Termo de parceria do artista. Mudou o texto? Nova versão: quem aceitou a
 * anterior precisa aceitar de novo antes de seguir (versão registrada no
 * perfil e na auditoria).
 */
export const PARTNERSHIP_TERMS_VERSION = "2026-12";

export const PARTNERSHIP_TERMS: readonly { title: string; body: string }[] = [
  {
    title: "1. O que é esta parceria",
    body: "A Paster Stick imprime e vende, na própria loja, adesivos com as artes que você envia e que forem aprovadas pela curadoria. Você continua dono(a) dos direitos autorais.",
  },
  {
    title: "2. Licença não exclusiva",
    body: "Para cada arte enviada, você concede à Paster Stick uma licença não exclusiva para reproduzir a arte em adesivos e divulgá-la na loja. Você pode vender a mesma arte em outros lugares. A licença de cada arte é aceita no envio, com a versão registrada.",
  },
  {
    title: "3. Arte feita por gente",
    body: "Você declara que as artes enviadas são de sua autoria e criadas por você, sem geração por inteligência artificial, e que não violam direitos de terceiros (plágio, marcas, personagens). A curadoria pode recusar ou despublicar artes que não cumpram isso.",
  },
  {
    title: "4. Comissão",
    body: "Você recebe uma comissão sobre o valor líquido de cada adesivo vendido com a sua arte (depois dos descontos, sem o frete). O padrão é 20%, mostrado na sua área. O percentual vale a partir da venda: mudanças só alcançam vendas futuras e são avisadas antes.",
  },
  {
    title: "5. Repasse",
    body: "A comissão fica disponível depois do prazo de arrependimento e entrega do pedido. O repasse é mensal, por Pix na chave cadastrada, quando o saldo disponível chegar a R$ 50. Pedidos cancelados ou reembolsados estornam a comissão correspondente.",
  },
  {
    title: "6. Seus dados",
    body: "CPF ou CNPJ e chave Pix são usados só para o repasse e as obrigações fiscais, guardados cifrados e visíveis apenas para a equipe responsável pelos pagamentos, conforme a LGPD.",
  },
  {
    title: "7. Saída",
    body: "Qualquer das partes pode encerrar a parceria a qualquer momento. Os produtos com as suas artes são despublicados em até 30 dias; pedidos já feitos são produzidos e a comissão deles é paga normalmente.",
  },
];
