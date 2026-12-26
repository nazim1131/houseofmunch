import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Request } from "express";
import { Permission } from "../../common/enums/permission.enum";
import { AccountStatus, Role } from "../../common/enums/role.enum";
import { UsersService } from "../../users/users.service";
import { AuthenticatedUser, PERMISSIONS_KEY, ROLES_KEY } from "../decorators/auth.decorators";
import { ACCESS_COOKIE_NAME, AuthTokenService } from "../services/auth-token.service";
import { SessionService } from "../services/session.service";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly tokenService: AuthTokenService,
    private readonly sessionService: SessionService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<
      Request & {
        user?: AuthenticatedUser;
        cookies?: Record<string, string | undefined>;
      }
    >();

    const token = this.extractAccessToken(req);
    if (!token) {
      throw new UnauthorizedException("Authentication required.");
    }

    const payload = await this.tokenService.verifyAccessToken(token);
    const sessionActive = await this.sessionService.isSessionActive(payload.sid);
    if (!sessionActive) {
      throw new UnauthorizedException("Session has expired or been revoked.");
    }

    const user = await this.usersService.findById(payload.sub);
    if (!user || user.status !== AccountStatus.ACTIVE || user.role !== payload.role) {
      throw new UnauthorizedException("Account is unavailable or unauthorized.");
    }

    req.user = {
      id: String(user._id),
      name: user.name,
      role: user.role,
      permissions: user.permissions ?? [],
      sessionId: payload.sid,
    };

    return true;
  }

  private extractAccessToken(
    req: Request & { cookies?: Record<string, string | undefined> },
  ): string | null {
    const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME];
    if (typeof cookieToken === "string" && cookieToken.trim().length > 0) {
      return cookieToken.trim();
    }

    const authHeader = req.headers.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      return token.length > 0 ? token : null;
    }

    return null;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = req.user;
    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException("Insufficient role permissions for this resource.");
    }

    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = req.user;
    if (!user) {
      throw new ForbiddenException("Insufficient permissions.");
    }

    const granted = new Set(user.permissions);
    const hasAll = requiredPermissions.every((perm) => granted.has(perm));
    if (!hasAll) {
      throw new ForbiddenException("Missing required permission for this action.");
    }

    return true;
  }
}
