import styles from "./GridPage.module.css";
import type { GridMessage } from "@/lib/editableGrid";

interface Props {
  title?: string;
  hint?: string;
  /** 없으면 [행 추가] 버튼을 표시하지 않는다 (SCR-004 사용자 관리) */
  onAdd?: () => void;
  /** 없으면 [행 삭제] 버튼을 표시하지 않는다 (SCR-006 화면 권한) */
  onDelete?: () => void;
  onSave: () => void;
  /** 저장 권한이 없는 화면: [행 추가]·[행 삭제]·[저장]을 숨긴다 (screen-design.md 4장) */
  readOnly?: boolean;
  addDisabled?: boolean;
  message: GridMessage | null;
  gridClassName: string;
  children: React.ReactNode;
}

/** grid 1개 + [행 추가](선택) [행 삭제](선택) [저장] 버튼 + 메시지 영역 */
export default function GridSection({
  title,
  hint,
  onAdd,
  onDelete,
  onSave,
  readOnly,
  addDisabled,
  message,
  gridClassName,
  children,
}: Props) {
  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        {title ? <h2 className={styles.sectionTitle}>{title}</h2> : <span />}
        <div className={styles.buttons}>
          {hint && <span className={styles.hint}>{hint}</span>}
          {!readOnly && onAdd && (
            <button type="button" className={styles.button} onClick={onAdd} disabled={addDisabled}>
              행 추가
            </button>
          )}
          {!readOnly && onDelete && (
            <button type="button" className={styles.button} onClick={onDelete}>
              행 삭제
            </button>
          )}
          {!readOnly && (
            <button type="button" className={styles.primaryButton} onClick={onSave}>
              저장
            </button>
          )}
        </div>
      </div>
      {message && (
        <div
          className={message.type === "error" ? styles.messageError : styles.messageInfo}
          role={message.type === "error" ? "alert" : "status"}
        >
          {message.text}
          {message.details && message.details.length > 0 && (
            <ul className={styles.messageList}>
              {message.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className={gridClassName}>{children}</div>
    </section>
  );
}
