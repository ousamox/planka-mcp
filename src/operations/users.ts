/**
 * User operations for PLANKA API.
 */
import { plankaClient } from "../client.js";
import { User, UserSchema } from "../schemas/entities.js";
import { SingleItemResponse } from "../schemas/responses.js";

const UserResponse = SingleItemResponse(UserSchema);

let currentUserCache: User | null = null;

/**
 * Get the user the MCP server is authenticated as (PLANKA_AGENT_EMAIL).
 * The result is cached for the lifetime of the process.
 */
export async function getCurrentUser(): Promise<User> {
  if (currentUserCache) {
    return currentUserCache;
  }

  const response = await plankaClient.get<unknown>("/api/users/me");
  const parsed = UserResponse.parse(response);
  currentUserCache = parsed.item;
  return currentUserCache;
}
