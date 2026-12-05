import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/page-header";
import { ClientNotes } from "@/components/client-notes";
import { InvoiceLines } from "@/components/invoice-lines";
import {
  PlacementStatusBadge,
  VacancyStatusBadge,
} from "@/components/status-badge";
import { btnDanger, inputClass } from "@/components/ui";
import {
  eur,
  eur2,
  formatDate,
  formatDateNumeric,
  formatDateTimeNumeric,
} from "@/lib/format";
import { splitOmzet } from "@/lib/omzet";
import { getSessionContext } from "@/utils/supabase/auth";
import {
  CLIENT_STATUSES,
  CLIENT_STATUS_LABELS,
  CONTACT_MOMENT_KIND_LABELS,
  FEE_AGREEMENT_TYPE_LABELS,
  type AcquisitieLead,
  type Client,
  type ClientNote,
  type Contact,
  type ContactMoment,
  type FeeAgreement,
  type Invoice,
  type Placement,
  type Vacancy,
} from "@/lib/types";
import { ClientForm } from "../client-form";
import { deleteKlant, setClientStatus, updateKlant } from "../actions";

export const metadata = { title: "Klant · RR Recruitment Hub" };

const sectionTitle = "text-sm font-semibold text-zinc-900 dark:text-zinc-50";
const addLink = "text-sm text-terra underline hover:text-terra-dark";
// Maximaal aantal contactmomenten op de tijdlijn.
const TIMELINE_LIMIT = 100;

const rowCard =
  "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-800";

export default async function KlantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase } = await getSessionContext();

  const { data: client } = await supabase
    .from("clients")
    .select("*")
    .eq("id", id)
    .maybeSingle<Client>();
  if (!client) notFound();

  const [
    { data: contacts },
    { data: notes },
    { data: feeAgreements },
    { data: vacancies },
    { data: placements },
    { data: invoices },
    { data: sourceLead },
    { data: moments, error: momentsError },
  ] = await Promise.all([
    supabase
      .from("contacts")
      .select("*")
      .eq("client_id", id)
      .order("is_primary", { ascending: false })
      .returns<Contact[]>(),
    supabase
      .from("client_notes")
      .select("*")
      .eq("client_id", id)
      .order("created_at", { ascending: false })
      .returns<ClientNote[]>(),
    supabase
      .from("fee_agreements")
      .select("*")
      .eq("client_id", id)
      .order("created_at", { ascending: false })
      .returns<FeeAgreement[]>(),
    supabase
      .from("vacancies")
      .select("*")
      .eq("client_id", id)
      .order("created_at", { ascending: false })
      .returns<Vacancy[]>(),
    supabase
      .from("placements")
      .select("*")
      .eq("client_id", id)
      .order("start_date", { ascending: false, nullsFirst: false })
      .returns<Placement[]>(),
    supabase
      .from("invoices")
      .select("*")
      .eq("client_id", id)
      .order("issue_date", { ascending: false, nullsFirst: true })
      .returns<Invoice[]>(),
    supabase
      .from("acquisitie_leads")
      .select("linkedin_url, note, created_at")
      .eq("converted_client_id", id)
      .maybeSingle<Pick<AcquisitieLead, "linkedin_url" | "note" | "created_at">>(),
    supabase
      .from("contact_moments")
      .select("*")
      .eq("client_id", id)
      .order("occurred_at", { ascending: false })
      .limit(TIMELINE_LIMIT)
      .returns<ContactMoment[]>(),
  ]);

  const contactName = new Map((contacts ?? []).map((c) => [c.id, c.name]));

  const vacancyTitle = new Map((vacancies ?? []).map((v) => [v.id, v.title]));
  const omzet = splitOmzet(invoices ?? []);

  const feeSummary = (fa: FeeAgreement) => {
    if (fa.type === "percentage")
      return fa.percentage != null ? `${fa.percentage}%` : "—";
    if (fa.type === "vast_bedrag") return eur(fa.fixed_amount);
    return "Staffel";
  };
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/klanten" label="Klanten" />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-[family-name:var(--font-roc)] text-xl font-medium tracking-tight sm:text-2xl text-navy dark:text-cream">
          {client.name}
        </h1>
        <form action={setClientStatus}>
          <input type="hidden" name="id" value={client.id} />
          <select
            name="status"
            defaultValue={client.status}
            className={`${inputClass} w-auto py-1 text-xs`}
          >
            {CLIENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {CLIENT_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="ml-1 rounded-md border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Zet status
          </button>
        </form>
        {client.onedrive_url?.startsWith("http") && (
          <a
            href={client.onedrive_url}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-zinc-300 px-2 py-1 text-xs text-terra hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            OneDrive-map ↗
          </a>
        )}
      </div>

      <p className="mt-2 text-sm text-zinc-500">
        Laatste contact:{" "}
        <span className="tabular-nums text-zinc-700 dark:text-zinc-300">
          {formatDateNumeric(client.last_contact_at)}
        </span>
      </p>

      {sourceLead?.linkedin_url && (
        <p className="mt-2 text-xs text-zinc-500">
          Ontstaan vanuit de LinkedIn-bewaarlijst ({formatDate(sourceLead.created_at)}):{" "}
          <a
            href={sourceLead.linkedin_url}
            target="_blank"
            rel="noreferrer"
            className="text-terra underline hover:text-terra-dark"
          >
            bekijk de post ↗
          </a>
          {sourceLead.note && <> — &ldquo;{sourceLead.note}&rdquo;</>}
        </p>
      )}

      {/* Notities & opvolging */}
      <section className="mt-6">
        <h2 className={`${sectionTitle} mb-3`}>Notities &amp; opvolging</h2>
        <ClientNotes notes={notes ?? []} clientId={client.id} />
      </section>

      {/* Tijdlijn contactmomenten, nieuwste bovenaan */}
      <section className="mt-8">
        <h2 className={sectionTitle}>
          Tijdlijn
          {moments && moments.length > 0 && (
            <span className="ml-2 text-xs font-normal text-zinc-400">
              {moments.length === TIMELINE_LIMIT
                ? `laatste ${TIMELINE_LIMIT} contactmomenten`
                : `${moments.length} contactmoment${moments.length === 1 ? "" : "en"}`}
            </span>
          )}
        </h2>
        {momentsError ? (
          <p className="mt-2 text-sm text-red-600">
            Tijdlijn laden mislukt: {momentsError.message}
          </p>
        ) : !moments || moments.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">
            Nog geen contactmomenten.
          </p>
        ) : (
          <ol className="mt-3 border-l border-zinc-200 dark:border-zinc-800">
            {moments.map((m) => {
              const person = m.contact_id
                ? contactName.get(m.contact_id)
                : undefined;
              return (
                <li key={m.id} className="relative pb-4 pl-4 last:pb-0">
                  <span
                    aria-hidden
                    className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-terra dark:border-zinc-950"
                  />
                  <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-zinc-500">
                    <time
                      dateTime={m.occurred_at}
                      className="tabular-nums text-zinc-700 dark:text-zinc-300"
                    >
                      {formatDateTimeNumeric(m.occurred_at)}
                    </time>
                    <span>
                      {CONTACT_MOMENT_KIND_LABELS[m.kind] ?? m.kind}
                    </span>
                    {person && m.contact_id && (
                      <Link
                        href={`/contactpersonen/${m.contact_id}`}
                        className="hover:underline"
                      >
                        · {person}
                      </Link>
                    )}
                  </div>
                  {m.subject && (
                    <p className="mt-0.5 text-sm text-zinc-800 dark:text-zinc-200">
                      {m.subject}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Omzet */}
      <section className="mt-6 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between">
          <h2 className={sectionTitle}>Omzet</h2>
          <Link
            href={`/rapportages/omzet-per-klant/${client.id}`}
            className={addLink}
          >
            Opbouw bekijken
          </Link>
        </div>
        <p className="mt-2 text-sm text-zinc-500">
          Netto{" "}
          <span className="text-lg font-semibold text-navy dark:text-cream">
            {eur2(omzet.netto)}
          </span>
          <span className="ml-2 text-xs text-zinc-400">
            bruto {eur2(omzet.bruto)}
            {omzet.partners.length > 0 &&
              ` · ${omzet.partners
                .map((p) => `${p.name} ${eur2(p.amount)}`)
                .join(", ")}`}
          </span>
        </p>
      </section>

      {/* Fee-afspraken */}
      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className={sectionTitle}>Fee-afspraken</h2>
          <Link
            href={`/fee-afspraken/nieuw?klant=${client.id}`}
            className={addLink}
          >
            Toevoegen
          </Link>
        </div>
        {!feeAgreements || feeAgreements.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">Nog geen fee-afspraak.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {feeAgreements.map((fa) => (
              <li key={fa.id} className={rowCard}>
                <Link
                  href={`/fee-afspraken/${fa.id}`}
                  className="font-medium text-navy hover:underline dark:text-cream"
                >
                  {FEE_AGREEMENT_TYPE_LABELS[
                    fa.type as keyof typeof FEE_AGREEMENT_TYPE_LABELS
                  ] ?? fa.type}{" "}
                  · {feeSummary(fa)}
                </Link>
                <span className="text-zinc-500">
                  {fa.minimum_fee != null && `min. ${eur(fa.minimum_fee)}`}
                  {fa.valid_from && ` · vanaf ${formatDate(fa.valid_from)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Contactpersonen */}
      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className={sectionTitle}>Contactpersonen</h2>
          <Link href={`/contactpersonen/nieuw?klant=${client.id}`} className={addLink}>
            Toevoegen
          </Link>
        </div>
        {!contacts || contacts.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">Nog geen contactpersonen.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {contacts.map((c) => (
              <li key={c.id} className={rowCard}>
                <Link
                  href={`/contactpersonen/${c.id}`}
                  className="font-medium text-navy hover:underline dark:text-cream"
                >
                  {c.name}
                  {c.is_primary && (
                    <span className="ml-2 text-xs text-terra">primair</span>
                  )}
                </Link>
                <span className="text-zinc-500">
                  {c.role ?? ""} {c.email ? `· ${c.email}` : ""}
                  <span className="ml-2 tabular-nums text-xs text-zinc-400">
                    laatste contact {formatDateNumeric(c.last_contact_at)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Vacatures */}
      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className={sectionTitle}>Vacatures</h2>
          <Link href={`/vacatures/nieuw?klant=${client.id}`} className={addLink}>
            Toevoegen
          </Link>
        </div>
        {!vacancies || vacancies.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">Nog geen vacatures.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {vacancies.map((v) => (
              <li key={v.id} className={rowCard}>
                <Link
                  href={`/vacatures/${v.id}`}
                  className="font-medium text-navy hover:underline dark:text-cream"
                >
                  {v.title}
                </Link>
                <span className="flex items-center gap-3 text-zinc-500">
                  {v.expected_fee != null && (
                    <span className="tabular-nums">
                      {eur(v.expected_fee)}
                      {v.success_probability != null &&
                        ` · ${v.success_probability}%`}
                    </span>
                  )}
                  <VacancyStatusBadge status={v.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Placements */}
      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className={sectionTitle}>Placements</h2>
          <Link href={`/placements/nieuw?klant=${client.id}`} className={addLink}>
            Toevoegen
          </Link>
        </div>
        {!placements || placements.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">Nog geen placements.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {placements.map((p) => (
              <li key={p.id} className={rowCard}>
                <Link
                  href={`/placements/${p.id}`}
                  className="font-medium text-navy hover:underline dark:text-cream"
                >
                  {p.candidate_name || "Placement"}
                </Link>
                <span className="flex items-center gap-3 text-zinc-500">
                  <span>{vacancyTitle.get(p.vacancy_id) ?? ""}</span>
                  <span className="tabular-nums">{eur(p.fee_amount)}</span>
                  <PlacementStatusBadge status={p.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Facturen */}
      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className={sectionTitle}>Facturen</h2>
          <Link href={`/facturen/nieuw?klant=${client.id}`} className={addLink}>
            Toevoegen
          </Link>
        </div>
        <InvoiceLines invoices={invoices ?? []} />
      </section>

      {/* Gegevens bewerken */}
      <section className="mt-10 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h2 className={`${sectionTitle} mb-3`}>Gegevens bewerken</h2>
        <ClientForm
          action={updateKlant}
          initial={client}
          submitLabel="Wijzigingen opslaan"
        />
      </section>

      <div className="mt-10 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <form action={deleteKlant}>
          <input type="hidden" name="id" value={client.id} />
          <button type="submit" className={btnDanger}>
            Klant verwijderen
          </button>
        </form>
        <p className="mt-2 text-xs text-zinc-400">
          Verwijderen kan niet als er nog vacatures, placements of facturen aan
          deze klant hangen.
        </p>
      </div>
    </div>
  );
}
