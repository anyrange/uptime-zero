import { describe, expect, it } from "vite-plus/test";

import { registrableDomain } from "./domain.ts";

describe("registrableDomain", () => {
  it("keeps the last two labels", () => {
    expect(registrableDomain("api.acme.dev")).toBe("acme.dev");
    expect(registrableDomain("a.b.c.Example.COM.")).toBe("example.com");
    expect(registrableDomain("example.com")).toBe("example.com");
  });

  it("keeps three under a suffix registered at the third level", () => {
    expect(registrableDomain("www.shop.acme.co.uk")).toBe("acme.co.uk");
    expect(registrableDomain("api.acme.com.au")).toBe("acme.com.au");
    expect(registrableDomain("co.uk")).toBeNull();
  });

  it("has none for addresses and single labels", () => {
    expect(registrableDomain("1.1.1.1")).toBeNull();
    expect(registrableDomain("[2606:4700::1111]")).toBeNull();
    expect(registrableDomain("2606:4700::1111")).toBeNull();
    expect(registrableDomain("localhost")).toBeNull();
  });
});
