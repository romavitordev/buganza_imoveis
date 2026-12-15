/** @type {import('next').NextConfig} */

const ehDev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy — a defesa mais forte contra XSS: diz ao
 * navegador de onde ele PODE carregar cada tipo de recurso.
 *
 * Notas do que o site usa:
 *  - script/style inline: Next injeta scripts de hidratação e há JSON-LD
 *    inline (dangerouslySetInnerHTML) → 'unsafe-inline'. Em dev, o HMR do
 *    Next usa eval → 'unsafe-eval' só fora de produção.
 *  - imagens: S3 ou Supabase (bucket público), picsum (demo), blur em data: URI.
 *  - iframe: só o mapa do Google no detalhe do imóvel.
 *  - fontes: next/font self-hospeda a Inter → font-src 'self'.
 *  - fetch: o site só chama /api/* ('self').
 *  - Google (GA4/Ads) e Meta (Pixel): os domínios abaixo só são usados
 *    depois do "Aceitar" do banner (components/Medicao.tsx). Liberar na
 *    CSP não carrega nada: é o banner que decide se a tag entra.
 */
const google = [
  "https://www.googletagmanager.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
  "https://www.google.com",
  "https://www.googleadservices.com",
  "https://googleads.g.doubleclick.net",
  "https://*.doubleclick.net",
];
const meta = ["https://connect.facebook.net", "https://www.facebook.com"];

/**
 * STORAGE DAS FOTOS. O painel envia foto e vídeo DIRETO do navegador
 * para o storage (URL pré-assinada), então a origem do upload precisa
 * estar no connect-src — sem ela o navegador bloqueia o PUT.
 *
 * Lidas no BUILD: as variáveis S3_* / SUPABASE_URL precisam existir no
 * ambiente quando `next build` roda.
 */
function origem(url) {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}
const s3Bucket = process.env.S3_BUCKET;
const s3Region = process.env.S3_REGION;
const s3Publica = origem(process.env.S3_PUBLIC_URL);
const s3Upload =
  origem(process.env.S3_ENDPOINT) ??
  (s3Bucket && s3Region ? `https://${s3Bucket}.s3.${s3Region}.amazonaws.com` : null);
const origensStorage = [
  ...new Set([s3Upload, s3Publica, origem(process.env.SUPABASE_URL)].filter(Boolean)),
];

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${ehDev ? " 'unsafe-eval'" : ""} https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://connect.facebook.net`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  // Vídeo do imóvel vem do S3/Supabase (https) ou de /uploads local ('self')
  "media-src 'self' blob: https:",
  "font-src 'self'",
  `connect-src 'self' ${[...origensStorage, ...google, ...meta].join(" ")}`,
  // Mapa do Google + player do YouTube (domínio nocookie) no detalhe
  "frame-src https://maps.google.com https://www.google.com https://www.youtube-nocookie.com https://www.googletagmanager.com https://td.doubleclick.net",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Clickjacking: frame-ancestors 'none' (acima) é o moderno;
  // X-Frame-Options cobre navegadores antigos. DENY, e não SAMEORIGIN,
  // para os dois dizerem a mesma coisa: o site não é embutido em lugar
  // nenhum, nem nele mesmo.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Desliga APIs sensíveis que o site não usa
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  // HSTS: força HTTPS. Navegadores ignoram em http/localhost, então é
  // seguro deixar ligado sempre; vale de verdade em produção (Vercel)
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

/**
 * No Windows com Node 24+, os workers paralelos do build do Next 14
 * derrubam o processo com STATUS_STACK_BUFFER_OVERRUN (0xC0000409) —
 * `next build` falha antes de gerar as páginas. Rodar em processo único
 * resolve. A condição existe para NÃO penalizar o build da Vercel
 * (Linux + Node LTS), onde o paralelismo funciona e é mais rápido.
 */
/**
 * ENDEREÇOS QUE NÃO SÃO O SITE OFICIAL.
 *
 * A Vercel mantém o projeto respondendo em `buganza-imoveis.vercel.app`
 * para sempre, ao lado do domínio próprio. Sem tratamento, o Google vê
 * dois sites idênticos e divide a relevância entre eles. Em produção,
 * esse endereço passa a redirecionar (308, permanente) para o oficial.
 *
 * Só o endereço FIXO do projeto entra aqui. As prévias de branch
 * (`buganza-imoveis-git-…vercel.app`) continuam abrindo, porque é nelas
 * que se testa antes de publicar; essas recebem `noindex` (abaixo).
 */
const ENDERECOS_ALTERNATIVOS = ["buganza-imoveis.vercel.app"];
const siteOficial = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
const ehProducao = process.env.VERCEL_ENV === "production";
const ehPrevia = process.env.VERCEL_ENV === "preview";

const nodeMajor = Number(process.versions.node.split(".")[0]);
const workersInstaveis = process.platform === "win32" && nodeMajor >= 23;

const nextConfig = {
  ...(workersInstaveis
    ? { experimental: { workerThreads: false, cpus: 1 } }
    : {}),
  // ioredis carrega módulos nativos do Node em tempo de execução: fica de
  // fora do bundle do servidor (senão a classe Redis chega quebrada).
  serverExternalPackages: ["ioredis"],
  images: {
    /**
     * LARGURAS QUE O OTIMIZADOR PODE GERAR.
     *
     * O padrão do Next é [640,750,828,1080,1200,1920,2048,3840] +
     * [16,32,48,64,96,128,256,384] — dezesseis larguras por foto,
     * oferecidas até nas miniaturas de 120px. Na Vercel cada
     * combinação (foto, largura, qualidade) é uma transformação
     * cobrada, então esse leque multiplica a conta sem devolver nada.
     *
     * O teto é 1920 porque é onde o UPLOAD comprime (LADO_MAX em
     * lib/comprimir-imagem.ts). Pedir 2048 ou 3840 de uma foto que tem
     * 1920 gera uma transformação para devolver a mesma imagem.
     *
     * As larguras que sobraram cobrem os usos reais: 1920 na foto
     * principal da galeria, 828/1080 nos cards, 128/256 nas
     * miniaturas.
     */
    deviceSizes: [640, 828, 1080, 1920],
    imageSizes: [64, 128, 256, 384],
    remotePatterns: [
      // Fotos no S3 (ou no CloudFront na frente dele), depois da migração
      ...(s3Publica
        ? [
            {
              protocol: "https",
              hostname: new URL(s3Publica).hostname,
              pathname: `${new URL(process.env.S3_PUBLIC_URL).pathname.replace(/\/$/, "")}/properties/**`,
            },
          ]
        : []),
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
      },
      {
        protocol: "https",
        hostname: "fastly.picsum.photos",
      },
    ],
  },
  async headers() {
    return [
      {
        // Aplica a todas as rotas
        source: "/:path*",
        headers: [
          ...securityHeaders,
          // Prévia de branch nunca entra no Google, nem se alguém
          // compartilhar o link
          ...(ehPrevia ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
        ],
      },
    ];
  },
  async redirects() {
    if (!ehProducao || !siteOficial) return [];
    return ENDERECOS_ALTERNATIVOS.map((host) => ({
      source: "/:path*",
      has: [{ type: "host", value: host }],
      destination: `${siteOficial}/:path*`,
      permanent: true,
    }));
  },
};

export default nextConfig;
