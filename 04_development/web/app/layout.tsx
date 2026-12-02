import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "기본 템플릿",
  description: "공통코드·코드그룹 관리 기본 템플릿",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
