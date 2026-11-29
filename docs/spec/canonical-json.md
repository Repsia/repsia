# Canonical JSON and hashing

Two implementations must derive the same bytes, hashes and match keys from the same document.
Vectors in `packages/spec/fixtures/vectors` are the executable form of this page.

## Canonical form

The [JSON Canonicalization Scheme, RFC 8785](https://www.rfc-editor.org/rfc/rfc8785):

- UTF-8 without a byte order mark and without insignificant whitespace.
- Object members sorted by name, comparing UTF-16 code units. Names are unique.
- Array order is kept.
- Numbers serialised as ECMAScript does: `1.0` is `1`, `-0` is `0`, `1E21` is `1e+21`.
- Strings escape only `"`, `\` and control characters, with the short forms where JSON has them.
  No Unicode normalisation.

## Representing values

Whoever turns application values into JSON, in particular an outcome resolver, follows these rules.
Schemas cannot enforce them.

| Value                        | Representation                                              |
| ---------------------------- | ----------------------------------------------------------- |
| Integer within ±(2^53 − 1)   | Number                                                      |
| Larger integer               | String of decimal digits                                    |
| Decimal, money               | String such as `"-1234.50"`: no exponent, scale preserved   |
| Binary floating point        | Number; `NaN` and infinities are not allowed                |
| Instant                      | `"2026-11-28T15:04:05.123Z"`: RFC 3339, UTC, three decimals |
| Calendar date without a time | `"2026-11-28"`                                              |
| Binary data                  | Base64 string with padding                                  |
| Absent value                 | Omitted member                                              |
| Explicit null                | `null`                                                      |

`"412.50"` and `"412.5"` are different values. A normalization rule decides otherwise.

## Hashes

- `contentHash` of a snapshot entry: `sha256:` followed by the lower case hexadecimal SHA-256 of
  the canonical form of the capture record.
- `configHash` of a report: the same over the project configuration.

## Outbound match key

During replay an outbound call is answered by the recording with the same
`{ method, url, bodyHash, ordinal }` within one shadow id.

1. `method`: upper case.
2. `url`: normalised as follows.
   1. Parse with the [WHATWG URL](https://url.spec.whatwg.org/) algorithm, which lower cases the
      scheme and host, removes a default port, resolves dot segments and percent-encodes.
   2. Remove the fragment.
   3. Split the query on `&`, drop empty pairs and sort pairs by the text before the first `=`,
      comparing UTF-16 code units and keeping the order of equal names. Pairs are not re-encoded.
      Drop `?` when no pair remains.
   4. Upper case the hexadecimal digits of every percent escape.
3. `bodyHash`: lower case hexadecimal SHA-256 of the body bytes. No body: the empty input. `json`:
   the canonical form of the value. `text`: its UTF-8 bytes. `base64`: the decoded bytes.
4. `ordinal`: the number of earlier calls, in start order, with the same method, URL and body hash
   in the same request. The first is 0.

Request headers are not part of the key.

The recording holds scrubbed values. A call built from scrubbed input matches only if the service
derives it from those values in the same way; otherwise it is unrecorded, which makes the request
unreliable and never reaches the network.
