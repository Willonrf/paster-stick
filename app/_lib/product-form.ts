/** Nome do campo de uma célula da grade de variantes (tamanho × material). */
export const variantField = (
  kind: "preco" | "ativa",
  size: string,
  material: string,
) => `${kind}_${size}_${material}`;
