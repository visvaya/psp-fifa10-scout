# The gitleaks version used by .github/workflows/security.yml. It lives here because Dependabot updates the
# tag and digest of a FROM line, but not a tool downloaded in a workflow step.
# The artifact scan (.github/actions/gitleaks) downloads the same version: with every update, copy the
# linux_x64 line of the release's gitleaks_<version>_checksums.txt to linux-x64.sha256.
FROM ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f
