import { createContext, useContext, useEffect, useMemo, useState } from "react";
type R = { path: string; push: (p: string) => void; replace: (p: string) => void };
const Ctx = createContext<R | null>(null);
const toHash = (p: string) => (p === "/account/password" ? "password" : p.replace(/^\//, ""));
const fromHash = (h: string) => {
  const n = h.replace(/^#/, "");
  if (n === "password") return "/account/password";
  return n ? "/" + n : "/login";
};
export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [path, setPath] = useState(() => fromHash(location.hash));
  useEffect(() => {
    const on = () => setPath(fromHash(location.hash));
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const value = useMemo<R>(() => {
    const go = (p: string) => {
      setPath(p);
      try { history.replaceState(null, "", "#" + toHash(p)); } catch {}
      scrollTo(0, 0);
    };
    return { path, push: go, replace: go };
  }, [path]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useRouter = () => useContext(Ctx)!;
export const usePathname = () => useContext(Ctx)!.path;
