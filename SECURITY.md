# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub:
**Security → Report a vulnerability** on <https://github.com/williamEKim/mybook-sort/security/advisories/new>.
Do not open a public issue for a vulnerability. I will reply as soon as I can and credit you in the fix if you like.

## Scope and response

In scope: the apps in this repository (desktop, Android, web), the release and deployment workflows, and the install page in `site/`. A report about a downloaded file that does not match `SHA256SUMS.txt` or its attestation is always in scope. This is a one-person project: I aim to acknowledge a report within a week and to fix confirmed issues in the next release.

## Supported versions

Only the latest release receives fixes.

## Verifying a download

Every release has a `SHA256SUMS.txt` and signed build provenance. The macOS and Windows builds are not
code-signed yet, so check the file before you bypass the "unidentified developer" warning:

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
- Version tags are protected by a repository ruleset (no deletion, no force-push), and the maintainer's GitHub account uses two-factor authentication.
- Release files come with `SHA256SUMS.txt` and signed build provenance, created by the release workflow itself.
- The install page (`site/`) is static, reads the newest release in the visitor's browser, and only links to files under this repository's release download URL.
- Your records never leave your device; see the README.
- Signing status and release rules: [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).