export function RoleSheet({ children }: { children: React.ReactNode }) {
  return (
    <div className="sheet" role="dialog" aria-modal="true">
      {children}
      <button>OK</button>
    </div>
  );
}
