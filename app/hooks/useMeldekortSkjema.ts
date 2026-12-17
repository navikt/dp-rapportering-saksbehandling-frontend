import { useDatepicker } from "@navikt/ds-react";
import { subDays } from "date-fns";
import { useReducer, useRef, useState } from "react";

import { useNavigationWarning } from "~/hooks/useNavigationWarning";
import { ARBEIDSSOKERSTATUS_AARSAK, MELDEKORT_TYPE, MODAL_ACTION_TYPE } from "~/utils/constants";
import {
  harMinstEnGyldigAktivitet,
  type IKorrigertDag,
  type SetKorrigerteDager,
} from "~/utils/korrigering.utils";
import type {
  IFeilmeldinger,
  IValideringsFeil,
  IValideringsKontekst,
} from "~/utils/meldekort-validering.helpers";
import {
  fokuserPaForsteFeil,
  lagValideringsFeilmeldinger,
  skalViseArbeidssokerSporsmal,
  validerMeldekortSkjema,
} from "~/utils/meldekort-validering.helpers";
import type {
  ArbeidssokerstatusAarsak,
  IPeriode,
  IRapporteringsperiodeDag,
  TMeldekortType,
  TOpprettetAv,
} from "~/utils/types";

export interface IMeldekortSkjemaSubmitData {
  meldedato: Date | undefined;
  registrertArbeidssoker?: boolean | null;
  begrunnelse: string;
  dager: IKorrigertDag[];
}

// Validation actions
type ValidationAction =
  | { type: "SET_ALL"; payload: IValideringsFeil }
  | { type: "CLEAR_MELDEDATO" }
  | { type: "CLEAR_ARBEIDSSOKER" }
  | { type: "CLEAR_BEGRUNNELSE" }
  | { type: "CLEAR_AKTIVITETER" }
  | { type: "CLEAR_ENDRINGER" };

function validationReducer(state: IValideringsFeil, action: ValidationAction): IValideringsFeil {
  switch (action.type) {
    case "SET_ALL":
      return action.payload;
    case "CLEAR_MELDEDATO":
      return { ...state, meldedato: false };
    case "CLEAR_ARBEIDSSOKER":
      return { ...state, arbeidssoker: false };
    case "CLEAR_BEGRUNNELSE":
      return { ...state, begrunnelse: false };
    case "CLEAR_AKTIVITETER":
      return { ...state, aktiviteter: null };
    case "CLEAR_ENDRINGER":
      return { ...state, endringer: false };
    default:
      return state;
  }
}

interface UseMeldekortSkjemaOptions {
  periode: { periode: IPeriode };
  dager: IKorrigertDag[];
  setKorrigerteDager: SetKorrigerteDager;
  onSubmit: (data: IMeldekortSkjemaSubmitData) => void;
  onCancel: () => void;
  initialMeldedato?: Date;
  initialBegrunnelse?: string;
  /** Om dette er en korrigering av eksisterende meldekort */
  isKorrigering?: boolean;
  /** Type meldekort fra backend (brukes for å sjekke om arbeidssøker-spørsmål skal vises) */
  meldekortType?: TMeldekortType;
  /** Hvem som opprettet meldekortet (Arena eller Dagpenger). Ignoreres når ny logikk er aktivert. */
  opprettetAv?: TOpprettetAv;
  /** Om ny logikk for arbeidssøker-spørsmål er aktivert (Unleash-toggle) */
  skalJusteringVisningAvSpm5?: boolean;
  /** Årsak fra backend til at bruker ikke har svart på arbeidssøker-spørsmålet */
  arsakBrukerHarIkkeSvart?: ArbeidssokerstatusAarsak | null;
  /** Originale data for sammenligning ved korrigering */
  originalData?: {
    meldedato: string | null;
    dager: IRapporteringsperiodeDag[];
  };
}

export function useMeldekortSkjema({
  periode,
  dager,
  setKorrigerteDager,
  onSubmit,
  onCancel,
  initialMeldedato,
  initialBegrunnelse = "",
  isKorrigering = false,
  meldekortType,
  opprettetAv,
  skalJusteringVisningAvSpm5 = false,
  arsakBrukerHarIkkeSvart,
  originalData,
}: UseMeldekortSkjemaOptions) {
  const arbeidssokerstatusAarsak = Object.values(ARBEIDSSOKERSTATUS_AARSAK) as string[];
  const meldekortHarAarsak = !!(
    skalJusteringVisningAvSpm5 &&
    arsakBrukerHarIkkeSvart &&
    arbeidssokerstatusAarsak.includes(arsakBrukerHarIkkeSvart)
  );

  // Bestem om arbeidssøker-feltet skal vises. Med toggle på ignoreres opprettetAv,
  // men etterregistrerte meldekort og årsaken ETTERREGISTRERT_MELDEKORT skjuler feltet.
  const visArbeidsokerSpm =
    skalViseArbeidssokerSporsmal(meldekortType, true, opprettetAv, skalJusteringVisningAvSpm5) &&
    !(
      meldekortHarAarsak &&
      arsakBrukerHarIkkeSvart === ARBEIDSSOKERSTATUS_AARSAK.ETTERREGISTRERT_MELDEKORT
    );

  // Feltet vises deaktivert når backend har en årsak (og feltet ikke er skjult)
  const erArbeidssokerFieldDeaktivert = meldekortHarAarsak && visArbeidsokerSpm;

  // Bygg valideringskontekst
  const valideringsKontekst: IValideringsKontekst = {
    isKorrigering,
    showArbeidssokerField: visArbeidsokerSpm,
    erArbeidssokerFieldDeaktivert,
    originalData,
  };

  // Refs
  const formRef = useRef<HTMLFormElement>(null);
  const meldedatoRef = useRef<HTMLInputElement>(null);
  const arbeidssokerRef = useRef<HTMLInputElement>(null);
  const begrunnelseRef = useRef<HTMLTextAreaElement>(null);
  const aktiviteterRef = useRef<HTMLDivElement>(null);

  // State
  // Uten toggle: etterregistrerte meldekort får automatisk registrertArbeidssoker = true som før.
  // Med toggle brukes sporsmalOmRegistrertArbeidssoker i stedet, og svaret skal være null.
  const initialRegistrertArbeidssoker =
    !skalJusteringVisningAvSpm5 && meldekortType === MELDEKORT_TYPE.ETTERREGISTRERT ? true : null;
  const [registrertArbeidssoker, setRegistrertArbeidssoker] = useState<boolean | null>(
    initialRegistrertArbeidssoker,
  );
  const [begrunnelse, setBegrunnelse] = useState<string>(initialBegrunnelse);
  const [valgtDato, setValgtDato] = useState<Date | undefined>(initialMeldedato);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState<string | null>(null);
  const [visValideringsfeil, dispatchValidation] = useReducer(validationReducer, {
    meldedato: false,
    arbeidssoker: false,
    begrunnelse: false,
    aktiviteter: null,
    endringer: false,
  });

  // Navigation warning
  const [initialValues] = useState(() => ({
    dager: JSON.stringify(dager),
    registrertArbeidssoker: initialRegistrertArbeidssoker,
    begrunnelse: initialBegrunnelse,
    meldedato: initialMeldedato?.getTime(),
  }));
  const hasChanges =
    JSON.stringify(dager) !== initialValues.dager ||
    registrertArbeidssoker !== initialValues.registrertArbeidssoker ||
    begrunnelse !== initialValues.begrunnelse ||
    valgtDato?.getTime() !== initialValues.meldedato;
  const { disableWarning } = useNavigationWarning({ hasChanges });

  // Date picker
  const { inputProps, datepickerProps } = useDatepicker({
    onDateChange: setValgtDato,
    defaultSelected: valgtDato,
    fromDate: subDays(new Date(periode.periode.tilOgMed), 1),
    defaultMonth: new Date(periode.periode.tilOgMed),
    inputFormat: "dd.MM.yyyy",
  });

  const handleMeldedatoBlur = () => {
    if (valgtDato && visValideringsfeil.meldedato) {
      dispatchValidation({ type: "CLEAR_MELDEDATO" });
    }
  };

  // Handlers
  const handleSetKorrigerteDager: SetKorrigerteDager = (nyeDager) => {
    setKorrigerteDager(nyeDager);
    if (typeof nyeDager !== "function") {
      const harGyldigeAktiviteter = harMinstEnGyldigAktivitet(nyeDager);
      if (harGyldigeAktiviteter && visValideringsfeil.aktiviteter != null) {
        dispatchValidation({ type: "CLEAR_AKTIVITETER" });
      }
      if (visValideringsfeil.endringer) {
        dispatchValidation({ type: "CLEAR_ENDRINGER" });
      }
    }
  };

  const openModal = (type: string) => {
    setModalType(type);
    setModalOpen(true);
  };

  const handleBekreft = () => {
    if (modalType === MODAL_ACTION_TYPE.AVBRYT) {
      disableWarning();
      onCancel();
    } else if (modalType === MODAL_ACTION_TYPE.FULLFOR) {
      disableWarning();
      onSubmit({
        meldedato: valgtDato,
        registrertArbeidssoker:
          skalJusteringVisningAvSpm5 &&
          (meldekortHarAarsak || meldekortType === MELDEKORT_TYPE.ETTERREGISTRERT)
            ? null
            : visArbeidsokerSpm && registrertArbeidssoker !== null
              ? registrertArbeidssoker
              : undefined,
        begrunnelse,
        dager,
      });
    }
    setModalOpen(false);
  };

  const handleAvbryt = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    openModal(MODAL_ACTION_TYPE.AVBRYT);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Bruk ny valideringslogikk
    const skjemaData = {
      meldedato: valgtDato ?? null,
      registrertArbeidssoker,
      begrunnelse,
      dager,
    };

    const feil = validerMeldekortSkjema(skjemaData, valideringsKontekst);

    dispatchValidation({ type: "SET_ALL", payload: feil });

    // Sjekk om det er noen feil
    const harFeil = Object.values(feil).some((harFeil) => harFeil);
    if (harFeil) {
      fokuserPaForsteFeil(feil, {
        meldedatoRef,
        arbeidssokerRef,
        begrunnelseRef,
        aktiviteterRef,
      });
      return;
    }

    openModal(MODAL_ACTION_TYPE.FULLFOR);
  };

  const handleBegrunnelseChange = (value: string) => {
    setBegrunnelse(value);
  };

  const handleBegrunnelseBlur = () => {
    if (begrunnelse.trim() !== "" && visValideringsfeil.begrunnelse) {
      dispatchValidation({ type: "CLEAR_BEGRUNNELSE" });
    }
  };

  const handleArbeidssokerChange = (value: boolean) => {
    setRegistrertArbeidssoker(value);
    // Fjern feil umiddelbart når bruker velger et svar
    if (visValideringsfeil.arbeidssoker) {
      dispatchValidation({ type: "CLEAR_ARBEIDSSOKER" });
    }
  };

  // Generer feilmeldinger basert på kontekst og aktiviteterType
  const baseFeilmeldinger = lagValideringsFeilmeldinger(valideringsKontekst);

  const feilmeldinger: IFeilmeldinger = {
    meldedato: baseFeilmeldinger.meldedato,
    arbeidssoker: baseFeilmeldinger.arbeidssoker,
    begrunnelse: baseFeilmeldinger.begrunnelse,
    ingenEndringer: baseFeilmeldinger.ingenEndringer,
    duplikateAktivitetstyper: baseFeilmeldinger.duplikateAktivitetstyper,
    ugyldigAktivitetskombinasjon: baseFeilmeldinger.ugyldigAktivitetskombinasjon,
    ugyldigeTimer: baseFeilmeldinger.ugyldigeTimer,
  };

  return {
    // Refs
    refs: {
      formRef,
      meldedatoRef,
      arbeidssokerRef,
      begrunnelseRef,
      aktiviteterRef,
    },

    // State
    state: {
      registrertArbeidssoker,
      begrunnelse,
      valgtDato,
      modalOpen,
      modalType,
      visValideringsfeil,
      hasChanges,
      showArbeidssokerField: visArbeidsokerSpm,
      erArbeidssokerFieldDeaktivert,
    },

    // Date picker props
    datepicker: {
      inputProps,
      datepickerProps,
    },

    // Handlers
    handlers: {
      handleSetKorrigerteDager,
      handleSubmit,
      handleAvbryt,
      handleBekreft,
      handleBegrunnelseChange,
      handleBegrunnelseBlur,
      handleMeldedatoBlur,
      handleArbeidssokerChange,
      openModal,
      setModalOpen,
    },

    // Feilmeldinger basert på kontekst
    feilmeldinger,
  };
}
