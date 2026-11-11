import "server-only";
import { randomUUID } from "node:crypto";
import { loginResponsavel } from "./auth";

// Store de sessão do BFF (em memória — 1 instância, conforme a arquitetura).
// Mapeia um id de sessão opaco (cookie httpOnly `sid`) ao cookie de sessão do RM,
// que NUNCA é exposto ao browser. Para múltiplas instâncias, trocar por Redis.

export const COOKIE_SESSAO = "sid";
const TTL_MS = 30 * 60 * 1000; // 30 min
/** Max-age do cookie `sid`, em segundos — espelha o TTL da sessão no servidor. */
export const MAX_AGE_COOKIE_SESSAO = TTL_MS / 1000;

/**
 * Opções canônicas do cookie de sessão `sid`. Centralizadas para que login,
 * cadastro e a RENOVAÇÃO deslizante (heartbeat via `/api/auth/me`) usem exatamente
 * os mesmos atributos. O `maxAge` é ABSOLUTO a partir do momento em que o cookie é
 * emitido; como a sessão do servidor é deslizante, o cookie precisa ser REEMITIDO
 * periodicamente (heartbeat) — do contrário o navegador o descarta 30 min após o
 * login, mesmo com o usuário ativo (era a causa do erro "nao-autenticado" no passo
 * de documentos, que fica longos minutos sem nenhuma requisição).
 */
export function opcoesCookieSessao() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: MAX_AGE_COOKIE_SESSAO,
  };
}

export interface SessaoBFF {
  rmCookie: string;
  /** PS ao qual o `rmCookie` atual está escopado (o RM amarra a sessão a UM idps). */
  idps: number;
  /**
   * Credenciais do PS para RE-LOGIN sob demanda em outro idps. O RM mantém UMA
   * sessão ativa por usuário e `Inscricao/Comprovante`/`InfoBoletoInscricao`
   * dependem do PS da sessão, então para emitir de um candidato de OUTRO PS é
   * preciso re-autenticar naquele idps. Ficam só em memória do servidor, nunca
   * vão ao browser. Ausente na sessão de chave-mestra.
   */
  credenciais?: { cpf: string; senha: string; tipoIdentificacao?: number };
  codUsuarioPS: number | null;
  /** Sessão criada via chave-mestra de teste (sem cookie do RM). */
  master?: boolean;
  criadaEm: number;
  expiraEm: number;
}

// Singleton em globalThis: sem isto, o `Map` a nível de módulo é RECRIADO a cada
// hot-reload/rebuild (dev) e por recompilações do Next, apagando todas as sessões
// — o usuário era obrigado a logar de novo a cada navegação. Guardar no
// globalThis mantém as sessões vivas enquanto o processo do servidor viver.
const globalParaSessoes = globalThis as typeof globalThis & {
  __sessoesBFF?: Map<string, SessaoBFF>;
};
const sessoes: Map<string, SessaoBFF> =
  globalParaSessoes.__sessoesBFF ?? new Map<string, SessaoBFF>();
globalParaSessoes.__sessoesBFF = sessoes;

function limparExpiradas(agora: number) {
  for (const [sid, s] of sessoes) {
    if (s.expiraEm <= agora) sessoes.delete(sid);
  }
}

/** Cria uma sessão e devolve o id opaco a guardar no cookie httpOnly. */
export function criarSessao(dados: {
  rmCookie: string;
  credenciais?: { cpf: string; senha: string; tipoIdentificacao?: number };
  codUsuarioPS: number | null;
  idps: number;
  master?: boolean;
}): string {
  const agora = Date.now();
  limparExpiradas(agora);
  const sid = randomUUID();
  sessoes.set(sid, {
    rmCookie: dados.rmCookie,
    idps: dados.idps,
    credenciais: dados.credenciais,
    codUsuarioPS: dados.codUsuarioPS,
    master: dados.master,
    criadaEm: agora,
    expiraEm: agora + TTL_MS,
  });
  return sid;
}

/**
 * Garante que a sessão do RM esteja escopada ao `idps` pedido e devolve o cookie
 * válido para ele. Como o RM mantém UMA sessão ativa por usuário, quando o idps
 * pedido difere do atual re-autenticamos com as credenciais guardadas e
 * atualizamos a sessão (o cookie anterior é invalidado pelo próprio RM). Sem
 * credenciais (ex.: chave-mestra) ou idps inválido/igual, devolve o cookie atual.
 */
export async function garantirSessaoNoIdps(
  sessao: SessaoBFF,
  idps: number,
): Promise<string> {
  if (!idps || idps === sessao.idps || !sessao.credenciais) {
    return sessao.rmCookie;
  }
  const r = await loginResponsavel({
    cpf: sessao.credenciais.cpf,
    senha: sessao.credenciais.senha,
    idps,
    tipoIdentificacao: sessao.credenciais.tipoIdentificacao,
  });
  if (r.logado && r.rmCookie) {
    console.warn(
      `[sessao] re-login OK: idps ${sessao.idps} -> ${idps}, codUsuarioPS ${r.codUsuarioPS}`,
    );
    sessao.rmCookie = r.rmCookie;
    sessao.idps = idps;
    return r.rmCookie;
  }
  // Re-login falhou: mantém o cookie atual (a chamada provavelmente retornará a
  // mensagem de "não pertence ao usuário logado", tratada pela rota).
  console.error(
    `[sessao] re-login FALHOU: idps atual ${sessao.idps}, idps pedido ${idps}, codUsuarioPS ${sessao.codUsuarioPS} — mantendo cookie escopado ao idps ${sessao.idps}`,
  );
  return sessao.rmCookie;
}

/** Recupera uma sessão válida (renova a expiração); null se ausente/expirada. */
export function obterSessao(sid: string | undefined): SessaoBFF | null {
  if (!sid) return null;
  const s = sessoes.get(sid);
  if (!s) return null;
  const agora = Date.now();
  if (s.expiraEm <= agora) {
    sessoes.delete(sid);
    return null;
  }
  s.expiraEm = agora + TTL_MS; // sliding
  return s;
}

/** Encerra a sessão (logout). */
export function encerrarSessao(sid: string | undefined): void {
  if (sid) sessoes.delete(sid);
}
