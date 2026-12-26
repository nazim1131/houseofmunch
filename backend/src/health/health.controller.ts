import { Controller, Get, HttpStatus, Res } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { Response } from "express";
import { HealthResponse, HealthService, ReadinessResponse } from "./health.service";

@ApiTags("Health")
@SkipThrottle()
@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: "Liveness check reporting API and database status" })
  @ApiResponse({ status: 200, description: "Application process is running." })
  getHealth(): HealthResponse {
    return this.healthService.getLiveness();
  }

  @Get("ready")
  @ApiOperation({
    summary: "Readiness check verifying required runtime dependencies (MongoDB)",
  })
  @ApiResponse({ status: 200, description: "All required dependencies are connected and ready." })
  @ApiResponse({
    status: 503,
    description: "Required dependencies (such as MongoDB) are not configured or connected.",
  })
  getReadiness(@Res() res: Response): void {
    const { ready, body }: { ready: boolean; body: ReadinessResponse } =
      this.healthService.getReadiness();
    res.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).json(body);
  }
}
