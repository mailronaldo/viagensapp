import { requireMaster } from "@/lib/auth";
import { listLodgingFacilities } from "@/services/catalogs";
import { addLodgingFacilityAction, deleteLodgingFacilityAction } from "@/app/actions/catalogs";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { AddPanel, Card, EmptyState, ErrorBanner, Field, btnPrimary, inputCls } from "@/components/ui";

export const metadata = { title: "Agência · Facilidades de hospedagem" };

export default async function LodgingFacilitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireMaster();
  const { error } = await searchParams;
  const facilities = await listLodgingFacilities();

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Facilidades de hospedagem</h1>
      <p className="mb-6 text-sm text-slate-500">
        Opções disponíveis pra marcar no cadastro da hospedagem (ex.: Wi-Fi, Piscina, Estacionamento), valendo para
        todos os clientes e viagens.
      </p>

      <ErrorBanner message={error} />

      <AddPanel title="Nova facilidade" defaultOpen={facilities.length === 0}>
        <form action={addLodgingFacilityAction} className="grid gap-3 sm:grid-cols-6">
          <Field label="Nome" className="sm:col-span-4">
            <input name="name" required placeholder="Ex.: Wi-Fi" className={inputCls} />
          </Field>
          <div className="sm:col-span-6">
            <button className={btnPrimary}>Salvar facilidade</button>
          </div>
        </form>
      </AddPanel>

      {facilities.length === 0 ? (
        <EmptyState>Nenhuma facilidade cadastrada ainda.</EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {facilities.map((f) => (
            <li key={f.id}>
              <Card className="flex items-center justify-between gap-3 !p-3">
                <p className="truncate font-medium">{f.name}</p>
                <ConfirmDeleteButton
                  label="Excluir facilidade"
                  confirmTitle="Excluir esta facilidade?"
                  confirmDescription="Só é possível excluir se nenhuma hospedagem estiver usando essa facilidade."
                  deleteAction={deleteLodgingFacilityAction.bind(null, f.id)}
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
