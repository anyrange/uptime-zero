// Reading a server's certificate without completing a TLS handshake. Workers' `fetch` does not
// expose the peer certificate, so the expiry check opens a plain socket, sends a TLS 1.2
// ClientHello, and reads the server's first flight: in TLS 1.2 the Certificate message travels in
// the clear, before any key exchange, so no cryptography is needed. Then it hangs up.
//
// Limits, shown as "couldn't read" rather than guessed around: a server that speaks only TLS 1.3
// encrypts its certificate (it answers a 1.2-only hello with an alert), and Workers cannot open
// sockets to Cloudflare-proxied addresses at all. Pure, so it is tested on recorded bytes.

const RECORD_HANDSHAKE = 0x16;
const RECORD_ALERT = 0x15;
const HANDSHAKE_SERVER_HELLO = 2;
const HANDSHAKE_CERTIFICATE = 11;
const HANDSHAKE_SERVER_HELLO_DONE = 14;

/** Enough for any real certificate chain; a server that sends more is not answering a hello. */
export const MAX_FLIGHT_BYTES = 64 * 1024;

const u16 = (value: number) => [(value >> 8) & 0xff, value & 0xff];
const u24 = (value: number) => [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
/** A TLS vector: its length in `size` bytes, then its bytes. */
const vector = (size: 1 | 2, bytes: ReadonlyArray<number>) => [
  ...(size === 1 ? [bytes.length] : u16(bytes.length)),
  ...bytes,
];
const extension = (type: number, body: ReadonlyArray<number>) => [...u16(type), ...vector(2, body)];

/** ECDHE (GCM, ChaCha20, CBC) then plain RSA suites: what TLS 1.2 servers commonly accept. */
const CIPHER_SUITES = [
  0xc0_2b, 0xc0_2f, 0xc0_2c, 0xc0_30, 0xcc_a9, 0xcc_a8, 0xc0_09, 0xc0_13, 0xc0_0a, 0xc0_14, 0x00_9c,
  0x00_9d, 0x00_2f, 0x00_35,
];
/** x25519, P-256, P-384. */
const GROUPS = [0x00_1d, 0x00_17, 0x00_18];
/** ECDSA and RSA-PSS and RSA PKCS#1 with SHA-256/384/512, then RSA SHA-1. */
const SIGNATURE_ALGORITHMS = [
  0x04_03, 0x05_03, 0x06_03, 0x08_04, 0x08_05, 0x08_06, 0x04_01, 0x05_01, 0x06_01, 0x02_01,
];

const IP_ADDRESS = /^[\d.]+$|:/;

/**
 * A TLS 1.2 ClientHello for `host`, as one record. It names the host (SNI) so a shared server
 * picks the right certificate; an IP address is sent without one, as browsers do.
 */
export function clientHello(host: string, random: Uint8Array): Uint8Array {
  const sni = IP_ADDRESS.test(host)
    ? []
    : extension(0x00_00, vector(2, [0, ...vector(2, [...new TextEncoder().encode(host)])]));
  const extensions = [
    ...sni,
    extension(0x00_0a, vector(2, GROUPS.flatMap(u16))),
    // Uncompressed points only.
    extension(0x00_0b, vector(1, [0])),
    extension(0x00_0d, vector(2, SIGNATURE_ALGORITHMS.flatMap(u16))),
    // Secure renegotiation, which some servers insist on.
    extension(0xff_01, [0]),
  ].flat();
  const body = [
    // TLS 1.2, and no `supported_versions`, so the server cannot pick 1.3.
    0x03,
    0x03,
    ...random.subarray(0, 32),
    // No session to resume.
    0,
    ...vector(2, CIPHER_SUITES.flatMap(u16)),
    // No compression.
    1,
    0,
    ...vector(2, extensions),
  ];
  const handshake = [1, ...u24(body.length), ...body];
  return new Uint8Array([RECORD_HANDSHAKE, 0x03, 0x01, ...u16(handshake.length), ...handshake]);
}

export type Flight =
  /** The server has not sent enough yet. */
  | { readonly type: "more" }
  /** The leaf certificate, DER. */
  | { readonly type: "certificate"; readonly der: Uint8Array }
  | { readonly type: "failed"; readonly reason: string };

/** Why a server refused the hello, from its alert's description code. */
const alertReason = (description: number | undefined) =>
  description === 70 || description === 40
    ? "The server only speaks TLS 1.3, which encrypts the certificate"
    : `The server refused the handshake (TLS alert ${description ?? "?"})`;

/**
 * Reads what the server sent so far (`bytes`, from the start): its handshake records joined, up
 * to the Certificate message. Called again with more bytes while it answers `more`.
 */
export function readServerFlight(bytes: Uint8Array): Flight {
  const handshake: Array<number> = [];
  let offset = 0;
  while (offset + 5 <= bytes.length) {
    const type = bytes[offset];
    const length = ((bytes[offset + 3] ?? 0) << 8) | (bytes[offset + 4] ?? 0);
    if (type !== RECORD_HANDSHAKE && type !== RECORD_ALERT) {
      return { type: "failed", reason: "The port does not speak TLS" };
    }
    if (offset + 5 + length > bytes.length) {
      break;
    }
    const payload = bytes.subarray(offset + 5, offset + 5 + length);
    if (type === RECORD_ALERT) {
      return { type: "failed", reason: alertReason(payload[1]) };
    }
    handshake.push(...payload);
    offset += 5 + length;
  }

  // Handshake messages may span records, so they are read from the joined payloads.
  let at = 0;
  while (at + 4 <= handshake.length) {
    const type = handshake[at];
    const length =
      ((handshake[at + 1] ?? 0) << 16) | ((handshake[at + 2] ?? 0) << 8) | (handshake[at + 3] ?? 0);
    if (at + 4 + length > handshake.length) {
      break;
    }
    if (type === HANDSHAKE_CERTIFICATE) {
      // A list of certificates, 3-byte lengths each; the first is the server's own.
      const first =
        ((handshake[at + 7] ?? 0) << 16) |
        ((handshake[at + 8] ?? 0) << 8) |
        (handshake[at + 9] ?? 0);
      if (first === 0 || at + 10 + first > at + 4 + length) {
        return { type: "failed", reason: "The server sent no certificate" };
      }
      return {
        type: "certificate",
        der: new Uint8Array(handshake.slice(at + 10, at + 10 + first)),
      };
    }
    if (type === HANDSHAKE_SERVER_HELLO_DONE) {
      return { type: "failed", reason: "The server sent no certificate" };
    }
    if (type === HANDSHAKE_SERVER_HELLO && handshake[at + 4] !== 0x03) {
      return { type: "failed", reason: "Unexpected TLS version" };
    }
    at += 4 + length;
  }
  return bytes.length >= MAX_FLIGHT_BYTES
    ? { type: "failed", reason: "No certificate in the server's answer" }
    : { type: "more" };
}

interface Tlv {
  readonly tag: number;
  /** Where the value starts and ends. */
  readonly start: number;
  readonly end: number;
}

/** One DER element at `offset`. */
const readTlv = (der: Uint8Array, offset: number): Tlv => {
  const tag = der[offset];
  let length = der[offset + 1];
  if (tag === undefined || length === undefined) {
    throw new RangeError("Truncated certificate");
  }
  let start = offset + 2;
  if (length & 0x80) {
    const size = length & 0x7f;
    if (size === 0 || size > 3) {
      throw new RangeError("Unsupported length");
    }
    length = 0;
    for (let index = 0; index < size; index++) {
      length = (length << 8) | (der[start + index] ?? 0);
    }
    start += size;
  }
  if (start + length > der.length) {
    throw new RangeError("Truncated certificate");
  }
  return { tag, start, end: start + length };
};

/** The elements inside a constructed one. */
const children = (der: Uint8Array, parent: Tlv): Array<Tlv> => {
  const items: Array<Tlv> = [];
  for (let offset = parent.start; offset < parent.end;) {
    const item = readTlv(der, offset);
    items.push(item);
    offset = item.end;
  }
  return items;
};

const ascii = (der: Uint8Array, tlv: Tlv) =>
  new TextDecoder().decode(der.subarray(tlv.start, tlv.end));

/** UTCTime (`YYMMDDHHMMSSZ`, years 1950–2049) or GeneralizedTime (`YYYYMMDDHHMMSSZ`). */
const readTime = (der: Uint8Array, tlv: Tlv): number => {
  const text = ascii(der, tlv);
  const match =
    tlv.tag === 0x17
      ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text)
      : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text);
  if (match === null) {
    throw new RangeError("Unsupported time");
  }
  const [year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0] = match
    .slice(1)
    .map(Number);
  const fullYear = tlv.tag === 0x17 ? (year >= 50 ? 1900 + year : 2000 + year) : year;
  return Date.UTC(fullYear, month - 1, day, hour, minute, second);
};

const OID_COMMON_NAME = "55 04 03";
const OID_ORGANIZATION = "55 04 0a";

/** A distinguished name's attributes by OID (hex), for the issuer's name. */
const nameAttributes = (der: Uint8Array, name: Tlv) => {
  const attributes = new Map<string, string>();
  for (const set of children(der, name)) {
    for (const pair of children(der, set)) {
      const [oid, value] = children(der, pair);
      if (oid !== undefined && value !== undefined) {
        const key = Array.from(der.subarray(oid.start, oid.end), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join(" ");
        attributes.set(key, ascii(der, value));
      }
    }
  }
  return attributes;
};

export type CertificateExpiry =
  | { readonly ok: true; readonly expiresAt: number; readonly issuer: string | null }
  | { readonly ok: false; readonly reason: string };

/**
 * When an X.509 certificate stops being valid (`notAfter`) and who issued it, as "Let's Encrypt
 * R11": the issuer's organization and common name, or the name alone when it already starts with
 * the organization's first word.
 */
export function readCertificate(der: Uint8Array): CertificateExpiry {
  try {
    const [tbs] = children(der, readTlv(der, 0));
    if (tbs === undefined) {
      throw new RangeError("Empty certificate");
    }
    const fields = children(der, tbs);
    // An explicit version ([0]) comes first in v3 certificates; then serial, algorithm, issuer.
    const base = fields[0]?.tag === 0xa0 ? 1 : 0;
    const issuer = fields[base + 2];
    const validity = fields[base + 3];
    if (issuer === undefined || validity === undefined) {
      throw new RangeError("Truncated certificate");
    }
    const [, notAfter] = children(der, validity);
    if (notAfter === undefined) {
      throw new RangeError("No expiry");
    }
    const names = nameAttributes(der, issuer);
    const organization = names.get(OID_ORGANIZATION);
    const common = names.get(OID_COMMON_NAME);
    const brand = organization?.split(" ")[0];
    const issuerName =
      common === undefined
        ? (organization ?? null)
        : organization === undefined || (brand !== undefined && common.startsWith(brand))
          ? common
          : `${organization} ${common}`;
    return { ok: true, expiresAt: readTime(der, notAfter), issuer: issuerName };
  } catch {
    return { ok: false, reason: "The certificate could not be parsed" };
  }
}
