import type { NextConfig } from "next";

/**
 * T-004: cacheComponents / partialPrefetching 을 끈다.
 * 켜져 있으면 다녀간 화면이 숨겨진 채 남아 있다가 다시 보일 때 AG Grid 가 처음 렌더링 때의 데이터로
 * 다시 만들어져, 저장·삭제한 내용이 grid 에 반영되지 않는 문제가 있었다(1차 목업 728ae2b 에서도 재현).
 * 끄면 화면을 옮길 때마다 화면이 새로 그려지고 grid 는 메모리 저장소의 데이터로 다시 채워진다(미리보기와 같은 동작).
 */
const nextConfig: NextConfig = {};

export default nextConfig;
