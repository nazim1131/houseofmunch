import type { NextFunction, Request, Response } from "express";
import { createCsrfOriginMiddleware } from "./csrf-origin.middleware";

function makeReq(overrides: {
  method?: string;
  originalUrl?: string;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
}): Request {
  return {
    method: overrides.method ?? "POST",
    originalUrl: overrides.originalUrl ?? "/api/v1/orders/checkout",
    url: overrides.originalUrl ?? "/api/v1/orders/checkout",
    headers: overrides.headers ?? {},
    cookies: overrides.cookies ?? {},
  } as unknown as Request;
}

function makeRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
}

describe("createCsrfOriginMiddleware (MED-01)", () => {
  const middleware = createCsrfOriginMiddleware([
    "https://order.houseofmunch.in",
    "https://admin.houseofmunch.in",
  ]);

  it("allows cookie-authenticated mutation from a trusted Origin", () => {
    const next = jest.fn() as unknown as NextFunction;
    const res = makeRes();
    middleware(
      makeReq({
        method: "POST",
        cookies: { hom_access: "jwt" },
        headers: { origin: "https://order.houseofmunch.in" },
      }),
      res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("allows cookie-authenticated mutation with trusted Referer when Origin is absent", () => {
    const next = jest.fn() as unknown as NextFunction;
    const res = makeRes();
    middleware(
      makeReq({
        method: "PATCH",
        cookies: { hom_access: "jwt" },
        headers: { referer: "https://admin.houseofmunch.in/orders/123" },
      }),
      res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("rejects cookie-authenticated mutation with untrusted Origin", () => {
    const next = jest.fn() as unknown as NextFunction;
    const res = makeRes();
    middleware(
      makeReq({
        method: "POST",
        cookies: { hom_access: "jwt" },
        headers: { origin: "https://evil.example.com" },
      }),
      res,
      next,
    );
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
  });

  it("rejects cookie-authenticated mutation when Origin and Referer are missing or null", () => {
    for (const headers of [{}, { origin: "null" }, { origin: "not-a-url" }]) {
      const next = jest.fn() as unknown as NextFunction;
      const res = makeRes();
      middleware(
        makeReq({
          method: "DELETE",
          cookies: { hom_refresh: "rt" },
          headers: headers as Record<string, string>,
        }),
        res,
        next,
      );
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(403);
    }
  });

  it("allows safe GET/HEAD/OPTIONS requests with cookies and no Origin", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      const next = jest.fn() as unknown as NextFunction;
      const res = makeRes();
      middleware(makeReq({ method, cookies: { hom_access: "jwt" } }), res, next);
      expect(next).toHaveBeenCalledTimes(1);
    }
  });

  it("allows Bearer-authenticated mobile mutations without cookies or Origin", () => {
    const next = jest.fn() as unknown as NextFunction;
    const res = makeRes();
    middleware(
      makeReq({
        method: "POST",
        headers: { authorization: "Bearer mobile.jwt.token" },
        cookies: {},
      }),
      res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("exempts Razorpay webhook path from cookie CSRF check", () => {
    const next = jest.fn() as unknown as NextFunction;
    const res = makeRes();
    middleware(
      makeReq({
        method: "POST",
        originalUrl: "/api/v1/payments/razorpay/webhook",
        cookies: { hom_access: "jwt" },
      }),
      res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(1);
  });
});
