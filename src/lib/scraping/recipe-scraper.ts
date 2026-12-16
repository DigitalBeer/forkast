/**
 * Recipe Scraper - Main Entry Point
 * Coordinates parsing strategies and provides a unified interface for recipe extraction
 */

import dns from 'node:dns';
import net from 'node:net';
import * as cheerio from 'cheerio';
import { parseSchemaOrgRecipe } from './parsers/schema-org';
import { parseHtmlFallback } from './parsers/html-fallback';
import type { ScrapingResult, ScrapedRecipe, ScrapingError } from './types';
import { ScrapingErrorCode, ScrapingErrorMessages } from './types';
import { logError } from '@/lib/logger';

// User-Agents to avoid being blocked by recipe sites
const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
];

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_REDIRECTS = 3;
const TOTAL_SCRAPE_TIMEOUT_MS = 15_000;

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map(Number);
  if (nums.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return [nums[0], nums[1], nums[2], nums[3]];
}

function groupsToIpv4(hi: number, lo: number): string {
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

function parseIpv6Groups(rawIp: string): number[] | null {
  const zoneIndex = rawIp.indexOf('%');
  const ip = (zoneIndex === -1 ? rawIp : rawIp.slice(0, zoneIndex)).toLowerCase();

  let mainPart = ip;
  let embeddedV4: [number, number] | null = null;

  // Handle dotted IPv4 tail (e.g. ::ffff:127.0.0.1 or 64:ff9b::127.0.0.1)
  if (ip.includes('.')) {
    const lastColon = ip.lastIndexOf(':');
    if (lastColon === -1) return null;
    const octets = parseIpv4Octets(ip.slice(lastColon + 1));
    if (!octets) return null;
    embeddedV4 = [(octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]];
    const prefix = ip.slice(0, lastColon);
    mainPart = prefix.endsWith(':') ? `${prefix}:` : prefix;
  }

  const targetGroups = embeddedV4 ? 6 : 8;
  const doubleColonParts = mainPart.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseHexSegment = (seg: string): number[] | null => {
    if (!seg) return [];
    const tokens = seg.split(':');
    const out: number[] = [];
    for (const token of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
      out.push(Number.parseInt(token, 16));
    }
    return out;
  };

  let groups: number[];
  if (doubleColonParts.length === 2) {
    const left = parseHexSegment(doubleColonParts[0]);
    const right = parseHexSegment(doubleColonParts[1]);
    if (!left || !right) return null;
    const missing = targetGroups - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...new Array<number>(missing).fill(0), ...right];
  } else {
    const parsed = parseHexSegment(mainPart);
    if (!parsed || parsed.length !== targetGroups) return null;
    groups = parsed;
  }

  if (embeddedV4) {
    groups.push(embeddedV4[0], embeddedV4[1]);
  }
  return groups.length === 8 ? groups : null;
}

/**
 * Checks a single resolved (or literal) IP address against private/reserved
 * ranges: loopback, RFC1918 private space, link-local (incl. cloud metadata
 * at 169.254.169.254), CGNAT, multicast, NAT64/6to4/Teredo, and reserved blocks.
 */
function isBlockedIp(ip: string): boolean {
  if (ip.includes(':')) {
    const groups = parseIpv6Groups(ip);
    if (!groups) return true; // Fail closed on unparseable IPv6 literals

    // :: (unspecified) and ::1 (loopback)
    const firstSevenZero = groups.slice(0, 7).every(g => g === 0);
    if (firstSevenZero && (groups[7] === 0 || groups[7] === 1)) return true;

    // fe80::/10 (link-local)
    if ((groups[0] & 0xffc0) === 0xfe80) return true;
    // fc00::/7 (unique local addresses)
    if ((groups[0] & 0xfe00) === 0xfc00) return true;
    // ff00::/8 (multicast)
    if ((groups[0] & 0xff00) === 0xff00) return true;

    // ::ffff:0:0/96 (IPv4-mapped)
    if (groups.slice(0, 5).every(g => g === 0) && groups[5] === 0xffff) {
      return isBlockedIp(groupsToIpv4(groups[6], groups[7]));
    }
    // ::/96 (deprecated IPv4-compatible ::a.b.c.d)
    if (groups.slice(0, 6).every(g => g === 0) && (groups[6] !== 0 || groups[7] > 1)) {
      return isBlockedIp(groupsToIpv4(groups[6], groups[7]));
    }
    // 64:ff9b::/96 (NAT64 well-known prefix)
    if (groups[0] === 0x0064 && groups[1] === 0xff9b && groups.slice(2, 6).every(g => g === 0)) {
      return isBlockedIp(groupsToIpv4(groups[6], groups[7]));
    }
    // 2002::/16 (6to4 embeds IPv4 in groups 1 and 2)
    if (groups[0] === 0x2002) {
      return isBlockedIp(groupsToIpv4(groups[1], groups[2]));
    }
    // 2001::/32 (Teredo tunneling)
    if (groups[0] === 0x2001 && groups[1] === 0x0000) return true;

    return false;
  }

  const octets = parseIpv4Octets(ip);
  if (!octets) {
    return false;
  }
  const [a, b, c] = octets;

  if (a === 127) return true; // loopback 127.0.0.0/8
  if (a === 0) return true; // "this network" 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local, cloud metadata)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved/broadcast

  return false;
}

/**
 * Validates URL format and prevents SSRF.
 *
 * This resolves the hostname and checks every returned address, closing the
 * gap where a public-looking domain resolves to a private IP. It also restricts
 * ports to standard HTTP/HTTPS (80/443) and rejects embedded credentials.
 */
export async function isValidUrl(urlString: string): Promise<boolean> {
  try {
    const url = new URL(urlString);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (url.username || url.password) return false;
    if (url.port !== '' && url.port !== '80' && url.port !== '443') return false;

    const hostname = url.hostname.toLowerCase();
    const bareHost =
      hostname.startsWith('[') && hostname.endsWith(']')
        ? hostname.slice(1, -1)
        : hostname;

    if (
      bareHost === 'localhost' ||
      bareHost.endsWith('.localhost') ||
      bareHost.endsWith('.local') ||
      bareHost === 'metadata.google.internal'
    ) {
      return false;
    }

    if (net.isIP(bareHost)) {
      return !isBlockedIp(bareHost);
    }

    try {
      const addresses = await dns.promises.lookup(bareHost, { all: true });
      if (addresses.length === 0) return false;
      return !addresses.some(a => isBlockedIp(a.address));
    } catch {
      return false;
    }
  } catch {
    return false;
  }
}

async function readBodyWithLimit(
  response: Response,
  limit: number,
): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) {
    // Environments without a streamable body — enforce byte limit after read.
    const text = await response.text();
    return Buffer.byteLength(text, 'utf8') > limit ? null : text;
  }

  const decoder = new TextDecoder();
  let result = '';
  let total = 0;
  let chunk = await reader.read();

  while (!chunk.done) {
    total += chunk.value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    result += decoder.decode(chunk.value, { stream: true });
    chunk = await reader.read();
  }
  result += decoder.decode();
  return result;
}

async function fetchHtmlWithSsrfGuard(
  initialUrl: string,
): Promise<{ html: string; finalUrl: string } | { error: ScrapingError }> {
  const userAgent = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
  const signal = AbortSignal.timeout(TOTAL_SCRAPE_TIMEOUT_MS);
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await isValidUrl(currentUrl))) {
      return {
        error: {
          code: ScrapingErrorCode.INVALID_URL,
          message: ScrapingErrorMessages[ScrapingErrorCode.INVALID_URL],
        },
      };
    }

    const response = await fetch(currentUrl, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
      signal,
      redirect: 'manual',
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => {});
      if (!location) {
        return {
          error: {
            code: ScrapingErrorCode.NETWORK_ERROR,
            message: 'Redirect response had no Location header',
          },
        };
      }
      try {
        currentUrl = new URL(location, currentUrl).toString();
      } catch {
        return {
          error: {
            code: ScrapingErrorCode.INVALID_URL,
            message: ScrapingErrorMessages[ScrapingErrorCode.INVALID_URL],
          },
        };
      }
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return {
        error: {
          code: ScrapingErrorCode.NETWORK_ERROR,
          message: `Failed to fetch page: ${response.status}`,
        },
      };
    }

    const contentType = response.headers.get('content-type') || '';
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      await response.body?.cancel().catch(() => {});
      return {
        error: {
          code: ScrapingErrorCode.PARSING_FAILED,
          message: ScrapingErrorMessages[ScrapingErrorCode.PARSING_FAILED],
        },
      };
    }

    const html = await readBodyWithLimit(response, MAX_RESPONSE_BYTES);
    if (html === null) {
      return {
        error: {
          code: ScrapingErrorCode.NETWORK_ERROR,
          message: 'Response exceeded the maximum allowed size',
        },
      };
    }

    return { html, finalUrl: currentUrl };
  }

  return {
    error: {
      code: ScrapingErrorCode.NETWORK_ERROR,
      message: 'Too many redirects',
    },
  };
}

/**
 * Scrapes recipe data from a URL
 * Tries schema.org JSON-LD first, then falls back to HTML parsing
 */
export async function scrapeRecipe(url: string): Promise<ScrapingResult> {
  try {
    const fetched = await fetchHtmlWithSsrfGuard(url);
    if ('error' in fetched) {
      return { success: false, error: fetched.error };
    }
    const { html, finalUrl } = fetched;
    const $ = cheerio.load(html);

    // Try schema.org JSON-LD first (preferred, more reliable)
    let recipe: ScrapedRecipe | null = parseSchemaOrgRecipe($, finalUrl);

    // Fall back to HTML parsing if no JSON-LD found
    if (!recipe) {
      recipe = parseHtmlFallback($, finalUrl);
    }

    if (recipe) {
      return {
        success: true,
        recipe,
      };
    }

    // Could not extract recipe data
    return {
      success: false,
      error: {
        code: ScrapingErrorCode.PARSING_FAILED,
        message: ScrapingErrorMessages[ScrapingErrorCode.PARSING_FAILED],
      },
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return {
        success: false,
        error: {
          code: ScrapingErrorCode.NETWORK_ERROR,
          message: 'Request timed out. The site might be slow or blocked.',
        },
      };
    }

    logError('scrapeRecipe', error);
    return {
      success: false,
      error: {
        code: ScrapingErrorCode.NETWORK_ERROR,
        message: ScrapingErrorMessages[ScrapingErrorCode.NETWORK_ERROR],
      },
    };
  }
}

// Re-export types for convenience
export type { ScrapedRecipe, ScrapingResult, ScrapingError } from './types';
export { ScrapingErrorCode, ScrapingErrorMessages } from './types';
