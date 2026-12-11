import { describe, expect, it } from "vitest";
import { custoMensal, parcelaPrice } from "@/lib/financiamento";

describe("parcelaPrice", () => {
  it("bate com a fórmula da tabela Price", () => {
    // 500 mil, 12% a.a. efetivos, 360 meses
    const i = Math.pow(1.12, 1 / 12) - 1;
    const esperado = (500_000 * i) / (1 - Math.pow(1 + i, -360));
    expect(parcelaPrice(500_000, 12, 360)).toBeCloseTo(esperado, 6);
  });

  it("sem juros, divide igual", () => {
    expect(parcelaPrice(120_000, 0, 120)).toBe(1000);
  });

  it("recusa entradas sem sentido", () => {
    expect(parcelaPrice(0, 12, 360)).toBeNull();
    expect(parcelaPrice(100_000, 12, 0)).toBeNull();
    expect(parcelaPrice(100_000, -1, 360)).toBeNull();
  });
});

describe("custoMensal", () => {
  it("soma aluguel, condomínio e IPTU mensal", () => {
    expect(custoMensal({ aluguel: 3000, condominio: 600, iptuAnual: 1200 })).toBe(3700);
  });

  it("sem condomínio nem IPTU, não repete o aluguel", () => {
    expect(custoMensal({ aluguel: 3000 })).toBeNull();
  });

  it("venda: só os custos fixos", () => {
    expect(custoMensal({ condominio: 800 })).toBe(800);
  });
});
