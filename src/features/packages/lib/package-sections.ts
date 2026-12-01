import type { MenuItem } from "../../../types/menu";

const categoryBase = (category: string) =>
  category.replace(/\(choose\s+\d+\)/i, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const singular = (word: string) => word.replace(/s$/, "");
const packageCourseNumber = (name: string) => {
  const match = name.match(/\b(\d+)[\s-–]*course\b/i);
  return match ? Number(match[1]) : null;
};

export type PackagePage = {
  title: string;
  /** Party Size items routed to this page. */
  packages: MenuItem[];
  /** Courses on the page, in menu order: regular courses, then package add-ons, then desserts. */
  categories: string[];
};

export type PackageSections = {
  packages: MenuItem[];
  /** One page per distinct set of courses; a single page means every package sees the same menu. */
  pages: PackagePage[];
};

/**
 * Works out which categories each Party Size package includes, from its description ("Select 3 Desserts",
 * "Includes everything from the 3-Course menu") and add-on categories named after it ("4-Course ... Add-on").
 * Desserts are only included for 3- and 4-Course packages. Returns null when there are no packages.
 */
export function packageSections(groups: Map<string, MenuItem[]>): PackageSections | null {
  const packages = groups.get("Party Size");
  if (!packages || packages.length === 0) return null;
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

  const courseRank = (category: string) =>
    dessertCategories.includes(category) ? 2 : assignedAddOns.has(category) ? 1 : 0;
  const pages: PackagePage[] = [];
  for (const pkg of packages) {
    const set = resolved.get(pkg)!;
    const pageCategories = categories
      .filter((c) => set.has(c))
      .map((c, index) => ({ c, index }))
      .sort((a, b) => courseRank(a.c) - courseRank(b.c) || a.index - b.index)
      .map(({ c }) => c);
    const page = pages.find((p) => p.categories.join("\n") === pageCategories.join("\n"));
    if (page) page.packages.push(pkg);
    else pages.push({ title: "", packages: [pkg], categories: pageCategories });
  }
  for (const page of pages) {
    page.title = pages.length === 1 ? "Menu selections" : `Menu selections: ${page.packages.map((p) => p.name).join(" / ")}`;
  }
  return { packages, pages };
}
