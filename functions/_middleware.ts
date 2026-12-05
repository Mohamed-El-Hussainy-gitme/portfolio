type PagesContext = {
  request: Request;
  next: (req?: Request) => Promise<Response>;
  env?: Record<string, string | undefined>;
};

const DEFAULT_LOCALE = "en";

// Paths that must never be redirected by locale logic
const PASSTHROUGH_PATHS = new Set([
  "/robots.txt",
  "/sitemap.xml",
  "/favicon.ico",
  "/favicon.svg",
  "/manifest.json",
  "/llms.txt",
  "/ai.txt",
  "/googlebfee5bd7eb86337c.html",
]);

function isAssetPath(pathname: string): boolean {
  // Treat typical static assets as pass-through, BUT NOT ".html"
  const last = pathname.split("/").pop() || "";
  if (!last.includes(".") || last.startsWith(".")) return false;

  // we will redirect .html to clean URLs
  if (last.toLowerCase().endsWith(".html")) return false;

  return true;
}

function stripTrailingSlash(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

function normalizePathname(pathname: string): string {
  let p = pathname || "/";
  if (!p.startsWith("/")) p = `/${p}`;
  p = p.replace(/\/{2,}/g, "/");
  p = stripTrailingSlash(p);
  return p;
}

function stripIndexHtml(pathname: string): string | null {
  if (pathname === "/index.html") return "/";
  if (pathname.endsWith("/index.html")) {
    const base = pathname.slice(0, -"/index.html".length);
    return base === "" ? "/" : base;
  }
  return null;
}

function stripHtmlExtension(pathname: string): string | null {
  if (!pathname.toLowerCase().endsWith(".html")) return null;

  // keep Google verification files intact as an extra safety net
  if (/^\/google[a-z0-9]+\.html$/i.test(pathname)) return null;

  // keep 404.html as-is
  if (pathname === "/404.html") return null;

  const base = pathname.slice(0, -".html".length);
  return base === "" ? "/" : base;
}

function buildRedirectResponse(url: URL, targetPathname: string): Response {
  const target = new URL(url.toString());
  target.pathname = targetPathname;

  return new Response(null, {
    status: 301,
    headers: {
      Location: target.toString(),
      "Cache-Control": "public, max-age=300",
    },
  });
}

function stripEnPrefix(pathname: string): string | null {
  const enRoot = `/${DEFAULT_LOCALE}`; // "/en"
  if (pathname === enRoot) return "/";

  if (pathname.startsWith(enRoot + "/")) {
    const rest = pathname.slice(enRoot.length); // "/about", "/projects/x", ...
    return rest === "" ? "/" : rest;
  }

  return null;
}

function isAdminPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return lower === '/admin' || lower === '/admin.html' || lower.startsWith('/admin/');
}

function isAdminRoute(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return isAdminPath(lower) && lower !== '/admin/login' && lower !== '/admin/login.html';
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function decodeBase64Url(input: string): string | null {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function extractProjectRef(supabaseUrl: string): string | null {
  try {
    const host = new URL(supabaseUrl).hostname;
    const match = /^([a-z0-9-]+)\.supabase\.co$/i.exec(host);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/**
 * Reads the Supabase session cookie and returns the access token it carries.
 *
 * Supabase SSR stores the session as JSON (optionally "base64-" prefixed) in a
 * cookie named sb-<ref>-auth-token, and splits it into .0, .1, ... chunks when
 * it is too large for one cookie. This handles all three shapes.
 */
function readAccessToken(cookieHeader: string, expectedRef?: string | null): string | null {
  const groups = new Map<string, Map<number, string>>();

  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;

    const name = trimmed.slice(0, eq);
    const value = safeDecodeURIComponent(trimmed.slice(eq + 1));
    const match = /^(sb-([a-z0-9-]+)-auth-token)(?:\.(\d+))?$/i.exec(name);
    if (!match) continue;

    const baseName = match[1];
    const ref = match[2];
    if (expectedRef && ref !== expectedRef) continue;

    const index = match[3] === undefined ? 0 : Number(match[3]);
    let chunks = groups.get(baseName);
    if (!chunks) {
      chunks = new Map<number, string>();
      groups.set(baseName, chunks);
    }
    chunks.set(index, value);
  }

  if (groups.size === 0) return null;

  const firstChunks = groups.values().next().value as Map<number, string>;
  const joined = Array.from(firstChunks.keys())
    .sort((a, b) => a - b)
    .map((key) => firstChunks.get(key) ?? '')
    .join('');

  const raw = joined.startsWith('base64-') ? decodeBase64Url(joined.slice('base64-'.length)) : joined;
  if (!raw) return null;

  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { access_token?: unknown };
      return typeof parsed.access_token === 'string' ? parsed.access_token : null;
    } catch {
      return null;
    }
  }

  // Older sessions stored the bare JWT.
  return raw.split('.').length === 3 ? raw : null;
}

type AdminCheck = 'allowed' | 'denied' | 'unverified';

/**
 * Asks Supabase whether the token is a live session.
 *
 * Returns 'unverified' when the project URL/key are not configured for this
 * Pages project, so the caller can fall back to the cookie-presence check
 * instead of locking the owner out of their own dashboard.
 */
async function checkAdminSession(request: Request, env: PagesContext['env']): Promise<AdminCheck> {
  const supabaseUrl = env?.SUPABASE_URL ?? env?.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = env?.SUPABASE_ANON_KEY ?? env?.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) return 'unverified';

  const expectedRef = extractProjectRef(supabaseUrl);
  const token = readAccessToken(request.headers.get('cookie') || '', expectedRef);
  if (!token) return 'denied';

  let response: Response;
  try {
    response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    return 'denied';
  }

  if (!response.ok) return 'denied';

  // Optional extra gate: only these accounts may open /admin.
  const allowed = (env?.ADMIN_USER_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  if (allowed.length > 0) {
    const user = (await response.json().catch(() => null)) as { id?: string } | null;
    if (!user?.id || !allowed.includes(user.id)) return 'denied';
  }

  return 'allowed';
}

function hasSessionCookie(request: Request): boolean {
  const cookies = request.headers.get('cookie') || '';
  // Check for Supabase session cookie (sb-*-auth-token)
  return /sb-[a-z0-9-]+-auth-token/i.test(cookies);
}

async function guardAdmin(request: Request, env: PagesContext['env'], url: URL): Promise<Response | null> {
  const verdict = await checkAdminSession(request, env);

  if (verdict === 'allowed') return null;
  if (verdict === 'unverified' && hasSessionCookie(request)) return null;

  const loginUrl = new URL(url.toString());
  loginUrl.pathname = '/admin/login';
  return new Response(null, {
    status: 302,
    headers: {
      Location: loginUrl.toString(),
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

export async function onRequest(context: PagesContext) {
  const { request } = context;
  const url = new URL(request.url);

  const originalPath = url.pathname;
  const pathname = normalizePathname(originalPath);

  // Admin Route Protection: Block unauthorized access to /admin/* (except /admin/login)
  if (isAdminRoute(pathname)) {
    const blocked = await guardAdmin(request, context.env, url);
    if (blocked) return blocked;
  }

  // 0) Redirect ".../index.html" -> canonical path
  const withoutIndex = stripIndexHtml(pathname);
  if (withoutIndex !== null) {
    return buildRedirectResponse(url, withoutIndex);
  }

  // 0.5) Redirect any ".html" -> clean URL (prevents duplicates)
  const withoutHtml = stripHtmlExtension(pathname);
  if (withoutHtml !== null) {
    return buildRedirectResponse(url, withoutHtml);
  }

  // Pass-through: known system files
  if (PASSTHROUGH_PATHS.has(pathname)) {
    return context.next();
  }

  // Pass-through: assets and _next
  if (pathname.startsWith("/_next") || isAssetPath(pathname) || pathname.startsWith("/images")) {
    if (originalPath !== pathname) return buildRedirectResponse(url, pathname);
    return context.next();
  }

  // 1) Canonicalize slashes
  if (originalPath !== pathname) {
    return buildRedirectResponse(url, pathname);
  }

  // 2) Legacy EN prefix -> root (301)
  const noEn = stripEnPrefix(pathname);
  if (noEn !== null) {
    return buildRedirectResponse(url, noEn);
  }

  // 3) No forcing locale anymore. EN is root. AR is /ar/*
  const response = await context.next();

  // The dashboard must never be indexed.
  if (isAdminPath(pathname)) {
    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(response.body, { status: response.status, headers });
  }

  return response;
}
