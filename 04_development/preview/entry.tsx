import { createRoot } from "react-dom/client";
import { RouterProvider, usePathname } from "./shims/router";
import { MockStoreProvider } from "@/lib/MockStore";
import AppShell from "@/components/AppShell";
import "./mockup-src/app/globals.css";
import LoginPage from "./mockup-src/app/login/page";
import SignupPage from "./mockup-src/app/signup/page";
import PasswordPage from "./mockup-src/app/(main)/account/password/page";
import CommonCodesPage from "./mockup-src/app/(main)/common-codes/page";
import CodeGroupsPage from "./mockup-src/app/(main)/code-groups/page";

// 미리보기 화면에서는 브라우저 확인 창(confirm)이 뜨지 않으므로 항상 '확인'으로 처리하고 안내한다.
window.confirm = (msg?: string) => { showNote("확인 창 → 자동으로 '확인' 처리: " + (msg ?? "")); return true; };
function showNote(text: string) {
  const el = document.getElementById("preview-note")!;
  el.textContent = text; el.hidden = false;
  clearTimeout((window as any).__nt); (window as any).__nt = setTimeout(() => (el.hidden = true), 4000);
}

function Routes() {
  const path = usePathname();
  if (path === "/login") return <LoginPage />;
  if (path === "/signup") return <SignupPage />;
  const page = path === "/account/password" ? <PasswordPage /> : path === "/code-groups" ? <CodeGroupsPage /> : <CommonCodesPage />;
  return <AppShell>{page}</AppShell>;
}
createRoot(document.getElementById("app")!).render(
  <RouterProvider><MockStoreProvider><Routes /></MockStoreProvider></RouterProvider>
);
