/**
 * Card operations for PLANKA API.
 */
import { plankaClient } from "../client.js";
import {
  Card,
  TaskList,
  Task,
  Comment,
  Label,
  CardLabel,
  CardMembership,
  Attachment,
  User,
} from "../schemas/entities.js";
import {
  CreateCardSchema,
  UpdateCardSchema,
  MoveCardSchema,
  CreateCardInput,
  UpdateCardInput,
  MoveCardInput,
} from "../schemas/requests.js";
import {
  CardResponse,
  CardIncludedSchema,
  CardMembershipResponse,
} from "../schemas/responses.js";
import { PlankaError } from "../errors.js";

/**
 * Card details with all related entities.
 */
export interface CardDetails {
  card: Card;
  taskLists: TaskList[];
  tasks: Task[];
  comments: Comment[];
  labels: Label[];
  cardLabels: CardLabel[];
  cardMemberships: CardMembership[];
  users: User[];
  attachments: Attachment[];
}

/**
 * Create a new card in a list.
 */
export async function createCard(input: CreateCardInput): Promise<Card> {
  const validated = CreateCardSchema.parse(input);

  const response = await plankaClient.post<unknown>(
    `/api/lists/${validated.listId}/cards`,
    {
      name: validated.name,
      description: validated.description,
      position: validated.position,
      type: validated.type, // Required for PLANKA 2.0
      dueDate: validated.dueDate,
    }
  );

  const parsed = CardResponse.parse(response);
  return parsed.item;
}

/**
 * Get a card by ID with all related entities.
 */
export async function getCard(cardId: string): Promise<CardDetails> {
  const response = await plankaClient.get<unknown>(`/api/cards/${cardId}`);
  const parsed = CardResponse.parse(response);
  const included = CardIncludedSchema.parse(
    (response as Record<string, unknown>).included || {}
  );

  return {
    card: parsed.item,
    taskLists: (included.taskLists || []).sort((a, b) => a.position - b.position),
    tasks: (included.tasks || []).sort((a, b) => a.position - b.position),
    comments: (included.comments || []).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
    labels: included.labels || [],
    cardLabels: included.cardLabels || [],
    cardMemberships: included.cardMemberships || [],
    users: included.users || [],
    attachments: included.attachments || [],
  };
}

/**
 * Update a card's properties.
 */
export async function updateCard(
  cardId: string,
  input: UpdateCardInput
): Promise<Card> {
  const validated = UpdateCardSchema.parse(input);

  const response = await plankaClient.patch<unknown>(
    `/api/cards/${cardId}`,
    validated
  );

  const parsed = CardResponse.parse(response);
  return parsed.item;
}

/**
 * Move a card to a different list/position.
 */
export async function moveCard(input: MoveCardInput): Promise<Card> {
  const validated = MoveCardSchema.parse(input);

  const updatePayload: Record<string, unknown> = {
    listId: validated.listId,
    position: validated.position,
  };

  if (validated.boardId) {
    updatePayload.boardId = validated.boardId;
  }

  const response = await plankaClient.patch<unknown>(
    `/api/cards/${validated.cardId}`,
    updatePayload
  );

  const parsed = CardResponse.parse(response);
  return parsed.item;
}

/**
 * Delete a card.
 */
export async function deleteCard(cardId: string): Promise<void> {
  await plankaClient.delete(`/api/cards/${cardId}`);
}

/**
 * Add a user as a member (assignee) of a card.
 * Idempotent: if the user is already a member, resolves without error.
 * @returns true if the membership was created, false if it already existed.
 */
export async function addCardMember(
  cardId: string,
  userId: string
): Promise<boolean> {
  try {
    const response = await plankaClient.post<unknown>(
      `/api/cards/${cardId}/card-memberships`,
      { userId }
    );
    CardMembershipResponse.parse(response);
    return true;
  } catch (error) {
    // 409 Conflict: "User already card member"
    if (error instanceof PlankaError && error.status === 409) {
      return false;
    }
    throw error;
  }
}

/**
 * Remove a user from the members (assignees) of a card.
 * Idempotent: if the user is not a member, resolves without error.
 * @returns true if the membership was removed, false if there was none.
 */
export async function removeCardMember(
  cardId: string,
  userId: string
): Promise<boolean> {
  try {
    await plankaClient.delete(
      `/api/cards/${cardId}/card-memberships/userId:${userId}`
    );
    return true;
  } catch (error) {
    // 404 is returned both for "Card not found" and "User not card member".
    // Re-check the card so a missing card still surfaces as an error.
    if (error instanceof PlankaError && error.status === 404) {
      await getCard(cardId);
      return false;
    }
    throw error;
  }
}
