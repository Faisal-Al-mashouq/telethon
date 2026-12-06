import { vi } from "vitest";

// Shared stand-in for next/navigation. Tests set `nav.pathname` / `nav.search` and read `nav.push`.
export const nav = {
  pathname: "/en/console",
  search: "",
  push: vi.fn(),
  replace: vi.fn(),
};

export function resetNav() {
  nav.pathname = "/en/console";
  nav.search = "";
  nav.push.mockReset();
  nav.replace.mockReset();
}

export const navigationMock = () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({
    push: nav.push,
    replace: nav.replace,
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  useParams: () => ({}),
});
