import { afterAll, describe, expect, it } from "vitest";

/**
 * Backend Redis local do rate limit. Só roda com um Redis de verdade:
 *   REDIS_URL_TESTE=redis://127.0.0.1:6379 npm test
 * Sem a variável, os testes são pulados (o CI não tem Redis).
 */
const url = process.env.REDIS_URL_TESTE;

describe.skipIf(!url)("limitar (Redis local)", async () => {
  process.env.REDIS_URL = url;
  const { limitar, liberar } = await import("@/lib/ratelimit");

  afterAll(() => {
    delete process.env.REDIS_URL;
  });

  it("permite até o máximo, bloqueia depois e informa a espera", async () => {
    const chave = `teste:${Math.random()}`;
    for (let i = 0; i < 3; i++) {
      expect((await limitar(chave, 3, 60_000)).permitido).toBe(true);
    }
    const bloqueado = await limitar(chave, 3, 60_000);
    expect(bloqueado.permitido).toBe(false);
    expect(bloqueado.liberaEmSegundos).toBeGreaterThan(50);
  });

  it("liberar zera o contador", async () => {
    const chave = `teste:${Math.random()}`;
    for (let i = 0; i < 4; i++) await limitar(chave, 3, 60_000);
    await liberar(chave);
    const r = await limitar(chave, 3, 60_000);
    expect(r.permitido).toBe(true);
    expect(r.restantes).toBe(2);
  });

  it("a janela expira", async () => {
    const chave = `teste:${Math.random()}`;
    for (let i = 0; i < 2; i++) await limitar(chave, 1, 300);
    await new Promise((ok) => setTimeout(ok, 450));
    expect((await limitar(chave, 1, 300)).permitido).toBe(true);
  });
});
