# Versioning and compatibility

## Version numbers

| Number        | Where                                 | Meaning                          |
| ------------- | ------------------------------------- | -------------------------------- |
| `specVersion` | Stored and exchanged documents        | Contract a document was made for |
| `v0`          | Schema directory and pool path prefix | Major version of the contract    |
| Package       | `@repsia/spec`, managed by Changesets | Release of the code and schemas  |

All follow [Semantic Versioning](https://semver.org). The contract is `0.1.0`, and the schemas
accept any `0.1.x`.

## Compatibility while on 0.x

Objects are closed, so an older validator rejects a document with a new property or enum value.
Therefore:

| Change                                                                         | Bump  |
| ------------------------------------------------------------------------------ | ----- |
| Add, remove or rename a property, enum value, document, variable or route      | Minor |
| Tighten or loosen a constraint, including a limit                              | Minor |
| Change canonical JSON, hashing, the match key, the file layout or an exit code | Minor |
| Change an exported interface                                                   | Minor |
| Documentation, fixtures, or a fix that leaves the accepted documents unchanged | Patch |

- A minor bump changes the `specVersion` pattern. Readers accept exactly their own `major.minor`.
- A minor release states in its changeset what producers and consumers must do. Captures expire, so
  there is no migration of stored records: a pool may keep serving only what its clients accept.
- Experiments go into `extensions`, which needs no bump. A consumer must work without them, and
  they must never carry anything that affects safety or the verdict. Name keys `vendor.name`.

## From 1.0

A major version adds a schema directory and a path prefix. Whether minor versions may add optional
properties, and how readers tolerate them, is decided before 1.0 in a new ADR.
