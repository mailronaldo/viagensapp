import { requireMaster } from "@/lib/auth";
import { listPassTypes } from "@/services/catalogs";
import { addPassTypeAction, deletePassTypeAction } from "@/app/actions/catalogs";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { AddPanel, Card, EmptyState, ErrorBanner, Field, btnPrimary, inputCls } from "@/components/ui";

export const metadata = { title: "Agência · Tipos de passe" };

export default async function PassTypesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireMaster();
  const { error } = await searchParams;
  const types = await listPassTypes();

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Tipos de passe</h1>
      <p className="mb-6 text-sm text-slate-500">
        Opções do campo &ldquo;Tipo de Passe&rdquo; ao cadastrar um passe, valendo para todos os clientes e viagens.
        Decide onde o passe pode ser vinculado: um passe do tipo &ldquo;Transporte&rdquo; só aparece no card
        &ldquo;Passe&rdquo; de um transporte, e um do tipo &ldquo;Atração&rdquo; só no de uma atividade.
      </p>

      <ErrorBanner message={error} />

      <AddPanel title="Novo tipo de passe" defaultOpen={types.length === 0}>
        <form action={addPassTypeAction} className="grid gap-3 sm:grid-cols-6">
          <Field label="Nome" className="sm:col-span-4">
            <input name="name" required placeholder="Ex.: Transporte" className={inputCls} />
          </Field>
          <div className="sm:col-span-6">
            <button className={btnPrimary}>Salvar tipo</button>
          </div>
        </form>
      </AddPanel>

      {types.length === 0 ? (
        <EmptyState>Nenhum tipo de passe cadastrado ainda.</EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {types.map((pt) => (
            <li key={pt.id}>
              <Card className="flex items-center justify-between gap-3 !p-3">
                <p className="truncate font-medium">{pt.name}</p>
                <ConfirmDeleteButton
                  label="Excluir tipo de passe"
                  confirmTitle="Excluir este tipo de passe?"
                  confirmDescription="Só é possível excluir se nenhum passe estiver usando esse tipo."
                  deleteAction={deletePassTypeAction.bind(null, pt.id)}
                  size="sm"
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
