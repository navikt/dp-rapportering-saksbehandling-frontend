import { InformationSquareIcon } from "@navikt/aksel-icons";
import {
  Alert,
  BodyLong,
  Button,
  DatePicker,
  Heading,
  InfoCard,
  Radio,
  RadioGroup,
  Textarea,
} from "@navikt/ds-react";
import classNames from "classnames";
import { format } from "date-fns";
import { useEffect, useRef, useState } from "react";
import { useFetcher, useLoaderData, useNavigate, useRouteLoaderData } from "react-router";
import invariant from "tiny-invariant";

import { AktivitetsTabell } from "~/components/tabeller/aktivitets-tabell/AktivitetsTabell";
import Valideringsfeil from "~/components/valideringsfeil/Valideringsfeil";
import { useToast } from "~/context/toast-context";
import { useMeldekortSkjema } from "~/hooks/useMeldekortSkjema";
import { BekreftModal } from "~/modals/BekreftModal";
import { logger } from "~/models/logger.server";
import { hentPeriode } from "~/models/rapporteringsperiode.server";
import { hentSaksbehandler, krevSaksbehandlerTilgang } from "~/models/saksbehandler.server";
import { sanityClient } from "~/sanity/client";
import { fyllUtQuery } from "~/sanity/sider/fyll-ut/queries";
import type { IMeldekortFyllUt } from "~/sanity/sider/fyll-ut/types";
import { sanityTekst } from "~/sanity/utils";
import styles from "~/styles/route-styles/fyllUt.module.css";
import { getABTestVariant } from "~/utils/ab-test.server";
import {
  ARBEIDSSOKERSTATUS_AARSAK,
  MELDEKORT_TYPE,
  MODAL_ACTION_TYPE,
  OPPRETTET_AV,
  QUERY_PARAMS,
  RAPPORTERINGSPERIODE_STATUS,
  ROLLE,
} from "~/utils/constants";
import { DatoFormat, formatterDato, ukenummer } from "~/utils/dato.utils";
import { addDemoParamsToURL, buildURLWithDemoParams } from "~/utils/demo-params.utils";
import {
  type IKorrigertDag,
  konverterTimerFraISO8601Varighet,
  konverterTimerTilISO8601Varighet,
} from "~/utils/korrigering.utils";
import type { ISendInnMeldekort } from "~/utils/types";
import { erToggleAktiv, FEATURE_TOGGLES } from "~/utils/unleash.server";

import type { Route } from "./+types/person.$personId.periode.$periodeId.fyll-ut";

export async function loader({ request, params }: Route.LoaderArgs) {
  invariant(params.periodeId, "rapportering-feilmelding-periode-id-mangler-i-url");
  const personId = params.personId;

  const saksbehandler = await hentSaksbehandler(request);
  krevSaksbehandlerTilgang(saksbehandler, "Du har ikke tilgang til å fylle ut meldekort");

  const periode = await hentPeriode(request, params.personId, params.periodeId);
  const variant = getABTestVariant(request);

  const skalJusteringVisningAvSpm5 = await erToggleAktiv(FEATURE_TOGGLES.justeringAvSpm5);

  // Hent fyll-ut innhold fra Sanity
  let fyllUtData: IMeldekortFyllUt | null = null;
  try {
    fyllUtData = await sanityClient.fetch<IMeldekortFyllUt>(fyllUtQuery);
  } catch (error) {
    logger.error(
      `Kunne ikke hente fyll-ut data fra Sanity for person.${personId}.periode.${params.periodeId}.fyll-ut`,
      {
        error,
        route: "fyll-ut",
        metric: "sanity_fetch_failed",
      },
    );
  }

  return { periode, saksbehandler, personId, variant, fyllUtData, skalJusteringVisningAvSpm5 };
}

export default function FyllUtPeriode() {
  const navigate = useNavigate();
  const { periode, saksbehandler, personId, variant, fyllUtData, skalJusteringVisningAvSpm5 } =
    useLoaderData<typeof loader>();
  const rootData = useRouteLoaderData("root");
  const fetcher = useFetcher();
  const { showSuccess, showError } = useToast();
  const varslerData = rootData?.sanityData?.varsler;

  const isMountedRef = useRef(true);
  const erFraArena = periode.opprettetAv === OPPRETTET_AV.Arena;
  const erEtterregistrert = periode.type === MELDEKORT_TYPE.ETTERREGISTRERT;

  const tekster = fyllUtData;
  const bekreftModalTekster = rootData?.sanityData?.bekreftModal;

  const arsakBrukerHarIkkeSvart =
    periode.sporsmalOmRegistrertArbeidssoker?.arsakBrukerHarIkkeSvart ?? null;

  const arbeidssokerstatusAarsak = Object.values(ARBEIDSSOKERSTATUS_AARSAK);
  const meldekortHarAarsak = !!(
    skalJusteringVisningAvSpm5 &&
    arsakBrukerHarIkkeSvart &&
    arbeidssokerstatusAarsak.includes(arsakBrukerHarIkkeSvart)
  );

  // Spesifikk varslingstekst per årsak, med felles tekst som fallback
  const arsakInfo =
    arsakBrukerHarIkkeSvart ===
    ARBEIDSSOKERSTATUS_AARSAK.DAGPENGER_HAR_IKKE_ANSVAR_FOR_SPORSMAL_OM_ARBEIDSSOKERSTATUS
      ? {
          tekst: tekster?.infovarsler?.dagpengerHarIkkeAnsvarForSporsmalOmArbeidssokerstatus,
          key: "fyllUt.infovarsler.dagpengerHarIkkeAnsvarForSporsmalOmArbeidssokerstatus",
        }
      : arsakBrukerHarIkkeSvart === ARBEIDSSOKERSTATUS_AARSAK.ARBEIDSSOKERPERIODEN_ER_I_FORTID
        ? {
            tekst: tekster?.infovarsler?.arbeidssokerperiodenErIFortid,
            key: "fyllUt.infovarsler.arbeidssokerperiodenErIFortid",
          }
        : {
            tekst: tekster?.infovarsler?.meldekortHarAarsak,
            key: "fyllUt.infovarsler.meldekortHarAarsak",
          };

  const arsakInfoTekst = arsakInfo.tekst
    ? arsakInfo
    : {
        tekst: tekster?.infovarsler?.meldekortHarAarsak,
        key: "fyllUt.infovarsler.meldekortHarAarsak",
      };

  const [dager, setDager] = useState<IKorrigertDag[]>(
    periode.dager.map(konverterTimerFraISO8601Varighet),
  );

  // Cleanup ved unmount eller navigering
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Håndter suksess eller feil etter submit
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && isMountedRef.current) {
      if (fetcher.data.error) {
        // Vis error toast med detaljert informasjon
        const title =
          fetcher.data.title ??
          sanityTekst(
            varslerData?.feil.submissionFailedTitle,
            "varsler.feil.submissionFailedTitle",
          );
        let message = fetcher.data.detail;
        if (fetcher.data.correlationId) {
          const errorText = sanityTekst(varslerData?.feil.errorText, "varsler.feil.errorText");
          const errorMessage = errorText.replace("{{id}}", fetcher.data.correlationId);
          message = message ? `${message}\n\n${errorMessage}` : errorMessage;
        }
        showError(title, message);
      } else if (fetcher.data.success) {
        // Vis toast først, deretter naviger
        showSuccess(
          sanityTekst(varslerData?.suksess.submittedSuccess, "varsler.suksess.submittedSuccess"),
        );
        setTimeout(() => {
          if (isMountedRef.current) {
            navigate(fetcher.data.redirectUrl);
          }
        }, 500); // Kort delay slik at toast rekker å vises
      }
    }
  }, [fetcher.state, fetcher.data, showSuccess, showError, navigate, varslerData]);

  const handleSubmit = () => {
    // Med toggle på skal svarFraBruker være null ved årsak, etterregistrering og korrigerte meldekort.
    // registrertArbeidssoker speiler samme verdi med toggle på, og følger gammel logikk uten toggle.
    const svarFraBruker =
      meldekortHarAarsak || erEtterregistrert || periode.type === MELDEKORT_TYPE.KORRIGERT
        ? null
        : skjema.state.registrertArbeidssoker;

    const registrertArbeidssoker = skalJusteringVisningAvSpm5
      ? svarFraBruker
      : erEtterregistrert
        ? true
        : (skjema.state.registrertArbeidssoker ?? false);

    const oppdatertPeriode: ISendInnMeldekort = {
      ident: periode.ident,
      id: periode.id,
      periode: periode.periode,
      registrertArbeidssoker,
      begrunnelse: skjema.state.begrunnelse,
      status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
      dager: dager.map(konverterTimerTilISO8601Varighet),
      kilde: {
        rolle: ROLLE.Saksbehandler,
        ident: saksbehandler.onPremisesSamAccountName,
      },
      meldedato: skjema.state.valgtDato ? format(skjema.state.valgtDato, "yyyy-MM-dd") : null,
      kanSendesFra: periode.kanSendesFra,
      sisteFristForTrekk: periode.sisteFristForTrekk,
      opprettetAv: periode.opprettetAv,
      ...(skalJusteringVisningAvSpm5 && {
        sporsmalOmRegistrertArbeidssoker: {
          svarFraBruker,
          arsakBrukerHarIkkeSvart:
            periode.sporsmalOmRegistrertArbeidssoker?.arsakBrukerHarIkkeSvart ?? null,
        },
      }),
    };

    const actionUrl = new URL("/api/rapportering", window.location.origin);
    addDemoParamsToURL(actionUrl);

    fetcher.submit(
      { rapporteringsperiode: JSON.stringify(oppdatertPeriode), personId },
      { method: "post", action: actionUrl.pathname + actionUrl.search },
    );
  };

  const handleCancel = () => {
    const cancelUrl = buildURLWithDemoParams(`/person/${personId}/perioder`, {
      [QUERY_PARAMS.AAR]: new Date(periode.periode.fraOgMed).getFullYear().toString(),
      [QUERY_PARAMS.RAPPORTERINGSID]: periode.id,
    });
    navigate(cancelUrl);
  };

  const skjema = useMeldekortSkjema({
    periode,
    dager,
    setKorrigerteDager: setDager,
    onSubmit: handleSubmit,
    onCancel: handleCancel,
    meldekortType: periode.type,
    opprettetAv: periode.opprettetAv,
    skalJusteringVisningAvSpm5,
    arsakBrukerHarIkkeSvart,
  });

  const { fraOgMed, tilOgMed } = periode.periode;
  const formattertFraOgMed = formatterDato({ dato: fraOgMed, format: DatoFormat.Kort });
  const formattertTilOgMed = formatterDato({ dato: tilOgMed, format: DatoFormat.Kort });

  // Generer underoverskrift med template variables
  const underoverskriftTekst = sanityTekst(tekster?.underoverskrift, "fyllUt.underoverskrift")
    .replace("{{uker}}", String(ukenummer(periode)))
    .replace("{{uke}}", String(ukenummer(periode)))
    .replace("{{periode}}", `${formattertFraOgMed} - ${formattertTilOgMed}`);

  const skjemaClass = styles.skjema;

  return (
    <section aria-labelledby="fyll-ut-heading" className={styles.fyllUtContainer}>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {fetcher.state === "submitting" &&
          sanityTekst(
            varslerData?.skjermleserStatus.senderInn,
            "varsler.skjermleserStatus.senderInn",
          )}
        {fetcher.state === "loading" &&
          sanityTekst(
            varslerData?.skjermleserStatus.behandler,
            "varsler.skjermleserStatus.behandler",
          )}
        {fetcher.state === "idle" &&
          fetcher.data &&
          fetcher.data.error &&
          sanityTekst(varslerData?.skjermleserStatus.feilet, "varsler.skjermleserStatus.feilet")}
        {fetcher.state === "idle" &&
          fetcher.data &&
          !fetcher.data.error &&
          sanityTekst(varslerData?.skjermleserStatus.suksess, "varsler.skjermleserStatus.suksess")}
      </div>

      <div className={skjemaClass}>
        <div className={styles.title}>
          <Heading level="1" size="medium" id="fyll-ut-heading">
            {sanityTekst(tekster?.overskrift, "fyllUt.overskrift")}
          </Heading>
          <BodyLong size="small">{underoverskriftTekst}</BodyLong>
        </div>

        {erFraArena && (
          <Alert variant="info" size="small">
            {sanityTekst(tekster?.infovarsler?.arenaVarsel, "fyllUt.infovarsler.arenaVarsel")}
          </Alert>
        )}

        {skjema.state.erArbeidssokerFieldDeaktivert && (
          <InfoCard data-color="info">
            <InfoCard.Message icon={<InformationSquareIcon aria-hidden />}>
              {sanityTekst(arsakInfoTekst.tekst, arsakInfoTekst.key)}
            </InfoCard.Message>
          </InfoCard>
        )}

        {erEtterregistrert && (
          <Alert variant="info" size="small">
            {sanityTekst(
              tekster?.infovarsler?.etterregistrertVarsel,
              "fyllUt.infovarsler.etterregistrertVarsel",
            )}
          </Alert>
        )}

        <fetcher.Form
          method="post"
          action="/api/rapportering"
          ref={skjema.refs.formRef}
          onSubmit={skjema.handlers.handleSubmit}
          className={styles.container}
        >
          <div className={styles.container}>
            <div ref={skjema.refs.aktiviteterRef} tabIndex={-1}>
              <AktivitetsTabell
                dager={dager}
                setKorrigerteDager={skjema.handlers.handleSetKorrigerteDager}
                periode={periode.periode}
                variant={variant}
              />
            </div>
            <fieldset className={classNames(styles.detaljer, styles.fieldset)}>
              <legend className="sr-only">Grunnleggende informasjon</legend>
              <DatePicker {...skjema.datepicker.datepickerProps}>
                <DatePicker.Input
                  {...skjema.datepicker.inputProps}
                  ref={skjema.refs.meldedatoRef}
                  label={sanityTekst(
                    tekster?.utfyllingsskjema?.datovelgerLabel,
                    "fyllUt.utfyllingsskjema.datovelgerLabel",
                  )}
                  placeholder="dd.mm.åååå"
                  size="small"
                  onBlur={skjema.handlers.handleMeldedatoBlur}
                  error={
                    skjema.state.visValideringsfeil.meldedato
                      ? sanityTekst(
                          tekster?.feilmeldinger?.datovelgerFeil,
                          "fyllUt.feilmeldinger.datovelgerFeil",
                        )
                      : undefined
                  }
                />
              </DatePicker>
              {skjema.state.showArbeidssokerField && (
                <RadioGroup
                  disabled={skjema.state.erArbeidssokerFieldDeaktivert}
                  readOnly={erEtterregistrert}
                  size="small"
                  legend={sanityTekst(
                    tekster?.utfyllingsskjema?.arbeidssoekerSpoersmaal?.tittel,
                    "fyllUt.utfyllingsskjema.arbeidssoekerSpoersmaal.tittel",
                  )}
                  error={
                    skjema.state.visValideringsfeil.arbeidssoker
                      ? sanityTekst(
                          tekster?.feilmeldinger?.arbeidssoekerFeil,
                          "fyllUt.feilmeldinger.arbeidssoekerFeil",
                        )
                      : undefined
                  }
                  value={skjema.state.registrertArbeidssoker?.toString() || ""}
                  onChange={(val) => skjema.handlers.handleArbeidssokerChange(val === "true")}
                >
                  <Radio ref={skjema.refs.arbeidssokerRef} value="true">
                    {sanityTekst(
                      tekster?.utfyllingsskjema?.arbeidssoekerSpoersmaal?.ja,
                      "fyllUt.utfyllingsskjema.arbeidssoekerSpoersmaal.ja",
                    )}
                  </Radio>
                  <Radio value="false">
                    {sanityTekst(
                      tekster?.utfyllingsskjema?.arbeidssoekerSpoersmaal?.nei,
                      "fyllUt.utfyllingsskjema.arbeidssoekerSpoersmaal.nei",
                    )}
                  </Radio>
                </RadioGroup>
              )}
              <Textarea
                resize
                ref={skjema.refs.begrunnelseRef}
                size="small"
                label={sanityTekst(
                  tekster?.utfyllingsskjema?.begrunnelseLabel,
                  "fyllUt.utfyllingsskjema.begrunnelseLabel",
                )}
                name="begrunnelse"
                error={
                  skjema.state.visValideringsfeil.begrunnelse
                    ? sanityTekst(
                        tekster?.feilmeldinger?.begrunnelseFeil,
                        "fyllUt.feilmeldinger.begrunnelseFeil",
                      )
                    : undefined
                }
                value={skjema.state.begrunnelse}
                onChange={(e) => skjema.handlers.handleBegrunnelseChange(e.target.value)}
                onBlur={skjema.handlers.handleBegrunnelseBlur}
                rows={3}
                className={styles.begrunnelse}
              />
            </fieldset>
          </div>
          <div>
            <Valideringsfeil skjema={skjema} />
          </div>
          <div className={styles.handlinger}>
            <Button
              variant="secondary"
              size="small"
              onClick={skjema.handlers.handleAvbryt}
              disabled={fetcher.state === "submitting"}
            >
              {sanityTekst(tekster?.knapper?.avbryt, "fyllUt.knapper.avbryt")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="small"
              loading={fetcher.state === "submitting"}
            >
              {sanityTekst(tekster?.knapper?.sendInn, "fyllUt.knapper.sendInn")}
            </Button>
          </div>
        </fetcher.Form>

        <BekreftModal
          open={skjema.state.modalOpen}
          onClose={() => skjema.handlers.setModalOpen(false)}
          type={skjema.state.modalType}
          tittel={
            skjema.state.modalType === MODAL_ACTION_TYPE.AVBRYT
              ? sanityTekst(
                  bekreftModalTekster?.avbrytUtfylling?.overskrift,
                  "bekreftModal.avbrytUtfylling.overskrift",
                )
              : sanityTekst(
                  bekreftModalTekster?.fullfoerUtfylling?.overskrift,
                  "bekreftModal.fullfoerUtfylling.overskrift",
                )
          }
          tekst={
            skjema.state.modalType === MODAL_ACTION_TYPE.AVBRYT
              ? sanityTekst(
                  bekreftModalTekster?.avbrytUtfylling?.innhold,
                  "bekreftModal.avbrytUtfylling.innhold",
                )
              : sanityTekst(
                  bekreftModalTekster?.fullfoerUtfylling?.innhold,
                  "bekreftModal.fullfoerUtfylling.innhold",
                )
          }
          bekreftTekst={
            skjema.state.modalType === MODAL_ACTION_TYPE.AVBRYT
              ? sanityTekst(
                  bekreftModalTekster?.avbrytUtfylling?.bekreftKnapp,
                  "bekreftModal.avbrytUtfylling.bekreftKnapp",
                )
              : sanityTekst(
                  bekreftModalTekster?.fullfoerUtfylling?.bekreftKnapp,
                  "bekreftModal.fullfoerUtfylling.bekreftKnapp",
                )
          }
          avbrytTekst={
            skjema.state.modalType === MODAL_ACTION_TYPE.AVBRYT
              ? sanityTekst(
                  bekreftModalTekster?.avbrytUtfylling?.avbrytKnapp,
                  "bekreftModal.avbrytUtfylling.avbrytKnapp",
                )
              : sanityTekst(
                  bekreftModalTekster?.fullfoerUtfylling?.avbrytKnapp,
                  "bekreftModal.fullfoerUtfylling.avbrytKnapp",
                )
          }
          onBekreft={skjema.handlers.handleBekreft}
        />
      </div>
    </section>
  );
}
