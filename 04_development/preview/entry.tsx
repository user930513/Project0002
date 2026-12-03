import { createRoot } from "react-dom/client";
import { RouterProvider, usePathname } from "./shims/router";
import { MockStoreProvider } from "@/lib/MockStore";
import AppShell from "@/components/AppShell";
import "../mockup/app/globals.css";
import LoginPage from "../mockup/app/login/page";
import SignupPage from "../mockup/app/signup/page";
import PasswordPage from "../mockup/app/(main)/account/password/page";
import UsersPage from "../mockup/app/(main)/users/page";
import CodesPage from "../mockup/app/(main)/codes/page";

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
  // 그 밖의 주소는 목업의 루트(/)처럼 코드 관리로 보여준다
  const page = path === "/account/password" ? <PasswordPage /> : path === "/users" ? <UsersPage /> : <CodesPage />;
  return <AppShell>{page}</AppShell>;
}
createRoot(document.getElementById("app")!).render(
  <RouterProvider><MockStoreProvider><Routes /></MockStoreProvider></RouterProvider>
);
