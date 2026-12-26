import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Request, Response } from "express";

function redactSecrets(text: string): string {
  return text
    .replace(/mongodb(\+srv)?:\/\/[^\s"']+/gi, "[REDACTED_MONGODB_URI]")
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, "[REDACTED_JWT]")
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, "$1[REDACTED_TOKEN]");
}

interface HttpLikeError extends Error {
  status?: unknown;
  statusCode?: unknown;
  code?: unknown;
  expose?: unknown;
}

function extractClientStatus(err: HttpLikeError): number | null {
  const raw =
    typeof err.statusCode === "number"
      ? err.statusCode
      : typeof err.status === "number"
        ? err.status
        : null;
  if (raw !== null && Number.isInteger(raw) && raw >= 400 && raw < 500) {
    return raw;
  }
  return null;
}

function isClientAbortError(err: Error): boolean {
  const httpErr = err as HttpLikeError;
  if (
    httpErr.code === "ECONNABORTED" ||
    httpErr.code === "ECONNRESET" ||
    httpErr.code === "ERR_STREAM_PREMATURE_CLOSE"
  ) {
    return true;
  }
  const msg = err.message.trim().toLowerCase();
  if (msg === "aborted" || msg === "request aborted") {
    return true;
  }
  return typeof err.stack === "string" && err.stack.includes("abortIncoming");
}

function isDatabaseConnectivityError(err: Error): boolean {
  const name = err.name ?? "";
  if (
    name === "MongooseServerSelectionError" ||
    name === "MongoServerSelectionError" ||
    name === "MongoNetworkError" ||
    name === "MongoNetworkTimeoutError"
  ) {
    return true;
  }
  const msg = err.message ?? "";
  return (
    msg.includes("Could not connect to any servers in your MongoDB Atlas cluster") ||
    msg.includes("tlsv1 alert internal error") ||
    msg.includes("ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR")
  );
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly isProduction: boolean) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const safePath = (request.originalUrl || request.url || "/").split("?")[0];

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = "Internal server error";
    let error = "Internal Server Error";
    let isClientDisconnect = false;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === "string") {
        message = redactSecrets(body);
        error = HttpStatus[status] ?? "Error";
      } else if (body && typeof body === "object") {
        const record = body as { message?: unknown; error?: unknown };
        if (typeof record.message === "string") {
          message = redactSecrets(record.message);
        } else if (Array.isArray(record.message)) {
          message = record.message.map((item) => redactSecrets(String(item)));
        } else {
          message = redactSecrets(exception.message);
        }

        if (typeof record.error === "string") {
          error = record.error;
        } else {
          error = HttpStatus[status] ?? "Error";
        }
      }
    } else if (exception instanceof Error) {
      if (isClientAbortError(exception)) {
        isClientDisconnect = true;
        status = extractClientStatus(exception as HttpLikeError) ?? 499;
        message = "Client closed the request before completion.";
        error = "Client Closed Request";
      } else if (isDatabaseConnectivityError(exception)) {
        status = HttpStatus.SERVICE_UNAVAILABLE;
        message = "Database service is temporarily unavailable. Please try again shortly.";
        error = "Service Unavailable";
      } else {
        const httpClientStatus = extractClientStatus(exception as HttpLikeError);
        if (httpClientStatus !== null) {
          status = httpClientStatus;
          message = redactSecrets(exception.message) || (HttpStatus[status] ?? "Bad Request");
          error = HttpStatus[status] ?? "Bad Request";
        } else {
          // Never expose internal error details or stack traces in production responses.
          message = this.isProduction ? "Internal server error" : redactSecrets(exception.message);
          error = "Internal Server Error";
        }
      }
    }

    if (isClientDisconnect) {
      this.logger.warn(`${request.method} ${safePath} -> ${status}: Client connection aborted`);
    } else if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const logMessage =
        exception instanceof Error ? redactSecrets(exception.message) : "Unexpected error";
      this.logger.error(`${request.method} ${request.originalUrl} -> ${status}: ${logMessage}`);
    }

    if (response.headersSent || response.writableEnded || response.destroyed) {
      return;
    }

    response.status(status).json({
      statusCode: status,
      message,
      error,
      timestamp: new Date().toISOString(),
      path: safePath,
    });
  }
}
