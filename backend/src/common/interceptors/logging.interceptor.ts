import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from "@nestjs/common";
import { Request, Response } from "express";
import { Observable } from "rxjs";
import { finalize } from "rxjs/operators";

/**
 * Structured HTTP request logger capturing method, URL path, status code, and duration.
 * Explicitly avoids logging bodies, cookies, authorization headers, OTPs, or secrets.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger("HTTP");

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const startedAt = Date.now();
    const safeUrl = (req.originalUrl || req.url || "/").split("?")[0];

    return next.handle().pipe(
      finalize(() => {
        const durationMs = Date.now() - startedAt;
        this.logger.log(
          JSON.stringify({
            method: req.method,
            url: safeUrl,
            statusCode: res.statusCode,
            durationMs,
          }),
        );
      }),
    );
  }
}
