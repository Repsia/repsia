# quote-service

An example application that reproduces a quoting flow. It is the demo, the end-to-end fixture and the
quickstart for Repsia. It does not use the Repsia SDK yet. All of its data is synthetic.

## The flow

```mermaid
sequenceDiagram
  participant C as Client
  participant S as quote-service
  participant D as PostgreSQL
  participant P as provider-mock
  C->>S: POST /quotes
  S->>D: read rules, catalog and pricing configuration
  S->>P: POST /shipping-rates (fetch)
  S->>P: POST /insurance-quotes (axios)
  S->>D: $transaction: insert quote, items, fees and rates
  S->>S: publish quote.created
  S-->>C: 201 with the stored quote
```

| Route             | Does                                                  |
| ----------------- | ----------------------------------------------------- |
| `POST /quotes`    | Prices a basket and stores a new quote                |
| `GET /quotes/:id` | Returns a stored quote with its items, fees and rates |
| `GET /catalog`    | Lists the active catalog items                        |

`Rule`, `CatalogItem` and `PricingConfig` are reference data that the service only reads. Creating a
quote inserts rows and never updates existing ones. Money is stored as `DECIMAL` and serialised as a
string with two decimals.

A quote is priced like this:

1. Each line gets the best volume discount that its quantity reaches.
2. Fees are the handling fee plus any fee for the destination country.
3. The cheapest shipping rate and the insurance rate come from the provider.
4. Tax applies to discounted merchandise plus fees, and is rounded half up.

If the provider fails, answers slower than two seconds or answers something unexpected, the response
is `502` and nothing is stored or published.

## Run it

Requires Docker, Node 22.22 or newer and the pnpm version pinned in the root `package.json`. From the
repository root:

```sh
pnpm install --frozen-lockfile
docker compose -f examples/quote-service/compose.yaml up -d --wait
pnpm --filter quote-service db:reset
pnpm --filter quote-service e2e
pnpm --filter quote-service start
```

`e2e` builds the service first, with source maps. The service listens on `http://127.0.0.1:3000`.

```sh
curl -s http://127.0.0.1:3000/catalog
curl -s http://127.0.0.1:3000/quotes/00000000-0000-4000-8000-000000000001
curl -s http://127.0.0.1:3000/quotes -H 'content-type: application/json' -d '{
  "customer": { "name": "Ada Example", "email": "ada@example.com", "phone": "+1-202-555-0143" },
  "payment": { "cardNumber": "0000001234567897" },
  "destination": { "countryCode": "CA", "postalCode": "H2Y 1C6" },
  "items": [{ "sku": "CABLE-USB", "quantity": 10 }]
}'
```

Stop the containers with `docker compose -f examples/quote-service/compose.yaml down`. The database
lives in memory, so stopping it discards everything.

`db:reset` erases the database. It refuses any database that is not on this machine, and Prisma asks
coding agents for the user's explicit consent before running it.

## Configuration

| Variable            | Default                                   | Meaning                     |
| ------------------- | ----------------------------------------- | --------------------------- |
| `DATABASE_URL`      | the compose database on `127.0.0.1:55432` | PostgreSQL connection       |
| `PROVIDER_BASE_URL` | `http://127.0.0.1:4010`                   | Origin of the rate provider |
| `PORT`              | `3000`                                    | HTTP port on loopback       |

The credentials in `compose.yaml` and in the default connection string belong to throwaway local
containers. They are not secrets, and must never be used anywhere else.

## Generate traffic

```sh
pnpm --filter quote-service traffic --count 500 --seed 42 --out traffic-out/files
pnpm --filter quote-service traffic --count 500 --seed 42 --out traffic-out/sent --target http://127.0.0.1:3000
```

Each request becomes one JSON file with `method`, `path`, `headers` and, for `POST`, `body`. The same
seed always produces the same bytes, and a larger count keeps the earlier requests unchanged. A
relative `--out` starts from the directory where you ran the command, and must be empty or missing.
`--target` only accepts an instance on this machine.

The requests carry fake personal data on purpose, so that later phases can prove it is scrubbed:

| Data          | Shape                                                                      |
| ------------- | -------------------------------------------------------------------------- |
| Names         | Combinations of common given and family names                              |
| Emails        | Addresses on the reserved domain `example.com`                             |
| Phones        | Numbers in the fictional `555-0100` to `555-0199` range                    |
| Card numbers  | Pass the Luhn check but start with `000000`, which no card issuer can hold |
| Authorization | `Bearer synthetic-…`, which the service ignores                            |

## Test it

| Command                                  | Needs             | Covers                                          |
| ---------------------------------------- | ----------------- | ----------------------------------------------- |
| `pnpm --filter quote-service test`       | Docker            | Unit tests and Testcontainers integration tests |
| `pnpm --filter quote-service e2e`        | compose, db:reset | The persisted quote and the built service       |
| `pnpm --filter provider-mock test`       | nothing           | The rate provider                               |
| `pnpm --filter "./examples/*" typecheck` | nothing           | Types of both examples                          |

The examples stay outside the root build, lint and test runs; the `Examples` workflow checks them.

## Extending it

Application modules are listed in one place, `src/app.module.ts`. The database client is built in
`src/database/create-prisma-client.ts`, and events go through the `EventPublisher` interface in
`src/events/`.
