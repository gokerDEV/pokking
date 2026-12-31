import { describe, expect, test } from "bun:test";
import { handleMcpRequest } from "../src/mcp/server";

describe("@goker/game MCP server", () => {
  test("lists tools & resources and generates + validates a custom geometric character", async () => {
    const toolsRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    });
    const tools = (toolsRes.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.map((t) => t.name)).toContain("create_geometric_character");
    expect(tools.map((t) => t.name)).toContain("validate_story_script");

    const genRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "create_geometric_character",
        arguments: {
          id: "viking_chef",
          name: "Viking Chef",
          style: "boss",
          jacket: "#15803d",
        },
      },
    });
    const genText = (
      genRes.result as { content: Array<{ text: string }> }
    ).content[0].text;

    const valRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "validate_character",
        arguments: { character: genText },
      },
    });
    const valPayload = JSON.parse(
      (valRes.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(valPayload.ok).toBe(true);
    expect(valPayload.id).toBe("viking_chef");
  });

  test("validates POKSCRIPT via MCP", async () => {
    const res = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "validate_story_script",
        arguments: {
          source: `title: MCP Test
aspect: 9:16
realm: skyfall-meadow
cast:
  a: king_classic @ x:200 face:right
0.0s a say "PERKELE!" 1.5s`,
        },
      },
    });
    const data = JSON.parse(
      (res.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(data.ok).toBe(true);
    expect(data.beatCount).toBe(1);
  });

  test("supports get_character_template, get_character_schema, render_character, render_animation, and export_character_pack", async () => {
    const tplRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "get_character_template", arguments: { id: "chef_bot", name: "Chef Bot" } },
    });
    const tpl = JSON.parse(
      (tplRes.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(tpl.manifest.id).toBe("chef_bot");
    expect(tpl.layerOrder).toEqual([
      "legs",
      "prop",
      "arm",
      "head",
      "torso",
      "crown",
    ]);

    const schemaRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "get_character_schema", arguments: {} },
    });
    const schema = JSON.parse(
      (schemaRes.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(schema.$id).toBe("https://pokking.com/schemas/character.v1.schema.json");

    // Generate a character then render preview, animation sheet, and export .pok.zip!
    const genRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: {
        name: "create_geometric_character",
        arguments: { id: "mcp_hero", name: "MCP Hero", style: "king" },
      },
    });
    const charJson = (genRes.result as { content: Array<{ text: string }> }).content[0].text;

    const renderRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 8,
      method: "tools/call",
      params: { name: "render_character", arguments: { character: charJson, activity: "crouch" } },
    });
    expect((renderRes.result as { content: Array<{ text: string }> }).content[0].text).toContain("<svg");

    const animRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 9,
      method: "tools/call",
      params: { name: "render_animation", arguments: { character: charJson } },
    });
    expect((animRes.result as { content: Array<{ text: string }> }).content[0].text).toContain("POKE!");

    const packRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: { name: "export_character_pack", arguments: { character: charJson } },
    });
    const pack = JSON.parse(
      (packRes.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(pack.ok).toBe(true);
    expect(pack.filename).toBe("mcp_hero.pok.zip");
    expect(pack.byteLength).toBeGreaterThan(500);
  });
});
