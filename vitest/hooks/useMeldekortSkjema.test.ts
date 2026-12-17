import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type IMeldekortSkjemaSubmitData, useMeldekortSkjema } from "~/hooks/useMeldekortSkjema";
import { useNavigationWarning } from "~/hooks/useNavigationWarning";
import { ARBEIDSSOKERSTATUS_AARSAK, MODAL_ACTION_TYPE, OPPRETTET_AV } from "~/utils/constants";
import type { IKorrigertDag, SetKorrigerteDager } from "~/utils/korrigering.utils";
import type { IRapporteringsperiodeDag } from "~/utils/types";

// Mock navigation warning hook
vi.mock("~/hooks/useNavigationWarning", () => ({
  useNavigationWarning: vi.fn(() => ({ disableWarning: vi.fn() })),
}));

// Mock date-fns
vi.mock("date-fns", async (importOriginal) => {
  const actual = await importOriginal<typeof import("date-fns")>();
  return {
    ...actual,
    format: vi.fn((date: Date, formatString: string) => {
      if (formatString === "yyyy-MM-dd") {
        return date.toISOString().split("T")[0];
      }
      return date.toISOString();
    }),
    subDays: (date: Date, days: number) => new Date(date.getTime() - days * 24 * 60 * 60 * 1000),
  };
});

// Mock NAV DS datepicker
vi.mock("@navikt/ds-react", () => ({
  useDatepicker: (config: unknown) => {
    const typedConfig = config as {
      defaultSelected?: Date;
      onDateChange: (date: Date | undefined) => void;
    };
    return {
      inputProps: {
        value: typedConfig.defaultSelected?.toISOString().split("T")[0] || "",
        onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
          typedConfig.onDateChange(event.target.value ? new Date(event.target.value) : undefined),
      },
      datepickerProps: { selected: typedConfig.defaultSelected },
    };
  },
}));

describe("useMeldekortSkjema", () => {
  const mockPeriode = {
    periode: {
      fraOgMed: "2024-01-01",
      tilOgMed: "2024-01-14",
    },
  };

  const mockDager: IRapporteringsperiodeDag[] = [
    {
      dagIndex: 0,
      dato: "2024-01-01",
      aktiviteter: [{ id: "1", type: "Arbeid", timer: "PT8H" }],
    },
  ];
  const mockKorrigerteDager: IKorrigertDag[] = [
    {
      dagIndex: 0,
      dato: "2024-01-01",
      aktiviteter: [{ id: "1", type: "Arbeid", timer: "8" }],
    },
  ];

  let mockOnSubmit: ReturnType<typeof vi.fn>;
  let mockOnCancel: ReturnType<typeof vi.fn>;
  let mockSetKorrigerteDager: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockOnSubmit = vi.fn();
    mockOnCancel = vi.fn();
    mockSetKorrigerteDager = vi.fn();
    vi.clearAllMocks();
  });

  const getDefaultProps = () => ({
    periode: mockPeriode,
    dager: mockKorrigerteDager,
    setKorrigerteDager: mockSetKorrigerteDager as SetKorrigerteDager,
    onSubmit: mockOnSubmit as (data: IMeldekortSkjemaSubmitData) => void,
    onCancel: mockOnCancel as () => void,
  });

  describe("initial state", () => {
    it("should initialize with default values", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      expect(result.current.state.registrertArbeidssoker).toBe(null);
      expect(result.current.state.begrunnelse).toBe("");
      expect(result.current.state.valgtDato).toBe(undefined);
      expect(result.current.state.modalOpen).toBe(false);
      expect(result.current.state.modalType).toBe(null);
      expect(result.current.state.hasChanges).toBe(false);
    });

    it("should initialize with provided initial values", () => {
      const initialDate = new Date("2024-01-15");
      const initialBegrunnelse = "Test begrunnelse";

      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          initialMeldedato: initialDate,
          initialBegrunnelse,
        }),
      );

      expect(result.current.state.valgtDato).toBe(initialDate);
      expect(result.current.state.begrunnelse).toBe(initialBegrunnelse);
    });
  });

  describe("unsaved changes", () => {
    it("should detect activity changes and reset when they are reverted", () => {
      const { result, rerender } = renderHook(
        ({ dager }) => useMeldekortSkjema({ ...getDefaultProps(), dager }),
        { initialProps: { dager: mockKorrigerteDager } },
      );

      expect(result.current.state.hasChanges).toBe(false);

      rerender({
        dager: mockKorrigerteDager.map((dag) => ({
          ...dag,
          aktiviteter: dag.aktiviteter.map((aktivitet) => ({ ...aktivitet, timer: "4" })),
        })),
      });

      expect(result.current.state.hasChanges).toBe(true);
      expect(useNavigationWarning).toHaveBeenLastCalledWith({ hasChanges: true });

      rerender({ dager: mockKorrigerteDager });

      expect(result.current.state.hasChanges).toBe(false);
      expect(useNavigationWarning).toHaveBeenLastCalledWith({ hasChanges: false });
    });

    it("should not treat prefilled correction values as changes", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          isKorrigering: true,
          initialMeldedato: new Date("2024-01-15"),
          initialBegrunnelse: "Opprinnelig begrunnelse",
        }),
      );

      expect(result.current.state.hasChanges).toBe(false);

      act(() => result.current.handlers.handleBegrunnelseChange("Endret begrunnelse"));

      expect(result.current.state.hasChanges).toBe(true);

      act(() => result.current.handlers.handleBegrunnelseChange("Opprinnelig begrunnelse"));

      expect(result.current.state.hasChanges).toBe(false);
    });

    it("should not treat the default arbeidssoker value for etterregistrering as a change", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({ ...getDefaultProps(), meldekortType: "Etterregistrert" }),
      );

      expect(result.current.state.registrertArbeidssoker).toBe(true);
      expect(result.current.state.hasChanges).toBe(false);
    });

    it("should default to null for etterregistrering when toggle is on", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          meldekortType: "Etterregistrert",
          skalJusteringVisningAvSpm5: true,
        }),
      );

      expect(result.current.state.registrertArbeidssoker).toBe(null);
      expect(result.current.state.showArbeidssokerField).toBe(false);
      expect(result.current.state.hasChanges).toBe(false);
    });
  });

  describe("arbeidssokerfelt med toggle", () => {
    it("skjuler feltet nar arsak er ETTERREGISTRERT_MELDEKORT og toggle er pa", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          meldekortType: "Ordinaert",
          skalJusteringVisningAvSpm5: true,
          arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ETTERREGISTRERT_MELDEKORT,
        }),
      );

      expect(result.current.state.showArbeidssokerField).toBe(false);
      expect(result.current.state.erArbeidssokerFieldDeaktivert).toBe(false);
    });

    it("viser feltet deaktivert ved annen arsak og krever ikke svar i validering", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          meldekortType: "Ordinaert",
          skalJusteringVisningAvSpm5: true,
          arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ARBEIDSSOKERPERIODEN_ER_I_FORTID,
        }),
      );

      expect(result.current.state.showArbeidssokerField).toBe(true);
      expect(result.current.state.erArbeidssokerFieldDeaktivert).toBe(true);

      act(() => {
        result.current.handlers.handleBegrunnelseChange("Test begrunnelse");
        result.current.handlers.handleSubmit({
          preventDefault: vi.fn(),
        } as unknown as React.FormEvent);
      });

      expect(result.current.state.visValideringsfeil.arbeidssoker).toBe(false);
    });

    it("folger samme logikk for Arena nar toggle er pa, men skjuler for Arena uten toggle", () => {
      const propsUtenToggle = {
        ...getDefaultProps(),
        meldekortType: "Ordinaert" as const,
        opprettetAv: OPPRETTET_AV.Arena,
        arsakBrukerHarIkkeSvart:
          ARBEIDSSOKERSTATUS_AARSAK.UKJENT_AARSAK_MELDEKORTET_ER_MIGRERT_FRA_ARENA,
      };
      const utenToggle = renderHook(() => useMeldekortSkjema(propsUtenToggle));
      const medToggle = renderHook(() =>
        useMeldekortSkjema({ ...propsUtenToggle, skalJusteringVisningAvSpm5: true }),
      );

      expect(utenToggle.result.current.state.showArbeidssokerField).toBe(false);
      expect(medToggle.result.current.state.showArbeidssokerField).toBe(true);
      expect(medToggle.result.current.state.erArbeidssokerFieldDeaktivert).toBe(true);
    });

    it("viser feltet aktivert for Arena uten arsak nar toggle er pa", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          meldekortType: "Ordinaert",
          opprettetAv: OPPRETTET_AV.Arena,
          skalJusteringVisningAvSpm5: true,
          arsakBrukerHarIkkeSvart: null,
        }),
      );

      expect(result.current.state.showArbeidssokerField).toBe(true);
      expect(result.current.state.erArbeidssokerFieldDeaktivert).toBe(false);
    });
  });

  describe("validation", () => {
    it("should validate required fields on submit", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      act(() => {
        const mockEvent = { preventDefault: vi.fn() } as unknown as React.FormEvent;
        result.current.handlers.handleSubmit(mockEvent);
      });

      expect(result.current.state.visValideringsfeil.meldedato).toBe(true);
      expect(result.current.state.visValideringsfeil.begrunnelse).toBe(true);
    });

    it("should validate arbeidssoker field when meldekortType is true", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          meldekortType: "Ordinaert", // Fyll-ut krever arbeidssoker
        }),
      );

      act(() => {
        result.current.handlers.handleBegrunnelseChange("Test begrunnelse");
        const mockEvent = { preventDefault: vi.fn() } as unknown as React.FormEvent;
        result.current.handlers.handleSubmit(mockEvent);
      });

      expect(result.current.state.visValideringsfeil.arbeidssoker).toBe(true);
    });

    it("should allow submit when arbeidssoker question is disabled", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          meldekortType: "Ordinaert",
          skalJusteringVisningAvSpm5: true,
          arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ARBEIDSSOKERPERIODEN_ER_I_FORTID,
          initialMeldedato: new Date("2024-01-15"),
          initialBegrunnelse: "Test begrunnelse",
        }),
      );

      act(() => {
        const mockEvent = { preventDefault: vi.fn() } as unknown as React.FormEvent;
        result.current.handlers.handleSubmit(mockEvent);
      });

      expect(result.current.state.registrertArbeidssoker).toBe(null);
      expect(result.current.state.visValideringsfeil.arbeidssoker).toBe(false);
      expect(result.current.state.modalOpen).toBe(true);
    });

    it("should NOT validate arbeidssoker field when meldekortType is false", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          isKorrigering: true, // Korrigering krever ikke arbeidssoker
        }),
      );

      act(() => {
        const mockEvent = { preventDefault: vi.fn() } as unknown as React.FormEvent;
        result.current.handlers.handleSubmit(mockEvent);
      });

      expect(result.current.state.visValideringsfeil.arbeidssoker).toBe(false);
    });

    it("should remove validation errors when fields are corrected", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      // First trigger validation errors
      act(() => {
        const mockEvent = { preventDefault: vi.fn() } as unknown as React.FormEvent;
        result.current.handlers.handleSubmit(mockEvent);
      });

      expect(result.current.state.visValideringsfeil.begrunnelse).toBe(true);

      // Then fix the begrunnelse
      act(() => {
        result.current.handlers.handleBegrunnelseChange("Test begrunnelse");
      });

      act(() => {
        result.current.handlers.handleBegrunnelseBlur();
      });

      expect(result.current.state.visValideringsfeil.begrunnelse).toBe(false);
    });
  });

  describe("handlers", () => {
    it("should handle begrunnelse change", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      act(() => {
        result.current.handlers.handleBegrunnelseChange("Ny begrunnelse");
      });

      expect(result.current.state.begrunnelse).toBe("Ny begrunnelse");
    });

    it("should handle arbeidssøker change", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      act(() => {
        result.current.handlers.handleArbeidssokerChange(true);
      });

      expect(result.current.state.registrertArbeidssoker).toBe(true);
    });

    it("should handle modal opening", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      act(() => {
        result.current.handlers.openModal(MODAL_ACTION_TYPE.FULLFOR);
      });

      expect(result.current.state.modalOpen).toBe(true);
      expect(result.current.state.modalType).toBe(MODAL_ACTION_TYPE.FULLFOR);
    });

    it("should handle cancel action", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      act(() => {
        const mockEvent = {
          preventDefault: vi.fn(),
          stopPropagation: vi.fn(),
        } as unknown as React.MouseEvent;
        result.current.handlers.handleAvbryt(mockEvent);
      });

      expect(result.current.state.modalOpen).toBe(true);
      expect(result.current.state.modalType).toBe(MODAL_ACTION_TYPE.AVBRYT);
    });
  });

  describe("modal workflow", () => {
    /**
     * Modal workflow tester verifiserer flyt for bekreftelsesdialoger:
     * 1. Bruker klikker "Send inn" eller "Avbryt"
     * 2. Bekreftelsesmodal vises (FULLFOR eller AVBRYT type)
     * 3. Bruker bekrefter eller lukker modal
     * 4. Riktig callback kalles (onSubmit eller onCancel)
     * 5. Modal lukkes etter bekreftelse
     *
     * Dette to-trinns mønsteret forhindrer utilsiktet innsending/avbrytelse.
     */
    it("should call onCancel when confirming cancel action", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      // Steg 1: Åpne avbryt-modal
      act(() => {
        result.current.handlers.openModal(MODAL_ACTION_TYPE.AVBRYT);
      });

      // Steg 2: Bruker bekrefter avbrytelse i modal
      act(() => {
        result.current.handlers.handleBekreft();
      });

      // Steg 3: Verifiser at onCancel ble kalt og modal lukket
      expect(mockOnCancel).toHaveBeenCalled();
      expect(result.current.state.modalOpen).toBe(false);
    });

    it("should call onSubmit when confirming submit action", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      // Set some data
      act(() => {
        result.current.handlers.handleBegrunnelseChange("Test begrunnelse");
      });

      // Set modal to submit type
      act(() => {
        result.current.handlers.openModal(MODAL_ACTION_TYPE.FULLFOR);
      });

      // Confirm the submit
      act(() => {
        result.current.handlers.handleBekreft();
      });

      expect(mockOnSubmit).toHaveBeenCalledWith({
        meldedato: undefined,
        registrertArbeidssoker: undefined,
        begrunnelse: "Test begrunnelse",
        dager: mockKorrigerteDager,
      });
      expect(result.current.state.modalOpen).toBe(false);
    });

    describe("registrertArbeidssoker logikk", () => {
      it("should send null registrertArbeidssoker for etterregistrerte meldekort when toggle is on", () => {
        const { result } = renderHook(() =>
          useMeldekortSkjema({
            ...getDefaultProps(),
            meldekortType: "Etterregistrert",
            skalJusteringVisningAvSpm5: true,
          }),
        );

        act(() => result.current.handlers.handleArbeidssokerChange(true));
        act(() => result.current.handlers.openModal(MODAL_ACTION_TYPE.FULLFOR));
        act(() => result.current.handlers.handleBekreft());

        expect(mockOnSubmit).toHaveBeenCalledWith(
          expect.objectContaining({ registrertArbeidssoker: null }),
        );
      });

      /**
       * registrertArbeidssoker har forskjellig logikk for fyll-ut vs korrigering:
       *
       * FYLL-UT (meldekortType = "Ordinaert"):
       * - Feltet er SYNLIG og PÅKREVD
       * - Bruker MÅ svare på om de er registrert som arbeidssøker
       * - Verdien sendes med i submit-data
       *
       * KORRIGERING (meldekortType = undefined eller annet):
       * - Feltet er SKJULT (fordi det allerede er registrert i original meldekort)
       * - Verdien sendes IKKE med i submit-data (undefined)
       * - Fokus er kun på å korrigere aktiviteter/meldedato
       *
       * Denne logikken må testes grundig fordi den påvirker validering og submission.
       */
      it("should send registrertArbeidssoker when meldekortType is true", () => {
        const { result } = renderHook(() =>
          useMeldekortSkjema({
            ...getDefaultProps(),
            meldekortType: "Ordinaert", // Fyll-ut scenario: feltet skal vises og sendes
          }),
        );

        // Fyll ut påkrevde felter
        act(() => {
          result.current.handlers.handleArbeidssokerChange(true);
          result.current.handlers.handleBegrunnelseChange("Test begrunnelse");
        });

        // Åpne modal direkte uten å kalle handleSubmit først
        act(() => {
          result.current.handlers.openModal(MODAL_ACTION_TYPE.FULLFOR);
        });

        // Bekreft submission
        act(() => {
          result.current.handlers.handleBekreft();
        });

        expect(mockOnSubmit).toHaveBeenCalledWith({
          meldedato: undefined,
          registrertArbeidssoker: true, // Sendes ved fyll-ut
          begrunnelse: "Test begrunnelse",
          dager: mockKorrigerteDager,
        });
      });

      it("should NOT send registrertArbeidssoker when isKorrigering is true", () => {
        const { result } = renderHook(() =>
          useMeldekortSkjema({
            ...getDefaultProps(),
            isKorrigering: true, // Korrigering scenario
          }),
        );

        // Set kun påkrevde felter for korrigering
        act(() => {
          result.current.handlers.handleBegrunnelseChange("Test begrunnelse");
        });

        // Åpne modal direkte uten å kalle handleSubmit først
        act(() => {
          result.current.handlers.openModal(MODAL_ACTION_TYPE.FULLFOR);
        });

        // Bekreft submission
        act(() => {
          result.current.handlers.handleBekreft();
        });

        expect(mockOnSubmit).toHaveBeenCalledWith({
          meldedato: undefined,
          registrertArbeidssoker: undefined, // IKKE sendt ved korrigering
          begrunnelse: "Test begrunnelse",
          dager: mockKorrigerteDager,
        });
      });
    });
  });

  describe("hasChanges detection", () => {
    it("should detect changes when registrertArbeidssoker is set", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      expect(result.current.state.hasChanges).toBe(false);

      act(() => {
        result.current.handlers.handleArbeidssokerChange(true);
      });

      expect(result.current.state.hasChanges).toBe(true);
    });

    it("should detect changes when begrunnelse is not empty", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      expect(result.current.state.hasChanges).toBe(false);

      act(() => {
        result.current.handlers.handleBegrunnelseChange("Test");
      });

      expect(result.current.state.hasChanges).toBe(true);
    });

    it("should detect date changes and reset when they are reverted", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          initialMeldedato: new Date("2024-01-15"),
        }),
      );

      expect(result.current.state.hasChanges).toBe(false);

      act(() => {
        result.current.datepicker.inputProps.onChange?.({
          target: { value: "2024-01-16" },
        } as React.ChangeEvent<HTMLInputElement>);
      });

      expect(result.current.state.hasChanges).toBe(true);

      act(() => {
        result.current.datepicker.inputProps.onChange?.({
          target: { value: "2024-01-15" },
        } as React.ChangeEvent<HTMLInputElement>);
      });

      expect(result.current.state.hasChanges).toBe(false);
    });
  });

  describe("validation state management", () => {
    it("should clear validation errors when fields are corrected", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          meldekortType: "Ordinaert",
        }),
      );

      // Trigger validation errors by submitting without required fields
      act(() => {
        result.current.handlers.handleSubmit({
          preventDefault: vi.fn(),
        } as unknown as React.FormEvent);
      });

      expect(result.current.state.visValideringsfeil.arbeidssoker).toBe(true);

      // Fix the error by selecting an option
      act(() => {
        result.current.handlers.handleArbeidssokerChange(true);
      });

      // Error should be cleared
      expect(result.current.state.visValideringsfeil.arbeidssoker).toBe(false);
    });
  });

  describe("refs", () => {
    it("should provide all necessary refs", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      expect(result.current.refs.formRef.current).toBe(null); // Referanser er først null
      expect(result.current.refs.meldedatoRef.current).toBe(null);
      expect(result.current.refs.arbeidssokerRef.current).toBe(null);
      expect(result.current.refs.begrunnelseRef.current).toBe(null);
      expect(result.current.refs.aktiviteterRef.current).toBe(null);
    });
  });

  describe("datepicker integrasjon", () => {
    it("skal gi datepicker props", () => {
      const { result } = renderHook(() => useMeldekortSkjema(getDefaultProps()));

      expect(result.current.datepicker.inputProps).toBeDefined();
      expect(result.current.datepicker.datepickerProps).toBeDefined();
    });
  });

  describe("dynamiske feilmeldinger", () => {
    it("skal vise spesifikk feilmelding for duplikate aktivitetstyper ved korrigering", () => {
      const datoMedFeil = "2024-01-01";
      const dager: IKorrigertDag[] = [
        {
          dagIndex: 0,
          dato: datoMedFeil,
          aktiviteter: [
            { id: "1", type: "Syk" },
            { id: "2", type: "Syk" },
          ],
        },
      ];

      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          isKorrigering: true,
          dager: dager,
          originalData: {
            meldedato: "2024-01-15",
            dager: [],
          },
        }),
      );

      // Submit form to trigger validation
      act(() => {
        result.current.handlers.handleSubmit({
          preventDefault: vi.fn(),
        } as unknown as React.FormEvent);
      });

      const feilmeldinger = result.current.state.visValideringsfeil.aktiviteter;

      // Should have 1 aktivitet-feil
      expect(feilmeldinger?.size).toBe(1);

      // Should show specific error message for specific date
      expect(feilmeldinger?.has(datoMedFeil)).toBe(true);
      expect(feilmeldinger?.get(datoMedFeil)?.length).toBe(1);
      expect(feilmeldinger?.get(datoMedFeil)?.at(0)).toBe("duplikateAktivitetstyper");
    });

    it("skal vise spesifikk feilmelding for ugyldig aktivitetskombinasjon ved korrigering", () => {
      const datoMedFeil = "2024-01-01";
      const dager: IKorrigertDag[] = [
        {
          dagIndex: 0,
          dato: datoMedFeil,
          aktiviteter: [
            { id: "1", type: "Arbeid", timer: "4" },
            { id: "2", type: "Syk" },
          ],
        },
      ];

      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          isKorrigering: true,
          dager: dager,
          originalData: {
            meldedato: "2024-01-15",
            dager: [],
          },
        }),
      );

      // Submit form to trigger validation
      act(() => {
        result.current.handlers.handleSubmit({
          preventDefault: vi.fn(),
        } as unknown as React.FormEvent);
      });

      const feilmeldinger = result.current.state.visValideringsfeil.aktiviteter;

      // Should have 1 aktivitet-feil
      expect(feilmeldinger?.size).toBe(1);

      // Should show specific error message for specific date
      expect(feilmeldinger?.has(datoMedFeil)).toBe(true);
      expect(feilmeldinger?.get(datoMedFeil)?.length).toBe(1);
      expect(feilmeldinger?.get(datoMedFeil)?.at(0)).toBe("ugyldigAktivitetskombinasjon");
    });

    it("skal vise spesifikk feilmelding for ugyldige timer-verdier ved korrigering", () => {
      const datoMedFeil1 = "2024-01-01";
      const datoMedFeil2 = "2024-01-02";
      const datoMedFeil3 = "2024-01-03";
      const datoMedFeil4 = "2024-01-04";
      const datoMedFeil5 = "2024-01-05";
      const datoMedFeil6 = "2024-01-06";
      const datoMedFeil7 = "2024-01-07";

      const dager: IKorrigertDag[] = [
        {
          dagIndex: 0,
          dato: datoMedFeil1,
          aktiviteter: [{ id: "1", type: "Arbeid", timer: null }],
        },
        {
          dagIndex: 1,
          dato: datoMedFeil2,
          aktiviteter: [{ id: "1", type: "Arbeid", timer: "" }],
        },
        {
          dagIndex: 2,
          dato: datoMedFeil3,
          aktiviteter: [{ id: "1", type: "Arbeid", timer: "   " }],
        },
        {
          dagIndex: 3,
          dato: datoMedFeil4,
          aktiviteter: [{ id: "1", type: "Arbeid", timer: "-1" }],
        },
        {
          dagIndex: 4,
          dato: datoMedFeil5,
          aktiviteter: [{ id: "1", type: "Arbeid", timer: "25" }],
        },
        {
          dagIndex: 5,
          dato: datoMedFeil6,
          aktiviteter: [{ id: "1", type: "Arbeid", timer: "0.3" }],
        },
        {
          dagIndex: 6,
          dato: datoMedFeil7,
          aktiviteter: [{ id: "1", type: "Syk", timer: "5" }],
        },
      ];

      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          isKorrigering: true,
          dager: dager,
          originalData: {
            meldedato: "2024-01-15",
            dager: [],
          },
        }),
      );

      // Submit form to trigger validation
      act(() => {
        result.current.handlers.handleSubmit({
          preventDefault: vi.fn(),
        } as unknown as React.FormEvent);
      });

      const feilmeldinger = result.current.state.visValideringsfeil.aktiviteter;

      // Should have 1 aktivitet-feil
      expect(feilmeldinger?.size).toBe(7);

      // Should show specific error message for specific date
      for (let i = 1; i <= 7; i++) {
        expect(feilmeldinger?.has("2024-01-0" + i)).toBe(true);
        expect(feilmeldinger?.get("2024-01-0" + i)?.length).toBe(1);
        expect(feilmeldinger?.get("2024-01-0" + i)?.at(0)).toBe("ugyldigeTimer");
      }
    });

    it("skal vise generisk feilmelding for ingen endringer ved korrigering", () => {
      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          isKorrigering: true,
          dager: mockKorrigerteDager,
          originalData: {
            meldedato: "2024-01-15",
            dager: mockDager,
          },
        }),
      );

      // Submit form to trigger validation
      act(() => {
        result.current.handlers.handleSubmit({
          preventDefault: vi.fn(),
        } as unknown as React.FormEvent);
      });

      // Should show generic error message for no changes
      expect(result.current.state.visValideringsfeil.endringer).toBe(true);
    });

    it("skal vise spesifikk feilmelding for ugyldige timer-verdier ved fyll-ut", () => {
      const datoMedFeil = "2024-01-01";
      const dager: IKorrigertDag[] = [
        {
          dagIndex: 0,
          dato: datoMedFeil,
          aktiviteter: [{ id: "1", type: "Arbeid", timer: "0.3" }],
        },
      ];

      const { result } = renderHook(() =>
        useMeldekortSkjema({
          ...getDefaultProps(),
          isKorrigering: false,
          dager: dager,
        }),
      );

      // Submit form to trigger validation
      act(() => {
        result.current.handlers.handleSubmit({
          preventDefault: vi.fn(),
        } as unknown as React.FormEvent);
      });

      const feilmeldinger = result.current.state.visValideringsfeil.aktiviteter;

      // Should have 1 aktivitet-feil
      expect(feilmeldinger?.size).toBe(1);

      // Should show specific error message for specific date
      expect(feilmeldinger?.has(datoMedFeil)).toBe(true);
      expect(feilmeldinger?.get(datoMedFeil)?.length).toBe(1);
      expect(feilmeldinger?.get(datoMedFeil)?.at(0)).toBe("ugyldigeTimer");
    });
  });
});
