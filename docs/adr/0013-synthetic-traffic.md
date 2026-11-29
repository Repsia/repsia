# ADR-0013: Synthetic traffic and fake personal data

- Status: accepted
- Date: 2026-11-28
- Phase: F2

## Context

Later phases must prove that personal data and credentials are scrubbed, and that two runs see the same
input. The data must be realistic enough for scrubbers to recognise and impossible to mistake for real
people or usable cards.

## Decision

- The generator derives every value from SHA-256 of the seed and a counter. It reads no clock and no
  system randomness, so a seed fixes the bytes.
- Emails use `example.com` and phones the fictional `555-0100` to `555-0199` range.
- Card-like numbers have 16 digits, start with `000000` and carry a valid Luhn digit. Major industry
  identifier 0 is not issued to payment cards, so they cannot work, while detectors that rely on length
  and Luhn still find them.
- The request files are the example's own format, one JSON file per request. They are not a Repsia
  record, which the contract phase defines.
- The generator only sends to loopback targets and never overwrites a directory with files in it.

## Consequences

- A detector that also requires a known card network prefix will miss these numbers. Phase F3 must
  decide what its scrubber recognises and extend the corpus if needed.
- Changing the generator, the reference data or the order of random draws changes the bytes for a seed.

## Alternatives considered

- **Numbers that fail the Luhn check:** most detectors would ignore them, proving nothing.
- **Published payment test numbers:** some work in sandboxes and look like real network cards.
- **A fake-data library:** one more dependency whose output can change between versions.
