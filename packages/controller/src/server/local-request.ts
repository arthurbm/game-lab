const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** This machine only. Blocks the local network and DNS rebinding. */
export const hasLocalHost = (request: Request): boolean => {
  const host = request.headers.get("host") ?? "";
  return LOCAL_HOSTS.has(host.replace(/:\d+$/u, "").toLowerCase());
};

/**
 * Also blocks another site open in the same browser: it could not read the
 * response, but it would turn the controller reading on. Not for pages:
 * reaching those from an outside link is legitimate.
 */
export const isLocalRequest = (request: Request): boolean => {
  const site = request.headers.get("sec-fetch-site");
  const sameSite = site === null || site === "same-origin" || site === "none";
  return hasLocalHost(request) && sameSite;
};
