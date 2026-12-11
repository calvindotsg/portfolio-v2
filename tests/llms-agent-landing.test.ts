import {describe, expect, it} from "vitest";

import {AGENT_LANDING, GET} from "../src/pages/llms.txt";

/**
 * THE LANDING LINE, his ruling of 11 Dec 2026: llms.txt is the landing page for every agent, his
 * own private ones and public ones alike. The line points his own agents at one file in a private
 * wiki and must stay safe to publish: no repository path and no member of his agent team.
 *
 * WHAT THIS SUITE ANSWERS: is the paragraph where the llms.txt spec allows a plain paragraph (the
 * top section, after the `>` summary and before the first H2), does the section it sends other
 * agents to exist, and does it leak anything private. The wiki and its joining page are private;
 * a public agent reading this file must learn only that the file exists, never where or who.
 */
const render = async (): Promise<string> => {
    const response = GET({site: new URL("https://example.test/")} as never) as Response;
    return await response.text();
};

describe("llms.txt's landing line for agents", () => {
    it("sits in the top section, after the summary and before the first H2", async () => {
        const lines = (await render()).split("\n");
        const at = lines.indexOf(AGENT_LANDING);
        const summary = lines.findIndex((l) => l.startsWith("> "));
        const firstH2 = lines.findIndex((l) => l.startsWith("## "));
        expect(at, "the paragraph must be in the file").toBeGreaterThan(-1);
        expect(at).toBeGreaterThan(summary);
        expect(at).toBeLessThan(firstH2);
    });

    it("names the joining file and the section it sends other agents to", async () => {
        expect(AGENT_LANDING).toContain("`TEAM-joining.md`");
        expect(await render(), "the section the line points to must exist").toContain("\n## Elsewhere\n");
    });

    it("names the profile link it sends his agents to, and says what to do when the read fails", async () => {
        // A dry run of 12 Dec 2026: an agent given the old line had no way to the repository but a guess, and
        // nothing told it that a failed read is something to report.
        expect(AGENT_LANDING).toContain("Github Profile");
        const elsewhere = (await render()).split("\n## Elsewhere\n")[1]?.split("\n## ")[0] ?? "";
        expect(elsewhere, "the profile the line names must be linked under Elsewhere").toContain("[Github Profile](");
        expect(AGENT_LANDING).toContain("If you cannot read it, tell him so.");
    });

    it("names no repository and no member of his agent team", () => {
        expect(AGENT_LANDING).not.toMatch(/[\w.-]+\/[\w.-]+/);
        expect(AGENT_LANDING).not.toMatch(/hermes|boba|taro|instinct|orchestrator|team-repos/i);
    });
});
