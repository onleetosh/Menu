import type { MenuItem } from "../../../types/menu";

const categoryBase = (category: string) =>
  category.replace(/\(choose\s+\d+\)/i, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const singular = (word: string) => word.replace(/s$/, "");
const packageCourseNumber = (name: string) => {
  const match = name.match(/\b(\d+)[\s-–]*course\b/i);
  return match ? Number(match[1]) : null;
};

export type PackageSections = {
  packages: MenuItem[];
  /** Categories every package includes; shown after package-specific sections. */
  common: string[];
  /** Pages shown only to some packages, in form order; each package continues from its target page to the end. */
  sections: { title: string; categories: string[] }[];
  /** Party Size item → index of its first page in `sections` (`sections.length` = the final Notes page). */
  targets: Map<MenuItem, number>;
};

/**
 * Works out which categories each Party Size package includes, from its description ("Select 3 Desserts",
 * "Includes everything from the 3-Course menu") and add-on categories named after it ("4-Course ... Add-on").
 * Returns null when the packages don't nest (Google Forms can only route each package to a starting page,
 * then pages run in order).
 */
export function packageSections(groups: Map<string, MenuItem[]>): PackageSections | null {
  const packages = groups.get("Party Size");
  if (!packages || packages.length < 2) return null;
  const categories = [...groups.keys()].filter((c) => c !== "Party Size");
  const dessertCategories = categories.filter((category) => /\bdesserts?\b/i.test(category));
  const packageAddOns = new Map(
    packages.map((pkg) => [
      pkg,
      categories.filter((category) => categoryBase(category).startsWith(`${categoryBase(pkg.name)} add`)),
    ]),
  );
  const assignedAddOns = new Set([...packageAddOns.values()].flat());

  const own = new Map<MenuItem, Set<string> | null>();
  for (const pkg of packages) {
    const words = [...(pkg.description ?? "").matchAll(/select\s+\d+\s+([a-z][a-z &]*?)\s*(?=[;,.]|$)/gi)].map((m) =>
      singular(categoryBase(m[1])),
    );
    const addOns = packageAddOns.get(pkg) ?? [];
    const inherits = (pkg.description ?? "").match(/includes everything from the (\d+)\s*[-–]?\s*course/i)?.[1];
    if (!words.length && !inherits) {
      own.set(pkg, new Set(categories.filter((category) => !assignedAddOns.has(category) || addOns.includes(category))));
      continue;
    }
    const set = new Set(addOns);
    for (const c of categories) if (words.some((w) => singular(categoryBase(c)).endsWith(w))) set.add(c);
    own.set(pkg, set);
  }

  const resolve = (pkg: MenuItem, depth = 0): Set<string> => {
    const set = own.get(pkg);
    if (!set) return new Set(categories);
    const inherits = (pkg.description ?? "").match(/includes everything from the (\d+)\s*[-–]?\s*course/i)?.[1];
    const parent = inherits && packages.find((p) => p !== pkg && new RegExp(`^${inherits}\\s*[-–]?\\s*course`, "i").test(p.name));
    return parent && depth < packages.length ? new Set([...set, ...resolve(parent, depth + 1)]) : set;
  };
  const resolved = new Map(packages.map((pkg) => [pkg, resolve(pkg)]));
  for (const pkg of packages) {
    const desserts = resolved.get(pkg)!;
    const count = packageCourseNumber(pkg.name);
    if (count === 3 || count === 4) {
      dessertCategories.forEach((category) => desserts.add(category));
    } else if (count !== null) {
      dessertCategories.forEach((category) => desserts.delete(category));
    }
  }
  const mentioned = new Set([...resolved.values()].flatMap((set) => [...set]));
  for (const pkg of packages) {
    const set = resolved.get(pkg)!;
    for (const category of categories) {
      if (mentioned.has(category)) continue;
      const count = packageCourseNumber(pkg.name);
      if (dessertCategories.includes(category) && count !== null && count !== 3 && count !== 4) continue;
      set.add(category);
    }
  }

  const common = categories.filter((c) => [...resolved.values()].every((set) => set.has(c)));

  const ordered = [...packages].sort((a, b) => resolved.get(b)!.size - resolved.get(a)!.size);
  for (let i = 1; i < ordered.length; i++) {
    const larger = resolved.get(ordered[i - 1])!;
    if (![...resolved.get(ordered[i])!].every((c) => larger.has(c))) return null;
  }

  const sections: PackageSections["sections"] = [];
  const starts: number[] = [];
  ordered.forEach((pkg, i) => {
    starts.push(sections.length);
    const next = i + 1 < ordered.length ? resolved.get(ordered[i + 1])! : new Set(common);
    const only = categories.filter((c) => resolved.get(pkg)!.has(c) && !next.has(c));
    if (only.length) {
      sections.push({ title: only.map((c) => c.replace(/\s*\(choose\s+\d+\)/i, "").trim()).join(" & "), categories: only });
    }
  });
  if (common.length) sections.push({ title: "Menu selections", categories: common });
  const targets = new Map(ordered.map((pkg, i) => [pkg, starts[i]]));
  return { packages, common, sections, targets };
}
