import { Table, Tag } from "@navikt/ds-react";
import classNames from "classnames";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";

import { MeldekortVisning } from "~/components/meldekort-visning/MeldekortVisning";
import { useGlobalSanityData } from "~/hooks/useGlobalSanityData";
import type { IMeldekortHovedside } from "~/sanity/sider/hovedside/types";
import { sanityTekst } from "~/sanity/utils";
import aktivitetStyles from "~/styles/aktiviteter.module.css";
import type { ABTestVariant } from "~/utils/ab-test.utils";
import type {
  IBehandlingsresultatPeriodeMedMeta,
  IPengeVerdi,
} from "~/utils/behandlingsresultat.types";
import { QUERY_PARAMS } from "~/utils/constants";
import { formatterDato, ukenummer } from "~/utils/dato.utils";
import { erMeldekortSendtForSent } from "~/utils/rapporteringsperiode.utils";
import type { IRapporteringsperiode, TAnsvarligSystem } from "~/utils/types";

import { aktivitetMapping, sorterAktiviteter, unikeAktiviteter } from "../../utils";
import {
  HIGHLIGHT_DELAY_MS,
  HIGHLIGHT_DURATION_MS,
  REMOVE_HIGHLIGHT_DELAY_MS,
  SCROLL_DELAY_MS,
} from "./MeldekortRad.constants";
import {
  erPeriodeKorrigert,
  erPeriodeOpprettet,
  erPeriodeOpprettetAvArena,
  formaterPeriodeDatoer,
  getStatusConfig,
  periodeHarKorrigering,
  skalViseInnsendtInfo,
} from "./MeldekortRad.helpers";
import styles from "./meldekortRad.module.css";

interface IProps {
  kanRedigere: boolean;
  periode: IRapporteringsperiode;
  personId?: string;
  ansvarligSystem: TAnsvarligSystem;
  togglePlacement?: "left" | "right";
  variant?: ABTestVariant;
  allePerioder?: IRapporteringsperiode[];
  behandlinger?: IBehandlingsresultatPeriodeMedMeta<IPengeVerdi>[];
  hovedsideData?: IMeldekortHovedside | null;
}

export function MeldekortRad({
  kanRedigere,
  periode,
  personId,
  ansvarligSystem,
  togglePlacement = "left",
  variant = null,
  allePerioder = [],
  behandlinger,
  hovedsideData,
}: IProps) {
  const sanityData = useGlobalSanityData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isHighlighted, setIsHighlighted] = useState(false);
  const [isOpen, setIsOpen] = useState<boolean | undefined>(undefined);
  const rowRef = useRef<HTMLTableRowElement>(null);
  const hasAutoOpenedRef = useRef(false);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // States
  const erOpprettet = erPeriodeOpprettet(periode);
  const erKorrigert = erPeriodeKorrigert(periode);
  const erFraArena = erPeriodeOpprettetAvArena(periode);
  const periodeDatoTekst = formaterPeriodeDatoer(
    periode.periode.fraOgMed,
    periode.periode.tilOgMed,
    formatterDato,
  );
  const harKorrigering = periodeHarKorrigering(periode, allePerioder);

  // Variant B: Endre tekster for korrigering
  const useVariantLabels = variant === "B";

  // Visningsverdier
  const statusConfig = getStatusConfig(periode, behandlinger, sanityData?.statuser);
  const skalViseInnsendt = skalViseInnsendtInfo(periode);
  const erSendtForSent = skalViseInnsendt && erMeldekortSendtForSent(periode);
  const aktiviteter = sorterAktiviteter(unikeAktiviteter(periode));

  const statusTekster = sanityData?.statuser;

  // Highlight-effekt når meldekort er oppdatert
  useEffect(() => {
    const oppdaterteIder = searchParams.get(QUERY_PARAMS.OPPDATERT)?.split(",") ?? [];
    const periodeNokkel = `${periode.periode.fraOgMed}_${periode.periode.tilOgMed}`;
    const skalHighlightes =
      oppdaterteIder.includes(periode.id) || oppdaterteIder.includes(periodeNokkel);

    if (!skalHighlightes) {
      return;
    }

    setIsHighlighted(true);
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = setTimeout(() => {
      setIsHighlighted(false);
      highlightTimerRef.current = null;
    }, HIGHLIGHT_DURATION_MS);
  }, [searchParams, periode.id, periode.periode.fraOgMed, periode.periode.tilOgMed]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Scroll og highlight når meldekort matcher URL (kun ved første lasting)
  useEffect(() => {
    const rapporteringsId = searchParams.get(QUERY_PARAMS.RAPPORTERINGSID);
    const meldekortId = searchParams.get(QUERY_PARAMS.MELDEKORT_ID);
    const shouldAutoOpen = rapporteringsId === periode.id || meldekortId === periode.id;

    // Kun kjør logikken hvis vi ikke allerede har håndtert denne raden
    if (!shouldAutoOpen || hasAutoOpenedRef.current) {
      return;
    }

    // Marker at vi har håndtert denne raden
    hasAutoOpenedRef.current = true;

    // Hvis rowRef ikke er tilgjengelig ennå, avslutt uten scroll/fokus
    if (!rowRef.current) {
      return;
    }

    const timers: NodeJS.Timeout[] = [];

    // Smooth scroll til meldekortet
    const scrollTimer = setTimeout(() => {
      if (rowRef.current) {
        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        rowRef.current.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "center",
        });
      }
    }, SCROLL_DELAY_MS);
    timers.push(scrollTimer);

    // Fokuser på toggle-knappen (uten å scrolle igjen)
    const focusTimer = setTimeout(() => {
      if (rowRef.current) {
        const toggleButton = rowRef.current.querySelector(
          "button[aria-expanded]",
        ) as HTMLButtonElement;
        toggleButton?.focus({ preventScroll: true });
      }
    }, SCROLL_DELAY_MS + 200);
    timers.push(focusTimer);

    // Vis highlight
    const highlightTimer = setTimeout(() => {
      setIsHighlighted(true);
    }, HIGHLIGHT_DELAY_MS);
    timers.push(highlightTimer);

    // Fjern highlight
    const removeHighlightTimer = setTimeout(() => {
      setIsHighlighted(false);
    }, REMOVE_HIGHLIGHT_DELAY_MS);
    timers.push(removeHighlightTimer);

    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []); // Kun kjør denne effekten én gang ved mount

  const radKlasse = classNames({
    [styles["periodeListe__row"]]: true,
    [styles["periodeListe__row--highlighted"]]: isHighlighted,
    [styles["periodeListe__row--disabled"]]: erOpprettet,
  });

  // Felles props for celler
  const cellProps = {
    textSize: "small" as const,
    className: radKlasse,
  };

  // Håndter manuell åpning/lukking av rad og synkroniser med URL
  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);

    const newSearchParams = new URLSearchParams(searchParams);
    if (open) {
      newSearchParams.set(QUERY_PARAMS.MELDEKORT_ID, periode.id);
    } else {
      newSearchParams.delete(QUERY_PARAMS.MELDEKORT_ID);
    }

    setSearchParams(newSearchParams, { replace: true, preventScrollReset: true });
  };

  return (
    <Table.ExpandableRow
      ref={rowRef}
      togglePlacement={togglePlacement}
      contentGutter="none"
      open={isOpen}
      onOpenChange={handleOpenChange}
      content={
        !erOpprettet && (
          <article
            key={periode.id}
            aria-label={`Periode ${periode.periode.fraOgMed}`}
            className={styles.visningContainer}
          >
            <MeldekortVisning
              kanRedigere={kanRedigere}
              perioder={[periode]}
              personId={personId}
              ansvarligSystem={ansvarligSystem}
              variant={variant}
              behandlinger={behandlinger}
              hovedsideData={hovedsideData}
            />
          </article>
        )
      }
      className={radKlasse}
      expandOnRowClick={!erOpprettet}
      expansionDisabled={erOpprettet}
    >
      <Table.HeaderCell scope="row" {...cellProps}>
        {ukenummer(periode)}
      </Table.HeaderCell>
      <Table.DataCell {...cellProps}>{periodeDatoTekst}</Table.DataCell>
      <Table.DataCell {...cellProps}>
        <div className={styles.statusContainer}>
          <Tag variant={statusConfig.variant} size="small">
            {statusConfig.text}
          </Tag>
          {erKorrigert && (
            <Tag data-color="warning" variant="outline" size="small">
              {sanityTekst(statusTekster?.korrigering, "statuser.korrigering")}
            </Tag>
          )}

          {!erKorrigert && harKorrigering && useVariantLabels && (
            <Tag data-color="warning" variant="outline" size="small">
              {sanityTekst(statusTekster?.korrigert, "statuser.korrigert")}
            </Tag>
          )}

          {erFraArena && (
            <Tag data-color="info" variant="outline" size="small">
              {sanityTekst(statusTekster?.arena, "statuser.arena")}
            </Tag>
          )}
        </div>
      </Table.DataCell>
      <Table.DataCell {...cellProps}>
        <ul className={styles.aktiviteter}>
          {aktiviteter.map((type) => {
            const colorClass = aktivitetMapping[type].color;
            return (
              <li key={type} className={`${styles.aktivitet} ${aktivitetStyles[colorClass]}`}>
                <span aria-hidden="true">{aktivitetMapping[type].label}</span>
                <span className="sr-only">{aktivitetMapping[type].aria}</span>
              </li>
            );
          })}
        </ul>
      </Table.DataCell>
      <Table.DataCell {...cellProps}>
        {skalViseInnsendt &&
          (erSendtForSent ? (
            <Tag data-color="danger" variant="outline" size="small">
              {formatterDato({ dato: periode.meldedato! })}
              <span className="sr-only">, sendt inn for sent </span>
            </Tag>
          ) : (
            formatterDato({ dato: periode.meldedato! })
          ))}
      </Table.DataCell>
      <Table.DataCell {...cellProps}>
        {periode.sisteFristForTrekk && formatterDato({ dato: periode.sisteFristForTrekk })}
      </Table.DataCell>
    </Table.ExpandableRow>
  );
}
