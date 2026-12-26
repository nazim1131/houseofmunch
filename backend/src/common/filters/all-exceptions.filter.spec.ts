import { ArgumentsHost, HttpException, HttpStatus } from "@nestjs/common";
import { AllExceptionsFilter } from "./all-exceptions.filter";

function createMockHost(
  url = "/api/v1/health/test",
  resState: { headersSent?: boolean; writableEnded?: boolean; destroyed?: boolean } = {},
) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({
        status,
        headersSent: Boolean(resState.headersSent),
        writableEnded: Boolean(resState.writableEnded),
        destroyed: Boolean(resState.destroyed),
      }),
      getRequest: () => ({ method: "GET", originalUrl: url }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe("AllExceptionsFilter", () => {
  it("masks unknown error internals in production mode", () => {
    const filter = new AllExceptionsFilter(true);
    const { host, status, json } = createMockHost("/api/v1/broken?token=secret");

    filter.catch(new Error("Internal detail with mongodb+srv://user:pass@host/db"), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: "Internal server error",
        error: "Internal Server Error",
        path: "/api/v1/broken",
      }),
    );
  });

  it("redacts MongoDB URIs even on non-production HTTP exceptions", () => {
    const filter = new AllExceptionsFilter(false);
    const { host, status, json } = createMockHost("/api/v1/bad");

    filter.catch(
      new HttpException("Failed on mongodb+srv://admin:secretpass@cluster.net/db", 400),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    const payload = json.mock.calls[0]?.[0] as { message: string };
    expect(payload.message).toContain("[REDACTED_MONGODB_URI]");
    expect(payload.message).not.toContain("secretpass");
  });

  it("maps body-parser / raw-body client abort errors without logging misleading 500s", () => {
    const filter = new AllExceptionsFilter(false);
    const loggerErrorSpy = jest
      .spyOn((filter as unknown as { logger: { error: jest.Mock } }).logger, "error")
      .mockImplementation(() => {});
    const loggerWarnSpy = jest
      .spyOn((filter as unknown as { logger: { warn: jest.Mock } }).logger, "warn")
      .mockImplementation(() => {});

    const abortErr = Object.assign(new Error("request aborted"), {
      code: "ECONNABORTED",
      status: 400,
      statusCode: 400,
    });
    const { host, status, json } = createMockHost("/api/v1/auth/customer/register");

    filter.catch(abortErr, host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: "Client Closed Request",
        path: "/api/v1/auth/customer/register",
      }),
    );
    expect(loggerErrorSpy).not.toHaveBeenCalled();
    expect(loggerWarnSpy).toHaveBeenCalledTimes(1);
  });

  it("maps raw Node socket abortIncoming disconnects to 499 and skips writing to closed responses", () => {
    const filter = new AllExceptionsFilter(false);
    const loggerErrorSpy = jest
      .spyOn((filter as unknown as { logger: { error: jest.Mock } }).logger, "error")
      .mockImplementation(() => {});
    jest
      .spyOn((filter as unknown as { logger: { warn: jest.Mock } }).logger, "warn")
      .mockImplementation(() => {});

    const socketAbort = new Error("aborted");
    socketAbort.stack =
      "Error: aborted\n    at abortIncoming (node:_http_server:942:17)\n    at socketOnClose (node:_http_server:935:17)";
    const { host, status } = createMockHost("/api/v1/auth/customer/register", { destroyed: true });

    filter.catch(socketAbort, host);

    expect(status).not.toHaveBeenCalled();
    expect(loggerErrorSpy).not.toHaveBeenCalled();
  });

  it("preserves 4xx http-errors status codes such as malformed JSON payloads", () => {
    const filter = new AllExceptionsFilter(true);
    const syntaxErr = Object.assign(new SyntaxError("Unexpected token"), {
      status: 400,
      statusCode: 400,
    });
    const { host, status, json } = createMockHost("/api/v1/auth/customer/register");

    filter.catch(syntaxErr, host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        path: "/api/v1/auth/customer/register",
      }),
    );
  });

  it("maps MongoDB Atlas TLS/network errors to 503 Service Unavailable without leaking OpenSSL details", () => {
    const filter = new AllExceptionsFilter(false);
    jest
      .spyOn((filter as unknown as { logger: { error: jest.Mock } }).logger, "error")
      .mockImplementation(() => {});

    const mongoTlsErr = Object.assign(
      new Error(
        "9C390000:error:0A000438:SSL routines:ssl3_read_bytes:tlsv1 alert internal error:openssl\\ssl\\record\\rec_layer_s3.c:918:SSL alert number 80",
      ),
      { name: "MongoNetworkError" },
    );
    const { host, status, json } = createMockHost("/api/v1/auth/customer/otp/verify");

    filter.catch(mongoTlsErr, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 503,
        message: "Database service is temporarily unavailable. Please try again shortly.",
        error: "Service Unavailable",
        path: "/api/v1/auth/customer/otp/verify",
      }),
    );
  });
});
