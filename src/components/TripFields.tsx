import type { Booking, Chip, Errand, Expense, ItineraryItem, Lodging, Payment, TravelInsurance, TravelVisa } from "@/db/schema";
import { AddPanel, CategoryOptions, EmptyState, EnumSelect, Field, btnPrimary, inputCls } from "@/components/ui";
import { NeighborhoodSelect } from "@/components/NeighborhoodSelect";
import { TripTypeToggle } from "@/components/TripTypeToggle";
import { AddStoreButton } from "@/components/AddStoreButton";
import { formatDate, formatMoney } from "@/lib/format";
import {
  ERRAND_PAYMENT_STATUS_LABEL,
  ERRAND_PURCHASE_STATUS_LABEL,
  ERRAND_VALUE_STATUS_LABEL,
  PASS_USAGE_MODE_LABEL,
  PAYMENT_FORM_LABEL,
  PAYMENT_METHOD_LABEL,
  VOUCHER_CHECK_IN_STATUS_LABEL,
} from "@/lib/labels";

type Category = { id: string; name: string };

function CurrencyOptions({ currencies }: { currencies: string[] }) {
  return (
    <>
      {currencies.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </>
  );
}

/** "1234.50" → "1234,50" (formato do campo, aceito por parseDecimal). */
const dec = (v: string | null | undefined) => (v ? v.replace(".", ",") : "");
/** "2026-05-01 14:30:00" → "2026-05-01T14:30" (datetime-local). */
const local = (v: string | null | undefined) => (v ? v.slice(0, 16).replace(" ", "T") : "");

/** Campo de anexo: no modo edição mostra o arquivo atual e a opção de remover. */
function AttachmentField({
  label,
  name,
  removeName,
  current,
  href,
  className,
}: {
  label: string;
  name: string;
  removeName: string;
  current?: string | null;
  href?: string | null;
  className: string;
}) {
  return (
    <div className={className}>
      <Field label={current ? `${label} — enviar outro substitui o atual` : label}>
        <input name={name} type="file" accept="application/pdf,image/*" className={inputCls} />
      </Field>
      {current && (
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
          <a href={href ?? "#"} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
            📎 {current}
          </a>
          <label className="inline-flex items-center gap-1">
            <input type="checkbox" name={removeName} /> remover anexo
          </label>
        </p>
      )}
    </div>
  );
}

export function ItemMainFields({
  trip,
  cities,
  types,
  neighborhoods,
  item,
  defaultDate,
}: {
  trip: { startDate: string; endDate: string };
  cities: { id: string; name: string }[];
  types: { id: string; name: string }[];
  neighborhoods: { id: string; name: string; cityId: string; cityName: string }[];
  item?: ItineraryItem;
  defaultDate?: string;
}) {
  return (
    <>
      <Field label="Título" className="sm:col-span-4">
        <input name="title" required defaultValue={item?.title} placeholder="Ex.: Torre de Belém" className={inputCls} />
      </Field>
      <Field label="Tipo" className="sm:col-span-2">
        <select name="type" defaultValue={item?.type ?? "ATTRACTION"} className={inputCls}>
          {types.map((ty) => (
            <option key={ty.id} value={ty.id}>
              {ty.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Data" className="sm:col-span-2">
        <input
          name="date"
          type="date"
          required
          defaultValue={item?.date ?? defaultDate}
          min={trip.startDate}
          max={trip.endDate}
          className={inputCls}
        />
      </Field>
      <Field label="Início" className="sm:col-span-1">
        <input name="startTime" type="time" defaultValue={item?.startTime ?? ""} className={inputCls} />
      </Field>
      <Field label="Fim" className="sm:col-span-1">
        <input name="endTime" type="time" defaultValue={item?.endTime ?? ""} className={inputCls} />
      </Field>
      <Field label="Cidade" className="sm:col-span-2">
        <select name="cityId" className={inputCls} defaultValue={item?.cityId ?? ""}>
          <option value="">—</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Local" className="sm:col-span-3">
        <input name="location" defaultValue={item?.location ?? ""} className={inputCls} />
      </Field>
      <Field label="Endereço" className="sm:col-span-3">
        <input name="address" defaultValue={item?.address ?? ""} className={inputCls} />
      </Field>
      <Field label="Bairro/Região" className="sm:col-span-3">
        <NeighborhoodSelect neighborhoods={neighborhoods} cities={cities} defaultValue={item?.neighborhoodId ?? ""} required={!item} />
      </Field>
      <Field label="Custo estimado" className="sm:col-span-2">
        <input name="costEstimate" inputMode="decimal" defaultValue={dec(item?.costEstimate)} placeholder="0,00" className={inputCls} />
        <p className="mt-1 text-xs text-slate-500">Informativo, pra planejamento — o controle de pagamento fica em Reserva/Voucher e nos custos avulsos, abaixo.</p>
      </Field>
      <Field label="Observações" className="sm:col-span-6">
        <textarea name="notes" rows={2} defaultValue={item?.notes ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

/**
 * Campos da reserva. `formId`, quando informado, faz os campos valerem pro
 * form daquele id mesmo renderizados fora dele (atributo `form=`) — é o que
 * permite colocar isso num card na lateral, fora do <form> principal.
 */
export function ReservationFields({
  trip,
  item,
  reservationAttachment,
  formId,
  currencies,
}: {
  trip: { baseCurrency: string };
  item?: ItineraryItem;
  reservationAttachment?: { name: string; href: string } | null;
  formId?: string;
  currencies: string[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Fornecedor / site" className="sm:col-span-2">
        <input name="reservationProvider" form={formId} defaultValue={item?.reservationProvider ?? ""} className={inputCls} />
      </Field>
      <Field label="Código da reserva" className="sm:col-span-2">
        <input name="reservationCode" form={formId} defaultValue={item?.reservationCode ?? ""} className={inputCls} />
      </Field>
      <Field label="Valor">
        <input
          name="reservationPrice"
          form={formId}
          inputMode="decimal"
          defaultValue={dec(item?.reservationPrice)}
          placeholder="0,00"
          className={inputCls}
        />
      </Field>
      <Field label="Moeda">
        <select name="reservationCurrency" form={formId} defaultValue={item?.reservationCurrency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label={reservationAttachment ? "Voucher — enviar outro substitui o atual" : "Voucher (PDF ou imagem)"}>
          <input name="reservationVoucher" form={formId} type="file" accept="application/pdf,image/*" className={inputCls} />
        </Field>
        {reservationAttachment && (
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
            <a href={reservationAttachment.href} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
              📎 {reservationAttachment.name}
            </a>
            <label className="inline-flex items-center gap-1">
              <input type="checkbox" name="removeReservationVoucher" form={formId} /> remover anexo
            </label>
          </p>
        )}
      </div>
      <Field label="Detalhes" className="sm:col-span-2">
        <textarea name="reservationDetails" form={formId} rows={2} defaultValue={item?.reservationDetails ?? ""} className={inputCls} />
      </Field>
    </div>
  );
}

/** Usado no formulário rápido de criação (página do dia): tudo num <form> só, sem card lateral. */
export function ItemFields({
  trip,
  cities,
  types,
  neighborhoods,
  item,
  defaultDate,
  reservationAttachment,
  currencies,
}: {
  trip: { id: string; startDate: string; endDate: string; baseCurrency: string };
  cities: { id: string; name: string }[];
  types: { id: string; name: string }[];
  neighborhoods: { id: string; name: string; cityId: string; cityName: string }[];
  item?: ItineraryItem;
  defaultDate?: string;
  reservationAttachment?: { name: string; href: string } | null;
  currencies: string[];
}) {
  return (
    <>
      <ItemMainFields trip={trip} cities={cities} types={types} neighborhoods={neighborhoods} item={item} defaultDate={defaultDate} />
      <div id="reserva" className="sm:col-span-6">
        <AddPanel title="Voucher/Reserva desta atividade (opcional — preencha se já reservou)" defaultOpen={false}>
          <ReservationFields trip={trip} item={item} reservationAttachment={reservationAttachment} currencies={currencies} />
        </AddPanel>
      </div>
    </>
  );
}

export function LodgingFields({
  cities,
  types,
  lodging,
  defaultDate,
  iconAttachment,
  attachment,
  facilities,
  facilityIds,
}: {
  cities: { id: string; name: string }[];
  types: { id: string; name: string }[];
  lodging?: Lodging;
  defaultDate?: string;
  iconAttachment?: { name: string; href: string } | null;
  attachment?: { name: string; href: string } | null;
  facilities?: { id: string; name: string }[];
  /** Facilidades já selecionadas (modo edição). */
  facilityIds?: string[];
}) {
  const checkedFacilities = new Set(facilityIds ?? []);
  return (
    <>
      <Field label="Nome" className="sm:col-span-4">
        <input name="name" required defaultValue={lodging?.name} placeholder="Ex.: Hotel Avenida Palace" className={inputCls} />
      </Field>
      <Field label="Tipo" className="sm:col-span-2">
        <select name="type" defaultValue={lodging?.type ?? "HOTEL"} className={inputCls}>
          {types.map((ty) => (
            <option key={ty.id} value={ty.id}>
              {ty.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Cidade" className="sm:col-span-2">
        <select name="cityId" required defaultValue={lodging?.cityId ?? ""} className={inputCls}>
          <option value="">—</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Check-in (data)" className="sm:col-span-2">
        <input name="checkInDate" type="date" defaultValue={lodging?.checkInDate ?? defaultDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Check-in (hora)" className="sm:col-span-1">
        <input name="checkInTime" type="time" defaultValue={lodging?.checkInTime ?? ""} className={inputCls} />
      </Field>
      <Field label="Check-out (data)" className="sm:col-span-2">
        <input name="checkOutDate" type="date" defaultValue={lodging?.checkOutDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Check-out (hora)" className="sm:col-span-1">
        <input name="checkOutTime" type="time" defaultValue={lodging?.checkOutTime ?? ""} className={inputCls} />
      </Field>
      <Field label="Endereço" className="sm:col-span-6">
        <input name="address" defaultValue={lodging?.address ?? ""} className={inputCls} />
      </Field>
      <Field label="Telefone do anfitrião" className="sm:col-span-3">
        <input name="hostPhone" defaultValue={lodging?.hostPhone ?? ""} className={inputCls} />
      </Field>
      {facilities && facilities.length > 0 && (
        <div className="sm:col-span-6">
          <p className="mb-2 text-xs font-medium text-slate-600">Facilidades</p>
          <div className="flex flex-wrap gap-3">
            {facilities.map((f) => (
              <label key={f.id} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" name="facilityIds" value={f.id} defaultChecked={checkedFacilities.has(f.id)} className="rounded" />
                {f.name}
              </label>
            ))}
          </div>
        </div>
      )}
      <Field label="URL da hospedagem" className="sm:col-span-3">
        <input name="websiteUrl" type="url" defaultValue={lodging?.websiteUrl ?? ""} placeholder="https://..." className={inputCls} />
      </Field>
      <Field label="URL para gerenciamento da reserva" className="sm:col-span-3">
        <input name="managementUrl" type="url" defaultValue={lodging?.managementUrl ?? ""} placeholder="https://..." className={inputCls} />
      </Field>
      <AttachmentField
        label="Ícone da hospedagem (opcional — recomendado 256×256px, PNG/JPG)"
        name="icon"
        removeName="removeIcon"
        current={iconAttachment?.name}
        href={iconAttachment?.href}
        className="sm:col-span-3"
      />
      <AttachmentField
        label="Informações da hospedagem (PDF ou imagem)"
        name="attachment"
        removeName="removeAttachment"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-3"
      />
      <Field label="Observações" className="sm:col-span-6">
        <textarea name="notes" rows={2} defaultValue={lodging?.notes ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

export function LodgingVoucherFields({
  trip,
  travelers,
  currencies,
  methods,
  subcategories,
  voucher,
  travelerIds,
  attachment,
  receiptAttachment,
  mealPlans,
}: {
  trip: { baseCurrency: string };
  travelers: { id: string | null; name: string }[];
  currencies: string[];
  methods: { id: string; name: string }[];
  subcategories: { id: string; name: string }[];
  voucher?: {
    name: string;
    subcategoryId: string | null;
    isGroup: boolean;
    provider: string | null;
    confirmationCode: string | null;
    pin: string | null;
    price: string | null;
    currency: string | null;
    status: string;
    notes: string | null;
    adultGuests: number | null;
    childGuests: number | null;
    mealPlanId: string | null;
    bedrooms: number | null;
    doubleBeds: number | null;
    singleBeds: number | null;
    sofaBeds: number | null;
    bathrooms: number | null;
    hasLavabo: boolean | null;
    hasKitchen: boolean | null;
  } | null;
  /** Viajantes já cobertos por este voucher (modo edição): "owner" ou o id do viajante. */
  travelerIds?: string[];
  attachment?: { name: string; href: string } | null;
  receiptAttachment?: { name: string; href: string } | null;
  mealPlans: { id: string; name: string }[];
}) {
  const checkedTravelers = new Set(travelerIds ?? []);
  return (
    <>
      <Field label="Nome do voucher" className="sm:col-span-4">
        <input name="name" required defaultValue={voucher?.name ?? ""} placeholder="Ex.: Suíte 101" className={inputCls} />
      </Field>
      <Field label="Tipo (subcategoria)" className="sm:col-span-2">
        <select name="subcategoryId" defaultValue={voucher?.subcategoryId ?? ""} className={inputCls}>
          <option value="">—</option>
          {subcategories.map((sc) => (
            <option key={sc.id} value={sc.id}>
              {sc.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-6">
        <label className="mb-2 flex items-center gap-2 text-sm">
          <input type="checkbox" name="isGroup" defaultChecked={voucher?.isGroup ?? false} className="rounded" />
          Voucher do grupo (custo compartilhado por todos)
        </label>
        <p className="mb-2 text-xs text-slate-500">Desmarcado, selecione 1 ou mais viajantes cobertos por este voucher:</p>
        <div className="flex flex-wrap gap-3">
          {travelers.map((tr) => (
            <label key={tr.id ?? "owner"} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                name="travelerIds"
                value={tr.id ?? "owner"}
                defaultChecked={checkedTravelers.has(tr.id ?? "owner")}
                className="rounded"
              />
              {tr.name}
            </label>
          ))}
        </div>
      </div>
      <Field label="Valor" className="sm:col-span-2">
        <input name="price" inputMode="decimal" defaultValue={dec(voucher?.price)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-1">
        <select name="currency" defaultValue={voucher?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:col-span-6 sm:grid-cols-6">
        <legend className="px-1 text-xs font-medium text-slate-600">Voucher da reserva</legend>
        <Field label="Método de reserva" className="sm:col-span-2">
          <select name="provider" defaultValue={voucher?.provider ?? ""} className={inputCls}>
            <option value="">—</option>
            {methods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Código de confirmação" className="sm:col-span-2">
          <input name="confirmationCode" defaultValue={voucher?.confirmationCode ?? ""} className={inputCls} />
        </Field>
        <Field label="PIN" className="sm:col-span-2">
          <input name="pin" defaultValue={voucher?.pin ?? ""} className={inputCls} />
        </Field>
        <AttachmentField
          label="Confirmação da reserva (PDF ou imagem)"
          name="voucher"
          removeName="removeVoucher"
          current={attachment?.name}
          href={attachment?.href}
          className="sm:col-span-6"
        />
      </fieldset>
      <AttachmentField
        label="Recibo da hospedagem (PDF ou imagem)"
        name="receipt"
        removeName="removeReceipt"
        current={receiptAttachment?.name}
        href={receiptAttachment?.href}
        className="sm:col-span-6"
      />
      <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:col-span-6 sm:grid-cols-6">
        <legend className="px-1 text-xs font-medium text-slate-600">Acomodação</legend>
        <Field label="Guests adultos" className="sm:col-span-1">
          <input name="adultGuests" type="number" min={0} inputMode="numeric" defaultValue={voucher?.adultGuests ?? ""} className={inputCls} />
        </Field>
        <Field label="Guests crianças" className="sm:col-span-1">
          <input name="childGuests" type="number" min={0} inputMode="numeric" defaultValue={voucher?.childGuests ?? ""} className={inputCls} />
        </Field>
        <Field label="Regime de pensão" className="sm:col-span-2">
          <select name="mealPlanId" defaultValue={voucher?.mealPlanId ?? ""} className={inputCls}>
            <option value="">—</option>
            {mealPlans.map((mp) => (
              <option key={mp.id} value={mp.id}>
                {mp.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Cozinha" className="sm:col-span-2">
          <select name="hasKitchen" defaultValue={voucher?.hasKitchen === true ? "yes" : voucher?.hasKitchen === false ? "no" : ""} className={inputCls}>
            <option value="">—</option>
            <option value="yes">Sim</option>
            <option value="no">Não</option>
          </select>
        </Field>
        <Field label="Quartos" className="sm:col-span-1">
          <input name="bedrooms" type="number" min={0} inputMode="numeric" defaultValue={voucher?.bedrooms ?? ""} className={inputCls} />
        </Field>
        <Field label="Camas de casal" className="sm:col-span-1">
          <input name="doubleBeds" type="number" min={0} inputMode="numeric" defaultValue={voucher?.doubleBeds ?? ""} className={inputCls} />
        </Field>
        <Field label="Camas single" className="sm:col-span-1">
          <input name="singleBeds" type="number" min={0} inputMode="numeric" defaultValue={voucher?.singleBeds ?? ""} className={inputCls} />
        </Field>
        <Field label="Sofá-cama" className="sm:col-span-1">
          <input name="sofaBeds" type="number" min={0} inputMode="numeric" defaultValue={voucher?.sofaBeds ?? ""} className={inputCls} />
        </Field>
        <Field label="Banheiros" className="sm:col-span-1">
          <input name="bathrooms" type="number" min={0} inputMode="numeric" defaultValue={voucher?.bathrooms ?? ""} className={inputCls} />
        </Field>
        <Field label="Lavabo" className="sm:col-span-2">
          <select name="hasLavabo" defaultValue={voucher?.hasLavabo === true ? "yes" : voucher?.hasLavabo === false ? "no" : ""} className={inputCls}>
            <option value="">—</option>
            <option value="yes">Sim</option>
            <option value="no">Não</option>
          </select>
        </Field>
      </fieldset>
      <Field label="Observações" className="sm:col-span-6">
        <textarea name="notes" rows={2} defaultValue={voucher?.notes ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

/** Um dos dois lados (origem/destino) do trecho de transporte. */
type LegValue = {
  checkInAt?: string | null;
  originAt: string | null;
  originLocation: string | null;
  originCityId: string | null;
  originNeighborhoodId: string | null;
  destinationAt: string | null;
  destinationLocation: string | null;
  destinationCityId: string | null;
  destinationNeighborhoodId: string | null;
  code?: string | null;
};

/**
 * Origem OU destino de um trecho — meio trecho por chamada (uma pra origem,
 * outra pra destino), reaproveitado tanto no transporte (ida, volta) quanto
 * no painel de Trechos (múltiplos trechos).
 */
export function LegHalfFields({
  legLabel,
  kind,
  namePrefix,
  cities,
  neighborhoods,
  leg,
  defaultDateTime,
}: {
  legLabel: string;
  kind: "origin" | "destination";
  namePrefix: string;
  cities: { id: string; name: string }[];
  neighborhoods: { id: string; name: string; cityId: string; cityName: string }[];
  leg?: LegValue | null;
  defaultDateTime?: string;
}) {
  const at = kind === "origin" ? leg?.originAt : leg?.destinationAt;
  const loc = kind === "origin" ? leg?.originLocation : leg?.destinationLocation;
  const cityId = kind === "origin" ? leg?.originCityId : leg?.destinationCityId;
  const neighborhoodId = kind === "origin" ? leg?.originNeighborhoodId : leg?.destinationNeighborhoodId;
  return (
    <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:col-span-6 sm:grid-cols-6">
      <legend className="px-1 text-xs font-medium text-slate-600">{legLabel}</legend>
      <Field label="Data/hora" className="sm:col-span-2">
        <input name={`${namePrefix}At`} type="datetime-local" defaultValue={local(at) || defaultDateTime || ""} className={inputCls} />
      </Field>
      <Field label="Local" className="sm:col-span-2">
        <input name={`${namePrefix}Location`} defaultValue={loc ?? ""} className={inputCls} />
      </Field>
      <Field label="Cidade" className="sm:col-span-2">
        <select name={`${namePrefix}CityId`} required defaultValue={cityId ?? ""} className={inputCls}>
          <option value="">—</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Bairro/Região" className="sm:col-span-2">
        <NeighborhoodSelect neighborhoods={neighborhoods} cities={cities} name={`${namePrefix}NeighborhoodId`} defaultValue={neighborhoodId ?? ""} />
      </Field>
    </fieldset>
  );
}

/** Origem + destino de um trecho completo — usado no painel de Trechos (múltiplos trechos). */
export function LegFields({
  cities,
  neighborhoods,
  leg,
  defaultDateTime,
}: {
  cities: { id: string; name: string }[];
  neighborhoods: { id: string; name: string; cityId: string; cityName: string }[];
  leg?: LegValue | null;
  defaultDateTime?: string;
}) {
  return (
    <>
      <Field label="Código da viagem" hint="Número do voo, linha de trem, ônibus etc." className="sm:col-span-4">
        <input name="code" defaultValue={leg?.code ?? ""} className={inputCls} />
      </Field>
      <Field label="Check-in a partir de" className="sm:col-span-2">
        <input name="checkInAt" type="datetime-local" defaultValue={local(leg?.checkInAt)} className={inputCls} />
      </Field>
      <LegHalfFields legLabel="Origem" kind="origin" namePrefix="origin" cities={cities} neighborhoods={neighborhoods} leg={leg} defaultDateTime={defaultDateTime} />
      <LegHalfFields legLabel="Destino" kind="destination" namePrefix="destination" cities={cities} neighborhoods={neighborhoods} leg={leg} />
    </>
  );
}

export function BookingFields({
  cities,
  types,
  neighborhoods,
  booking,
  legs,
  defaultDate,
  attachment,
}: {
  cities: { id: string; name: string }[];
  types: { id: string; name: string }[];
  neighborhoods: { id: string; name: string; cityId: string; cityName: string }[];
  booking?: Booking;
  /** Trechos já cadastrados (modo edição): legs[0] = ida, legs[1] = volta. */
  legs?: LegValue[];
  defaultDate?: string;
  attachment?: { name: string; href: string } | null;
}) {
  const outbound = legs?.[0];
  const inbound = legs?.[1];
  const defaultDateTime = defaultDate ? `${defaultDate}T09:00` : undefined;
  return (
    <>
      <Field label="Tipo" className="sm:col-span-2">
        <select name="type" className={inputCls} defaultValue={booking?.type ?? "FLIGHT"}>
          {types.map((ty) => (
            <option key={ty.id} value={ty.id}>
              {ty.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Título" className="sm:col-span-4">
        <input name="title" required defaultValue={booking?.title} placeholder="Ex.: Voo GRU → LIS" className={inputCls} />
      </Field>
      <Field label="Companhia" className="sm:col-span-3">
        <input name="provider" defaultValue={booking?.provider ?? ""} className={inputCls} />
      </Field>
      <Field label="Número do pedido" className="sm:col-span-3">
        <input name="orderNumber" defaultValue={booking?.orderNumber ?? ""} placeholder="Pedido único para todo grupo" className={inputCls} />
      </Field>
      <Field label="URL para gerenciamento" hint="Site da companhia pra gerenciar a reserva/check-in." className="sm:col-span-4">
        <input name="managementUrl" type="url" defaultValue={booking?.managementUrl ?? ""} className={inputCls} />
      </Field>
      <AttachmentField
        label="Comprovante (PDF ou imagem)"
        name="attachment"
        removeName="removeAttachment"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-2"
      />
      <TripTypeToggle
        initialTripType={booking?.tripType}
        oneWay={
          <>
            <Field label="Código da viagem" hint="Número do voo, linha de trem, ônibus etc." className="sm:col-span-4">
              <input name="code" defaultValue={outbound?.code ?? ""} className={inputCls} />
            </Field>
            <Field label="Check-in a partir de" className="sm:col-span-2">
              <input name="checkInAt" type="datetime-local" defaultValue={local(outbound?.checkInAt)} className={inputCls} />
            </Field>
            <LegHalfFields legLabel="Origem" kind="origin" namePrefix="origin" cities={cities} neighborhoods={neighborhoods} leg={outbound} defaultDateTime={defaultDateTime} />
            <LegHalfFields legLabel="Destino" kind="destination" namePrefix="destination" cities={cities} neighborhoods={neighborhoods} leg={outbound} />
          </>
        }
        roundTrip={
          <>
            <Field label="Código da viagem (ida)" hint="Número do voo, linha de trem, ônibus etc." className="sm:col-span-4">
              <input name="code" defaultValue={outbound?.code ?? ""} className={inputCls} />
            </Field>
            <Field label="Check-in a partir de (ida)" className="sm:col-span-2">
              <input name="checkInAt" type="datetime-local" defaultValue={local(outbound?.checkInAt)} className={inputCls} />
            </Field>
            <LegHalfFields legLabel="Origem (ida)" kind="origin" namePrefix="origin" cities={cities} neighborhoods={neighborhoods} leg={outbound} defaultDateTime={defaultDateTime} />
            <LegHalfFields legLabel="Destino (ida)" kind="destination" namePrefix="destination" cities={cities} neighborhoods={neighborhoods} leg={outbound} />
            <Field label="Código da viagem (volta)" hint="Número do voo, linha de trem, ônibus etc." className="sm:col-span-4">
              <input name="returnCode" defaultValue={inbound?.code ?? ""} className={inputCls} />
            </Field>
            <Field label="Check-in a partir de (volta)" className="sm:col-span-2">
              <input name="returnCheckInAt" type="datetime-local" defaultValue={local(inbound?.checkInAt)} className={inputCls} />
            </Field>
            <LegHalfFields legLabel="Origem (volta)" kind="origin" namePrefix="returnOrigin" cities={cities} neighborhoods={neighborhoods} leg={inbound} />
            <LegHalfFields legLabel="Destino (volta)" kind="destination" namePrefix="returnDestination" cities={cities} neighborhoods={neighborhoods} leg={inbound} />
          </>
        }
        multiLeg={
          <p className="rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-500 sm:col-span-6">
            {booking
              ? "Os trechos deste transporte ficam no painel “Trechos”, logo abaixo."
              : "Depois de salvar, você adiciona cada trecho (origem, destino, data) no painel “Trechos”."}
          </p>
        }
      />
      <Field label="Detalhes" className="sm:col-span-6">
        <textarea name="details" rows={2} defaultValue={booking?.details ?? ""} className={inputCls} />
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-6">
        <input type="checkbox" name="notificationsEnabled" defaultChecked={booking?.notificationsEnabled ?? false} className="rounded" />
        Avisar o dono da viagem (Telegram + email) na abertura do check-in e 24h/12h antes do embarque
      </label>
      <p className="text-xs text-slate-500 sm:col-span-6">
        Código de reserva, voucher e custo ficam no painel “Voucher/Reserva”, logo abaixo (depois de salvar).
      </p>
    </>
  );
}

/** Versão enxuta do cadastro de transporte pro "Adicionar transporte" rápido da agenda do dia — só somente ida. */
export function QuickBookingFields({
  cities,
  types,
  neighborhoods,
  defaultDate,
}: {
  cities: { id: string; name: string }[];
  types: { id: string; name: string }[];
  neighborhoods: { id: string; name: string; cityId: string; cityName: string }[];
  defaultDate?: string;
}) {
  return (
    <>
      <input type="hidden" name="tripType" value="ONE_WAY" />
      <Field label="Tipo" className="sm:col-span-2">
        <select name="type" className={inputCls} defaultValue="FLIGHT">
          {types.map((ty) => (
            <option key={ty.id} value={ty.id}>
              {ty.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Título" className="sm:col-span-4">
        <input name="title" required placeholder="Ex.: Voo GRU → LIS" className={inputCls} />
      </Field>
      <Field label="Companhia" className="sm:col-span-3">
        <input name="provider" className={inputCls} />
      </Field>
      <Field label="Número do pedido" className="sm:col-span-3">
        <input name="orderNumber" placeholder="Pedido único para todo grupo" className={inputCls} />
      </Field>
      <Field label="Código da viagem" hint="Número do voo, linha de trem, ônibus etc." className="sm:col-span-6">
        <input name="code" className={inputCls} />
      </Field>
      <LegHalfFields legLabel="Origem" kind="origin" namePrefix="origin" cities={cities} neighborhoods={neighborhoods} defaultDateTime={defaultDate ? `${defaultDate}T09:00` : undefined} />
      <LegHalfFields legLabel="Destino" kind="destination" namePrefix="destination" cities={cities} neighborhoods={neighborhoods} />
      <Field label="Detalhes" className="sm:col-span-6">
        <textarea name="details" rows={2} className={inputCls} />
      </Field>
      <p className="text-xs text-slate-500 sm:col-span-6">
        Código de reserva, voucher e custo ficam no painel “Voucher/Reserva”, depois de salvar.
      </p>
    </>
  );
}

export function TransportVoucherFields({
  trip,
  travelers,
  currencies,
  voucher,
  scopeLabel,
  attachment,
  boardingPassAttachment,
  checkInDisplayStatus,
  allowGroup = true,
}: {
  trip: { baseCurrency: string };
  travelers: { id: string | null; name: string }[];
  currencies: string[];
  voucher?: {
    provider: string | null;
    reservationCode: string | null;
    ticketNumber: string | null;
    orderNumber: string | null;
    checkInStatus: string;
    price: string | null;
    currency: string | null;
    status: string;
    notes: string | null;
  } | null;
  /** No modo edição, o escopo (grupo / viajante) já está definido e não muda. */
  scopeLabel?: string;
  attachment?: { name: string; href: string } | null;
  boardingPassAttachment?: { name: string; href: string } | null;
  /** Status calculado a partir do check-in do transporte (data/hora) — só usado quando ainda não foi marcado "realizado". */
  checkInDisplayStatus?: "AGUARDANDO_ABERTURA" | "LIBERADO";
  /** Esconde a opção "Grupo" quando já existe um voucher de grupo pra este transporte. */
  allowGroup?: boolean;
}) {
  return (
    <>
      {voucher ? (
        <Field label="Escopo" className="sm:col-span-6">
          <input value={scopeLabel ?? ""} disabled className={inputCls} />
        </Field>
      ) : (
        <Field label="Escopo" className="sm:col-span-6">
          <select name="scope" required className={inputCls}>
            <option value="">Selecione…</option>
            {allowGroup && <option value="group">Grupo (custo compartilhado)</option>}
            {travelers.map((tr) => (
              <option key={tr.id ?? "owner"} value={tr.id ?? "owner"}>
                {tr.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Fornecedor" className="sm:col-span-3">
        <input name="provider" defaultValue={voucher?.provider ?? ""} className={inputCls} />
      </Field>
      <Field label="Código de reserva" className="sm:col-span-3">
        <input name="reservationCode" defaultValue={voucher?.reservationCode ?? ""} className={inputCls} />
      </Field>
      <Field label="Ticket number" className="sm:col-span-3">
        <input name="ticketNumber" defaultValue={voucher?.ticketNumber ?? ""} className={inputCls} />
      </Field>
      <Field label="Número do pedido" hint="Apenas quando for uma compra por viajante." className="sm:col-span-3">
        <input name="orderNumber" defaultValue={voucher?.orderNumber ?? ""} className={inputCls} />
      </Field>
      <Field label="Check-in" hint="Aguardando/liberado é calculado pela data do check-in do transporte." className="sm:col-span-3">
        <div className="flex h-9 items-center gap-2">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="checkInDone" defaultChecked={voucher?.checkInStatus === "CONCLUIDO"} />
            {VOUCHER_CHECK_IN_STATUS_LABEL.CONCLUIDO}
          </label>
          {voucher?.checkInStatus !== "CONCLUIDO" && (
            <span className="text-xs text-slate-500">({VOUCHER_CHECK_IN_STATUS_LABEL[checkInDisplayStatus ?? "AGUARDANDO_ABERTURA"]})</span>
          )}
        </div>
      </Field>
      <Field label="Valor" className="sm:col-span-2">
        <input name="price" inputMode="decimal" defaultValue={dec(voucher?.price)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-1">
        <select name="currency" defaultValue={voucher?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <AttachmentField
        label="Comprovante (PDF ou imagem)"
        name="voucher"
        removeName="removeVoucher"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-3"
      />
      <AttachmentField
        label="Cartão de embarque"
        name="boardingPass"
        removeName="removeBoardingPass"
        current={boardingPassAttachment?.name}
        href={boardingPassAttachment?.href}
        className="sm:col-span-3"
      />
      <Field label="Observações" className="sm:col-span-6">
        <textarea name="notes" rows={2} defaultValue={voucher?.notes ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

type LegOption = { id: string; legOrder: number; code: string | null; originLocation: string | null; destinationLocation: string | null };

/** Rótulo de um trecho pra selects de Assentos/Bagagens: "Trecho 1 — LA8084 — GRU → LIS". */
export function legOptionLabel(leg: LegOption, index: number) {
  const route = [leg.originLocation, leg.destinationLocation].filter(Boolean).join(" → ");
  return [`Trecho ${index + 1}`, leg.code, route].filter(Boolean).join(" — ");
}

/** Select do trecho (só aparece quando há mais de 1 — somente ida fica escondido/fixo). */
function LegSelect({ legs }: { legs: LegOption[] }) {
  if (legs.length <= 1) {
    return <input type="hidden" name="legId" value={legs[0]?.id ?? ""} />;
  }
  return (
    <Field label="Trecho" className="sm:col-span-3">
      <select name="legId" required className={inputCls}>
        <option value="">Selecione…</option>
        {legs.map((leg, i) => (
          <option key={leg.id} value={leg.id}>
            {legOptionLabel(leg, i)}
          </option>
        ))}
      </select>
    </Field>
  );
}

/**
 * Checkboxes de trecho pra bagagem — permite marcar ida e volta (ou vários
 * trechos de um multi-trechos) num único lançamento, já que a bagagem
 * contratada costuma ser a mesma nos dois sentidos. Só aparece quando há
 * mais de 1 trecho — somente ida fica escondido/fixo, igual ao `LegSelect`.
 */
function LegCheckboxGroup({ legs }: { legs: LegOption[] }) {
  if (legs.length <= 1) {
    return <input type="hidden" name="legIds" value={legs[0]?.id ?? ""} />;
  }
  return (
    <Field label="Trecho(s)" hint="Marque mais de um quando a bagagem for a mesma em todos." className="sm:col-span-6">
      <div className="flex flex-wrap gap-3">
        {legs.map((leg, i) => (
          <label key={leg.id} className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="legIds" value={leg.id} className="size-4 rounded border-slate-300" />
            {legOptionLabel(leg, i)}
          </label>
        ))}
      </div>
    </Field>
  );
}

/** Formulário de "adicionar/editar assento" — trecho + viajante (ou fixos, lendo-se no modo edição) + o assento + custo opcional. */
export function BookingSeatFields({
  trip,
  legs,
  travelers,
  currencies,
  seat,
  attachment,
}: {
  trip: { baseCurrency: string };
  legs: LegOption[];
  travelers: { id: string | null; name: string }[];
  currencies: string[];
  /** Pré-preenche pra editar um assento já lançado — trecho/viajante ficam fixos. */
  seat?: {
    legLabel: string;
    travelerName: string;
    seat: string;
    price: string | null;
    currency: string | null;
    details: string | null;
  } | null;
  attachment?: { name: string; href: string } | null;
}) {
  return (
    <>
      {seat ? (
        <>
          <Field label="Trecho" className="sm:col-span-3">
            <input value={seat.legLabel} disabled className={inputCls} />
          </Field>
          <Field label="Viajante" className="sm:col-span-3">
            <input value={seat.travelerName} disabled className={inputCls} />
          </Field>
        </>
      ) : (
        <>
          <LegSelect legs={legs} />
          <Field label="Viajante" className="sm:col-span-3">
            <select name="travelerId" required className={inputCls}>
              <option value="">Selecione…</option>
              {travelers.map((tr) => (
                <option key={tr.id ?? "owner"} value={tr.id ?? "owner"}>
                  {tr.name}
                </option>
              ))}
            </select>
          </Field>
        </>
      )}
      <Field label="Assento" hint="Ex.: 12A" className="sm:col-span-3">
        <input name="seat" required defaultValue={seat?.seat ?? ""} className={inputCls} />
      </Field>
      <Field label="Valor" hint="Taxa de assento, se tiver." className="sm:col-span-2">
        <input name="price" inputMode="decimal" defaultValue={dec(seat?.price)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-1">
        <select name="currency" defaultValue={seat?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <AttachmentField
        label="Comprovante do assento (PDF ou imagem)"
        name="attachment"
        removeName="removeAttachment"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-3"
      />
      <Field label="Detalhes" className="sm:col-span-6">
        <textarea name="details" rows={2} defaultValue={seat?.details ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

const INCLUDED_LABEL = { true: "Incluso", false: "Não incluso" } as const;

function CheckedSuitcaseSelect({ name, defaultValue }: { name: string; defaultValue: number }) {
  return (
    <select name={name} defaultValue={String(defaultValue)} className={inputCls}>
      <option value="0">0</option>
      <option value="1">1</option>
      <option value="2">2</option>
      <option value="3">3</option>
    </select>
  );
}

/** Formulário de "adicionar/editar bagagem" — viajante + trecho(s) (ou fixos, no modo edição) + as 4 opções de bagagem. */
export function BookingBaggageFields({
  legs,
  travelers,
  baggage,
}: {
  legs: LegOption[];
  /** Na adição, já vem filtrada pelo chamador (só viajantes com voucher e com algum trecho sem bagagem ainda). */
  travelers: { id: string | null; name: string }[];
  /** Pré-preenche pra editar uma bagagem já lançada — viajante/trecho ficam fixos. */
  baggage?: {
    legLabel: string;
    travelerName: string;
    bagIncluded: boolean;
    smallSuitcaseIncluded: boolean;
    checkedSuitcaseCount: number;
    checkedSuitcase32Count: number;
    requiresLuggageTag: boolean;
    details: string | null;
  } | null;
}) {
  return (
    <>
      {baggage ? (
        <>
          <Field label="Viajante" className="sm:col-span-3">
            <input value={baggage.travelerName} disabled className={inputCls} />
          </Field>
          <Field label="Trecho" className="sm:col-span-3">
            <input value={baggage.legLabel} disabled className={inputCls} />
          </Field>
        </>
      ) : (
        <>
          <Field label="Viajante" className="sm:col-span-6">
            <select name="travelerId" required className={inputCls}>
              <option value="">Selecione…</option>
              {travelers.map((tr) => (
                <option key={tr.id ?? "owner"} value={tr.id ?? "owner"}>
                  {tr.name}
                </option>
              ))}
            </select>
          </Field>
          <LegCheckboxGroup legs={legs} />
        </>
      )}
      <Field label="Bolsa ou mochila" className="sm:col-span-2">
        <select name="bagIncluded" defaultValue={String(baggage?.bagIncluded ?? false)} className={inputCls}>
          <option value="true">{INCLUDED_LABEL.true}</option>
          <option value="false">{INCLUDED_LABEL.false}</option>
        </select>
      </Field>
      <Field label="Mala pequena (12kg)" className="sm:col-span-2">
        <select name="smallSuitcaseIncluded" defaultValue={String(baggage?.smallSuitcaseIncluded ?? false)} className={inputCls}>
          <option value="true">{INCLUDED_LABEL.true}</option>
          <option value="false">{INCLUDED_LABEL.false}</option>
        </select>
      </Field>
      <Field label="Mala despachada (23kg)" className="sm:col-span-2">
        <CheckedSuitcaseSelect name="checkedSuitcaseCount" defaultValue={baggage?.checkedSuitcaseCount ?? 0} />
      </Field>
      <Field label="Mala despachada (32kg)" className="sm:col-span-2">
        <CheckedSuitcaseSelect name="checkedSuitcase32Count" defaultValue={baggage?.checkedSuitcase32Count ?? 0} />
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-6">
        <input type="checkbox" name="requiresLuggageTag" defaultChecked={baggage?.requiresLuggageTag ?? false} className="rounded" />
        Obrigatório etiqueta identificadora na bagagem
      </label>
      <Field label="Detalhes" className="sm:col-span-6">
        <textarea name="details" rows={2} defaultValue={baggage?.details ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

export function ChipFields({
  trip,
  chip,
  attachment,
  currencies,
}: {
  trip: { baseCurrency: string };
  chip?: Chip;
  attachment?: { name: string; href: string } | null;
  currencies: string[];
}) {
  return (
    <fieldset id="chip" className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:col-span-6 sm:grid-cols-6">
      <legend className="px-1 text-xs font-medium text-slate-600">
        Internet / Telefonia (opcional — preencha se o viajante tiver chip ou eSIM nesta viagem)
      </legend>
      <Field label="Fornecedor / companhia" className="sm:col-span-3">
        <input name="provider" defaultValue={chip?.provider ?? ""} className={inputCls} />
      </Field>
      <Field label="Número do pedido" className="sm:col-span-3">
        <input name="orderNumber" defaultValue={chip?.orderNumber ?? ""} className={inputCls} />
      </Field>
      <Field label="Plano" className="sm:col-span-2">
        <input name="plan" defaultValue={chip?.plan ?? ""} className={inputCls} />
      </Field>
      <Field label="Custo" className="sm:col-span-2">
        <input name="cost" inputMode="decimal" defaultValue={dec(chip?.cost)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-2">
        <select name="currency" defaultValue={chip?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <AttachmentField
        label="Recibo (PDF ou imagem)"
        name="receipt"
        removeName="removeReceipt"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-6"
      />
      <Field label="Data início" className="sm:col-span-2">
        <input name="startDate" type="date" defaultValue={chip?.startDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Data término" className="sm:col-span-2">
        <input name="endDate" type="date" defaultValue={chip?.endDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Tipo" className="sm:col-span-2">
        <select name="type" defaultValue={chip?.type ?? "CHIP"} className={inputCls}>
          <option value="CHIP">Chip</option>
          <option value="ESIM">eSIM</option>
        </select>
      </Field>
      <Field label="EID (32 dígitos)" className="sm:col-span-3">
        <input name="eid" defaultValue={chip?.eid ?? ""} inputMode="numeric" maxLength={32} className={inputCls} />
      </Field>
      <Field label="IMEI2 (15 dígitos)" className="sm:col-span-3">
        <input name="imei2" defaultValue={chip?.imei2 ?? ""} inputMode="numeric" maxLength={15} className={inputCls} />
      </Field>
    </fieldset>
  );
}

export function ExpenseFields({
  trip,
  expense,
  categories,
  defaultDate,
  attachment,
  currencies,
}: {
  trip: { baseCurrency: string };
  expense?: Expense;
  categories: { id: string; name: string }[];
  defaultDate?: string;
  attachment?: { name: string; href: string } | null;
  currencies: string[];
}) {
  return (
    <>
      <Field label="Descrição" className="sm:col-span-4">
        <input name="description" required defaultValue={expense?.description} placeholder="Ex.: Jantar no Time Out Market" className={inputCls} />
      </Field>
      <Field label="Categoria" className="sm:col-span-2">
        <select name="category" defaultValue={expense?.category ?? categories[0]?.id} className={inputCls}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Data" className="sm:col-span-2">
        <input name="date" type="date" required defaultValue={expense?.date ?? defaultDate} className={inputCls} />
      </Field>
      <Field label="Valor total" className="sm:col-span-2">
        <input name="amount" required inputMode="decimal" defaultValue={dec(expense?.amount)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-2">
        <select name="currency" defaultValue={expense?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <Field label={`Cotação → ${trip.baseCurrency}`} hint="Só se a moeda for diferente." className="sm:col-span-2">
        <input
          name="exchangeRate"
          inputMode="decimal"
          defaultValue={expense?.exchangeRate ? String(Number(expense.exchangeRate)).replace(".", ",") : ""}
          placeholder="5,40"
          className={inputCls}
        />
      </Field>
      <AttachmentField
        label="Nota / recibo (foto ou PDF)"
        name="receipt"
        removeName="removeReceipt"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-4"
      />
    </>
  );
}

// "OUTRO" é só pra pagamentos de backfill — nunca uma opção escolhível aqui.
const MANUAL_PAYMENT_METHOD_LABEL = Object.fromEntries(
  Object.entries(PAYMENT_METHOD_LABEL).filter(([key]) => key !== "OUTRO"),
) as Omit<typeof PAYMENT_METHOD_LABEL, "OUTRO">;

/** Formulário de "lançar pagamento", reusado por despesas, encomendas (não), atividades, ingressos, passes, vouchers e seguro — qualquer origem com `services/payments.ts`. */
export function PaymentFields({
  travelers,
  currency,
  categories,
  payment,
  defaultCostWho,
}: {
  travelers: { id: string | null; name: string }[];
  currency: string;
  /** Só passado pras origens sem categoria própria (Voucher/Reserva da atividade, custo avulso). */
  categories?: Category[];
  /** Pré-preenche o formulário pra editar um pagamento já lançado. */
  payment?: Payment;
  /** Pré-seleção de "quem gerou o custo" num lançamento novo: id do viajante, "owner" ou "group" (padrão). */
  defaultCostWho?: string | null;
}) {
  const costWhoValue = payment ? (payment.costIsGroup ? "group" : payment.costTravelerId ?? "owner") : defaultCostWho ?? "group";
  return (
    <>
      <Field label="Pagador" className="sm:col-span-2">
        <select name="payerTravelerId" required defaultValue={payment ? payment.payerTravelerId ?? "owner" : ""} className={inputCls}>
          <option value="" disabled>
            Selecione…
          </option>
          {travelers.map((tr) => (
            <option key={tr.id ?? "owner"} value={tr.id ?? "owner"}>
              {tr.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Quem gerou o custo" className="sm:col-span-2">
        <select name="costWho" required defaultValue={costWhoValue} className={inputCls}>
          <option value="group">Grupo / viagem toda</option>
          {travelers.map((tr) => (
            <option key={tr.id ?? "owner"} value={tr.id ?? "owner"}>
              {tr.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Data do pagamento" className="sm:col-span-2">
        <input name="paymentDate" type="date" required defaultValue={payment?.paymentDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Meio de pagamento" className="sm:col-span-2">
        <EnumSelect name="method" options={MANUAL_PAYMENT_METHOD_LABEL} defaultValue={payment?.method ?? "PIX"} />
      </Field>
      <Field label="Forma de pagamento" className="sm:col-span-2">
        <EnumSelect name="form" options={PAYMENT_FORM_LABEL} defaultValue={payment?.form ?? "AVISTA"} />
      </Field>
      <Field label="Parcelas" hint="Opcional." className="sm:col-span-2">
        <input name="installments" placeholder="Ex.: 3x" defaultValue={payment?.installments ?? ""} className={inputCls} />
      </Field>
      <Field label="Valor" className="sm:col-span-1">
        <input name="amount" required inputMode="decimal" placeholder="0,00" defaultValue={dec(payment?.amount)} className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-1">
        <input value={currency} disabled className={inputCls} />
      </Field>
      {categories && (
        <Field label="Categoria" className="sm:col-span-2">
          <select name="category" defaultValue={payment?.category ?? ""} className={inputCls}>
            <CategoryOptions categories={categories} />
          </select>
        </Field>
      )}
    </>
  );
}

/**
 * Histórico de pagamentos de qualquer origem — mesma lista reusada em todo
 * lugar que tem `PaymentFields`. Passando `editAction`/`travelers`/`currency`
 * cada pagamento vira um `<details>` com formulário de edição embutido;
 * sem eles, fica só leitura (histórico).
 */
export function PaymentList({
  payments,
  travelerName,
  travelers,
  currency,
  categories,
  editAction,
}: {
  payments: Payment[];
  travelerName: Map<string, string>;
  travelers?: { id: string | null; name: string }[];
  currency?: string;
  categories?: Category[];
  editAction?: (paymentId: string) => (formData: FormData) => Promise<void>;
}) {
  if (payments.length === 0) return <EmptyState>Nenhum pagamento lançado ainda.</EmptyState>;
  const categoryName = new Map((categories ?? []).map((c) => [c.id, c.name]));
  return (
    <ul className="mb-4 space-y-2">
      {payments.map((payment) => {
        const summary = (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <div className="min-w-0">
              <p className="text-xs text-slate-400">
                {formatDate(payment.paymentDate)} · pago por {travelerName.get(payment.payerTravelerId ?? "owner") ?? "Viajante removido"} · custo de{" "}
                {payment.costIsGroup ? "Grupo" : travelerName.get(payment.costTravelerId ?? "owner") ?? "Viajante removido"}
              </p>
              <p className="font-medium tabular-nums">{formatMoney(payment.amount, payment.currency)}</p>
            </div>
            <p className="text-xs text-slate-500">
              {PAYMENT_METHOD_LABEL[payment.method]} · {PAYMENT_FORM_LABEL[payment.form]}
              {payment.installments ? ` · ${payment.installments}` : ""}
              {payment.category && categoryName.get(payment.category) ? ` · ${categoryName.get(payment.category)}` : ""}
            </p>
          </div>
        );
        if (!editAction || !travelers || !currency) {
          return (
            <li key={payment.id} className="rounded-lg border border-slate-200">
              {summary}
            </li>
          );
        }
        return (
          <li key={payment.id} className="rounded-lg border border-slate-200">
            <details className="group">
              <summary className="cursor-pointer list-none">
                {summary}
                <span className="block px-3 pb-2 text-xs text-brand-700 group-open:hidden">editar</span>
                <span className="hidden px-3 pb-2 text-xs text-brand-700 group-open:inline">fechar</span>
              </summary>
              <div className="border-t border-slate-100 p-3">
                <form action={editAction(payment.id)} className="grid gap-3 sm:grid-cols-6">
                  <PaymentFields travelers={travelers} currency={currency} categories={categories} payment={payment} />
                  <div className="sm:col-span-6">
                    <button className={btnPrimary}>Salvar pagamento</button>
                  </div>
                </form>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

export function TicketFields({
  trip,
  travelers,
  currencies,
  ticket,
  travelerName,
  attachment,
}: {
  trip: { baseCurrency: string };
  travelers: { id: string | null; name: string }[];
  currencies: string[];
  ticket?: { provider: string | null; ticketNumber: string | null; price: string | null; currency: string | null; status: string; details: string | null } | null;
  travelerName?: string;
  attachment?: { name: string; href: string } | null;
}) {
  return (
    <>
      {ticket ? (
        <Field label="Viajante" className="sm:col-span-6">
          <input value={travelerName ?? ""} disabled className={inputCls} />
        </Field>
      ) : (
        <Field label="Viajante" className="sm:col-span-6">
          <select name="travelerId" required className={inputCls}>
            <option value="">Selecione…</option>
            {travelers.map((tr) => (
              <option key={tr.id ?? "owner"} value={tr.id ?? "owner"}>
                {tr.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Fornecedor" className="sm:col-span-3">
        <input name="provider" defaultValue={ticket?.provider ?? ""} className={inputCls} />
      </Field>
      <Field label="Número do ticket" className="sm:col-span-3">
        <input name="ticketNumber" defaultValue={ticket?.ticketNumber ?? ""} className={inputCls} />
      </Field>
      <Field label="Valor" className="sm:col-span-2">
        <input name="price" inputMode="decimal" defaultValue={dec(ticket?.price)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-1">
        <select name="currency" defaultValue={ticket?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <AttachmentField
        label="Voucher (PDF ou imagem)"
        name="voucher"
        removeName="removeVoucher"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-3"
      />
      <Field label="Detalhes" className="sm:col-span-6">
        <textarea name="details" rows={2} defaultValue={ticket?.details ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

export function ErrandBaseFields({
  tripId,
  back,
  travelers,
  requesters,
  stores,
  cities,
  errand,
  defaultStoreId,
  attachment,
}: {
  tripId: string;
  back: string;
  travelers: { id: string | null; name: string }[];
  requesters: { id: string; name: string }[];
  stores: { id: string; name: string; type: "PHYSICAL" | "ONLINE" }[];
  cities: { id: string; name: string }[];
  errand?: Errand | null;
  defaultStoreId?: string | null;
  attachment?: { name: string; href: string } | null;
}) {
  return (
    <>
      <Field label="Viajante responsável" className="sm:col-span-3">
        <select name="travelerId" required defaultValue={errand?.travelerId ?? ""} className={inputCls}>
          <option value="" disabled>
            Selecione…
          </option>
          {travelers.map((tr) => (
            <option key={tr.id ?? "owner"} value={tr.id ?? "owner"}>
              {tr.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Solicitante" className="sm:col-span-3">
        <select name="requesterId" required defaultValue={errand?.requesterId ?? ""} className={inputCls}>
          <option value="" disabled>
            Selecione…
          </option>
          {requesters.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Produto" className="sm:col-span-4">
        <input name="product" required defaultValue={errand?.product ?? ""} placeholder="Ex.: Tênis Nike tamanho 42" className={inputCls} />
      </Field>
      <Field label="Loja" className="sm:col-span-2">
        <div className="flex gap-2">
          <select name="storeId" defaultValue={defaultStoreId ?? errand?.storeId ?? ""} className={inputCls}>
            <option value="">Nenhuma</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.type === "ONLINE" ? " (online)" : ""}
              </option>
            ))}
          </select>
          <AddStoreButton tripId={tripId} back={back} cities={cities} />
        </div>
      </Field>
      <AttachmentField
        label="Recibo de compra (foto ou PDF)"
        name="receipt"
        removeName="removeReceipt"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-3"
      />
      <Field label="Detalhes" className="sm:col-span-6">
        <textarea name="details" rows={2} defaultValue={errand?.details ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

export function ErrandEntryFields({
  trip,
  currencies,
  entry,
}: {
  trip: { baseCurrency: string };
  currencies: string[];
  entry?: { price: string | null; currency: string | null; valueStatus: string; paymentStatus: string; purchaseStatus: string } | null;
}) {
  return (
    <>
      <Field label="Valor" className="sm:col-span-1">
        <input name="price" inputMode="decimal" defaultValue={dec(entry?.price)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-1">
        <select name="currency" defaultValue={entry?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <Field label="Status do valor" className="sm:col-span-2">
        <EnumSelect name="valueStatus" options={ERRAND_VALUE_STATUS_LABEL} defaultValue={entry?.valueStatus ?? "ESTIMADO"} />
      </Field>
      <Field label="Status de pagamento" className="sm:col-span-2">
        <EnumSelect name="paymentStatus" options={ERRAND_PAYMENT_STATUS_LABEL} defaultValue={entry?.paymentStatus ?? "A_PAGAR"} />
      </Field>
      <Field label="Status da compra" className="sm:col-span-2">
        <EnumSelect name="purchaseStatus" options={ERRAND_PURCHASE_STATUS_LABEL} defaultValue={entry?.purchaseStatus ?? "AGUARDANDO_COMPRA"} />
      </Field>
    </>
  );
}

export function PassFields({
  trip,
  currencies,
  passTypes,
  pass,
  attachment,
}: {
  trip: { baseCurrency: string };
  currencies: string[];
  passTypes: { id: string; name: string }[];
  pass?: {
    name: string;
    provider: string | null;
    orderNumber: string | null;
    reservationCode: string | null;
    managementUrl: string | null;
    passTypeId: string;
    usageMode: string;
    validityDays: number | null;
    maxUses: number | null;
    passNumber: string | null;
    price: string | null;
    currency: string | null;
    status: string;
    details: string | null;
    activationDate: string | null;
  } | null;
  attachment?: { name: string; href: string } | null;
}) {
  return (
    <>
      <Field label="Nome do passe" className="sm:col-span-4">
        <input name="name" required defaultValue={pass?.name ?? ""} placeholder="Ex.: New York Explorer Pass" className={inputCls} />
      </Field>
      <Field label="Fornecedor" className="sm:col-span-2">
        <input name="provider" defaultValue={pass?.provider ?? ""} className={inputCls} />
      </Field>
      <Field label="Número do Pedido" className="sm:col-span-2">
        <input name="orderNumber" defaultValue={pass?.orderNumber ?? ""} className={inputCls} />
      </Field>
      <Field label="Código da Reserva" className="sm:col-span-2">
        <input name="reservationCode" defaultValue={pass?.reservationCode ?? ""} className={inputCls} />
      </Field>
      <Field label="URL para gerenciamento" hint="Site do fornecedor pra gerenciar o passe." className="sm:col-span-4">
        <input name="managementUrl" type="url" defaultValue={pass?.managementUrl ?? ""} className={inputCls} />
      </Field>
      <AttachmentField
        label="Anexar Passe (PDF ou imagem)"
        name="attachment"
        removeName="removeAttachment"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-2"
      />
      <Field label="Tipo de Passe" className="sm:col-span-2">
        <select name="passTypeId" required defaultValue={pass?.passTypeId ?? ""} className={inputCls}>
          <option value="" disabled>
            Selecione…
          </option>
          {passTypes.map((pt) => (
            <option key={pt.id} value={pt.id}>
              {pt.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Gestão do Passe" className="sm:col-span-2">
        <EnumSelect name="usageMode" options={PASS_USAGE_MODE_LABEL} defaultValue={pass?.usageMode ?? "VALIDITY_DAYS"} />
      </Field>
      <Field label="Data de Ativação" hint="Se já souber a data fixa (do pedido). Em branco, conta a partir do primeiro uso." className="sm:col-span-2">
        <input name="activationDate" type="date" defaultValue={pass?.activationDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Validade em dias" hint="A partir da ativação (ou do primeiro uso, se não informada)." className="sm:col-span-2">
        <input name="validityDays" inputMode="numeric" defaultValue={pass?.validityDays ?? ""} className={inputCls} />
      </Field>
      <Field label="Limite de Uso" hint="Máximo de usos permitidos." className="sm:col-span-2">
        <input name="maxUses" inputMode="numeric" defaultValue={pass?.maxUses ?? ""} className={inputCls} />
      </Field>
      <Field label="Número do passe" className="sm:col-span-2">
        <input name="passNumber" defaultValue={pass?.passNumber ?? ""} className={inputCls} />
      </Field>
      <Field label="Valor" className="sm:col-span-2">
        <input name="price" inputMode="decimal" defaultValue={dec(pass?.price)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-2">
        <select name="currency" defaultValue={pass?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <Field label="Detalhes" className="sm:col-span-6">
        <textarea name="details" rows={2} defaultValue={pass?.details ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

export function InsuranceFields({
  trip,
  insurance,
  attachment,
  currencies,
}: {
  trip: { baseCurrency: string };
  insurance?: TravelInsurance | null;
  attachment?: { name: string; href: string } | null;
  currencies: string[];
}) {
  return (
    <>
      <Field label="Seguradora" className="sm:col-span-3">
        <input name="provider" defaultValue={insurance?.provider ?? ""} className={inputCls} />
      </Field>
      <Field label="Fornecedor" className="sm:col-span-3">
        <input name="supplier" defaultValue={insurance?.supplier ?? ""} className={inputCls} />
      </Field>
      <Field label="Nome do plano" className="sm:col-span-3">
        <input name="planName" defaultValue={insurance?.planName ?? ""} className={inputCls} />
      </Field>
      <Field label="Número do cliente" className="sm:col-span-3">
        <input name="customerNumber" defaultValue={insurance?.customerNumber ?? ""} className={inputCls} />
      </Field>
      <Field label="Número da apólice" className="sm:col-span-3">
        <input name="policyNumber" defaultValue={insurance?.policyNumber ?? ""} className={inputCls} />
      </Field>
      <Field label="Cobertura" className="sm:col-span-2">
        <input name="coverageAmount" inputMode="decimal" defaultValue={dec(insurance?.coverageAmount)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda da cobertura" className="sm:col-span-2">
        <select name="coverageCurrency" defaultValue={insurance?.coverageCurrency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <Field label="Vigência início" className="sm:col-span-1">
        <input name="startDate" type="date" defaultValue={insurance?.startDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Vigência término" className="sm:col-span-1">
        <input name="endDate" type="date" defaultValue={insurance?.endDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Valor" className="sm:col-span-2">
        <input name="price" inputMode="decimal" defaultValue={dec(insurance?.price)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-1">
        <select name="currency" defaultValue={insurance?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <AttachmentField
        label="Apólice (PDF ou imagem)"
        name="policy"
        removeName="removePolicy"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-6"
      />
      <Field label="Observações" className="sm:col-span-6">
        <textarea name="notes" rows={2} defaultValue={insurance?.notes ?? ""} className={inputCls} />
      </Field>
    </>
  );
}

export function VisaFields({
  trip,
  visa,
  attachment,
  currencies,
}: {
  trip: { baseCurrency: string };
  visa?: TravelVisa | null;
  attachment?: { name: string; href: string } | null;
  currencies: string[];
}) {
  return (
    <>
      <Field label="Nome" className="sm:col-span-3">
        <input name="name" required defaultValue={visa?.name ?? ""} placeholder="Ex.: Visto EUA" className={inputCls} />
      </Field>
      <Field label="Emissor" className="sm:col-span-3">
        <input name="issuer" defaultValue={visa?.issuer ?? ""} className={inputCls} />
      </Field>
      <Field label="URL do emissor" className="sm:col-span-4">
        <input name="issuerUrl" type="url" defaultValue={visa?.issuerUrl ?? ""} className={inputCls} />
      </Field>
      <Field label="Número do visto" className="sm:col-span-2">
        <input name="visaNumber" defaultValue={visa?.visaNumber ?? ""} className={inputCls} />
      </Field>
      <Field label="Início da validade" className="sm:col-span-2">
        <input name="startDate" type="date" defaultValue={visa?.startDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Vencimento" className="sm:col-span-2">
        <input name="endDate" type="date" defaultValue={visa?.endDate ?? ""} className={inputCls} />
      </Field>
      <Field label="Valor" className="sm:col-span-1">
        <input name="price" inputMode="decimal" defaultValue={dec(visa?.price)} placeholder="0,00" className={inputCls} />
      </Field>
      <Field label="Moeda" className="sm:col-span-1">
        <select name="currency" defaultValue={visa?.currency ?? trip.baseCurrency} className={inputCls}>
          <CurrencyOptions currencies={currencies} />
        </select>
      </Field>
      <AttachmentField
        label="Documento eletrônico (PDF ou imagem)"
        name="attachment"
        removeName="removeAttachment"
        current={attachment?.name}
        href={attachment?.href}
        className="sm:col-span-6"
      />
      <Field label="Detalhes" className="sm:col-span-6">
        <textarea name="details" rows={2} defaultValue={visa?.details ?? ""} className={inputCls} />
      </Field>
    </>
  );
}
