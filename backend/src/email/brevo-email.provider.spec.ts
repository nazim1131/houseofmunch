import { ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BrevoEmailProvider } from "./brevo-email.provider";

describe("BrevoEmailProvider", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function makeProvider(values: Record<string, string>) {
    const configService = {
      get: (key: string) => values[key],
    } as unknown as ConfigService;
    return new BrevoEmailProvider(configService);
  }

  it("reports unconfigured and rejects honestly with 503 when credentials are missing", async () => {
    const provider = makeProvider({
      "email.brevoApiKey": "",
      "email.brevoSenderEmail": "",
      "email.brevoSenderName": "House Of Munch",
    });

    expect(provider.isConfigured()).toBe(false);
    await expect(
      provider.sendTransactionalEmail({
        toEmail: "customer@example.in",
        toName: "Customer",
        subject: "Verify",
        htmlContent: "<p>123456</p>",
        textContent: "123456",
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it("posts formatted transactional email payload to Brevo v3 API when configured", async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const provider = makeProvider({
      "email.brevoApiKey": "xkeysib-test-key-value",
      "email.brevoSenderEmail": "noreply@houseofmunch.in",
      "email.brevoSenderName": "House Of Munch",
    });

    expect(provider.isConfigured()).toBe(true);

    await provider.sendTransactionalEmail({
      toEmail: "aarav@example.in",
      toName: "Aarav Sharma",
      subject: "Verify your House Of Munch email address",
      htmlContent: "<p>Code</p>",
      textContent: "Code",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "api-key": "xkeysib-test-key-value",
      "Content-Type": "application/json",
    });
    const parsed = JSON.parse(String(init.body));
    expect(parsed).toMatchObject({
      sender: { email: "noreply@houseofmunch.in", name: "House Of Munch" },
      to: [{ email: "aarav@example.in", name: "Aarav Sharma" }],
      subject: "Verify your House Of Munch email address",
    });
  });

  it("logs sanitized Brevo error details without exposing secrets and supports /v3/account diagnostic", async () => {
    const provider = makeProvider({
      BREVO_API_KEY: "xkeysib-test-key-value",
      "email.brevoApiKey": "xkeysib-test-key-value",
      "email.brevoSenderEmail": "noreply@houseofmunch.in",
      "email.brevoSenderName": "House Of Munch",
    });

    const loggerErrorSpy = jest
      .spyOn((provider as unknown as { logger: { error: (msg: string) => void } }).logger, "error")
      .mockImplementation(() => {});

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () =>
        JSON.stringify({
          code: "unauthorized",
          message: "We have detected you are using an unrecognised IP address 49.36.211.22",
        }),
    }) as unknown as typeof fetch;

    await expect(
      provider.sendTransactionalEmail({
        toEmail: "aarav@example.in",
        subject: "Test",
        htmlContent: "<p>hi</p>",
        textContent: "hi",
      }),
    ).rejects.toThrow("Unable to send verification email right now. Please try again shortly.");

    expect(loggerErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining("HTTP 401 (code=unauthorized: We have detected"),
    );
    expect(loggerErrorSpy).not.toHaveBeenCalledWith(expect.stringContaining("xkeysib-test-key"));

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      text: async () =>
        JSON.stringify({
          code: "permission_denied",
          message: 'api key is not authorized for resource "account"',
        }),
    }) as unknown as typeof fetch;

    const accountCheck = await provider.validateAccountConnectivity();
    expect(accountCheck).toMatchObject({
      status: 403,
      ok: false,
      code: "permission_denied",
    });

    const abortErr = new Error("aborted");
    abortErr.name = "AbortError";
    global.fetch = jest.fn().mockRejectedValue(abortErr) as unknown as typeof fetch;

    await expect(
      provider.sendTransactionalEmail({
        toEmail: "aarav@example.in",
        subject: "Test",
        htmlContent: "<p>hi</p>",
        textContent: "hi",
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });
});
