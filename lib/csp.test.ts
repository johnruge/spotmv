import { expect, test } from "vitest";
import { contentSecurityPolicy } from "./csp";

test("production allows only scripts with the request's nonce", () => {
  const policy = contentSecurityPolicy("abc123", false);

  expect(policy).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic';");
  expect(policy).not.toContain("unsafe-");
});
