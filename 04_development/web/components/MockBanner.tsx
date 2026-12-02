import styles from "./MockBanner.module.css";

/** 모든 화면 상단 안내 (T-001 범위) */
export default function MockBanner() {
  return (
    <div className={styles.banner} role="note">
      목업 화면 - 데이터는 저장되지 않습니다
    </div>
  );
}
