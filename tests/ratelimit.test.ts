import { describe, expect, it } from "vitest";
import { limitar, liberar } from "@/lib/ratelimit";

/**
 * Testa o backend de memória (sem UPSTASH_* no ambiente de teste).
 * O backend Upstash compartilha a mesma API e é exercitado em produção.
 */
describe("limitar (memória)", () => {
  it("permite até o máximo e bloqueia a partir dele", async () => {
    const chave = `teste:${Math.random()}`;
    for (let i = 0; i < 3; i++) {
      const r = await limitar(chave, 3, 60_000);
      expect(r.permitido).toBe(true);
    }
    const bloqueado = await limitar(chave, 3, 60_000);
    expect(bloqueado.permitido).toBe(false);
    expect(bloqueado.liberaEmSegundos).toBeGreaterThan(0);
  });

  it("liberar zera o contador", async () => {
    const chave = `teste:${Math.random()}`;
    for (let i = 0; i < 4; i++) await limitar(chave, 3, 60_000);
    await liberar(chave);
    const denovo = await limitar(chave, 3, 60_000);
    expect(denovo.permitido).toBe(true);
    expect(denovo.restantes).toBe(2);
  });

  it("chaves diferentes não se misturam", async () => {
    const a = `teste:${Math.random()}`;
    const b = `teste:${Math.random()}`;
    for (let i = 0; i < 4; i++) await limitar(a, 3, 60_000);
    const rb = await limitar(b, 3, 60_000);
    expect(rb.permitido).toBe(true);
  });
});

describe("ipDaRequisicao", async () => {
  const { ipDaRequisicao } = await import("@/lib/ratelimit");
  const req = (h: Record<string, string>) =>
    new Request("https://exemplo.invalid/", { headers: h });

  it("prefere x-real-ip (o que o Nginx/Vercel sobrescreve)", () => {
    expect(
      ipDaRequisicao(req({ "x-real-ip": "200.1.1.1", "x-forwarded-for": "6.6.6.6, 200.1.1.1" }))
    ).toBe("200.1.1.1");
  });

  it("sem x-real-ip, usa o primeiro do x-forwarded-for", () => {
    expect(ipDaRequisicao(req({ "x-forwarded-for": "200.2.2.2, 10.0.0.1" }))).toBe("200.2.2.2");
  });

  it("sem cabeçalho nenhum", () => {
    expect(ipDaRequisicao(req({}))).toBe("ip-desconhecido");
  });
});
