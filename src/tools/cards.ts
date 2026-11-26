/**
 * Card tools for PLANKA MCP server.
 */
import {
  createCard,
  getCard,
  updateCard,
  moveCard,
  deleteCard,
  addCardMember,
  removeCardMember,
} from "../operations/cards.js";
import { getCurrentUser } from "../operations/users.js";
import { createTasks } from "../operations/tasks.js";
import { addLabelToCard } from "../operations/labels.js";
import { PlankaError } from "../errors.js";

/**
 * Tool: planka_create_card
 * Create a new card on a board.
 */
export const createCardTool = {
  name: "planka_create_card",
  description:
    "Create a new card on a board. Optionally add tasks (checklist items) at the same time, and assign the card to the connected user (assignToMe).",
  inputSchema: {
    type: "object" as const,
    properties: {
      listId: {
        type: "string",
        description: "The list to create the card in",
      },
      name: {
        type: "string",
        description: "Card title",
      },
      description: {
        type: "string",
        description: "Card description (markdown supported)",
      },
      tasks: {
        type: "array",
        items: { type: "string" },
        description: "Optional: Task names to add as a checklist",
      },
      dueDate: {
        type: "string",
        description: "Due date in ISO format",
      },
      labelIds: {
        type: "array",
        items: { type: "string" },
        description: "Optional: Label IDs to attach",
      },
      assignToMe: {
        type: "boolean",
        description:
          "Optional: Add the connected user (the PLANKA account this MCP is logged in as) as a member of the card",
      },
    },
    required: ["listId", "name"],
  },
  handler: async (params: {
    listId: string;
    name: string;
    description?: string;
    tasks?: string[];
    dueDate?: string;
    labelIds?: string[];
    assignToMe?: boolean;
  }) => {
    try {
      // Create the card
      const card = await createCard({
        listId: params.listId,
        name: params.name,
        description: params.description,
        dueDate: params.dueDate,
      });

      // Add tasks if provided
      if (params.tasks && params.tasks.length > 0) {
        await createTasks({
          cardId: card.id,
          tasks: params.tasks.map((name) => ({ name })),
        });
      }

      // Add labels if provided
      let labelsAttached = 0;
      const labelErrors: string[] = [];
      if (params.labelIds && params.labelIds.length > 0) {
        for (const labelId of params.labelIds) {
          try {
            await addLabelToCard({ cardId: card.id, labelId });
            labelsAttached++;
          } catch (error) {
            // Track failed labels but continue
            labelErrors.push(labelId);
          }
        }
      }

      // Assign to the connected user if requested
      let assignedTo: { id: string; name: string } | undefined;
      let assignError: string | undefined;
      if (params.assignToMe) {
        try {
          const me = await getCurrentUser();
          await addCardMember(card.id, me.id);
          assignedTo = { id: me.id, name: me.name };
        } catch (error) {
          // Card is already created: report the failure instead of throwing
          assignError =
            error instanceof Error ? error.message : "Unknown error";
        }
      }

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                success: true,
                card: {
                  id: card.id,
                  name: card.name,
                  listId: card.listId,
                },
                tasksCreated: params.tasks?.length || 0,
                labelsAttached,
                ...(labelErrors.length > 0 && { labelErrors }),
                ...(assignedTo && { assignedTo }),
                ...(assignError && { assignError }),
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      if (error instanceof PlankaError) {
        return {
          content: [{ type: "text" as const, text: `Error: ${error.message}` }],
          isError: true,
        };
      }
      throw error;
    }
  },
};

/**
 * Tool: planka_get_card
 * Get full details of a card.
 */
export const getCardTool = {
  name: "planka_get_card",
  description:
    "Get full details of a card including tasks, comments, labels, and attachments.",
  inputSchema: {
    type: "object" as const,
    properties: {
      cardId: {
        type: "string",
        description: "The card ID",
      },
    },
    required: ["cardId"],
  },
  handler: async (params: { cardId: string }) => {
    try {
      const details = await getCard(params.cardId);

      const formatted = {
        card: {
          id: details.card.id,
          name: details.card.name,
          description: details.card.description,
          listId: details.card.listId,
          boardId: details.card.boardId,
          dueDate: details.card.dueDate,
          isCompleted: details.card.isCompleted,
          createdAt: details.card.createdAt,
        },
        tasks: details.tasks.map((t) => ({
          id: t.id,
          name: t.name,
          isCompleted: t.isCompleted,
          assigneeUserId: t.assigneeUserId ?? null,
        })),
        comments: details.comments.map((c) => ({
          id: c.id,
          text: c.text,
          createdAt: c.createdAt,
        })),
        members: details.cardMemberships.map((cm) => {
          const user = details.users.find((u) => u.id === cm.userId);
          return {
            id: cm.userId,
            name: user?.name,
            username: user?.username,
          };
        }),
        labels: details.cardLabels.map((cl) => {
          const label = details.labels.find((l) => l.id === cl.labelId);
          return {
            id: cl.labelId,
            name: label?.name,
            color: label?.color,
          };
        }),
        attachments: details.attachments.map((a) => ({
          id: a.id,
          name: a.name,
        })),
      };

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(formatted, null, 2),
          },
        ],
      };
    } catch (error) {
      if (error instanceof PlankaError) {
        return {
          content: [{ type: "text" as const, text: `Error: ${error.message}` }],
          isError: true,
        };
      }
      throw error;
    }
  },
};

/**
 * Tool: planka_update_card
 * Update a card's properties.
 */
export const updateCardTool = {
  name: "planka_update_card",
  description:
    "Update a card's properties (name, description, due date, completion status). Use assignToMe to add/remove the connected user as a card member.",
  inputSchema: {
    type: "object" as const,
    properties: {
      cardId: {
        type: "string",
        description: "The card ID",
      },
      name: {
        type: "string",
        description: "New card title",
      },
      description: {
        type: ["string", "null"],
        description: "New description (null to clear)",
      },
      dueDate: {
        type: ["string", "null"],
        description: "New due date (null to clear)",
      },
      isCompleted: {
        type: "boolean",
        description: "Mark card as complete/incomplete",
      },
      assignToMe: {
        type: "boolean",
        description:
          "true: add the connected user as a card member. false: remove the connected user from the card members",
      },
    },
    required: ["cardId"],
  },
  handler: async (params: {
    cardId: string;
    name?: string;
    description?: string | null;
    dueDate?: string | null;
    isCompleted?: boolean;
    assignToMe?: boolean;
  }) => {
    try {
      const { cardId, assignToMe, ...updates } = params;

      // Only include defined fields
      const filteredUpdates: Record<string, unknown> = {};
      if (updates.name !== undefined) filteredUpdates.name = updates.name;
      if (updates.description !== undefined)
        filteredUpdates.description = updates.description;
      if (updates.dueDate !== undefined)
        filteredUpdates.dueDate = updates.dueDate;
      if (updates.isCompleted !== undefined)
        filteredUpdates.isCompleted = updates.isCompleted;

      // Skip the PATCH when only the assignment changes
      const card =
        Object.keys(filteredUpdates).length > 0
          ? await updateCard(cardId, filteredUpdates)
          : (await getCard(cardId)).card;

      let assignment:
        | { userId: string; name: string; action: string }
        | undefined;
      if (assignToMe !== undefined) {
        const me = await getCurrentUser();
        let action: string;
        if (assignToMe) {
          action = (await addCardMember(cardId, me.id))
            ? "assigned"
            : "already_assigned";
        } else {
          action = (await removeCardMember(cardId, me.id))
            ? "unassigned"
            : "not_assigned";
        }
        assignment = { userId: me.id, name: me.name, action };
      }

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                success: true,
                card: {
                  id: card.id,
                  name: card.name,
                  description: card.description,
                  dueDate: card.dueDate,
                  isCompleted: card.isCompleted,
                },
                ...(assignment && { assignment }),
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      if (error instanceof PlankaError) {
        return {
          content: [{ type: "text" as const, text: `Error: ${error.message}` }],
          isError: true,
        };
      }
      throw error;
    }
  },
};

/**
 * Tool: planka_move_card
 * Move a card to a different list or position.
 */
export const moveCardTool = {
  name: "planka_move_card",
  description:
    "Move a card to a different list or position. Use this for workflow transitions (e.g., 'To Do' -> 'In Progress').",
  inputSchema: {
    type: "object" as const,
    properties: {
      cardId: {
        type: "string",
        description: "The card ID",
      },
      listId: {
        type: "string",
        description: "Target list ID",
      },
      position: {
        type: "number",
        description:
          "Position in the list (lower = higher). Default: end of list",
      },
    },
    required: ["cardId", "listId"],
  },
  handler: async (params: {
    cardId: string;
    listId: string;
    position?: number;
  }) => {
    try {
      const card = await moveCard({
        cardId: params.cardId,
        listId: params.listId,
        position: params.position ?? 65536,
      });

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                success: true,
                card: {
                  id: card.id,
                  name: card.name,
                  listId: card.listId,
                },
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      if (error instanceof PlankaError) {
        return {
          content: [{ type: "text" as const, text: `Error: ${error.message}` }],
          isError: true,
        };
      }
      throw error;
    }
  },
};

/**
 * Tool: planka_delete_card
 * Permanently delete a card.
 */
export const deleteCardTool = {
  name: "planka_delete_card",
  description: "Permanently delete a card. This cannot be undone.",
  inputSchema: {
    type: "object" as const,
    properties: {
      cardId: {
        type: "string",
        description: "The card ID to delete",
      },
    },
    required: ["cardId"],
  },
  handler: async (params: { cardId: string }) => {
    try {
      await deleteCard(params.cardId);

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                success: true,
                message: `Card ${params.cardId} deleted`,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      if (error instanceof PlankaError) {
        return {
          content: [{ type: "text" as const, text: `Error: ${error.message}` }],
          isError: true,
        };
      }
      throw error;
    }
  },
};

export const cardTools = [
  createCardTool,
  getCardTool,
  updateCardTool,
  moveCardTool,
  deleteCardTool,
];
