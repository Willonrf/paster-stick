/**
 * Nome legível do aparelho de uma sessão ("Chrome no Windows"), a partir do
 * User-Agent gravado no login. Só para a pessoa reconhecer os próprios
 * acessos em /conta/seguranca (AS4): não identifica ninguém.
 */
export function describeDevice(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  const browser = BROWSERS.find(([pattern]) => pattern.test(ua))?.[1];
  const system = SYSTEMS.find(([pattern]) => pattern.test(ua))?.[1];
  if (!browser && !system) return "Aparelho desconhecido";
  if (!browser) return `Navegador no ${system}`;
  return system ? `${browser} no ${system}` : browser;
}

// Ordem importa: Edge, Opera e Samsung também dizem "Chrome"; Chrome diz "Safari"
const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

// Android antes de Linux; iPhone e iPad antes de macOS (o iPad diz "Mac OS X")
const SYSTEMS: [RegExp, string][] = [
  [/Android/, "Android"],
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Windows/, "Windows"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];
