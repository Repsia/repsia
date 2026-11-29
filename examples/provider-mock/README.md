# provider-mock

A tiny fake rate provider with no runtime dependencies. It stores nothing and logs no request.

| Route                    | Answers                                     |
| ------------------------ | ------------------------------------------- |
| `GET /health`            | `200` when it is ready                      |
| `POST /shipping-rates`   | A ground and an express rate for a shipment |
| `POST /insurance-quotes` | A premium for a declared value              |

Amounts are derived from the request and the seed, so the same pair always gets the same answer,
whatever the order of the request properties.

```sh
pnpm --filter provider-mock start
```

| Variable             | Default     |
| -------------------- | ----------- |
| `HOST`               | `127.0.0.1` |
| `PORT`               | `4010`      |
| `PROVIDER_MOCK_SEED` | `1`         |
