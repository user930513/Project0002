import { redirect } from "next/navigation";

/** 루트 경로는 공통코드 관리로 보낸다. 로그인하지 않았으면 공통 레이아웃이 /login 으로 보낸다. */
export default function Home() {
  redirect("/common-codes");
}
