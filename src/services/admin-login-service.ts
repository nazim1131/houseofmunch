import { loginData } from "@/mocks/admin-login";

/** Frontend-only demo boundary. Every read returns an independent editable copy. */
export const loginService = { get: () => structuredClone(loginData) };
