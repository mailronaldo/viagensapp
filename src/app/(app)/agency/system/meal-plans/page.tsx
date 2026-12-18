import { requireMaster } from "@/lib/auth";
import { listMealPlans } from "@/services/catalogs";
import { addMealPlanAction, deleteMealPlanAction } from "@/app/actions/catalogs";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { AddPanel, Card, EmptyState, ErrorBanner, Field, btnPrimary, inputCls } from "@/components/ui";

export const metadata = { title: "Agência · Regimes de pensão" };

export default async function MealPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireMaster();
  const { error } = await searchParams;
  const mealPlans = await listMealPlans();

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Regimes de pensão</h1>
      <p className="mb-6 text-sm text-slate-500">
        Opções do campo &ldquo;Regime de pensão&rdquo; ao cadastrar um voucher de hospedagem (ex.: Café da manhã, All
        inclusive), valendo para todos os clientes e viagens.
      </p>

      <ErrorBanner message={error} />

      <AddPanel title="Novo regime de pensão" defaultOpen={mealPlans.length === 0}>
        <form action={addMealPlanAction} className="grid gap-3 sm:grid-cols-6">
          <Field label="Nome" className="sm:col-span-4">
            <input name="name" required placeholder="Ex.: Café da manhã" className={inputCls} />
          </Field>
          <div className="sm:col-span-6">
            <button className={btnPrimary}>Salvar regime</button>
          </div>
        </form>
      </AddPanel>

      {mealPlans.length === 0 ? (
        <EmptyState>Nenhum regime de pensão cadastrado ainda.</EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {mealPlans.map((mp) => (
            <li key={mp.id}>
              <Card className="flex items-center justify-between gap-3 !p-3">
                <p className="truncate font-medium">{mp.name}</p>
                <ConfirmDeleteButton
                  label="Excluir regime de pensão"
                  confirmTitle="Excluir este regime de pensão?"
                  confirmDescription="Só é possível excluir se nenhum voucher estiver usando esse regime."
                  deleteAction={deleteMealPlanAction.bind(null, mp.id)}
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
