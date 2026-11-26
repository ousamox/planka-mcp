# PLANKA MCP Server

A Model Context Protocol (MCP) server for [PLANKA](https://planka.app) kanban boards, purpose-built for Claude and other AI agents.

> This is a fork of [gogogadgetbytes/planka-mcp](https://github.com/gogogadgetbytes/planka-mcp) that adds **assignment to the connected user** on cards and tasks (`assignToMe`). See [Assigning to the connected user](#assigning-to-the-connected-user).

## Features

- Full PLANKA 2.0 API support
- Type-safe with Zod validation
- Optimized for agent workflows (combined operations, sensible defaults)
- 13 tools covering cards, tasks, labels, comments, and lists
- Assign cards and tasks to the connected user (`assignToMe`)

## Installation

This fork is not published on npm: install it from GitHub. Requires Node.js 18+.

### Option 1: run straight from GitHub (no clone)

`npx` downloads the repo, installs dependencies and builds it (via the `prepare` script) on first run:

```bash
npx -y github:ousamox/planka-mcp
```

Pin a branch, tag or commit with `github:ousamox/planka-mcp#<ref>`.

### Option 2: clone and build locally

```bash
git clone https://github.com/ousamox/planka-mcp.git
cd planka-mcp
npm install        # also builds dist/ through the prepare script
npm run build      # rebuild after pulling changes
```

The server entry point is then `<path-to>/planka-mcp/dist/index.js`.

## Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PLANKA_BASE_URL` | Yes | Your PLANKA server URL |
| `PLANKA_AGENT_EMAIL` | Yes | Email or username of the PLANKA account the server logs in as |
| `PLANKA_AGENT_PASSWORD` | Yes | Password of that account |

The account set in `PLANKA_AGENT_EMAIL` is the **connected user**: the one `assignToMe` assigns. Use your own PLANKA account if you want the agent to assign cards to you, or a dedicated agent account if cards should be assigned to the agent.

### Claude Code

With the CLI (user scope, available in every project):

```bash
claude mcp add planka --scope user \
  -e PLANKA_BASE_URL=https://planka.example.com \
  -e PLANKA_AGENT_EMAIL=you@example.com \
  -e PLANKA_AGENT_PASSWORD=your-password \
  -- npx -y github:ousamox/planka-mcp
```

For a local clone, replace the last line with `-- node /absolute/path/to/planka-mcp/dist/index.js`.

Or edit `~/.claude.json` by hand:

```json
{
  "mcpServers": {
    "planka": {
      "command": "npx",
      "args": ["-y", "github:ousamox/planka-mcp"],
      "env": {
        "PLANKA_BASE_URL": "https://planka.example.com",
        "PLANKA_AGENT_EMAIL": "you@example.com",
        "PLANKA_AGENT_PASSWORD": "your-password"
      }
    }
  }
}
```

Check it with `claude mcp list` (or `/mcp` inside Claude Code).

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows), then restart Claude Desktop:

```json
{
  "mcpServers": {
    "planka": {
      "command": "npx",
      "args": ["-y", "github:ousamox/planka-mcp"],
      "env": {
        "PLANKA_BASE_URL": "https://planka.example.com",
        "PLANKA_AGENT_EMAIL": "you@example.com",
        "PLANKA_AGENT_PASSWORD": "your-password"
      }
    }
  }
}
```

For a local clone use `"command": "node"` and `"args": ["/absolute/path/to/planka-mcp/dist/index.js"]`.

## Available Tools

### Navigation

| Tool | Description |
|------|-------------|
| `planka_get_structure` | Get projects, boards, and lists hierarchy |
| `planka_get_board` | Get a board with all cards, lists, and labels |

### Cards

| Tool | Description |
|------|-------------|
| `planka_create_card` | Create a card (optionally with tasks, labels, `assignToMe`) |
| `planka_update_card` | Update card properties, add/remove the connected user as member (`assignToMe`) |
| `planka_move_card` | Move card to different list/position |
| `planka_get_card` | Get card details with tasks, comments, members and task assignees |
| `planka_delete_card` | Delete a card |

### Tasks

| Tool | Description |
|------|-------------|
| `planka_create_tasks` | Add tasks (checklist items) to a card |
| `planka_update_task` | Update task name, completion, or assignee (`assignToMe`) |
| `planka_delete_task` | Delete a task |

### Labels

| Tool | Description |
|------|-------------|
| `planka_manage_labels` | Create/update/delete board labels |
| `planka_set_card_labels` | Add/remove labels from a card |

### Comments

| Tool | Description |
|------|-------------|
| `planka_add_comment` | Add a comment to a card |
| `planka_get_comments` | Get all comments on a card |

### Lists

| Tool | Description |
|------|-------------|
| `planka_manage_lists` | Create/update/delete lists |

## Usage Examples

### Get board structure

```
Use planka_get_structure to see all projects and boards
```

### Create a card with tasks

```
Use planka_create_card with:
- listId: "abc123"
- name: "Implement feature X"
- tasks: ["Research", "Design", "Implement", "Test"]
```

### Create a card assigned to me

```
Use planka_create_card with:
- listId: "abc123"
- name: "Fix login bug"
- assignToMe: true
```

### Move card through workflow

```
Use planka_move_card to move card from "To Do" to "In Progress"
```

## Assigning to the connected user

The connected user is the PLANKA account the server logs in as (`PLANKA_AGENT_EMAIL`). It is resolved once through `GET /api/users/me` and cached for the life of the process, so no user ID has to be passed around.

| Tool | Parameter | Effect | PLANKA API call |
|------|-----------|--------|-----------------|
| `planka_create_card` | `assignToMe: true` | Adds the connected user as a card member right after creation | `POST /api/cards/{cardId}/card-memberships` |
| `planka_update_card` | `assignToMe: true` | Adds the connected user as a card member | `POST /api/cards/{cardId}/card-memberships` |
| `planka_update_card` | `assignToMe: false` | Removes the connected user from the card members | `DELETE /api/cards/{cardId}/card-memberships/userId:{userId}` |
| `planka_update_task` | `assignToMe: true` | Sets the task assignee to the connected user | `PATCH /api/tasks/{taskId}` `{ assigneeUserId }` |
| `planka_update_task` | `assignToMe: false` | Clears the task assignee | `PATCH /api/tasks/{taskId}` `{ assigneeUserId: null }` |

Behaviour:

- **Idempotent.** Assigning a card already assigned to you returns `"action": "already_assigned"`; unassigning a card you are not a member of returns `"action": "not_assigned"`. Neither is an error.
- **Card creation never fails because of assignment.** If the card is created but the assignment fails, the response holds `assignError` next to the created card.
- **Board membership required.** PLANKA only lets you assign users who are members of the board. If the connected user is not, the call fails with a "User not found" error: add the account to the board first.
- `assignToMe` can be combined with other fields in the same call (e.g. `isCompleted: true, assignToMe: true`), or sent alone.
- `planka_get_card` lists the card `members` and each task's `assigneeUserId`, so you can check the result.

Examples:

```
Use planka_update_card with:
- cardId: "card123"
- assignToMe: true
```

```
Use planka_update_task with:
- taskId: "task456"
- isCompleted: true
- assignToMe: true
```

## PLANKA 2.0 Compatibility

This server is designed for PLANKA 2.0 and handles the API differences from 1.x:

- Card creation includes required `type` field
- Label endpoints use `/card-labels` path
- Optional fields handled gracefully
- Card members use `/card-memberships`, task assignment uses `assigneeUserId`

## Development

```bash
# Clone
git clone https://github.com/ousamox/planka-mcp.git
cd planka-mcp

# Install
npm install

# Build
npm run build

# Test
npm test
```

## License

MIT

## Links

- [PLANKA](https://planka.app) - The kanban board
- [Upstream project](https://github.com/gogogadgetbytes/planka-mcp) - Original planka-mcp
- [MCP SDK](https://github.com/modelcontextprotocol/sdk) - Model Context Protocol
- [Design Document](./DESIGN.md) - Technical design details
