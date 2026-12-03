import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WorkbenchVersion } from "@/lib/db/queries/design-workbench";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/actions/design-workbench", () => ({}));
import { DeliveriesPanel } from "./WorkbenchPanels";

const base = { id: "v1", versionNo: 1, isCurrent: true, note: null, createdAt: "2026-12-03T12:00:00Z", authorId: "author", authorName: "Designer", file: null, deliveryUrl: null, deliveryDescription: null };
function render(versions: WorkbenchVersion[]) { return renderToStaticMarkup(createElement(DeliveriesPanel, { taskId: "task", versions, canWrite: true })); }
describe("Design deliveries from MCP render in workbench", () => {
  it("shows link and plain escaped description in current AND historical versions", () => {
    const current = { ...base, deliveryUrl: "https://example.invalid/v2", deliveryDescription: "<script>alert(1)</script> Arte final" };
    const previous = { ...base, id: "v0", isCurrent: false, deliveryUrl: "https://example.invalid/v1", deliveryDescription: "Descrição anterior" };
    const html = render([current, previous]);
    expect(html).toContain('href="https://example.invalid/v2"');
    expect(html).toContain('href="https://example.invalid/v1"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("Descrição anterior");
    expect(html).not.toContain("Arquivo indisponível");
  });
  it("keeps file downloads and upload form for file versions", () => {
    const html = render([{ ...base, file: { id: "file", filename: "arte.png", mimeType: "image/png", sizeBytes: 10, purpose: "delivery", commentId: null, uploadedBy: "author", verified: true, createdAt: base.createdAt } }]);
    expect(html).toContain('href="/api/tasks/task/files/file"');
    expect(html).toContain("arte.png");
    expect(html).toContain('type="file"');
  });
});
