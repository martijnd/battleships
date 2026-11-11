import { beforeEach, describe, expect, it } from "vitest";
import { en } from "./en";
import { nl } from "./nl";
import { DEFAULT_LOCALE, locale, setLocale, t } from "./index";

/** "game.turn.yours" -> "Your turn…", for every string in a dictionary. */
function flatten(node: unknown, prefix = ""): Record<string, string> {
  if (typeof node === "string") return { [prefix]: node };
  return Object.entries(node as object).reduce(
    (all, [key, value]) => ({ ...all, ...flatten(value, prefix ? `${prefix}.${key}` : key) }),
    {} as Record<string, string>
  );
}
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("translations", () => {
  const english = flatten(en);
  const dutch = flatten(nl);

  it("have exactly the same keys in both languages", () => {
    expect(Object.keys(dutch).sort()).toEqual(Object.keys(english).sort());
  });

  it("have no empty strings", () => {
    for (const [key, text] of [...Object.entries(english), ...Object.entries(dutch)]) {
      expect(text.trim(), key).not.toBe("");
    }
  });

  it("use the same {placeholders} in both languages", () => {
    for (const key of Object.keys(english)) {
      expect(placeholders(dutch[key]), key).toEqual(placeholders(english[key]));
    }
  });

  it("actually translate (no key is left in English by accident)", () => {
    // A few strings are legitimately the same in both languages.
    const same = Object.keys(english).filter((k) => english[k] === dutch[k]);
    expect(same).toEqual([]);
  });
});

describe("t()", () => {
  beforeEach(() => setLocale("nl"));

  it("defaults to Dutch", () => {
    expect(DEFAULT_LOCALE).toBe("nl");
    expect(locale.value).toBe("nl");
    expect(t("home.start")).toBe("Start een spel");
  });

  it("switches language", () => {
    setLocale("en");
    expect(t("home.start")).toBe("Start a game");
  });

  it("fills in {placeholders}", () => {
    expect(t("grid.hint", { label: "Spelbord" })).toMatch(/^Spelbord\. /);
    setLocale("en");
    expect(t("grid.hint", { label: "Board" })).toBe("Board. Use the arrow keys to aim and Enter to select.");
  });

  it("translates every server error code", () => {
    for (const code of Object.keys(en.errors)) {
      expect(t(`errors.${code}` as never)).not.toContain("errors.");
    }
  });
});
