# ADR-0008: Users declare outcomes with resolvers

- Status: accepted
- Date: 2026-11-28
- Phase: F1

## Context

The diff compares persisted entities. Which rows express the effect of a request is application
knowledge: tables, joins, and which columns matter.

## Decision

The user writes an `OutcomeResolver` per method and route template and registers it in
`repsia.config.json` by module path and export name. It receives the request, the response and a
database handle, and returns entities with a type, a key and JSON data. In capture it runs after the
response is sent. In replay it runs inside the request's transaction, before the rollback, which is
why the handle is passed in rather than imported. The handle's type is a type parameter, so the
contract depends on no database library.

## Consequences

- Comparison is meaningful and the user controls which data is captured.
- Routes without a resolver produce no entities; reports must not present them as verified.
- Resolvers are user code on the production path: F3 bounds their time and swallows their errors.
- A resolver that writes would change data in capture. F3 and F6 document that it must only read.
- Resolvers follow the [value representation rules](../spec/canonical-json.md).

## Alternatives considered

- **Intercepting database writes:** automatic, but tied to one library and blind to triggers, and it
  compares statements instead of results. It can be added later as a resolver implementation.
- **Comparing responses only:** misses the persisted effect, which is the point of the product.
- **Declarative queries in configuration:** a query language to design, escape and secure.
