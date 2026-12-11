import { describe, expect, it } from "vitest";
import { lerConsentimento, lerCookie } from "@/lib/consentimento";
import { atribuicaoDaUrl, descreverAtribuicao } from "@/lib/atribuicao";

describe("consentimento", () => {
  it("lê a escolha do cabeçalho Cookie", () => {
    expect(lerConsentimento("a=1; bz-consentimento=aceito; b=2")).toBe("aceito");
    expect(lerConsentimento("bz-consentimento=recusado")).toBe("recusado");
  });

  it("sem cookie ou com valor estranho, não há consentimento", () => {
    expect(lerConsentimento(null)).toBeNull();
    expect(lerConsentimento("bz-consentimento=talvez")).toBeNull();
    expect(lerConsentimento("outro-bz-consentimento=aceito")).toBeNull();
  });

  it("lê cookies da Meta", () => {
    expect(lerCookie("_fbp=fb.1.123.456; x=y", "_fbp")).toBe("fb.1.123.456");
    expect(lerCookie("x=y", "_fbc")).toBeNull();
  });
});

describe("atribuição", () => {
  it("guarda as UTMs da campanha", () => {
    const a = atribuicaoDaUrl(
      "?utm_source=google&utm_medium=cpc&utm_campaign=casas-campolim",
      "",
      "www.site.com.br",
      false
    );
    expect(descreverAtribuicao(a)).toBe("google / cpc / casas-campolim");
  });

  it("sem consentimento, não guarda gclid nem fbclid", () => {
    const a = atribuicaoDaUrl("?gclid=abc123", "", "www.site.com.br", false);
    expect(a?.gclid).toBeUndefined();
    expect(descreverAtribuicao(a)).toBe("google / cpc");
  });

  it("com consentimento, marca que veio com gclid", () => {
    const a = atribuicaoDaUrl("?fbclid=xyz", "", "www.site.com.br", true);
    expect(a?.fbclid).toBe("xyz");
    expect(descreverAtribuicao(a)).toBe("meta (fbclid)");
  });

  it("sem UTM, usa o domínio de onde a pessoa veio", () => {
    const a = atribuicaoDaUrl("", "https://www.instagram.com/p/1", "www.site.com.br", false);
    expect(descreverAtribuicao(a)).toBe("instagram.com");
  });

  it("navegação interna não conta como origem", () => {
    expect(atribuicaoDaUrl("", "https://www.site.com.br/imoveis", "www.site.com.br", false)).toBeNull();
  });
});
