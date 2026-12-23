export default function StatusMessage({ message, kind = "ok", children }) {
    if (!message && !children) return null;
    return (
        <div className={`msg ${kind}`} role="status">
            {children || message}
        </div>
    );
}
