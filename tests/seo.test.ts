import { describe, expect, it } from "vitest";
import {
  caminhoIntencao,
  descricaoSeoImovel,
  imovelCabeNoRecorte,
  lerRecorte,
  paginasDeIntencao,
  resumir,
  rotuloDaPagina,
  slugDeTexto,
  tituloSeoImovel,
} from "@/lib/seo";

describe("resumir", () => {
  it("devolve o texto inteiro quando cabe", () => {
    expect(resumir("Casa  ampla\ncom quintal", 50)).toBe("Casa ampla com quintal");
  });

  it("corta em palavra inteira e põe reticências", () => {
    const r = resumir("Casa térrea de 220 m² no Condomínio Ibiti do Paço", 30);
    expect(r.length).toBeLessThanOrEqual(30);
    expect(r).toBe("Casa térrea de 220 m² no…");
  });

  it("não deixa vírgula antes das reticências", () => {
    expect(resumir("Sala, cozinha, quintal, garagem e área gourmet", 24)).toBe(
      "Sala, cozinha, quintal…"
    );
  });
});

describe("tituloSeoImovel", () => {
  it("acrescenta transação e cidade quando o título já tem o bairro", () => {
    expect(
      tituloSeoImovel({
        titulo: "Casa térrea no Condomínio Ibiti do Paço",
        transacao: "VENDA",
        bairro: "Ibiti do Paço",
        cidade: "Sorocaba",
      })
    ).toBe("Casa térrea no Condomínio Ibiti do Paço à venda em Sorocaba");
  });

  it("acrescenta bairro e cidade quando o título não tem nenhum", () => {
    expect(
      tituloSeoImovel({
        titulo: "Barracão de 200 m²",
        transacao: "LOCACAO",
        bairro: "Vila Gabriel",
        cidade: "Sorocaba",
      })
    ).toBe("Barracão de 200 m² para alugar em Vila Gabriel, Sorocaba");
  });

  it("ignora acento e caixa ao procurar o bairro no título", () => {
    expect(
      tituloSeoImovel({
        titulo: "Apartamento no CAMPOLIM em Sorocaba",
        transacao: "VENDA_LOCACAO",
        bairro: "Campolim",
        cidade: "Sorocaba",
      })
    ).toBe("Apartamento no CAMPOLIM em Sorocaba à venda ou para alugar");
  });
});

describe("descricaoSeoImovel", () => {
  it("abre com o que e onde e cabe em 155 caracteres", () => {
    const d = descricaoSeoImovel({
      titulo: "Casa",
      transacao: "VENDA",
      bairro: "Campolim",
      cidade: "Sorocaba",
      tipoRotulo: "Casa",
      descricao: "Linda casa ".repeat(40),
    });
    expect(d.startsWith("Casa à venda em Campolim, Sorocaba.")).toBe(true);
    expect(d.length).toBeLessThanOrEqual(155);
  });
});

describe("páginas por intenção", () => {
  it("lê os caminhos válidos e recusa o resto", () => {
    expect(lerRecorte([])).toEqual({ tipo: "todos" });
    expect(lerRecorte(["casas"])).toEqual({ tipo: "categoria", slug: "casas" });
    expect(lerRecorte(["bairro", "campolim"])).toEqual({ tipo: "bairro", slug: "campolim" });
    expect(lerRecorte(["mansoes"])).toBeNull();
    expect(lerRecorte(["bairro"])).toBeNull();
    expect(lerRecorte(["bairro", "Campolim!"])).toBeNull();
  });

  it("monta o caminho de volta", () => {
    expect(caminhoIntencao("alugar", { tipo: "bairro", slug: "horto" })).toBe("/alugar/bairro/horto");
  });

  it("imóvel de venda e locação aparece em comprar e em alugar", () => {
    const imovel = { transacao: "VENDA_LOCACAO" as const, subtipo: "CASA", bairro: "Ibiti do Paço" };
    expect(imovelCabeNoRecorte(imovel, "comprar", { tipo: "categoria", slug: "casas" })).toBe(true);
    expect(imovelCabeNoRecorte(imovel, "alugar", { tipo: "bairro", slug: "ibiti-do-paco" })).toBe(true);
    expect(imovelCabeNoRecorte(imovel, "alugar", { tipo: "categoria", slug: "apartamentos" })).toBe(false);
  });

  it("conta as páginas que os imóveis preenchem", () => {
    const paginas = paginasDeIntencao([
      { transacao: "VENDA", subtipo: "CASA", bairro: "Campolim" },
      { transacao: "VENDA", subtipo: "SOBRADO", bairro: "Campolim" },
      { transacao: "LOCACAO", subtipo: "GALPAO", bairro: "Vila Gabriel" },
    ]);
    const porCaminho = Object.fromEntries(paginas.map((p) => [p.caminho, p.total]));
    expect(porCaminho["/comprar"]).toBe(2);
    expect(porCaminho["/comprar/casas"]).toBe(2);
    expect(porCaminho["/comprar/bairro/campolim"]).toBe(2);
    expect(porCaminho["/alugar/galpoes"]).toBe(1);
    expect(porCaminho["/alugar/casas"]).toBeUndefined();
  });

  it("rótulo do link usa o nome do bairro com acento", () => {
    const [pagina] = paginasDeIntencao([
      { transacao: "LOCACAO", subtipo: null, bairro: "Ibiti do Paço" },
    ]).filter((p) => p.recorte.tipo === "bairro");
    expect(rotuloDaPagina(pagina)).toBe("Para alugar em Ibiti do Paço");
  });

  it("slug de bairro sem acento", () => {
    expect(slugDeTexto("Ibiti do Paço")).toBe("ibiti-do-paco");
  });
});
