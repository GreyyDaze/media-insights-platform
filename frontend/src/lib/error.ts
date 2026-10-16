import { ApiError } from "@/api/client";

export function errorMessage(error: unknown): string | null {
  if (!error) return null;
  if (error instanceof ApiError) return `API error (${error.status}): ${error.message}`;
  if (error instanceof Error) return error.message;
  return "Something went wrong while loading data.";
}
