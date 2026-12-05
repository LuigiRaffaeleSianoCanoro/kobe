import assert from "node:assert/strict";
import test from "node:test";
import {
  assertDatabasePasswordNotDefault,
  databaseUrlWithSsl,
  isLocalHost,
  refusePlainHttpPasswordAuth,
  requestIsSecure,
} from "./env-security.ts";

const saved = { nodeEnv: process.env.NODE_ENV, allowHttp: process.env.KOBE_ALLOW_HTTP };

function restore() {
  if (saved.nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = saved.nodeEnv;
  if (saved.allowHttp === undefined) delete process.env.KOBE_ALLOW_HTTP;
  else process.env.KOBE_ALLOW_HTTP = saved.allowHttp;
}

test("production rejects the public default database password", () => {
  process.env.NODE_ENV = "production";
  try {
    assert.throws(
      () => assertDatabasePasswordNotDefault("postgresql://kobe:kobe@db:5432/kobe"),
      /default database password/,
    );
    assert.doesNotThrow(() => assertDatabasePasswordNotDefault("postgresql://kobe:secret@db:5432/kobe"));
  } finally {
    restore();
  }
});

test("remote database URLs gain sslmode=require when missing", () => {
  const url = new URL("postgresql://user:pass@ep-cool.neon.tech/neondb");
  assert.equal(databaseUrlWithSsl(url), "postgresql://user:pass@ep-cool.neon.tech/neondb?sslmode=require");
  const internal = new URL("postgresql://kobe:secret@db:5432/kobe");
  assert.equal(databaseUrlWithSsl(internal), "postgresql://kobe:secret@db:5432/kobe");
});

test("password auth over plain HTTP is allowed on loopback only in production", () => {
  process.env.NODE_ENV = "production";
  delete process.env.KOBE_ALLOW_HTTP;
  try {
    assert.equal(
      refusePlainHttpPasswordAuth({ host: "kobe.example.com:3000", urlProtocol: "http:" })?.status,
      403,
    );
    assert.equal(refusePlainHttpPasswordAuth({ host: "localhost:3000", urlProtocol: "http:" }), null);
    assert.equal(
      refusePlainHttpPasswordAuth({ host: "kobe.example.com:3000", forwardedProto: "https", urlProtocol: "http:" }),
      null,
    );
    process.env.KOBE_ALLOW_HTTP = "1";
    assert.equal(refusePlainHttpPasswordAuth({ host: "kobe.example.com:3000", urlProtocol: "http:" }), null);
  } finally {
    restore();
  }
});

test("requestIsSecure honors x-forwarded-proto", () => {
  assert.equal(requestIsSecure({ forwardedProto: "https,http", urlProtocol: "http:" }), true);
  assert.equal(isLocalHost("127.0.0.1:3000"), true);
});