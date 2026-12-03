import { redirect } from "next/navigation";

/** 루트 경로는 코드 관리로 보낸다. 로그인하지 않았으면 /login 으로 보낸다(proxy.ts). */
export default function Home() {
  redirect("/codes");
}
