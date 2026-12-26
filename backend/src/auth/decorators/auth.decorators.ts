import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import { Permission } from "../../common/enums/permission.enum";
import { Role } from "../../common/enums/role.enum";

export const ROLES_KEY = "hom_roles";
export const PERMISSIONS_KEY = "hom_permissions";

export interface AuthenticatedUser {
  id: string;
  name: string;
  role: Role;
  permissions: string[];
  sessionId: string;
}

export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const Permissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
    const req = ctx.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    return req.user;
  },
);
