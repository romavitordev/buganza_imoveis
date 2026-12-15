/**
 * Rate limit com três backends, nesta ordem:
 *
 *  - Redis local (REDIS_URL, ex.: redis://127.0.0.1:6379) — o do
 *    servidor próprio na AWS. Durável e sem custo por requisição.
 *  - Upstash Redis (REST) quando UPSTASH_REDIS_REST_URL/TOKEN existem —
 *    DURÁVEL: sobrevive a reinício e vale entre todas as instâncias
 *    serverless (o que a Vercel exige para o limite ser real).
 *  - Memória (Map) como fallback — suficiente em desenvolvimento.
 *
 * Uso: `await limitar("login:" + ip, 5, 15 * 60_000)`.
 * Falha do Redis NUNCA derruba a rota: loga e deixa passar (fail-open) —
 * indisponibilidade não pode virar negação de serviço para visitantes.
 */

import type { Redis } from "ioredis";

export interface RateLimitResult {
  permitido: boolean;
  restantes: number;
  liberaEmSegundos: number;
}

/* ---------------------- backend: memória (dev) ---------------------- */

interface Registro {
  total: number;
  inicioJanela: number;
}

const registros = new Map<string, Registro>();

function limitarMemoria(
  chave: string,
  max: number,
  janelaMs: number
): RateLimitResult {
  const agora = Date.now();

  // Limpeza oportunista de registros expirados
  if (registros.size > 1000) {
    Array.from(registros.entries()).forEach(([k, v]) => {
      if (agora - v.inicioJanela > janelaMs) registros.delete(k);
    });
  }

  const registro = registros.get(chave);
  if (!registro || agora - registro.inicioJanela > janelaMs) {
    registros.set(chave, { total: 1, inicioJanela: agora });
    return { permitido: true, restantes: max - 1, liberaEmSegundos: 0 };
  }

  registro.total++;
  if (registro.total > max) {
    const liberaEm = Math.ceil(
      (registro.inicioJanela + janelaMs - agora) / 1000
    );
    return { permitido: false, restantes: 0, liberaEmSegundos: liberaEm };
  }
  return {
    permitido: true,
    restantes: max - registro.total,
    liberaEmSegundos: 0,
  };
}

/* ---------------------- backend: Upstash (prod) --------------------- */

function upstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function limitarUpstash(
  chave: string,
  max: number,
  janelaMs: number,
  cfg: { url: string; token: string }
): Promise<RateLimitResult> {
  // Pipeline atômico o bastante para rate limit:
  //   INCR conta a tentativa; PEXPIRE ... NX arma o TTL só na primeira
  //   (Redis >= 7, padrão no Upstash); PTTL informa quanto falta.
  const resposta = await fetch(`${cfg.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["INCR", chave],
      ["PEXPIRE", chave, String(janelaMs), "NX"],
      ["PTTL", chave],
    ]),
    signal: AbortSignal.timeout(3000),
    cache: "no-store",
  });
  if (!resposta.ok) {
    throw new Error(`Upstash ${resposta.status}`);
  }
  const corpo = (await resposta.json()) as { result?: unknown }[];
  const total = Number(corpo[0]?.result ?? 1);
  const ttlMs = Number(corpo[2]?.result ?? janelaMs);

  if (total > max) {
    return {
      permitido: false,
      restantes: 0,
      liberaEmSegundos: Math.max(1, Math.ceil(ttlMs / 1000)),
    };
  }
  return {
    permitido: true,
    restantes: Math.max(0, max - total),
    liberaEmSegundos: 0,
  };
}

/* ------------------- backend: Redis local (AWS) --------------------- */

let redisPromessa: Promise<Redis> | null = null;

function redisLocal(): Promise<Redis> | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  // Import dinâmico: o ioredis só é carregado onde REDIS_URL existe
  redisPromessa ??= import("ioredis").then((mod) => {
    // No build do Next o pacote chega como CommonJS embrulhado: a classe
    // pode vir em .default ou .Redis, dependendo de como foi empacotado.
    const m = mod as unknown as { Redis?: typeof Redis; default?: typeof Redis | { Redis?: typeof Redis } };
    const Classe =
      (typeof m.Redis === "function" && m.Redis) ||
      (typeof m.default === "function" && m.default) ||
      (m.default as { Redis?: typeof Redis } | undefined)?.Redis;
    if (!Classe) throw new Error("ioredis: classe Redis não encontrada");
    const cliente = new Classe(url, {
      keyPrefix: "rl:",
      // Redis fora do ar não pode segurar a requisição do visitante:
      // falha rápido e o limitar() libera (fail-open)
      connectTimeout: 2000,
      commandTimeout: 1500,
      maxRetriesPerRequest: 1,
    });
    // Sem ouvinte, o ioredis despeja um aviso a cada tentativa de
    // reconexão. Um registro por minuto basta para aparecer no log.
    let ultimoAviso = 0;
    cliente.on("error", (e) => {
      if (Date.now() - ultimoAviso < 60_000) return;
      ultimoAviso = Date.now();
      console.error("[ratelimit] Redis:", e.message);
    });
    return cliente;
  });
  return redisPromessa;
}

async function limitarRedis(
  chave: string,
  max: number,
  janelaMs: number,
  redis: Redis
): Promise<RateLimitResult> {
  // Mesma lógica do Upstash, numa transação: INCR conta, PEXPIRE NX arma
  // o TTL só na primeira (Redis >= 7), PTTL informa quanto falta
  const resposta = await redis
    .multi()
    .incr(chave)
    .pexpire(chave, janelaMs, "NX")
    .pttl(chave)
    .exec();
  if (!resposta) throw new Error("transação do Redis abortada");
  const erro = resposta.find(([e]) => e)?.[0];
  if (erro) throw erro;
  const total = Number(resposta[0][1] ?? 1);
  const ttlMs = Number(resposta[2][1] ?? janelaMs);

  if (total > max) {
    return {
      permitido: false,
      restantes: 0,
      liberaEmSegundos: Math.max(1, Math.ceil(ttlMs / 1000)),
    };
  }
  return {
    permitido: true,
    restantes: Math.max(0, max - total),
    liberaEmSegundos: 0,
  };
}

/* ----------------------------- API ---------------------------------- */

/**
 * Conta uma tentativa para `chave` e diz se ela é permitida dentro da
 * janela. Chaves têm o formato "contexto:ip" (ex.: "login:1.2.3.4").
 */
export async function limitar(
  chave: string,
  max: number,
  janelaMs: number
): Promise<RateLimitResult> {
  const redis = redisLocal();
  if (redis) {
    try {
      return await limitarRedis(chave, max, janelaMs, await redis);
    } catch (e) {
      console.error("[ratelimit] Redis indisponível; liberando:", e);
      return { permitido: true, restantes: 1, liberaEmSegundos: 0 };
    }
  }
  const cfg = upstashConfig();
  if (!cfg) return limitarMemoria(chave, max, janelaMs);
  try {
    return await limitarUpstash(chave, max, janelaMs, cfg);
  } catch (e) {
    // Fail-open: Redis fora do ar não pode bloquear visitantes legítimos
    console.error("[ratelimit] Upstash indisponível; liberando:", e);
    return { permitido: true, restantes: 1, liberaEmSegundos: 0 };
  }
}

/** Zera o contador (ex.: login bem-sucedido). Nunca lança. */
export async function liberar(chave: string): Promise<void> {
  registros.delete(chave);
  const redis = redisLocal();
  if (redis) {
    try {
      await (await redis).del(chave);
    } catch (e) {
      console.error("[ratelimit] falha ao liberar chave:", e);
    }
    return;
  }
  const cfg = upstashConfig();
  if (!cfg) return;
  try {
    await fetch(`${cfg.url}/del/${encodeURIComponent(chave)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
  } catch (e) {
    console.error("[ratelimit] falha ao liberar chave:", e);
  }
}

/**
 * IP do visitante. `x-real-ip` vem PRIMEIRO porque é o cabeçalho que o
 * proxy da frente sobrescreve com o IP da conexão (a Vercel faz isso; no
 * servidor próprio, o Nginx com `proxy_set_header X-Real-IP $remote_addr`).
 * O primeiro item do `x-forwarded-for` atrás do Nginx vem do próprio
 * visitante e pode ser forjado — usá-lo antes anularia o limite do login.
 */
export function ipDaRequisicao(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "ip-desconhecido";
}
