# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub:
**Security → Report a vulnerability** on <https://github.com/williamEKim/mybook-sort/security/advisories/new>.
Do not open a public issue for a vulnerability. I will reply as soon as I can and credit you in the fix if you like.

## Supported versions

Only the latest release receives fixes.

## Verifying a download

Every release has a `SHA256SUMS.txt` and signed build provenance. The macOS and Windows builds are not
code-signed, so check the file before you bypass the "unidentified developer" warning:

```sh
shasum -a 256 <file>                       # macOS / Linux (Windows: certutil -hashfile <file> SHA256)
gh attestation verify <file> --repo williamEKim/mybook-sort
```

The first command's output must match the line for that file in `SHA256SUMS.txt`; the second confirms the
file was built by this repository's release workflow.

## How releases are protected

- GitHub Actions are pinned to commit SHAs and updated through Dependabot pull requests.
- A release (and the web deployment) only starts after manual approval of the `release` environment.
- Dependencies are audited weekly (`security` workflow).
- Your records never leave your device; see the README.
