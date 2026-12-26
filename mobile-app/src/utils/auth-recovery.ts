export type RestoreFailureOutcome = "offline" | "unauthorized" | "forbidden";

export function classifyRestoreFailure(error: {
  status?: number;
  isNetworkError?: boolean;
  isUnauthorized?: boolean;
  isForbidden?: boolean;
}): RestoreFailureOutcome {
  const status = error.status ?? 0;
  if (error.isNetworkError || status === 0 || status >= 500) {
    return "offline";
  }
  if (error.isForbidden || status === 403) {
    return "forbidden";
  }
  if (error.isUnauthorized || status === 401) {
    return "unauthorized";
  }
  return "offline";
}
