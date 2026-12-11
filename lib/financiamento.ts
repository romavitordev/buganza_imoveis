/**
 * Contas da página do imóvel: custo mensal e simulação de financiamento.
 * Puras, sem React, testadas em tests/financiamento.test.ts.
 */

/**
 * Parcela fixa pela tabela Price (a que a maioria dos simuladores de
 * banco mostra primeiro). Sem seguros, taxa de administração ou
 * correção: é uma ordem de grandeza, e a tela diz isso.
 *
 * @param valorFinanciado em reais
 * @param jurosAnualPct taxa efetiva ao ano, em % (12 = 12% a.a.)
 * @param meses prazo
 */
export function parcelaPrice(
  valorFinanciado: number,
  jurosAnualPct: number,
  meses: number
): number | null {
  if (!(valorFinanciado > 0) || !(meses > 0) || !(jurosAnualPct >= 0)) return null;
  // Taxa efetiva anual → mensal equivalente: (1 + a)^(1/12) − 1
  const i = Math.pow(1 + jurosAnualPct / 100, 1 / 12) - 1;
  if (i === 0) return valorFinanciado / meses;
  return (valorFinanciado * i) / (1 - Math.pow(1 + i, -meses));
}

/**
 * Custo mensal fixo: aluguel (se houver) + condomínio + IPTU/12.
 * Devolve null quando não há ao menos UM custo além do aluguel — somar
 * só o aluguel repetiria o preço que já está na tela.
 */
export function custoMensal(opcoes: {
  aluguel?: number | null;
  condominio?: number | null;
  iptuAnual?: number | null;
}): number | null {
  const condominio = opcoes.condominio && opcoes.condominio > 0 ? opcoes.condominio : 0;
  const iptu = opcoes.iptuAnual && opcoes.iptuAnual > 0 ? opcoes.iptuAnual / 12 : 0;
  if (condominio === 0 && iptu === 0) return null;
  const aluguel = opcoes.aluguel && opcoes.aluguel > 0 ? opcoes.aluguel : 0;
  return aluguel + condominio + iptu;
}
