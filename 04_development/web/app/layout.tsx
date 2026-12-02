import type { Metadata } from "next";
import { MockStoreProvider } from "@/lib/MockStore";
import "./globals.css";

export const metadata: Metadata = {
  title: "기본 템플릿 (목업)",
  description: "DB 없이 가짜 데이터로 동작하는 목업 화면",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        <MockStoreProvider>{children}</MockStoreProvider>
      </body>
    </html>
  );
}
