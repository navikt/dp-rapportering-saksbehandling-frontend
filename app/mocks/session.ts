import { Collection } from "@msw/data";
import z from "zod";

import {
  rapporteringsperiodeSchema,
  sporsmalOmRegistrertArbeidssokerSchema,
} from "~/utils/meldekort.schema";
import { ScenarioType } from "~/utils/scenario.types";
import type { IPerson, ISaksbehandler } from "~/utils/types";

import { hentArbeidssokerperioder } from "./data/mock-arbeidssokerperioder";
import { hentBehandlingsresultat } from "./data/mock-behandlinger";
import { mockPersons } from "./data/mock-persons";
import { hentRapporteringsperioderForScenario } from "./data/mock-rapporteringsperioder";
import { mockSaksbehandler } from "./data/mock-saksbehandler";

export type Database = ReturnType<SessionRecord["createDatabase"]>;

type SessionMap = Map<string, Promise<Database>>;

class SessionRecord {
  private sessions: SessionMap;

  constructor() {
    this.sessions = new Map();
  }

  public async getDatabase(sessionId: string): Promise<Database> {
    let pendingDatabase = this.sessions.get(sessionId);

    if (!pendingDatabase) {
      pendingDatabase = this.seedDatabase();
      // Registrer promisen før seeding er ferdig, så samtidige loadere (root, person, perioder)
      // venter på samme seeding i stedet for å lese en halvferdig database.
      this.sessions.set(sessionId, pendingDatabase);
    }

    return pendingDatabase;
  }

  private async seedDatabase(): Promise<Database> {
    const db = this.createDatabase();

    const createdSaksbehandler = (await db.saksbehandlere.create(
      mockSaksbehandler,
    )) as ISaksbehandler;

    // Lag personer med perioder
    for (const personData of mockPersons) {
      const { scenario, ...person } = personData;
      const createdPerson = (await db.personer.create(person)) as IPerson;

      // Generer perioder basert på personens scenario (default FULL_DEMO)
      const periods = hentRapporteringsperioderForScenario(
        scenario ?? ScenarioType.FULL_DEMO,
        createdPerson,
        createdSaksbehandler,
      );

      await Promise.all(
        periods.map((rapporteringsperiode) => {
          return db.rapporteringsperioder.create(rapporteringsperiode);
        }),
      );

      const arbeidssokerperioder = hentArbeidssokerperioder(periods, createdPerson, true);

      await Promise.all(
        arbeidssokerperioder.map((arbeidssokerperiode) =>
          db.arbeidssokerperioder.create(arbeidssokerperiode),
        ),
      );

      const behandlingsresultat = hentBehandlingsresultat(
        createdPerson,
        periods,
        arbeidssokerperioder,
      );

      await Promise.all(
        behandlingsresultat.map((behandling) => db.behandlingsresultat.create(behandling)),
      );
    }

    return db;
  }

  private createDatabase() {
    return {
      rapporteringsperioder: new Collection({
        schema: z.object({
          id: z.uuid(),
          ident: z.string(),
          status: z.string(),
          type: z.string(),
          periode: z.object({
            fraOgMed: z.string(),
            tilOgMed: z.string(),
          }),
          dager: z.array(
            z.object({
              dagIndex: z.number(),
              dato: z.string(),
              aktiviteter: z.array(
                z.object({
                  id: z.string().optional(),
                  type: z.string(),
                  timer: z.string().nullable().optional(),
                }),
              ),
            }),
          ),
          kanSendes: z.boolean(),
          kanEndres: z.boolean(),
          kanSendesFra: z.string(),
          sisteFristForTrekk: z.string().nullable(),
          opprettetAv: z.string().nullable(),
          innsendtTil: rapporteringsperiodeSchema.shape.innsendtTil,
          opprettetAvNavIdent: z.string().nullable().optional(),
          originalMeldekortId: z.uuid().nullable(),
          kilde: z
            .object({
              rolle: z.string().nullable(),
              ident: z.string().nullable(),
            })
            .nullable(),
          innsendtTidspunkt: z.string().nullable(),
          meldedato: z.string().nullable(),
          registrertArbeidssoker: z.boolean().nullable(),
          sporsmalOmRegistrertArbeidssoker: sporsmalOmRegistrertArbeidssokerSchema.nullish(),
          begrunnelse: z.string().optional(),
        }),
      }),
      personer: new Collection({
        schema: z.object({
          ident: z.string(),
          id: z.string(),
          etternavn: z.string(),
          fornavn: z.string(),
          mellomnavn: z.string().optional(),
          statsborgerskap: z.string().optional(),
          ansvarligSystem: z.enum(["ARENA", "DP"]),
          fodselsdato: z.string().optional(),
          kjonn: z.enum(["MANN", "KVINNE", "UKJENT"]).optional(),
        }),
      }),
      saksbehandlere: new Collection({
        schema: z.object({
          onPremisesSamAccountName: z.string(),
          displayName: z.string(),
          givenName: z.string(),
          mail: z.email(),
          groups: z.array(z.string()),
        }),
      }),
      arbeidssokerperioder: new Collection({
        schema: z.object({
          periodeId: z.uuid(),
          ident: z.string(),
          startDato: z.string(),
          sluttDato: z.string().nullable(),
          status: z.enum(["Startet", "Avsluttet"]),
        }),
      }),
      behandlingsresultat: new Collection({
        schema: z.any(),
      }),
    };
  }
}

export const sessionRecord = new SessionRecord();

export function getSessionId(request: Request) {
  const cookieString = request.headers.get("Cookie") || "";
  const cookies = cookieString.split(";").map((cookie) => cookie.trim());

  const sessionCookie = cookies.find((cookie) => cookie.startsWith("sessionId="));

  if (sessionCookie) {
    return sessionCookie.split("=")[1];
  }
  return null;
}

export function hasSession(request: Request) {
  return request.headers.get("Cookie")?.includes("sessionId");
}
