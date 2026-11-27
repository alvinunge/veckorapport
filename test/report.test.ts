import { describe, expect, it } from "vitest";
import { isStockholmHour, isoWeek, renderReport, reportTitle } from "../src/report.js";

const sources = new Map([["12", { label: "#12", url: "https://github.com/o/r/pull/12" }]]);

describe("isoWeek", () => {
  it("handles year boundaries", () => {
    expect(isoWeek(new Date("2027-01-01T12:00:00Z"))).toEqual({ week: 53, year: 2026 });
    expect(isoWeek(new Date("2026-11-27T12:00:00Z"))).toEqual({ week: 48, year: 2026 });
  });
});

describe("reportTitle", () => {
  it("formats the title", () => {
    expect(reportTitle(new Date("2026-11-27T12:00:00Z"))).toBe("Veckorapport v.48 2026");
  });
});

describe("isStockholmHour", () => {
  it("is 14 at 12:00 UTC in summer", () => expect(isStockholmHour(new Date("2026-07-10T12:00:00Z"), 14)).toBe(true));
  it("is 14 at 13:00 UTC in winter", () => expect(isStockholmHour(new Date("2026-11-27T13:00:00Z"), 14)).toBe(true));
  it("is not 14 at 12:00 UTC in winter", () => expect(isStockholmHour(new Date("2026-11-27T12:00:00Z"), 14)).toBe(false));
});

describe("renderReport", () => {
  const summary = { punkter: [{ text: "Du kan nu boka resor.", kallor: ["12"] }] };

  it("renders points with code-built links and the internal footer", () => {
    const md = renderReport(summary, sources);
    expect(md).toContain("- Du kan nu boka resor. ([#12](https://github.com/o/r/pull/12))");
    expect(md).toContain("veckorapport-godkänd");
    expect(md).toContain("Det här är nytt i appen den här veckan:");
  });

  it("renders the standard sentence when there are no points", () => {
    const md = renderReport({ punkter: [] }, sources);
    expect(md).toContain("Den här veckan har inga ändringar gjorts som påverkar användarna.");
  });
});

describe("renderReport hardening", () => {
  const render = (text: string) => renderReport({ punkter: [{ text, kallor: ["12"] }] }, sources);

  it("neutralizes mentions and issue refs", () => {
    const md = render("Tack @octocat och @org/team, se #5");
    expect(md).not.toMatch(/@(?=\w)/);
    expect(md).not.toMatch(/#(?=\d)(?!12)/);
  });

  it("strips links, images, HTML and autolinks from text", () => {
    const md = render("Klicka [här](http://evil.test) ![x](http://evil.test/i.png) <img src=x onerror=1> http://evil.test www.evil.test");
    expect(md).not.toContain("evil.test)");
    expect(md).not.toMatch(/<|!\[|https?:\/\/evil|www\.evil/);
    expect(md.match(/\]\(/g)).toHaveLength(1);
  });

  it("collapses newlines so a point cannot add structure", () => {
    const md = render("Rad ett\n- injicerad punkt\n# Rubrik");
    expect(md.split("\n").filter((l) => l.startsWith("- "))).toHaveLength(1);
  });
});
