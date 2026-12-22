import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { requireTripAccess } from "@/lib/access";
import { formatDate, formatMoney } from "@/lib/format";
import { getLoginUrl } from "@/lib/origin";
import { listTravelerPasses } from "@/services/passes";
import { listTravelerTickets } from "@/services/tickets";
import { listPassTypes } from "@/services/catalogs";
import { listClientCurrencyCodes } from "@/services/currencies";
import { listTripTravelerOptions } from "@/services/trip-travelers";
import { listPayments } from "@/services/payments";
import { addPaymentAction, updatePaymentAction } from "@/app/actions/payments";
import { deleteChipAction, upsertChipAction } from "@/app/actions/chips";
import {
  setTravelerAccessActiveFromTripAction,
  setTravelerPermissionFromTripAction,
  updateTravelerFromTripAction,
} from "@/app/actions/travelers";
import { addPassAction, deletePassAction, updatePassAction } from "@/app/actions/passes";
import { deleteInsuranceAction, upsertInsuranceAction } from "@/app/actions/travel-insurance";
import { getTravelerInsurance } from "@/services/travel-insurance";
import { addVisaAction, deleteVisaAction, updateVisaAction } from "@/app/actions/travel-visas";
import { listTravelerVisas } from "@/services/travel-visas";
import { ChipFields, InsuranceFields, PassFields, PaymentFields, PaymentList, VisaFields } from "@/components/TripFields";
import { TravelerAccessForm } from "@/components/TravelerAccess";
import { SavedModal } from "@/components/SavedModal";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { AddPanel, Card, EmptyState, ErrorBanner, Field, Tag, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { VALUE_STATUS_LABEL, VALUE_STATUS_TONE } from "@/lib/labels";

export const metadata = { title: "Viajante" };

export default async function TravelerHubPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; travelerId: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { id, travelerId } = await params;
  const { error, saved } = await searchParams;
  const { trip, role, canWrite } = await requireTripAccess(id);

  const [linked] = await db
    .select({ traveler: t.travelers, permission: t.tripTravelers.permission })
    .from(t.tripTravelers)
    .innerJoin(t.travelers, eq(t.travelers.id, t.tripTravelers.travelerId))
    .where(and(eq(t.tripTravelers.tripId, trip.id), eq(t.tripTravelers.travelerId, travelerId)))
    .limit(1);
  if (!linked) notFound();
  const { traveler, permission } = linked;

  const [chip, [login], tickets, passes, visas, currencies, insurance, travelerOptions, passTypes] = await Promise.all([
    db.select().from(t.chips).where(and(eq(t.chips.tripId, trip.id), eq(t.chips.travelerId, travelerId))).limit(1).then(([c]) => c),
    traveler.userId
      ? db.select({ active: t.users.active, mustChangePassword: t.users.mustChangePassword }).from(t.users).where(eq(t.users.id, traveler.userId)).limit(1)
      : Promise.resolve([null]),
    listTravelerTickets(trip.id, travelerId),
    listTravelerPasses(trip.id, travelerId),
    listTravelerVisas(trip.id, travelerId),
    listClientCurrencyCodes(trip.ownerId),
    getTravelerInsurance(trip.id, travelerId),
    listTripTravelerOptions(trip),
    listPassTypes(),
  ]);
  const travelerPayerName = new Map(travelerOptions.map((tr) => [tr.id ?? "owner", tr.name]));
  const [insurancePayments, chipPayments, passPaymentsEntries, visaPaymentsEntries] = await Promise.all([
    insurance ? listPayments("TRAVEL_INSURANCE", insurance.id) : Promise.resolve([]),
    chip ? listPayments("CHIP", chip.id) : Promise.resolve([]),
    Promise.all(passes.map(async (p) => [p.id, await listPayments("PASS", p.id)] as const)),
    Promise.all(visas.map(async (v) => [v.id, await listPayments("TRAVEL_VISA", v.id)] as const)),
  ]);
  const passPaymentsByPass = new Map(passPaymentsEntries);
  const visaPaymentsByVisa = new Map(visaPaymentsEntries);
  const attachment = chip?.receiptDocumentId
    ? await db
        .select({ fileName: t.documents.fileName })
        .from(t.documents)
        .where(eq(t.documents.id, chip.receiptDocumentId))
        .limit(1)
        .then(([doc]) => (doc ? { name: doc.fileName, href: `/api/files/${trip.id}/${chip.receiptDocumentId}` } : null))
    : null;
  const policyAttachment = insurance?.policyDocumentId
    ? await db
        .select({ fileName: t.documents.fileName })
        .from(t.documents)
        .where(eq(t.documents.id, insurance.policyDocumentId))
        .limit(1)
        .then(([doc]) => (doc ? { name: doc.fileName, href: `/api/files/${trip.id}/${insurance.policyDocumentId}` } : null))
    : null;
  const passAttachmentIds = passes.map((p) => p.attachmentDocumentId).filter((docId): docId is string => !!docId);
  const passAttachments = passAttachmentIds.length
    ? await db.select({ id: t.documents.id, fileName: t.documents.fileName }).from(t.documents).where(inArray(t.documents.id, passAttachmentIds))
    : [];
  const passAttachmentById = new Map(passAttachments.map((d) => [d.id, d.fileName]));
  const visaAttachmentIds = visas.map((v) => v.attachmentDocumentId).filter((docId): docId is string => !!docId);
  const visaAttachments = visaAttachmentIds.length
    ? await db.select({ id: t.documents.id, fileName: t.documents.fileName }).from(t.documents).where(inArray(t.documents.id, visaAttachmentIds))
    : [];
  const visaAttachmentById = new Map(visaAttachments.map((d) => [d.id, d.fileName]));
  const loginUrl = await getLoginUrl();
  const canEditCadastro = canWrite;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href={`/trips/${trip.id}/travelers`} className="text-xs text-slate-500 hover:underline">
        ← Viajantes
      </Link>
      {saved === "1" && (
        <SavedModal key={saved} show title="Chip salvo ✓" body="As informações de internet / telefonia foram salvas." cleanUrl={`/trips/${trip.id}/travelers/${travelerId}`} />
      )}
      {saved === "cadastro" && (
        <SavedModal key={saved} show title="Cadastro salvo ✓" body="Os dados do viajante foram atualizados." cleanUrl={`/trips/${trip.id}/travelers/${travelerId}`} />
      )}
      {saved === "seguro" && (
        <SavedModal key={saved} show title="Seguro salvo ✓" body="Os dados do seguro viagem foram salvos." cleanUrl={`/trips/${trip.id}/travelers/${travelerId}`} />
      )}
      <ErrorBanner message={error} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <h2 className="mb-3 text-lg font-medium">{traveler.name}</h2>
            {canEditCadastro ? (
              <form action={updateTravelerFromTripAction.bind(null, trip.id, travelerId)} className="grid gap-3 sm:grid-cols-6">
                <Field label="Nome completo" className="sm:col-span-4">
                  <input name="name" required defaultValue={traveler.name} className={inputCls} />
                </Field>
                <Field label="Nascimento" className="sm:col-span-2">
                  <input name="birthDate" type="date" defaultValue={traveler.birthDate ?? ""} className={inputCls} />
                </Field>
                <Field label="E-mail" className="sm:col-span-3">
                  <input name="email" type="email" defaultValue={traveler.email ?? ""} readOnly={!!traveler.userId} className={inputCls} />
                </Field>
                <Field label="Telefone / WhatsApp" className="sm:col-span-3">
                  <input name="phone" inputMode="tel" defaultValue={traveler.phone ?? ""} className={inputCls} />
                </Field>
                <Field label="Documento (passaporte, RG ou CPF)" className="sm:col-span-6">
                  <input name="documentNumber" defaultValue={traveler.documentNumber ?? ""} className={inputCls} />
                </Field>
                <Field label="Observações" className="sm:col-span-6">
                  <textarea name="notes" rows={3} defaultValue={traveler.notes ?? ""} className={inputCls} />
                </Field>
                <div className="sm:col-span-6">
                  <button className={btnPrimary}>Salvar cadastro</button>
                </div>
              </form>
            ) : (
              <p className="text-sm text-slate-600">
                {[traveler.email, traveler.phone, traveler.birthDate ? `nasc. ${formatDate(traveler.birthDate)}` : null]
                  .filter(Boolean)
                  .join(" · ") || "Sem contato cadastrado"}
              </p>
            )}
          </Card>

          <div className="mt-6">
            <AddPanel title={`Vistos${visas.length > 0 ? ` (${visas.length})` : ""}`}>
              {visas.length > 0 && (
                <ul className="mb-4 space-y-2 text-sm">
                  {visas.map((v) => (
                    <li key={v.id} className="rounded-lg border border-slate-200">
                      <details className="group">
                        <summary className="flex cursor-pointer items-center justify-between gap-2 p-3">
                          <div className="min-w-0">
                            <p className="font-medium">{v.name}</p>
                            <p className="text-xs text-slate-500">
                              {[v.issuer, v.endDate ? `vence ${formatDate(v.endDate)}` : null].filter(Boolean).join(" · ")}
                            </p>
                            <Tag tone={VALUE_STATUS_TONE[v.status]}>{VALUE_STATUS_LABEL[v.status]}</Tag>
                          </div>
                          <span className="flex shrink-0 items-center gap-3">
                            <span className="text-xs text-brand-700 group-open:hidden">editar</span>
                            <span className="hidden text-xs text-brand-700 group-open:inline">fechar</span>
                          </span>
                        </summary>
                        {canWrite && (
                          <div className="border-t border-slate-100 p-3">
                            <div className="mb-3 flex items-center justify-end">
                              <ConfirmDeleteButton
                                label="Excluir"
                                confirmTitle="Excluir este visto?"
                                confirmDescription="Isso remove o visto deste viajante."
                                deleteAction={deleteVisaAction.bind(null, trip.id, travelerId, v.id)}
                                size="sm"
                              />
                            </div>
                            <form action={updateVisaAction.bind(null, trip.id, travelerId, v.id)} className="grid gap-3 sm:grid-cols-6">
                              <VisaFields
                                trip={trip}
                                visa={v}
                                currencies={currencies}
                                attachment={
                                  v.attachmentDocumentId
                                    ? { name: visaAttachmentById.get(v.attachmentDocumentId) ?? "anexo", href: `/api/files/${trip.id}/${v.attachmentDocumentId}` }
                                    : null
                                }
                              />
                              <div className="sm:col-span-6">
                                <button className={btnPrimary}>Salvar visto</button>
                              </div>
                            </form>
                            <div className="mt-4 border-t border-slate-100 pt-3">
                              <p className="mb-2 text-xs font-medium text-slate-600">
                                Pagamentos{(visaPaymentsByVisa.get(v.id)?.length ?? 0) > 0 ? ` (${visaPaymentsByVisa.get(v.id)!.length})` : ""}
                              </p>
                              <PaymentList
                                payments={visaPaymentsByVisa.get(v.id) ?? []}
                                travelerName={travelerPayerName}
                                travelers={travelerOptions}
                                currency={v.currency ?? trip.baseCurrency}
                                editAction={(paymentId) =>
                                  updatePaymentAction.bind(null, trip.id, "TRAVEL_VISA", v.id, paymentId, `/trips/${trip.id}/travelers/${travelerId}`)
                                }
                              />
                              <form
                                action={addPaymentAction.bind(null, trip.id, "TRAVEL_VISA", v.id, `/trips/${trip.id}/travelers/${travelerId}`)}
                                className="grid gap-3 sm:grid-cols-6"
                              >
                                <PaymentFields travelers={travelerOptions} currency={v.currency ?? trip.baseCurrency} defaultCostWho={travelerId} />
                                <div className="sm:col-span-6">
                                  <button className={btnPrimary}>Lançar pagamento</button>
                                </div>
                              </form>
                            </div>
                          </div>
                        )}
                      </details>
                    </li>
                  ))}
                </ul>
              )}
              {canWrite && (
                <form action={addVisaAction.bind(null, trip.id, travelerId)} className="grid gap-3 sm:grid-cols-6">
                  <VisaFields trip={trip} currencies={currencies} />
                  <div className="sm:col-span-6">
                    <button className={btnPrimary}>Cadastrar visto</button>
                  </div>
                </form>
              )}
            </AddPanel>
          </div>

          <div className="mt-6">
            <AddPanel title="Seguro viagem">
              {insurance && (
                <div className="mb-3 flex items-center justify-end">
                  <ConfirmDeleteButton
                    label="Remover seguro"
                    confirmTitle="Remover este seguro?"
                    confirmDescription="Isso remove a apólice de seguro viagem deste viajante nesta viagem."
                    deleteAction={deleteInsuranceAction.bind(null, trip.id, travelerId)}
                    size="sm"
                  />
                </div>
              )}
              {canWrite ? (
                <form action={upsertInsuranceAction.bind(null, trip.id, travelerId)} className="grid gap-3 sm:grid-cols-6">
                  <InsuranceFields trip={trip} insurance={insurance} attachment={policyAttachment} currencies={currencies} />
                  <div className="sm:col-span-6">
                    <button className={btnPrimary}>Salvar</button>
                  </div>
                </form>
              ) : (
                <p className="text-sm text-slate-500">Você não tem permissão para editar esta viagem.</p>
              )}
              {insurance && canWrite && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="mb-2 text-xs font-medium text-slate-600">
                    Pagamentos{insurancePayments.length > 0 ? ` (${insurancePayments.length})` : ""}
                  </p>
                  <PaymentList
                    payments={insurancePayments}
                    travelerName={travelerPayerName}
                    travelers={travelerOptions}
                    currency={insurance.currency ?? trip.baseCurrency}
                    editAction={(paymentId) =>
                      updatePaymentAction.bind(null, trip.id, "TRAVEL_INSURANCE", insurance.id, paymentId, `/trips/${trip.id}/travelers/${travelerId}`)
                    }
                  />
                  <form
                    action={addPaymentAction.bind(null, trip.id, "TRAVEL_INSURANCE", insurance.id, `/trips/${trip.id}/travelers/${travelerId}`)}
                    className="grid gap-3 sm:grid-cols-6"
                  >
                    <PaymentFields travelers={travelerOptions} currency={insurance.currency ?? trip.baseCurrency} defaultCostWho={travelerId} />
                    <div className="sm:col-span-6">
                      <button className={btnPrimary}>Lançar pagamento</button>
                    </div>
                  </form>
                </div>
              )}
            </AddPanel>
          </div>

          <div className="mt-6 space-y-4">
          <AddPanel title="Internet / chip">

            {chip && (
              <div className="mb-3 flex items-center justify-end">
                <ConfirmDeleteButton
                  label="Remover chip"
                  confirmTitle="Remover este chip?"
                  confirmDescription="Isso remove o registro de internet / telefonia deste viajante nesta viagem."
                  deleteAction={deleteChipAction.bind(null, trip.id, travelerId)}
                  size="sm"
                />
              </div>
            )}
            {canWrite ? (
              <form action={upsertChipAction.bind(null, trip.id, travelerId)} className="grid gap-3 sm:grid-cols-6">
                <ChipFields trip={trip} chip={chip} attachment={attachment} currencies={currencies} />
                <div className="sm:col-span-6">
                  <button className={btnPrimary}>Salvar</button>
                </div>
              </form>
            ) : (
              <p className="text-sm text-slate-500">Você não tem permissão para editar esta viagem.</p>
            )}
            {chip && canWrite && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-medium text-slate-600">
                  Pagamentos{chipPayments.length > 0 ? ` (${chipPayments.length})` : ""}
                </p>
                <PaymentList
                  payments={chipPayments}
                  travelerName={travelerPayerName}
                  travelers={travelerOptions}
                  currency={chip.currency ?? trip.baseCurrency}
                  editAction={(paymentId) => updatePaymentAction.bind(null, trip.id, "CHIP", chip.id, paymentId, `/trips/${trip.id}/travelers/${travelerId}`)}
                />
                <form action={addPaymentAction.bind(null, trip.id, "CHIP", chip.id, `/trips/${trip.id}/travelers/${travelerId}`)} className="grid gap-3 sm:grid-cols-6">
                  <PaymentFields travelers={travelerOptions} currency={chip.currency ?? trip.baseCurrency} defaultCostWho={travelerId} />
                  <div className="sm:col-span-6">
                    <button className={btnPrimary}>Lançar pagamento</button>
                  </div>
                </form>
              </div>
            )}
          </AddPanel>

          <AddPanel title={`Ingressos${tickets.length > 0 ? ` (${tickets.length})` : ""}`}>
            {tickets.length === 0 ? (
              <EmptyState>Nenhum ingresso cadastrado ainda nesta viagem.</EmptyState>
            ) : (
              <ul className="space-y-2 text-sm">
                {tickets.map((row) => (
                  <li key={row.ticket.id}>
                    <Link href={`/trips/${trip.id}/itinerary/items/${row.ticket.itemId}`} className="block rounded-lg border border-slate-200 p-3 hover:border-brand-600">
                      <p className="font-medium">{row.itemTitle}</p>
                      <p className="text-xs text-slate-500">
                        {formatDate(row.itemDate)}
                        {row.ticket.provider ? ` · ${row.ticket.provider}` : ""}
                        {row.ticket.price ? ` · ${formatMoney(row.ticket.price, row.ticket.currency ?? "BRL")}` : ""}
                      </p>
                      <Tag tone={VALUE_STATUS_TONE[row.ticket.status]}>{VALUE_STATUS_LABEL[row.ticket.status]}</Tag>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </AddPanel>

          <AddPanel title={`Passes${passes.length > 0 ? ` (${passes.length})` : ""}`}>
            {passes.length > 0 && (
              <ul className="mb-4 space-y-2 text-sm">
                {passes.map((p) => (
                  <li key={p.id} className="rounded-lg border border-slate-200">
                    <details className="group">
                      <summary className="flex cursor-pointer items-center justify-between gap-2 p-3">
                        <div className="min-w-0">
                          <p className="font-medium">{p.name}</p>
                          <p className="text-xs text-slate-500">
                            {[p.provider, `uso ${p.usedCount} de ${p.maxUses ?? "∞"}`, p.activationDate ? `ativo desde ${formatDate(p.activationDate)}` : p.firstUsedAt ? `1º uso ${formatDate(p.firstUsedAt)}` : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <Tag tone={VALUE_STATUS_TONE[p.status]}>{VALUE_STATUS_LABEL[p.status]}</Tag>
                        </div>
                        <span className="flex shrink-0 items-center gap-3">
                          <span className="text-xs text-brand-700 group-open:hidden">editar</span>
                          <span className="hidden text-xs text-brand-700 group-open:inline">fechar</span>
                        </span>
                      </summary>
                      {canWrite && (
                        <div className="border-t border-slate-100 p-3">
                          {p.usedCount === 0 && (
                            <div className="mb-3 flex items-center justify-end">
                              <ConfirmDeleteButton
                                label="Excluir"
                                confirmTitle="Excluir este passe?"
                                confirmDescription="Isso remove o passe deste viajante."
                                deleteAction={deletePassAction.bind(null, trip.id, travelerId, p.id)}
                                size="sm"
                              />
                            </div>
                          )}
                          <form action={updatePassAction.bind(null, trip.id, travelerId, p.id)} className="grid gap-3 sm:grid-cols-6">
                            <PassFields
                              trip={trip}
                              currencies={currencies}
                              passTypes={passTypes}
                              pass={p}
                              attachment={
                                p.attachmentDocumentId
                                  ? { name: passAttachmentById.get(p.attachmentDocumentId) ?? "anexo", href: `/api/files/${trip.id}/${p.attachmentDocumentId}` }
                                  : null
                              }
                            />
                            <div className="sm:col-span-6">
                              <button className={btnPrimary}>Salvar passe</button>
                            </div>
                          </form>
                          <div className="mt-4 border-t border-slate-100 pt-3">
                            <p className="mb-2 text-xs font-medium text-slate-600">
                              Pagamentos{(passPaymentsByPass.get(p.id)?.length ?? 0) > 0 ? ` (${passPaymentsByPass.get(p.id)!.length})` : ""}
                            </p>
                            <PaymentList
                              payments={passPaymentsByPass.get(p.id) ?? []}
                              travelerName={travelerPayerName}
                              travelers={travelerOptions}
                              currency={p.currency ?? trip.baseCurrency}
                              editAction={(paymentId) => updatePaymentAction.bind(null, trip.id, "PASS", p.id, paymentId, `/trips/${trip.id}/travelers/${travelerId}`)}
                            />
                            <form
                              action={addPaymentAction.bind(null, trip.id, "PASS", p.id, `/trips/${trip.id}/travelers/${travelerId}`)}
                              className="grid gap-3 sm:grid-cols-6"
                            >
                              <PaymentFields travelers={travelerOptions} currency={p.currency ?? trip.baseCurrency} defaultCostWho={travelerId} />
                              <div className="sm:col-span-6">
                                <button className={btnPrimary}>Lançar pagamento</button>
                              </div>
                            </form>
                          </div>
                        </div>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            )}
            {canWrite && (
              <form action={addPassAction.bind(null, trip.id, travelerId)} className="grid gap-3 sm:grid-cols-6">
                <PassFields trip={trip} currencies={currencies} passTypes={passTypes} />
                <div className="sm:col-span-6">
                  <button className={btnPrimary}>Cadastrar passe</button>
                </div>
              </form>
            )}
          </AddPanel>
          </div>
        </div>

        <div className="space-y-4">
          {canWrite && (
            <Card>
              <h3 className="mb-2 text-sm font-medium">Permissão nesta viagem</h3>
              <p className="mb-3 text-xs text-slate-500">
                Total = vira administrador da viagem, como o cliente. Leitura = só vê o painel dele.
              </p>
              <form action={setTravelerPermissionFromTripAction.bind(null, trip.id, travelerId)} className="flex items-center gap-2">
                <select name="permission" defaultValue={permission} className={inputCls}>
                  <option value="READ">Apenas leitura</option>
                  <option value="FULL">Permissão total</option>
                </select>
                <button className={btnPrimary}>Salvar</button>
              </form>
            </Card>
          )}

          {role === "OWNER" && (
            <AddPanel title="Gestor de acesso" defaultOpen>

              <p className="mb-3 text-sm text-slate-600">
                Com o acesso, {traveler.name.split(" ")[0]} entra com o e-mail do cadastro e vê, somente para
                leitura, o roteiro, as agendas, transportes, hospedagens e os documentos liberados para ele nas
                viagens em que estiver no grupo.
              </p>
              {traveler.userId ? (
                <p className="mb-3 text-sm">
                  Status:{" "}
                  <strong className={login?.active ? "text-emerald-700" : "text-rose-700"}>
                    {login?.active ? "ativo" : "desativado"}
                  </strong>
                  {login?.mustChangePassword ? " · ainda não trocou a senha temporária" : ""}
                </p>
              ) : !traveler.email ? (
                <p className="mb-3 text-sm text-amber-700">Cadastre o e-mail do viajante acima e salve para poder gerar o acesso.</p>
              ) : null}
              {traveler.email && <TravelerAccessForm travelerId={traveler.id} hasAccess={!!traveler.userId} loginUrl={loginUrl} />}
              {traveler.userId && (
                <form action={setTravelerAccessActiveFromTripAction.bind(null, trip.id, travelerId, !login?.active)} className="mt-3">
                  <button className={btnGhost}>{login?.active ? "Desativar acesso" : "Reativar acesso"}</button>
                </form>
              )}
            </AddPanel>
          )}
        </div>
      </div>
    </div>
  );
}
