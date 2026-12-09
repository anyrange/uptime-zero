import { describe, expect, it } from "vite-plus/test";

import { clientHello, readCertificate, readServerFlight } from "./tls.ts";

// Self-signed certificates made with openssl: issuer O=Test Org, CN=Test CA, valid until
// 2027-01-08 11:59:50 (a UTCTime); and O=Let's Encrypt, CN=R11 until 2052-12-12 11:59:57 (a
// GeneralizedTime, as dates from 2050 are).
const TEST_CA =
  "MIIBfTCCASSgAwIBAgIUWCQ/jMD8Lg33lfAd2iegVg8lwdowCgYIKoZIzj0EAwIwJTERMA8GA1UECgwIVGVzdCBPcmcxEDAOBgNVBAMMB1Rlc3QgQ0EwHhcNMjYxMjA5MTE1OTUwWhcNMjcwMTA4MTE1OTUwWjAlMREwDwYDVQQKDAhUZXN0IE9yZzEQMA4GA1UEAwwHVGVzdCBDQTBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABHHKfF5EwoSGCbmFX9oBRola9ruIyWd9V76rU9ahDVOcDc/jO6pOGiW6rvyv+/ypFF5lHR4oi3GONFgCS5g3BFujMjAwMB0GA1UdDgQWBBQMIJFL6JPi1MkUlgR8aQmr7rNOOTAPBgNVHRMBAf8EBTADAQH/MAoGCCqGSM49BAMCA0cAMEQCIH4F1P+r0TObIeqbtxvS1MSzkJTAXK2czhoS7n7eBWGpAiBLqeMmk3kbRf61kL6vl+E5dcerWOzxn44Zdg+ahze0lQ==";
const LETS_ENCRYPT_2052 =
  "MIIBgjCCASigAwIBAgIUTaKqBXKbeQBeTt9+3yaZ0ZpPuVAwCgYIKoZIzj0EAwIwJjEWMBQGA1UECgwNTGV0J3MgRW5jcnlwdDEMMAoGA1UEAwwDUjExMCAXDTI2MTIwOTExNTk1N1oYDzIwNTIxMjEyMTE1OTU3WjAmMRYwFAYDVQQKDA1MZXQncyBFbmNyeXB0MQwwCgYDVQQDDANSMTEwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAATY+8T4WBw6GN/fB/IPxcP653pH5xVH+RsnMS333IV4mJbDSSUNFOgIGG0gs3BmDEVcQeUcMKtPfmSq17EbgcijozIwMDAdBgNVHQ4EFgQUqeZ9ZZra64dQ64hXzlEnxBrwpTUwDwYDVR0TAQH/BAUwAwEB/zAKBggqhkjOPQQDAgNIADBFAiEAwsGGARbJtknb01uSJY5YUbVKufUYCWvbjO673oLdBe4CIB+73+clC+CJZ6xEt8jt2FeCfCDPx+DKwq/RruCx/yum";

const der = (base64: string) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
const u24 = (value: number) => [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
const message = (type: number, body: ReadonlyArray<number>) => [type, ...u24(body.length), ...body];
const record = (type: number, payload: ReadonlyArray<number>) => [
  type,
  0x03,
  0x03,
  (payload.length >> 8) & 0xff,
  payload.length & 0xff,
  ...payload,
];

/** ServerHello, Certificate (leaf and one more), ServerHelloDone; the Certificate split in two records. */
const flight = () => {
  const leaf = [...der(TEST_CA)];
  const chain = [...der(LETS_ENCRYPT_2052)];
  const certificates = [...u24(leaf.length), ...leaf, ...u24(chain.length), ...chain];
  const certificate = message(11, [...u24(certificates.length), ...certificates]);
  const serverHello = message(2, [0x03, 0x03, ...new Array<number>(32).fill(7), 0, 0xc0, 0x2f, 0]);
  const half = Math.floor(certificate.length / 2);
  return {
    leaf,
    bytes: new Uint8Array([
      ...record(0x16, [...serverHello, ...certificate.slice(0, half)]),
      ...record(0x16, certificate.slice(half)),
      ...record(0x16, message(14, [])),
    ]),
  };
};

describe("clientHello", () => {
  const random = new Uint8Array(32).fill(1);

  it("is one handshake record offering TLS 1.2 and naming the host", () => {
    const hello = clientHello("api.acme.dev", random);
    expect([...hello.subarray(0, 3)]).toEqual([0x16, 0x03, 0x01]);
    expect((hello[3] ?? 0) * 256 + (hello[4] ?? 0)).toBe(hello.length - 5);
    // ClientHello, its length, then client_version 1.2.
    expect(hello[5]).toBe(1);
    expect((hello[6] ?? 0) * 65_536 + (hello[7] ?? 0) * 256 + (hello[8] ?? 0)).toBe(
      hello.length - 9,
    );
    expect([...hello.subarray(9, 11)]).toEqual([0x03, 0x03]);
    expect(new TextDecoder().decode(hello)).toContain("api.acme.dev");
  });

  it("sends no server name for an IP address", () => {
    const named = clientHello("one.one.one.one", random);
    const address = clientHello("1.1.1.1", random);
    expect(named.length - address.length).toBe("one.one.one.one".length + 9);
  });
});

describe("readServerFlight", () => {
  it("waits for more until the Certificate message is complete", () => {
    const { bytes } = flight();
    expect(readServerFlight(bytes.subarray(0, 3))).toEqual({ type: "more" });
    expect(readServerFlight(bytes.subarray(0, 120))).toEqual({ type: "more" });
  });

  it("finds the leaf certificate across records", () => {
    const { bytes, leaf } = flight();
    const read = readServerFlight(bytes);
    expect(read.type).toBe("certificate");
    expect(read.type === "certificate" ? [...read.der] : []).toEqual(leaf);
  });

  it("explains a TLS 1.3-only server's protocol_version alert", () => {
    expect(readServerFlight(new Uint8Array(record(0x15, [2, 70])))).toEqual({
      type: "failed",
      reason: "The server only speaks TLS 1.3, which encrypts the certificate",
    });
  });

  it("turns away a port that does not speak TLS", () => {
    expect(readServerFlight(new TextEncoder().encode("SSH-2.0-OpenSSH_9.6\r\n"))).toEqual({
      type: "failed",
      reason: "The port does not speak TLS",
    });
  });

  it("explains a flight without a certificate", () => {
    expect(readServerFlight(new Uint8Array(record(0x16, message(14, []))))).toEqual({
      type: "failed",
      reason: "The server sent no certificate",
    });
  });
});

describe("readCertificate", () => {
  it("reads a UTCTime notAfter and names the issuer", () => {
    expect(readCertificate(der(TEST_CA))).toEqual({
      ok: true,
      expiresAt: Date.UTC(2027, 0, 8, 11, 59, 50),
      issuer: "Test CA",
    });
  });

  it("reads a GeneralizedTime notAfter and joins organization and name", () => {
    expect(readCertificate(der(LETS_ENCRYPT_2052))).toEqual({
      ok: true,
      expiresAt: Date.UTC(2052, 11, 12, 11, 59, 57),
      issuer: "Let's Encrypt R11",
    });
  });

  it("fails on bytes that are not a certificate", () => {
    expect(readCertificate(new Uint8Array([0x30, 0x82, 0xff]))).toEqual({
      ok: false,
      reason: "The certificate could not be parsed",
    });
  });
});
