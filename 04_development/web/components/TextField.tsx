import styles from "./Form.module.css";

interface Props {
  id: string;
  label: string;
  type?: "text" | "email" | "password";
  value: string;
  onChange: (v: string) => void;
  error?: string;
  autoComplete?: string;
}

export default function TextField({
  id,
  label,
  type = "text",
  value,
  onChange,
  error,
  autoComplete,
}: Props) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        className={`${styles.input} ${error ? styles.inputError : ""}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={!!error}
      />
      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
}
