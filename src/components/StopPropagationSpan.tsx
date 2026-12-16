"use client";

/**
 * Impede que um clique num filho (ex.: link de anexo) "borbulhe" pra um
 * <summary> ancestral e acabe abrindo/fechando o painel junto. Precisa ser um
 * Client Component à parte porque o onClick não pode ser passado direto de um
 * Server Component (ver ConfirmDeleteButton.tsx, mesmo motivo).
 */
export function StopPropagationSpan({ children }: { children: React.ReactNode }) {
  return (
    <span onClick={(e) => e.stopPropagation()} className="contents">
      {children}
    </span>
  );
}
