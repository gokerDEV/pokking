/**
 * @goker/game/mcp — Zero-dependency JSON-RPC 2.0 MCP Server for POKKING
 * Character Packs (.pok.json / .pok.zip) and POKSCRIPT v1 Story Scripts.
 *
 * 9 Deterministic Tools:
 *   1. get_pokking_specs
 *   2. get_character_template
 *   3. get_character_schema
 *   4. validate_character
 *   5. render_character
 *   6. render_animation
 *   7. export_character_pack
 *   8. create_geometric_character
 *   9. validate_story_script
 */

import { parsePokScript } from "../director/script-parser";
import { PUPPET_LAYER_ORDER } from "../puppet/rig";
import {
  CHARACTER_V1_JSON_SCHEMA,
  getCharacterTemplate,
} from "../puppet/schema";
import {
  AI_CHARACTER_PROMPT_IMAGE,
  AI_CHARACTER_PROMPT_JSON,
  AI_STORY_SCRIPT_PROMPT,
  PART_FRAME_LABELS,
  createGeometricPuppetSpec,
} from "../puppet/svg-builder";
import {
  exportCharacterPackZipBytesServer,
  renderAnimationSheetSvg,
  renderPuppetToSvg,
} from "../puppet/svg-render";
import { validatePuppetSpec } from "../puppet/validator";
import type { PuppetActivity, PuppetEmotion } from "../types";
import { REALM_ORDER } from "../world/realms";

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

const CHARACTER_SPEC_DOC = `# POKKING Character Pack (.pok.json / .pok.zip) Specification

Canonical Z-Order (back to front): ${PUPPET_LAYER_ORDER.join(" -> ")}
(Important: \`arm\` is drawn BEHIND \`torso\` so the far poking arm never creates a double-right-arm glitch.)

${AI_CHARACTER_PROMPT_JSON}

---
## Image-to-Image 8-Frame Reference Guide
${AI_CHARACTER_PROMPT_IMAGE}

Canonical frame labels:
${JSON.stringify(PART_FRAME_LABELS, null, 2)}
`;

const SCRIPT_SPEC_DOC = `# POKKING POKSCRIPT v1 Specification

${AI_STORY_SCRIPT_PROMPT}

Available realm IDs: ${REALM_ORDER.join(", ")}
`;

const TOOLS = [
  {
    name: "get_pokking_specs",
    description:
      "Return the complete POKKING .pok.json character pack spec, Z-order, 8-frame part maps, and POKSCRIPT v1 story script syntax.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_character_template",
    description:
      "Return a blank canonical character.json manifest with exact default sockets, layer order, frame labels, and 8-cell guide SVGs.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        format: { type: "string", enum: ["svg", "png"] },
      },
    },
  },
  {
    name: "get_character_schema",
    description:
      "Return the machine-readable JSON Schema (Draft 2020-12) for POKKING character.json v1 manifests.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "validate_character",
    description:
      "Validate a POKKING .pok.json character pack string or object and return actionable diagnostics.",
    inputSchema: {
      type: "object",
      properties: {
        character: {
          description: "Raw JSON string or object matching PuppetSpec v1",
        },
      },
      required: ["character"],
    },
  },
  {
    name: "render_character",
    description:
      "Deterministically assemble and render a validated PuppetSpec into a standalone SVG preview using exact engine sockets and Z-order.",
    inputSchema: {
      type: "object",
      properties: {
        character: { description: "Raw JSON string or PuppetSpec v1 object" },
        activity: {
          type: "string",
          enum: ["idle", "walk", "jump", "crouch", "poke", "stunned"],
        },
        emotion: {
          type: "string",
          enum: [
            "neutral",
            "blink",
            "talkHalf",
            "talkWide",
            "grin",
            "surprised",
            "angry",
            "dizzy",
          ],
        },
        propVisible: { type: "boolean" },
        weaponId: { type: "string" },
        showSockets: { type: "boolean" },
      },
      required: ["character"],
    },
  },
  {
    name: "render_animation",
    description:
      "Render a 6-panel animation continuity contact sheet SVG (IDLE | WALK | JUMP | CROUCH | POKE! | TALK) for a PuppetSpec.",
    inputSchema: {
      type: "object",
      properties: {
        character: { description: "Raw JSON string or PuppetSpec v1 object" },
      },
      required: ["character"],
    },
  },
  {
    name: "export_character_pack",
    description:
      "Package a validated PuppetSpec into a ready-to-import base64 .pok.zip archive (character.json, sheets/*.svg, guides/*-guide.svg, preview.svg, AI-INSTRUCTIONS.md).",
    inputSchema: {
      type: "object",
      properties: {
        character: { description: "Raw JSON string or PuppetSpec v1 object" },
      },
      required: ["character"],
    },
  },
  {
    name: "validate_story_script",
    description:
      "Parse and validate a POKSCRIPT v1 cartoon scenario and return cast, beat count, duration, and line-level issues.",
    inputSchema: {
      type: "object",
      properties: {
        source: { type: "string", description: "POKSCRIPT v1 plain-text source" },
      },
      required: ["source"],
    },
  },
  {
    name: "create_geometric_character",
    description:
      "Deterministically generate a ready-to-play 8-frame Bauhaus paper-cutout .pok.json character pack from a palette and silhouette style.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        style: {
          type: "string",
          enum: ["king", "raider", "boss", "princess", "pigeon"],
        },
        scale: { type: "number" },
        skin: { type: "string" },
        hair: { type: "string" },
        hairAccent: { type: "string" },
        jacket: { type: "string" },
        jacketShadow: { type: "string" },
        pants: { type: "string" },
        boot: { type: "string" },
        glove: { type: "string" },
      },
      required: ["id", "name"],
    },
  },
];

const RESOURCES = [
  {
    uri: "pokking://character-spec",
    name: "POKKING Character Pack Spec (.pok.json)",
    mimeType: "text/markdown",
  },
  {
    uri: "pokking://character-schema",
    name: "POKKING Character v1 JSON Schema",
    mimeType: "application/schema+json",
  },
  {
    uri: "pokking://script-spec",
    name: "POKKING POKSCRIPT v1 Story Syntax",
    mimeType: "text/markdown",
  },
];

export async function handleMcpRequest(
  req: JsonRpcRequest,
): Promise<JsonRpcResponse> {
  const id = req.id ?? null;

  if (req.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "@goker/game-mcp", version: "2.1.0" },
        capabilities: { tools: {}, resources: {} },
      },
    };
  }

  if (req.method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }

  if (req.method === "resources/list") {
    return { jsonrpc: "2.0", id, result: { resources: RESOURCES } };
  }

  if (req.method === "resources/read") {
    const uri = String(req.params?.uri ?? "");
    if (uri === "pokking://character-spec") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          contents: [{ uri, mimeType: "text/markdown", text: CHARACTER_SPEC_DOC }],
        },
      };
    }
    if (uri === "pokking://character-schema") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          contents: [
            {
              uri,
              mimeType: "application/schema+json",
              text: JSON.stringify(CHARACTER_V1_JSON_SCHEMA, null, 2),
            },
          ],
        },
      };
    }
    if (uri === "pokking://script-spec") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          contents: [{ uri, mimeType: "text/markdown", text: SCRIPT_SPEC_DOC }],
        },
      };
    }
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32602, message: `Unknown resource URI: ${uri}` },
    };
  }

  if (req.method === "tools/call") {
    const name = String(req.params?.name ?? "");
    const args = (req.params?.arguments ?? {}) as Record<string, unknown>;

    if (name === "get_pokking_specs") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: `${CHARACTER_SPEC_DOC}\n\n---\n\n${SCRIPT_SPEC_DOC}`,
            },
          ],
        },
      };
    }

    if (name === "get_character_template") {
      const tpl = getCharacterTemplate({
        id: typeof args.id === "string" ? args.id : undefined,
        name: typeof args.name === "string" ? args.name : undefined,
        format: args.format === "png" ? "png" : "svg",
      });
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(tpl, null, 2) }],
        },
      };
    }

    if (name === "get_character_schema") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(CHARACTER_V1_JSON_SCHEMA, null, 2),
            },
          ],
        },
      };
    }

    if (name === "validate_character") {
      const res = validatePuppetSpec(args.character);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: !res.ok,
          content: [
            {
              type: "text",
              text: JSON.stringify(
                res.ok
                  ? {
                      ok: true,
                      id: res.value?.id,
                      name: res.value?.name,
                      ...(res.warnings ? { warnings: res.warnings } : {}),
                    }
                  : {
                      ok: false,
                      errors: res.errors,
                      ...(res.warnings ? { warnings: res.warnings } : {}),
                    },
                null,
                2,
              ),
            },
          ],
        },
      };
    }

    if (name === "render_character") {
      const res = validatePuppetSpec(args.character);
      if (!res.ok || !res.value) {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: JSON.stringify({ ok: false, errors: res.errors }) }],
          },
        };
      }
      const svg = renderPuppetToSvg(res.value, {
        activity: (args.activity as PuppetActivity) ?? "idle",
        emotion: (args.emotion as PuppetEmotion) ?? "neutral",
        propVisible: Boolean(args.propVisible),
        weaponId: typeof args.weaponId === "string" ? args.weaponId : undefined,
        showSockets: Boolean(args.showSockets),
        background: "#faf4e8",
      });
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: svg }],
        },
      };
    }

    if (name === "render_animation") {
      const res = validatePuppetSpec(args.character);
      if (!res.ok || !res.value) {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: JSON.stringify({ ok: false, errors: res.errors }) }],
          },
        };
      }
      const svg = renderAnimationSheetSvg(res.value);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: svg }],
        },
      };
    }

    if (name === "export_character_pack") {
      const res = validatePuppetSpec(args.character);
      if (!res.ok || !res.value) {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: JSON.stringify({ ok: false, errors: res.errors }) }],
          },
        };
      }
      const zipBytes = exportCharacterPackZipBytesServer(res.value);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: true,
                  filename: `${res.value.id}.pok.zip`,
                  byteLength: zipBytes.length,
                  base64: bytesToBase64(zipBytes),
                },
                null,
                2,
              ),
            },
          ],
        },
      };
    }

    if (name === "validate_story_script") {
      const res = parsePokScript(String(args.source ?? ""));
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: !res.ok,
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  ok: res.ok,
                  title: res.script.title,
                  aspect: res.script.aspect,
                  realmId: res.script.realmId,
                  castCount: res.script.cast.length,
                  beatCount: res.script.beats.length,
                  totalDurationSec: res.script.totalDurationSec,
                  issues: res.issues,
                },
                null,
                2,
              ),
            },
          ],
        },
      };
    }

    if (name === "create_geometric_character") {
      const spec = createGeometricPuppetSpec(
        String(args.id ?? "custom_puppet"),
        String(args.name ?? "Custom Puppet"),
        String(args.description ?? "Generated via @goker/game MCP"),
        {
          skin: String(args.skin ?? "#f6c6a5"),
          hair: String(args.hair ?? "#f2a73b"),
          hairAccent: args.hairAccent ? String(args.hairAccent) : "#fbbf24",
          jacket: String(args.jacket ?? "#0b6ea8"),
          jacketShadow: String(args.jacketShadow ?? "#00a2e8"),
          pants: String(args.pants ?? "#a91d22"),
          boot: String(args.boot ?? "#18181b"),
          glove: String(args.glove ?? "#f28c38"),
          propMain: "#fbbf24",
          propAccent: "#38bdf8",
          outline: "#fff8eb",
          eye: "#18181b",
          style:
            (args.style as "king" | "raider" | "boss" | "princess" | "pigeon") ??
            "king",
        },
        { scale: typeof args.scale === "number" ? args.scale : 1 },
      );
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(spec, null, 2) }],
        },
      };
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Unknown tool: ${name}` },
    };
  }

  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Unknown method: ${req.method}` },
  };
}

// Stdio entrypoint when executed directly (`bun run mcp`)
if (typeof Bun !== "undefined" && import.meta.main) {
  const decoder = new TextDecoder();
  const reader = Bun.stdin.stream().getReader();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl = buffer.indexOf("\n");
    while (nl !== -1) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) {
        try {
          const req = JSON.parse(line) as JsonRpcRequest;
          const res = await handleMcpRequest(req);
          if (req.id !== undefined) {
            process.stdout.write(`${JSON.stringify(res)}\n`);
          }
        } catch (err) {
          process.stdout.write(
            `${JSON.stringify({
              jsonrpc: "2.0",
              id: null,
              error: { code: -32700, message: String(err) },
            })}\n`,
          );
        }
      }
      nl = buffer.indexOf("\n");
    }
  }
}
