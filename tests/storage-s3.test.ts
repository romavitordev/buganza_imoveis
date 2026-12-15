import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  backendDeStorage,
  criarUploadAssinado,
  origemUploadS3,
  urlPublicaDaChave,
} from "@/lib/storage";

/**
 * Backend S3 do storage. Não fala com a AWS: a URL pré-assinada é
 * calculada localmente pelo SDK, com credenciais falsas.
 */
const VARS = [
  "S3_BUCKET",
  "S3_REGION",
  "S3_PUBLIC_URL",
  "S3_ENDPOINT",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;
const original: Partial<Record<(typeof VARS)[number], string>> = {};

beforeEach(() => {
  for (const v of VARS) {
    original[v] = process.env[v];
    delete process.env[v];
  }
  process.env.S3_BUCKET = "marcelo-imoveis-midia";
  process.env.S3_REGION = "sa-east-1";
  process.env.S3_PUBLIC_URL = "https://midia.exemplo.com.br/";
  process.env.AWS_ACCESS_KEY_ID = "AKIATESTE000000000000";
  process.env.AWS_SECRET_ACCESS_KEY = "segredo-de-teste";
});

afterEach(() => {
  for (const v of VARS) {
    if (original[v] === undefined) delete process.env[v];
    else process.env[v] = original[v];
  }
});

describe("storage S3", () => {
  it("S3 tem prioridade sobre o Supabase", () => {
    process.env.SUPABASE_URL = "https://abc.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "x";
    expect(backendDeStorage()).toBe("s3");
  });

  it("URL pública usa S3_PUBLIC_URL e mantém a chave", () => {
    expect(urlPublicaDaChave("properties/abc/foto.jpg")).toBe(
      "https://midia.exemplo.com.br/properties/abc/foto.jpg"
    );
  });

  it("URL pré-assinada aponta para o bucket, assina tipo e não leva checksum", async () => {
    const r = await criarUploadAssinado("properties/abc/foto.jpg", {
      contentType: "image/webp",
      tamanho: 1234,
    });
    expect(r).not.toBeNull();
    const url = new URL(r!.uploadUrl);
    expect(url.origin).toBe(origemUploadS3());
    expect(url.pathname).toBe("/properties/abc/foto.jpg");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toContain("content-type");
    // Checksum na URL faria o S3 recusar o PUT do navegador
    for (const k of url.searchParams.keys()) {
      expect(k.toLowerCase()).not.toContain("checksum");
    }
    expect(r!.publicUrl).toBe("https://midia.exemplo.com.br/properties/abc/foto.jpg");
  });

  it("S3_ENDPOINT (MinIO) usa o endereço informado", () => {
    process.env.S3_ENDPOINT = "http://127.0.0.1:9000";
    expect(origemUploadS3()).toBe("http://127.0.0.1:9000");
  });
});
