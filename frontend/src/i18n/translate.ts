import type { Locale } from "@/data/types";
import { intlLocale } from "@/lib/format";

export type MessageTree = { [key: string]: string | MessageTree };
export type Vars = Record<string, string | number>;

const pluralRules: Partial<Record<Locale, Intl.PluralRules>> = {};

function isPlural(node: MessageTree): boolean {
  return typeof node.other === "string";
}

function fill(
  template: string,
  vars: Vars | undefined,
  locale: Locale,
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    if (value === undefined) return match;
    return typeof value === "number"
      ? value.toLocaleString(intlLocale[locale])
      : value;
  });
}

/** Look up a dot-path message, choose a plural form from `vars.count`, and fill `{vars}`. */
export function translate(
  tree: MessageTree,
  locale: Locale,
  key: string,
  vars?: Vars,
): string {
  let node: string | MessageTree | undefined = tree;
  for (const part of key.split(".")) {
    node = typeof node === "object" ? node[part] : undefined;
  }
  if (node === undefined) return key;
  if (typeof node === "string") return fill(node, vars, locale);
  if (!isPlural(node)) return key;

  const count = Number(vars?.count ?? 0);
  pluralRules[locale] ??= new Intl.PluralRules(intlLocale[locale]);
  const form = pluralRules[locale].select(count);
  const template = node[form] ?? node.other;
  return fill(typeof template === "string" ? template : key, vars, locale);
}
