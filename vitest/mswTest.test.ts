import { expect, test } from "vitest";

import { mockPersons } from "~/mocks/data/mock-persons";
import {
  ARBEIDSSOKERSTATUS_AARSAK,
  MELDEKORT_TYPE,
  RAPPORTERINGSPERIODE_STATUS,
} from "~/utils/constants";
import { getEnv } from "~/utils/env.utils";
import { rapporteringsperiodeSchema } from "~/utils/meldekort.schema";
import { ScenarioType } from "~/utils/scenario.types";

test("fetches user data", async () => {
  const response = await fetch(
    `${getEnv("DP_MELDEKORT_URL")}/sb/person/${mockPersons[0].id}/meldekort`,
  );
  expect(response.status).toBe(200);
});

test("demo-person har alle arbeidssokerstatus-arsaker og en korrigering med innsendt original", async () => {
  const person = mockPersons.find(
    ({ scenario }) => scenario === ScenarioType.ARBEIDSSOKERSTATUS_AARSAKER,
  );
  if (!person) {
    throw new Error("Demo-person for arbeidssokerstatus-arsaker mangler");
  }

  const response = await fetch(`${getEnv("DP_MELDEKORT_URL")}/sb/person/${person.id}/meldekort`, {
    headers: { Cookie: "sessionId=arbeidssokerstatus-aarsaker-test" },
  });
  expect(response.status).toBe(200);

  const meldekort = rapporteringsperiodeSchema.array().parse(await response.json());
  const tilUtfylling = meldekort.filter(
    ({ status }) => status === RAPPORTERINGSPERIODE_STATUS.TilUtfylling,
  );
  const forventedeAarsaker = [...Object.values(ARBEIDSSOKERSTATUS_AARSAK), null];

  expect(tilUtfylling).toHaveLength(forventedeAarsaker.length);
  expect(
    tilUtfylling.map(
      ({ sporsmalOmRegistrertArbeidssoker }) =>
        sporsmalOmRegistrertArbeidssoker?.arsakBrukerHarIkkeSvart,
    ),
  ).toEqual(expect.arrayContaining(forventedeAarsaker));
  expect(tilUtfylling.every(({ kanSendes }) => kanSendes)).toBe(true);
  expect(meldekort.every(({ ident }) => ident === person.ident)).toBe(true);

  const korrigert = tilUtfylling.find(
    ({ sporsmalOmRegistrertArbeidssoker }) =>
      sporsmalOmRegistrertArbeidssoker?.arsakBrukerHarIkkeSvart ===
      ARBEIDSSOKERSTATUS_AARSAK.KORRIGERT_MELDEKORT,
  );
  expect(korrigert).toMatchObject({
    type: MELDEKORT_TYPE.KORRIGERT,
    originalMeldekortId: expect.any(String),
  });
  const original = meldekort.find(({ id }) => id === korrigert?.originalMeldekortId);
  expect(original).toMatchObject({
    status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
    originalMeldekortId: null,
    periode: korrigert?.periode,
    kanSendes: false,
    kanEndres: false,
    innsendtTidspunkt: expect.any(String),
  });
});
