import { createRoot } from "react-dom/client";
import { RouterProvider, usePathname } from "./shims/router";
import { MockStoreProvider } from "@/lib/MockStore";
import AppShell from "@/components/AppShell";
import "../mockup/app/globals.css";
import LoginPage from "../mockup/app/login/page";
import SignupPage from "../mockup/app/signup/page";
import HomePage from "../mockup/app/(main)/page";
import PasswordPage from "../mockup/app/(main)/account/password/page";
import UsersPage from "../mockup/app/(main)/users/page";
import CodesPage from "../mockup/app/(main)/codes/page";
import GroupsPage from "../mockup/app/(main)/groups/page";
import RolesPage from "../mockup/app/(main)/roles/page";
import MenusPage from "../mockup/app/(main)/menus/page";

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
  // 공통 레이아웃 화면. 없는 경로는 본문 없이 공통 레이아웃만 그리고, 권한이 없으므로 첫 허용 화면으로 이동한다
  const pages: Record<string, React.ReactNode> = {
    "/": <HomePage />, "/account/password": <PasswordPage />, "/users": <UsersPage />, "/codes": <CodesPage />,
    "/groups": <GroupsPage />, "/roles": <RolesPage />, "/menus": <MenusPage />,
  };
  return <AppShell>{pages[path] ?? null}</AppShell>;
}
createRoot(document.getElementById("app")!).render(
  <RouterProvider><MockStoreProvider><Routes /></MockStoreProvider></RouterProvider>
);
