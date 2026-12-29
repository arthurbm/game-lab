const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** Só a própria máquina. Barra a rede local e DNS rebinding. */
export const hasLocalHost = (request: Request): boolean => {
  const host = request.headers.get("host") ?? "";
  return LOCAL_HOSTS.has(host.replace(/:\d+$/, "").toLowerCase());
};

/**
 * Barra também outro site aberto no mesmo navegador, que não leria a resposta
 * mas ligaria a leitura do controle. Não serve para páginas: chegar nelas por
 * um link de fora é legítimo.
 */
export const isLocalRequest = (request: Request): boolean => {
  const site = request.headers.get("sec-fetch-site");
  const sameSite = site === null || site === "same-origin" || site === "none";
  return hasLocalHost(request) && sameSite;
};
